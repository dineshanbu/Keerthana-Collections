import axios from 'axios';

// In-memory JWT storage (never localStorage/sessionStorage)
let memoryAccessToken: string | null = null;

export function setMemoryAccessToken(token: string | null) {
  memoryAccessToken = token;
}

export function getMemoryAccessToken(): string | null {
  return memoryAccessToken;
}

// Guest cart session identifier (non-auth, cart-only; persisted in localStorage across refreshes)
function getGuestCartSession(): string {
  try {
    const key = 'aarini_cart_sid';
    let sid = window.localStorage.getItem(key) || window.sessionStorage.getItem(key);
    if (!sid) {
      sid = `cart_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    }
    window.localStorage.setItem(key, sid);
    window.sessionStorage.setItem(key, sid);
    return sid;
  } catch {
    return 'cart_guest_fallback';
  }
}

export const api = axios.create({
  baseURL: '/api/v1',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  config.headers = config.headers || {};
  if (memoryAccessToken) {
    config.headers.Authorization = `Bearer ${memoryAccessToken}`;
  }
  // Never force application/json or boundary-less multipart/form-data on FormData uploads;
  // let the browser generate multipart/form-data with its exact boundary automatically.
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    if (typeof (config.headers as any).delete === 'function') {
      (config.headers as any).delete('Content-Type');
    }
    delete (config.headers as any)['Content-Type'];
    delete (config.headers as any)['content-type'];
  }
  if (
    typeof window !== 'undefined' &&
    (new URLSearchParams(window.location.search).get('previewDraft') === '1' ||
      window.name === 'aarini_preview_frame')
  ) {
    const url = String(config.url || '');
    if (url.startsWith('/products') || url.startsWith('/categories') || url.startsWith('/content/storefront')) {
      config.params = { ...(config.params || {}), previewDraft: '1' };
    }
  }
  config.headers['X-Cart-Session'] = getGuestCartSession();
  if (typeof window !== 'undefined') {
    try {
      let analyticsSid = window.sessionStorage.getItem('aarini_analytics_sid');
      if (!analyticsSid) {
        analyticsSid = typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `visit_${Date.now()}_${Math.random().toString(36).slice(2)}`;
        window.sessionStorage.setItem('aarini_analytics_sid', analyticsSid);
      }
      config.headers['X-Analytics-Session'] = analyticsSid;
      const reqUrl = String(config.url || '');
      const orderMatch = reqUrl.match(/^\/orders\/([^/?]+)/);
      if (orderMatch) {
        const ordNum = decodeURIComponent(orderMatch[1]);
        const accessTok = window.sessionStorage.getItem(`keerthana_order_access_${ordNum}`);
        if (accessTok) {
          config.headers['X-Order-Access'] = accessTok;
        }
      }
    } catch { /* analytics is optional */ }
  }
  return config;
});

let refreshInFlight: Promise<string | null> | null = null;
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error?.config;
    const status = error?.response?.status;
    const url = String(original?.url || '');
    if (
      status === 401 &&
      original &&
      !original._retried &&
      !url.includes('/auth/login') &&
      !url.includes('/auth/refresh') &&
      !url.includes('/auth/admin-bootstrap')
    ) {
      original._retried = true;
      try {
        if (!refreshInFlight) {
          refreshInFlight = axios
            .post('/api/v1/auth/refresh', {}, { withCredentials: true })
            .then((res) => {
              const token = res.data?.accessToken || null;
              if (token) setMemoryAccessToken(token);
              return token;
            })
            .catch(() => null)
            .finally(() => {
              refreshInFlight = null;
            });
        }
        const nextToken = await refreshInFlight;
        if (nextToken) {
          original.headers = original.headers || {};
          original.headers.Authorization = `Bearer ${nextToken}`;
          return api.request(original);
        }
      } catch {
        // Fall through to caller error handler
      }
    }
    return Promise.reject(error);
  }
);

export function formatINR(amount: number | string | null | undefined): string {
  const num = Number(amount || 0);
  return `₹${Math.round(num).toLocaleString('en-IN')}`;
}
