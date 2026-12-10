import { state, logout, refreshNotifications } from '../state.js';
import { api } from '../api.js';
import { escapeHtml, formatDateTime } from '../utils.js';
import { openModal, showToast } from './toast.js';

export function renderDemoBanner() {
  const banner = document.getElementById('demo-banner');
  if (!banner) return;
  if (state.config?.postgresConnected) {
    banner.classList.remove('hidden');
    banner.innerHTML = `
      <strong>Supabase PostgreSQL Connected</strong> — Persistent database active${state.config.demoMode ? ' (quick demo personas enabled)' : ''}.
      ${state.config.geminiConfigured ? 'Gemini AI is enabled.' : ''}
    `;
  } else if (state.config?.demoMode) {
    banner.classList.remove('hidden');
    banner.innerHTML = `
      <strong>Demo Mode Active</strong> — Running with isolated sample campus data.
      ${state.config.geminiConfigured ? 'Gemini AI is active.' : 'Set <code>GEMINI_API_KEY</code> and Firebase/Supabase credentials in <code>.env</code> for production services.'}
    `;
  } else {
    banner.classList.add('hidden');
  }
}

export function renderNavbar(currentRoute = '/') {
  const header = document.getElementById('app-header');
  if (!header) return;

  const user = state.user;
  const isAdmin = user?.role === 'admin';
  const isActive = (prefix) => (currentRoute === prefix || currentRoute.startsWith(`${prefix}/`) ? 'active' : '');

  header.innerHTML = `
    <div class="container nav-inner">
      <a href="#/" class="brand-lockup">
        <span class="brand-mark" aria-hidden="true">CF</span>
        <span>CampusFound</span>
      </a>

      <button
        type="button"
        class="nav-toggle"
        id="nav-toggle-btn"
        aria-expanded="false"
        aria-controls="nav-collapse"
      >
        ☰ Menu
      </button>

      <div id="nav-collapse" class="nav-collapse row-between" style="flex: 1; margin-left: 12px;">
        <nav class="nav-links" aria-label="Main navigation">
          <a href="#/browse" class="nav-link ${isActive('/browse')}">Search &amp; Browse</a>
          <a href="#/report-lost" class="nav-link ${isActive('/report-lost')}">Report Lost</a>
          <a href="#/report-found" class="nav-link ${isActive('/report-found')}">Report Found</a>
          ${user ? `<a href="#/dashboard" class="nav-link ${isActive('/dashboard')}">Dashboard</a>` : ''}
          ${user ? `<a href="#/claims" class="nav-link ${isActive('/claims')}">My Claims</a>` : ''}
          ${user ? `<a href="#/recoveries" class="nav-link ${isActive('/recoveries')}">Recoveries</a>` : ''}
          ${isAdmin ? `<a href="#/admin" class="nav-link ${isActive('/admin')}">Admin Console</a>` : ''}
        </nav>

        <div class="nav-actions">
          ${
            user
              ? `
                <button type="button" class="btn btn-secondary btn-sm notif-btn" id="nav-notif-btn" aria-label="Notifications (${state.unreadCount} unread)">
                  🔔 Alerts
                  ${state.unreadCount > 0 ? `<span class="notif-count">${state.unreadCount}</span>` : ''}
                </button>
                <a href="#/profile" class="btn btn-ghost btn-sm ${isActive('/profile')}">
                  ${escapeHtml(user.displayName)}
                  ${isAdmin ? '<span class="badge badge-info">Admin</span>' : ''}
                </a>
                <button type="button" class="btn btn-secondary btn-sm" id="nav-logout-btn">Sign Out</button>
              `
              : `
                <a href="#/login" class="btn btn-secondary btn-sm">Sign In</a>
                <a href="#/register" class="btn btn-primary btn-sm">Create Account</a>
              `
          }
        </div>
      </div>
    </div>
  `;

  const toggleBtn = document.getElementById('nav-toggle-btn');
  const collapse = document.getElementById('nav-collapse');
  toggleBtn?.addEventListener('click', () => {
    const open = collapse.classList.toggle('open');
    toggleBtn.setAttribute('aria-expanded', String(open));
  });

  collapse?.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      collapse.classList.remove('open');
      toggleBtn?.setAttribute('aria-expanded', 'false');
    });
  });

  document.getElementById('nav-logout-btn')?.addEventListener('click', async () => {
    await logout();
    showToast('You have signed out.', 'info');
    window.location.hash = '#/';
  });

  document.getElementById('nav-notif-btn')?.addEventListener('click', openNotificationsModal);
}

async function openNotificationsModal() {
  await refreshNotifications();
  const list = state.notifications || [];

  const bodyHtml = `
    <div class="stack-md">
      <div class="row-between">
        <span class="form-hint">${state.unreadCount} unread notification(s)</span>
        ${
          state.unreadCount > 0
            ? `<button type="button" class="btn btn-secondary btn-sm" id="mark-all-read-btn">Mark all read</button>`
            : ''
        }
      </div>
      ${
        list.length === 0
          ? `<div class="empty-state">No notifications yet. Match suggestions and claim updates appear here.</div>`
          : `<div class="stack-sm">
              ${list
                .map(
                  (n) => `
                  <div class="card" style="padding:14px; border-left: 4px solid ${n.read ? '#cbd5e1' : '#2563eb'};">
                    <div class="row-between">
                      <strong>${escapeHtml(n.title)}</strong>
                      <span class="form-hint">${formatDateTime(n.createdAt)}</span>
                    </div>
                    <p style="margin:6px 0 8px; font-size:0.9rem;">${escapeHtml(n.message)}</p>
                    <div class="row-wrap">
                      ${
                        n.relatedReportId
                          ? `<a href="#/item/${encodeURIComponent(n.relatedReportId)}" class="btn btn-primary btn-sm modal-nav-link">View Report</a>`
                          : ''
                      }
                      ${
                        !n.read
                          ? `<button type="button" class="btn btn-ghost btn-sm mark-one-read" data-id="${escapeHtml(n.id)}">Mark read</button>`
                          : `<span class="badge badge-neutral">Read</span>`
                      }
                    </div>
                  </div>
                `
                )
                .join('')}
            </div>`
      }
    </div>
  `;

  openModal({
    title: 'In-App Notification Center',
    bodyHtml,
    onMount: (backdrop) => {
      backdrop.querySelector('#mark-all-read-btn')?.addEventListener('click', async () => {
        await api.markAllNotificationsRead();
        await refreshNotifications();
        openNotificationsModal();
      });

      backdrop.querySelectorAll('.mark-one-read').forEach((btn) => {
        btn.addEventListener('click', async () => {
          await api.markNotificationRead(btn.dataset.id);
          await refreshNotifications();
          openNotificationsModal();
        });
      });

      backdrop.querySelectorAll('.modal-nav-link').forEach((link) => {
        link.addEventListener('click', () => {
          document.getElementById('modal-root')?.classList.add('hidden');
        });
      });
    }
  });
}
