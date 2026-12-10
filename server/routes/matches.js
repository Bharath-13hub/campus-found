import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import { dataStore, sanitizeReportForViewer } from '../services/dataStore.js';
import { runMatchingForReport } from '../services/matchingService.js';

const router = express.Router();

router.get('/', requireAuth, async (req, res) => {
  const matches =
    req.user.role === 'admin'
      ? await dataStore.listAllMatches()
      : await dataStore.listMatchesForUser(req.user.uid);

  const enriched = await Promise.all(
    matches.map(async (m) => {
      const [lost, found] = await Promise.all([
        dataStore.getReportById(m.lostReportId),
        dataStore.getReportById(m.foundReportId)
      ]);
      return {
        ...m,
        lostReport: lost ? sanitizeReportForViewer(lost, null, req.user) : null,
        foundReport: found ? sanitizeReportForViewer(found, null, req.user) : null
      };
    })
  );

  res.json({
    matches: enriched.filter((m) => m.lostReport && m.foundReport).sort((a, b) => b.score - a.score)
  });
});

router.post('/recompute/:reportId', requireAuth, async (req, res) => {
  const report = await dataStore.getReportById(req.params.reportId);
  if (!report) {
    return res.status(404).json({ error: 'Report not found.' });
  }
  if (req.user.role !== 'admin' && report.ownerId !== req.user.uid) {
    return res.status(403).json({ error: 'Only the report owner or an admin can recompute matches.' });
  }

  const matches = await runMatchingForReport(report);
  res.json({ matches });
});

export default router;
