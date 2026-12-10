import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import { cleanString, validateClaimPayload } from '../middleware/validate.js';
import { dataStore, sanitizeReportForViewer } from '../services/dataStore.js';
import { sendUserNotification } from '../services/notificationService.js';

const router = express.Router();

function serializeClaimForViewer(claim, viewer) {
  const isAdmin = viewer.role === 'admin';
  const isClaimant = claim.claimantId === viewer.uid;
  const isReportOwner = claim.reportOwnerId === viewer.uid;

  const base = {
    id: claim.id,
    reportId: claim.reportId,
    reportOwnerId: claim.reportOwnerId,
    matchedLostReportId: claim.matchedLostReportId,
    claimantId: claim.claimantId,
    claimantName: isAdmin || isClaimant || claim.status === 'ready_for_return' || claim.status === 'recovered'
      ? claim.claimantName
      : 'Verified Student Claimant',
    status: claim.status,
    reviewerNote: claim.reviewerNote || '',
    createdAt: claim.createdAt,
    updatedAt: claim.updatedAt
  };

  // Ownership evidence is visible to claimant, report finder (for verification), and admin
  if (isAdmin || isClaimant || isReportOwner) {
    base.ownershipProof = claim.ownershipProof;
    base.distinctiveDetail = claim.distinctiveDetail;
  }

  // Contact info stays private until admin or approved handoff
  if (isAdmin || isClaimant || (isReportOwner && ['ready_for_return', 'recovered'].includes(claim.status))) {
    base.preferredContact = claim.preferredContact;
  } else {
    base.preferredContact = 'Private (unlocked after verification)';
  }

  return base;
}

/**
 * GET /api/claims
 * Lists private claims visible ONLY to the claimant, the report owner, or an administrator.
 */
router.get('/', requireAuth, async (req, res) => {
  const allClaims = await dataStore.listClaims();
  const visible =
    req.user.role === 'admin'
      ? allClaims
      : allClaims.filter((c) => c.claimantId === req.user.uid || c.reportOwnerId === req.user.uid);

  const enriched = await Promise.all(
    visible.map(async (c) => {
      const report = await dataStore.getReportById(c.reportId);
      const priv = await dataStore.getReportPrivate(c.reportId);
      return {
        ...serializeClaimForViewer(c, req.user),
        report: report ? sanitizeReportForViewer(report, priv, req.user) : null
      };
    })
  );

  res.json({ claims: enriched });
});

/**
 * GET /api/claims/recoveries
 * Returns recovery timelines accessible to the signed-in student (or all for admin).
 */
router.get('/recoveries', requireAuth, async (req, res) => {
  const allRecoveries = await dataStore.listRecoveries();
  const visible =
    req.user.role === 'admin'
      ? allRecoveries
      : allRecoveries.filter((r) => (r.participantIds || []).includes(req.user.uid));

  const enriched = await Promise.all(
    visible.map(async (rec) => {
      const report = await dataStore.getReportById(rec.reportId);
      return {
        ...rec,
        report: report ? sanitizeReportForViewer(report, null, req.user) : null
      };
    })
  );

  res.json({ recoveries: enriched.filter((r) => r.report !== null) });
});

/**
 * POST /api/claims
 * Submits a private ownership claim with hidden verification details.
 */
router.post('/', requireAuth, async (req, res) => {
  const { errors, data } = validateClaimPayload(req.body);
  if (errors.length > 0) {
    return res.status(400).json({ error: errors.join(' '), errors });
  }

  const report = await dataStore.getReportById(data.reportId);
  if (!report) {
    return res.status(404).json({ error: 'Target report not found.' });
  }
  if (['recovered', 'archived'].includes(report.status)) {
    return res.status(400).json({ error: 'This item is already recovered or archived.' });
  }
  if (report.ownerId === req.user.uid) {
    return res.status(400).json({ error: 'You cannot submit a claim on your own report.' });
  }

  const existingClaims = await dataStore.listClaims();
  const duplicate = existingClaims.find(
    (c) =>
      c.reportId === report.id &&
      c.claimantId === req.user.uid &&
      !['rejected'].includes(c.status)
  );
  if (duplicate) {
    return res.status(409).json({ error: 'You already have an active claim on this report.' });
  }

  const claim = await dataStore.createClaim({
    ...data,
    reportOwnerId: report.ownerId,
    claimantId: req.user.uid,
    claimantName: req.user.displayName || 'Campus Student'
  });

  await dataStore.updateReport(report.id, { status: 'claim_submitted' });
  const priv = await dataStore.getReportPrivate(report.id);

  await dataStore.upsertRecovery(report.id, {
    claimId: claim.id,
    participantIds: [report.ownerId, req.user.uid],
    newState: 'claim_submitted',
    actorName: req.user.displayName,
    note: 'Private ownership claim submitted with verification details.',
    handoffLocation: priv?.handoffPreference || report.locationText
  });

  await sendUserNotification({
    userId: report.ownerId,
    type: 'claim_update',
    title: 'New Private Ownership Claim Received',
    message: `A student submitted a private claim for "${report.title}". Review verification details securely in your dashboard.`,
    relatedReportId: report.id
  });

  res.status(201).json({
    claim: serializeClaimForViewer(claim, req.user)
  });
});

