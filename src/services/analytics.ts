import { api } from './api';

function getSessionId(): string {
  try {
    const key = 'aarini_analytics_sid';
    let id = sessionStorage.getItem(key);
    if (!id) {
      id = typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `visit_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      sessionStorage.setItem(key, id);
    }
    return id;
  } catch {
    return `visit_${Date.now()}`;
  }
}

export function recordAnalyticsEvent(event: {
  eventType: 'view' | 'engagement' | 'login';
  entityType?: 'product' | 'category';
  entityId?: number;
  durationSeconds?: number;
  path?: string;
}) {
  void api.post('/analytics/events', { ...event, sessionId: getSessionId() }).catch(() => {});
}
