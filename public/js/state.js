import { api } from './api.js';
import { initFirebaseClient, signOutFirebase } from './firebaseClient.js';

const TOKEN_STORAGE_KEY = 'campusfound_session_token';

const listeners = new Set();

export const state = {
  config: null,
  user: null,
  token: localStorage.getItem(TOKEN_STORAGE_KEY) || '',
  notifications: [],
  unreadCount: 0,
  ready: false
};

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notifyStateChange() {
  listeners.forEach((fn) => fn(state));
}

export function setSession({ user, token }) {
  state.user = user || null;
  if (token !== undefined) {
    state.token = token || '';
    if (state.token) localStorage.setItem(TOKEN_STORAGE_KEY, state.token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
  notifyStateChange();
}

export async function logout() {
  await signOutFirebase();
  state.user = null;
  state.token = '';
  state.notifications = [];
  state.unreadCount = 0;
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  notifyStateChange();
}

export async function refreshNotifications() {
  if (!state.user) {
    state.notifications = [];
    state.unreadCount = 0;
    notifyStateChange();
    return;
  }
  try {
    const data = await api.listNotifications();
    state.notifications = data.notifications || [];
    state.unreadCount = data.unreadCount || 0;
    notifyStateChange();
  } catch {
    // Ignore transient polling failures
  }
}

export async function bootstrapAppState() {
  state.config = await api.getPublicConfig();

  if (state.config.firebaseAuthEnabled && state.config.firebaseConfig) {
    await initFirebaseClient(state.config.firebaseConfig);
  }

  if (state.token) {
    try {
      const me = await api.getMe();
      state.user = me.user;
      await refreshNotifications();
    } catch {
      // Stale token cleared silently
      state.user = null;
      state.token = '';
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  }

  state.ready = true;
  notifyStateChange();
}
