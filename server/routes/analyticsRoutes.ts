import { Router } from 'express';
import { db } from '../../src/db/index.ts';
import { storefrontAnalyticsEvents } from '../../src/db/schema.ts';
import { optionalAuth, type AuthRequest } from '../middleware/auth.ts';

const router = Router();

router.post('/analytics/events', optionalAuth, async (req: AuthRequest, res) => {
  const eventType = String(req.body?.eventType || '');
  const entityType = ['product', 'category'].includes(String(req.body?.entityType)) ? String(req.body.entityType) : null;
  const entityId = Number(req.body?.entityId);
  const sessionId = String(req.body?.sessionId || req.headers['x-analytics-session'] || '').slice(0, 100);
  const durationSeconds = Math.min(3600, Math.max(0, Math.round(Number(req.body?.durationSeconds) || 0)));
  if (!['view', 'engagement', 'login'].includes(eventType) || !sessionId || (entityType && !Number.isInteger(entityId))) {
    return res.status(400).json({ success: false, error: 'Invalid analytics event.' });
  }
  try {
    await db.insert(storefrontAnalyticsEvents).values({
      sessionId,
      userId: req.authUser?.id ?? null,
      eventType,
      entityType,
      entityId: entityType ? entityId : null,
      durationSeconds,
      path: typeof req.body?.path === 'string' ? req.body.path.slice(0, 300) : null,
    });
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ success: false, error: 'Unable to record analytics event.' });
  }
});

export default router;
