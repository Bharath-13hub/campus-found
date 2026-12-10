import { state, notifyStateChange } from './state.js';
import { getFreshFirebaseToken } from './firebaseClient.js';

async function request(path, options = {}) {
  const headers = new Headers(options.headers || {});
  const isFormData = options.body instanceof FormData;

  if (!isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let token = state.token;
  if (state.config?.firebaseAuthEnabled) {
    const fresh = await getFreshFirebaseToken();
    if (fresh) token = fresh;
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(path, {
    ...options,
    headers
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json().catch(() => ({}))
    : { message: await response.text().catch(() => '') };

  if (!response.ok) {
    if (response.status === 401 && state.token && !path.startsWith('/api/auth/login') && !path.startsWith('/api/auth/register')) {
      state.user = null;
      state.token = '';
      localStorage.removeItem('campusfound_session_token');
      notifyStateChange();
    }
    const err = new Error(data.error || data.message || `Request failed (${response.status})`);
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const api = {
  getPublicConfig: () => request('/api/config/public'),
  login: (payload) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  register: (payload) => request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  getMe: () => request('/api/auth/me'),
  updateMe: (payload) => request('/api/auth/me', { method: 'PATCH', body: JSON.stringify(payload) }),

  listReports: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '' && v !== 'all') qs.set(k, v);
    });
    const query = qs.toString();
    return request(`/api/reports${query ? `?${query}` : ''}`);
  },
  getReport: (id) => request(`/api/reports/${encodeURIComponent(id)}`),
  createReport: (payload) => request('/api/reports', { method: 'POST', body: JSON.stringify(payload) }),
  updateReport: (id, payload) =>
    request(`/api/reports/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteReport: (id) => request(`/api/reports/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  uploadImageToServer: (formData) => request('/api/reports/upload-image', { method: 'POST', body: formData }),

  listMatches: () => request('/api/matches'),
  recomputeMatches: (reportId) =>
    request(`/api/matches/recompute/${encodeURIComponent(reportId)}`, { method: 'POST' }),

  listClaims: () => request('/api/claims'),
  listRecoveries: () => request('/api/claims/recoveries'),
  createClaim: (payload) => request('/api/claims', { method: 'POST', body: JSON.stringify(payload) }),
  verifyClaim: (id, payload) =>
    request(`/api/claims/${encodeURIComponent(id)}/verify`, { method: 'PATCH', body: JSON.stringify(payload) }),

  listNotifications: () => request('/api/notifications'),
  markNotificationRead: (id) =>
    request(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' }),
  markAllNotificationsRead: () => request('/api/notifications/read-all', { method: 'POST' }),

  analyzeImage: (formData) => request('/api/ai/analyze-image', { method: 'POST', body: formData }),
  chat: (message) => request('/api/ai/chat', { method: 'POST', body: JSON.stringify({ message }) }),

  adminAnalytics: () => request('/api/admin/analytics'),
  adminReports: () => request('/api/admin/reports'),
  adminUpdateReport: (id, payload) =>
    request(`/api/admin/reports/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  adminDeleteReport: (id) => request(`/api/admin/reports/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  adminClaims: () => request('/api/admin/claims'),
  adminAudit: () => request('/api/admin/audit'),
  adminSaveLocation: (payload) =>
    request('/api/admin/locations', { method: 'POST', body: JSON.stringify(payload) })
};
