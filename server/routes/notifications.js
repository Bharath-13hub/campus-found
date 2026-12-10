import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import { dataStore } from '../services/dataStore.js';

const router = express.Router();

router.get('/', requireAuth, async (req, res) => {
  const notifications = await dataStore.listNotificationsForUser(req.user.uid);
  const unreadCount = notifications.filter((n) => !n.read).length;
  res.json({ notifications, unreadCount });
});

router.patch('/:id/read', requireAuth, async (req, res) => {
  const updated = await dataStore.markNotificationRead(req.params.id, req.user.uid);
  if (!updated) {
    return res.status(404).json({ error: 'Notification not found.' });
  }
  res.json({ notification: updated });
});

router.post('/read-all', requireAuth, async (req, res) => {
  const count = await dataStore.markAllNotificationsRead(req.user.uid);
  res.json({ markedRead: count });
});

export default router;
