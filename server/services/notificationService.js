import { env } from '../config/env.js';
import { dataStore } from './dataStore.js';

/**
 * Dispatches in-app notifications and optional external webhook/email/push hooks
 * when configured in environment variables.
 */
export async function sendUserNotification({ userId, type, title, message, relatedReportId = null }) {
  if (!userId) return null;

  const notification = await dataStore.createNotification({
    userId,
    type,
    title,
    message,
    relatedReportId
  });

  // Optional external webhook hook (e.g., campus email relay or push gateway)
  if (env.notificationWebhookUrl) {
    try {
      await fetch(env.notificationWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: type,
          userId,
          title,
          message,
          relatedReportId,
          timestamp: notification.createdAt
        })
      });
    } catch (err) {
      console.warn('[Notification Webhook] Delivery failed:', err.message);
    }
  }

  return notification;
}
