import express from 'express';
import { requireAdmin } from '../middleware/auth.js';
import { RECOVERY_STATES, cleanString } from '../middleware/validate.js';
import { dataStore, sanitizeReportForViewer } from '../services/dataStore.js';
import { sendUserNotification } from '../services/notificationService.js';

const router = express.Router();

// All admin routes require verified administrator role
router.use(requireAdmin);

/**
 * GET /api/admin/analytics
 * Aggregate platform metrics ONLY — strictly no student PII.
 */
router.get('/analytics', async (_req, res) => {
  const [reports, matches, claims, recoveries] = await Promise.all([
    dataStore.listReports({ includeArchived: true }),
    dataStore.listAllMatches(),
    dataStore.listClaims(),
    dataStore.listRecoveries()
  ]);

  const activeReports = reports.filter((r) => r.status !== 'archived');
  const lostCount = activeReports.filter((r) => r.type === 'lost').length;
  const foundCount = activeReports.filter((r) => r.type === 'found').length;
  const recoveredReports = reports.filter((r) => r.status === 'recovered');

  const approvedClaimsCount = claims.filter((c) =>
    ['ready_for_return', 'recovered'].includes(c.status)
  ).length;
  const pendingClaimsCount = claims.filter((c) =>
    ['claim_submitted', 'verification_pending'].includes(c.status)
  ).length;

  const recoveryRatePercent = activeReports.length
    ? Math.round((recoveredReports.length / activeReports.length) * 100)
    : 0;

  const categoryBreakdown = {};
  const statusBreakdown = {};
  for (const r of activeReports) {
    categoryBreakdown[r.category] = (categoryBreakdown[r.category] || 0) + 1;
    statusBreakdown[r.status] = (statusBreakdown[r.status] || 0) + 1;
  }

  // Average recovery duration in hours across recovered records
  const recoveredDurations = recoveries
    .filter((rec) => rec.currentState === 'recovered' && rec.createdAt && rec.updatedAt)
    .map((rec) => Math.max(1, (Date.parse(rec.updatedAt) - Date.parse(rec.createdAt)) / 3600000));
  const avgRecoveryHours = recoveredDurations.length
    ? Math.round(recoveredDurations.reduce((a, b) => a + b, 0) / recoveredDurations.length)
    : null;

  res.json({
    analytics: {
      totalReports: activeReports.length,
      archivedReports: reports.length - activeReports.length,
      lostCount,
      foundCount,
      possibleMatchesCount: matches.length,
      totalClaims: claims.length,
      pendingClaimsCount,
      approvedClaimsCount,
      recoveredCount: recoveredReports.length,
      recoveryRatePercent,
      avgRecoveryHours,
      categoryBreakdown,
      statusBreakdown
    }
  });
});

router.get('/reports', async (req, res) => {
  const reports = await dataStore.listReports({ includeArchived: true });
  const sanitized = await Promise.all(
    reports.map(async (r) => {
      const priv = await dataStore.getReportPrivate(r.id);
      return sanitizeReportForViewer(r, priv, req.user);
    })
  );
  res.json({ reports: sanitized });
});

router.patch('/reports/:id', async (req, res) => {
  const report = await dataStore.getReportById(req.params.id);
  if (!report) {
    return res.status(404).json({ error: 'Report not found.' });
  }

  const updates = {};
  if (req.body.title !== undefined) updates.title = cleanString(req.body.title, 120);
  if (req.body.category !== undefined) updates.category = cleanString(req.body.category, 60);
  if (req.body.description !== undefined) updates.description = cleanString(req.body.description, 1500);
  if (req.body.locationText !== undefined) updates.locationText = cleanString(req.body.locationText, 140);
  if (req.body.status !== undefined) {
    if (!RECOVERY_STATES.includes(req.body.status)) {
      return res.status(400).json({ error: 'Invalid status value.' });
    }
    updates.status = req.body.status;
  }

  const updated = await dataStore.updateReport(report.id, updates);

  if (updates.status) {
    await dataStore.upsertRecovery(report.id, {
      participantIds: [report.ownerId],
      newState: updates.status,
      actorName: req.user.displayName,
      note: cleanString(req.body.adminNote || `Admin updated status to ${updates.status}.`, 240)
    });

    await sendUserNotification({
      userId: report.ownerId,
      type: 'recovery_update',
      title: `Report Status Updated: ${updates.status.replace(/_/g, ' ')}`,
      message: `An administrator updated "${updated.title}" to ${updates.status.replace(/_/g, ' ')}.`,
      relatedReportId: updated.id
    });
  }

  await dataStore.recordAuditEvent({
    actorId: req.user.uid,
    actorName: req.user.displayName,
    action: 'ADMIN_REPORT_UPDATED',
    targetType: 'report',
    targetId: report.id,
    summary: `Admin moderated report "${updated.title}" (${updates.status || 'details edited'}).`
  });

  res.json({ report: updated });
});

router.delete('/reports/:id', async (req, res) => {
  const existing = await dataStore.getReportById(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Report not found.' });
  }
  await dataStore.deleteReport(existing.id);
  await dataStore.recordAuditEvent({
    actorId: req.user.uid,
    actorName: req.user.displayName,
    action: 'ADMIN_REPORT_DELETED',
    targetType: 'report',
    targetId: existing.id,
    summary: `Admin removed report "${existing.title}".`
  });
  res.json({ deleted: true });
});

router.get('/claims', async (req, res) => {
  const claims = await dataStore.listClaims();
  const enriched = await Promise.all(
    claims.map(async (c) => {
      const report = await dataStore.getReportById(c.reportId);
      const priv = await dataStore.getReportPrivate(c.reportId);
      return {
        ...c,
        report: report ? sanitizeReportForViewer(report, priv, req.user) : null
      };
    })
  );
  res.json({ claims: enriched });
});

router.get('/audit', async (_req, res) => {
  const events = await dataStore.listAuditEvents(50);
  res.json({ events });
});

router.post('/locations', async (req, res) => {
  const name = cleanString(req.body.name, 100);
  const zone = cleanString(req.body.zone || 'Campus', 60);
  if (!name || name.length < 3) {
    return res.status(400).json({ error: 'Location name is required.' });
  }
  const aliases = Array.isArray(req.body.aliases)
    ? req.body.aliases.map((a) => cleanString(String(a), 60)).filter(Boolean)
    : [];
  const nearby = Array.isArray(req.body.nearby)
    ? req.body.nearby.map((n) => cleanString(String(n), 60)).filter(Boolean)
    : [];

  const saved = await dataStore.saveCampusLocation({
    id: req.body.id ? cleanString(req.body.id, 60) : undefined,
    name,
    zone,
    aliases,
    nearby
  });

  await dataStore.recordAuditEvent({
    actorId: req.user.uid,
    actorName: req.user.displayName,
    action: 'CAMPUS_LOCATION_SAVED',
    targetType: 'location',
    targetId: saved.id,
    summary: `Saved campus location "${saved.name}".`
  });

  res.status(201).json({ location: saved });
});

export default router;
