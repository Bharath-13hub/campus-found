import express from 'express';
import multer from 'multer';
import crypto from 'crypto';
import { env } from '../config/env.js';
import { isFirebaseAdminReady, storageBucket } from '../config/firebaseAdmin.js';
import { resolveCampusLocation } from '../config/campusLocations.js';
import { requireAuth } from '../middleware/auth.js';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  RECOVERY_STATES,
  cleanString,
  validateReportPayload
} from '../middleware/validate.js';
import { dataStore, sanitizeReportForViewer } from '../services/dataStore.js';
import { runMatchingForReport } from '../services/matchingService.js';

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.maxUploadSizeMb * 1024 * 1024
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.mimetype)) {
      cb(new Error('Only JPEG, PNG, WebP, and GIF images are allowed.'));
      return;
    }
    cb(null, true);
  }
});

/**
 * GET /api/reports
 * Search and browse reports with privacy-safe serialization.
 */
router.get('/', async (req, res) => {
  const { type, category, status, q, location, mine } = req.query;
  const includeArchived = req.user?.role === 'admin' && req.query.includeArchived === '1';

  let reports = await dataStore.listReports({ includeArchived });

  if (mine === '1') {
    if (!req.user) {
      return res.status(401).json({ error: 'Sign in to view your reports.' });
    }
    reports = reports.filter((r) => r.ownerId === req.user.uid);
  }

  if (type && ['lost', 'found'].includes(type)) {
    reports = reports.filter((r) => r.type === type);
  }

  if (category && category !== 'all') {
    reports = reports.filter((r) => r.category === category);
  }

  if (status && status !== 'all') {
    reports = reports.filter((r) => r.status === status);
  }

  if (location && location !== 'all') {
    const campusLocations = await dataStore.listCampusLocations();
    const resolvedFilter = resolveCampusLocation(location, campusLocations);
    const targetId = resolvedFilter?.location?.id || '';
    const locNorm = String(location).toLowerCase();

    reports = reports.filter((r) => {
      const resolvedReport = resolveCampusLocation(r.locationId || r.locationText, campusLocations);
      return (
        r.locationId === location ||
        (targetId && (r.locationId === targetId || resolvedReport?.location?.id === targetId)) ||
        String(r.locationText || '').toLowerCase().includes(locNorm) ||
        String(r.locationDetail || '').toLowerCase().includes(locNorm)
      );
    });
  }

  if (q) {
    const terms = String(q).toLowerCase().split(/\s+/).filter(Boolean);
    reports = reports.filter((r) => {
      const hay = `${r.title} ${r.category} ${r.description} ${r.locationText} ${r.locationDetail} ${r.color} ${r.brand} ${r.distinctiveFeatures}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
  }

  const sanitized = await Promise.all(
    reports.map(async (r) => {
      const priv = await dataStore.getReportPrivate(r.id);
      return sanitizeReportForViewer(r, priv, req.user);
    })
  );

  res.json({ reports: sanitized, total: sanitized.length });
});

/**
 * POST /api/reports/upload-image
 * Validates and uploads item photo to Firebase Storage (or returns validated demo preview URL).
 */
router.post('/upload-image', requireAuth, upload.single('image'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No image file provided.' });
  }

  const extMap = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif'
  };
  const ext = extMap[req.file.mimetype] || 'jpg';
  const fileName = `${Date.now()}_${crypto.randomBytes(5).toString('hex')}.${ext}`;
  const storagePath = `reports/${req.user.uid}/${fileName}`;

  if (isFirebaseAdminReady && storageBucket) {
    const fileRef = storageBucket.file(storagePath);
    await fileRef.save(req.file.buffer, {
      metadata: {
        contentType: req.file.mimetype,
        metadata: {
          uploadedBy: req.user.uid
        }
      }
    });

    const [signedUrl] = await fileRef.getSignedUrl({
      action: 'read',
      expires: Date.now() + 365 * 24 * 3600 * 1000
    });

    const meta = await dataStore.recordImage({
      uploadedBy: req.user.uid,
      storagePath,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      url: signedUrl
    });

    return res.status(201).json({ imageUrl: signedUrl, storage: 'firebase', image: meta });
  }

  // Demo mode safe fallback (keeps image embedded in-memory/data-URI without exposing filesystem paths)
  const dataUrl = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
  const meta = await dataStore.recordImage({
    uploadedBy: req.user.uid,
    storagePath: `demo/${storagePath}`,
    mimeType: req.file.mimetype,
    sizeBytes: req.file.size,
    url: dataUrl
  });

  return res.status(201).json({ imageUrl: dataUrl, storage: 'demo', image: meta });
});

/**
 * GET /api/reports/:id
 * Privacy-conscious report detail + matches + recovery timeline.
 */
router.get('/:id', async (req, res) => {
  const report = await dataStore.getReportById(req.params.id);
  if (!report) {
    return res.status(404).json({ error: 'Report not found.' });
  }
  if (report.status === 'archived' && req.user?.role !== 'admin' && req.user?.uid !== report.ownerId) {
    return res.status(404).json({ error: 'Report not found.' });
  }

  const priv = await dataStore.getReportPrivate(report.id);
  const sanitizedReport = sanitizeReportForViewer(report, priv, req.user);

  const rawMatches = await dataStore.listMatchesForReport(report.id);
  const enrichedMatches = await Promise.all(
    rawMatches.map(async (m) => {
      const otherId = m.lostReportId === report.id ? m.foundReportId : m.lostReportId;
      const other = await dataStore.getReportById(otherId);
      return {
        ...m,
        matchedReport: other ? sanitizeReportForViewer(other, null, req.user) : null
      };
    })
  );

  const recovery = await dataStore.getRecoveryByReportId(report.id);

  res.json({
    report: sanitizedReport,
    matches: enrichedMatches.filter((m) => m.matchedReport !== null),
    recovery: recovery || {
      reportId: report.id,
      currentState: report.status,
      history: [
        {
          state: 'reported',
          timestamp: report.createdAt,
          actor: report.ownerName || 'Student',
          note: `${report.type === 'lost' ? 'Lost' : 'Found'} item report submitted.`
        }
      ]
    }
  });
});

/**
 * POST /api/reports
 * Creates a new lost or found report and runs Smart AI Matching.
 */
router.post('/', requireAuth, async (req, res) => {
  const { errors, data, privateData } = validateReportPayload(req.body, false);
  if (errors.length > 0) {
    return res.status(400).json({ error: errors.join(' '), errors });
  }

  const campusLocations = await dataStore.listCampusLocations();
  const resolved = resolveCampusLocation(data.locationId || data.locationText, campusLocations);

  const reportPayload = {
    ...data,
    locationId: data.locationId || resolved?.location?.id || '',
    ownerId: req.user.uid,
    ownerName: req.user.displayName || 'Campus Student',
    status: 'reported'
  };

  const created = await dataStore.createReport(reportPayload, privateData);

  await dataStore.upsertRecovery(created.id, {
    participantIds: [req.user.uid],
    newState: 'reported',
    actorName: req.user.displayName,
    note: `${created.type === 'lost' ? 'Lost' : 'Found'} report submitted.`,
    handoffLocation: privateData.handoffPreference || ''
  });

  const matches = await runMatchingForReport(created);
  const refreshed = await dataStore.getReportById(created.id);
  const priv = await dataStore.getReportPrivate(created.id);

  res.status(201).json({
    report: sanitizeReportForViewer(refreshed, priv, req.user),
    matches
  });
});

/**
 * PATCH /api/reports/:id
 * Allows the report owner (or admin) to edit details.
 */
router.patch('/:id', requireAuth, async (req, res) => {
  const existing = await dataStore.getReportById(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Report not found.' });
  }

  const isAdmin = req.user.role === 'admin';
  const isOwner = existing.ownerId === req.user.uid;
  if (!isAdmin && !isOwner) {
    return res.status(403).json({ error: 'You can only edit your own reports.' });
  }

  const { errors, data, privateData } = validateReportPayload(req.body, true);
  if (errors.length > 0) {
    return res.status(400).json({ error: errors.join(' '), errors });
  }

  if (req.body.status !== undefined) {
    const requestedStatus = cleanString(req.body.status, 40);
    if (!RECOVERY_STATES.includes(requestedStatus)) {
      return res.status(400).json({ error: 'Invalid report status.' });
    }
    // Enforce human moderation/verification before marking recovered
    if (!isAdmin && !['reported', 'archived'].includes(requestedStatus)) {
      return res.status(403).json({
        error: 'Recovery transitions beyond active reporting are managed through claim verification or an administrator.'
      });
    }
    data.status = requestedStatus;
  }

  if (data.locationText && !data.locationId) {
    const campusLocations = await dataStore.listCampusLocations();
    const resolved = resolveCampusLocation(data.locationText, campusLocations);
    if (resolved?.location?.id) data.locationId = resolved.location.id;
  }

  const updated = await dataStore.updateReport(existing.id, data, privateData);
  if (updated && !['recovered', 'archived'].includes(updated.status)) {
    await runMatchingForReport(updated);
  }
  const refreshed = await dataStore.getReportById(existing.id);
  const priv = await dataStore.getReportPrivate(existing.id);

  res.json({
    report: sanitizeReportForViewer(refreshed || updated, priv, req.user)
  });
});

/**
 * DELETE /api/reports/:id
 */
router.delete('/:id', requireAuth, async (req, res) => {
  const existing = await dataStore.getReportById(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Report not found.' });
  }
  if (req.user.role !== 'admin' && existing.ownerId !== req.user.uid) {
    return res.status(403).json({ error: 'You can only remove your own reports.' });
  }

  await dataStore.deleteReport(existing.id);
  res.json({ deleted: true, id: existing.id });
});

export default router;
