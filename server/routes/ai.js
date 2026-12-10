import express from 'express';
import multer from 'multer';
import { env } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';
import { ALLOWED_IMAGE_MIME_TYPES, cleanString } from '../middleware/validate.js';
import { dataStore, sanitizeReportForViewer } from '../services/dataStore.js';
import { analyzeItemImageWithAi, chatWithCampusAssistant } from '../services/geminiService.js';

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.maxUploadSizeMb * 1024 * 1024
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.mimetype)) {
      cb(new Error('Only JPEG, PNG, WebP, and GIF images are supported for AI analysis.'));
      return;
    }
    cb(null, true);
  }
});

/**
 * POST /api/ai/analyze-image
 * Server-side Gemini photo recognition returning editable attribute suggestions.
 */
router.post('/analyze-image', requireAuth, upload.single('image'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Please select an image to analyze.' });
  }

  try {
    const reportType = req.body.reportType === 'found' ? 'found' : 'lost';
    const userNotes = cleanString(req.body.notes || '', 200);
    const result = await analyzeItemImageWithAi({
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
      reportType,
      userNotes
    });

    res.json(result);
  } catch (err) {
    res.status(502).json({
      error: 'AI image analysis could not be completed right now. You can still fill out the form manually.',
      details: env.nodeEnv === 'development' ? err.message : undefined
    });
  }
});

/**
 * POST /api/ai/chat
 * Access-scoped natural-language assistant.
 * Never exposes private claims, hidden verification answers, or other students' contact details.
 */
router.post('/chat', async (req, res) => {
  const message = cleanString(req.body.message, 600);
  if (!message || message.length < 2) {
    return res.status(400).json({ error: 'Please enter a question for the assistant.' });
  }

  try {
    const allReports = await dataStore.listReports({ includeArchived: false });
    // Public fields only (no privateIdentifier or other users' private details)
    const publicReports = allReports.slice(0, 40).map((r) => {
      const safe = sanitizeReportForViewer(r, null, null);
      return {
        id: safe.id,
        type: safe.type,
        title: safe.title,
        category: safe.category,
        description: safe.description,
        incidentDate: safe.incidentDate,
        locationText: safe.locationText,
        color: safe.color,
        brand: safe.brand,
        status: safe.status
      };
    });

    const accessibleContext = {
      campusLocations: (await dataStore.listCampusLocations()).map((l) => ({
        name: l.name,
        zone: l.zone,
        aliases: l.aliases
      })),
      publicReports
    };

    if (req.user) {
      const myMatches = await dataStore.listMatchesForUser(req.user.uid);
      const myNotifs = await dataStore.listNotificationsForUser(req.user.uid);
      const allClaims = await dataStore.listClaims();
      const myClaims = allClaims
        .filter((c) => c.claimantId === req.user.uid)
        .map((c) => ({ id: c.id, reportId: c.reportId, status: c.status, updatedAt: c.updatedAt }));

      accessibleContext.myReports = publicReports.filter((r) => {
        const full = allReports.find((orig) => orig.id === r.id);
        return full?.ownerId === req.user.uid;
      });
      accessibleContext.myMatchSuggestions = myMatches.slice(0, 10).map((m) => ({
        lostReportId: m.lostReportId,
        foundReportId: m.foundReportId,
        score: m.score,
        confidenceLabel: m.confidenceLabel,
        explanation: m.explanation
      }));
      accessibleContext.myClaims = myClaims;
      accessibleContext.myUnreadNotifications = myNotifs.filter((n) => !n.read).length;
    }

    const result = await chatWithCampusAssistant({
      message,
      user: req.user,
      accessibleContext
    });

    res.json(result);
  } catch (err) {
    res.status(502).json({
      error: 'Assistant is temporarily unavailable. Please use the Search & Browse filters directly.',
      details: env.nodeEnv === 'development' ? err.message : undefined
    });
  }
});

export default router;