/**
 * PATCH /api/claims/:id/verify
 * Safe verification workflow for authorized admin OR the item finder/report owner.
 */
router.patch('/:id/verify', requireAuth, async (req, res) => {
  const claim = await dataStore.getClaimById(req.params.id);
  if (!claim) {
    return res.status(404).json({ error: 'Claim not found.' });
  }

  const isAdmin = req.user.role === 'admin';
  const isReportOwner = claim.reportOwnerId === req.user.uid;
  if (!isAdmin && !isReportOwner) {
    return res.status(403).json({ error: 'Only an administrator or the item finder can verify this claim.' });
  }

  const decision = cleanString(req.body.decision, 40);
  const reviewerNote = cleanString(req.body.reviewerNote || '', 400);
  const handoffLocation = cleanString(req.body.handoffLocation || '', 160);

  const allowedDecisions = ['verification_pending', 'ready_for_return', 'rejected', 'recovered'];
  if (!allowedDecisions.includes(decision)) {
    return res.status(400).json({
      error: `Decision must be one of: ${allowedDecisions.join(', ')}.`
    });
  }

  const report = await dataStore.getReportById(claim.reportId);
  if (!report) {
    return res.status(404).json({ error: 'Associated report not found.' });
  }

  const updatedClaim = await dataStore.updateClaim(claim.id, {
    status: decision,
    reviewerNote,
    reviewedBy: req.user.uid
  });

  let nextReportStatus = report.status;
  if (decision === 'verification_pending') nextReportStatus = 'verification_pending';
  else if (decision === 'ready_for_return') nextReportStatus = 'ready_for_return';
  else if (decision === 'recovered') nextReportStatus = 'recovered';
  else if (decision === 'rejected') nextReportStatus = 'reported';

  await dataStore.updateReport(report.id, { status: nextReportStatus });

  if (decision !== 'rejected') {
    await dataStore.upsertRecovery(report.id, {
      claimId: claim.id,
      participantIds: [report.ownerId, claim.claimantId],
      newState: decision,
      actorName: req.user.displayName,
      note: reviewerNote || `Claim status updated to ${decision}.`,
      handoffLocation: handoffLocation || report.locationText
    });
  } else {
    await dataStore.upsertRecovery(report.id, {
      claimId: claim.id,
      participantIds: [report.ownerId, claim.claimantId],
      newState: 'reported',
      actorName: req.user.displayName,
      note: reviewerNote || 'Claim rejected after ownership verification check.'
    });
  }

  await dataStore.recordAuditEvent({
    actorId: req.user.uid,
    actorName: req.user.displayName,
    action: `CLAIM_${decision.toUpperCase()}`,
    targetType: 'claim',
    targetId: claim.id,
    summary: `Updated claim ${claim.id} for "${report.title}" to ${decision}.`
  });

  const notifMessages = {
    verification_pending: `Your claim for "${report.title}" is currently under verification review.`,
    ready_for_return: `Ownership verified for "${report.title}"! The item is ready for handoff${handoffLocation ? ` at ${handoffLocation}` : ''}.`,
    rejected: `Your claim for "${report.title}" could not be verified.${reviewerNote ? ` Note: ${reviewerNote}` : ''}`,
    recovered: `"${report.title}" has been officially marked as recovered. Thank you for using CampusFound!`
  };

  await sendUserNotification({
    userId: claim.claimantId,
    type: decision === 'recovered' ? 'recovery_update' : 'claim_update',
    title: `Claim Update: ${decision.replace(/_/g, ' ')}`,
    message: notifMessages[decision],
    relatedReportId: report.id
  });

  res.json({
    claim: serializeClaimForViewer(updatedClaim, req.user),
    reportStatus: nextReportStatus
  });
});

export default router;
