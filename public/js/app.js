import { bootstrapAppState, state, subscribe } from './state.js';
import { escapeHtml } from './utils.js';
import { renderDemoBanner, renderNavbar } from './components/navbar.js';
import { renderChatbot } from './components/chatbot.js';
import { renderLandingView } from './views/landing.js';
import { renderAuthView } from './views/auth.js';
import { renderDashboardView } from './views/dashboard.js';
import { renderBrowseView } from './views/browse.js';
import { renderReportFormView } from './views/reportForm.js';
import { renderItemDetailView } from './views/itemDetail.js';
import { renderClaimsView } from './views/claims.js';
import { renderRecoveriesView } from './views/recoveries.js';
import { renderAdminView } from './views/admin.js';
import { renderProfileView } from './views/profile.js';

function parseRoute() {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  const [pathPart, queryPart] = raw.split('?');
  const params = {};
  if (queryPart) {
    const usp = new URLSearchParams(queryPart);
    usp.forEach((v, k) => {
      params[k] = v;
    });
  }
  return { path: pathPart || '/', params };
}

async function renderCurrentRoute() {
  if (!state.ready) return;
  const main = document.getElementById('app-main');
  if (!main) return;

  const { path, params } = parseRoute();
  renderDemoBanner();
  renderNavbar(path);
  renderChatbot();

  if (path === '/' || path === '') {
    await renderLandingView(main);
  } else if (path === '/login') {
    renderAuthView(main, 'login');
  } else if (path === '/register') {
    renderAuthView(main, 'register');
  } else if (path === '/dashboard') {
    await renderDashboardView(main);
  } else if (path === '/browse') {
    await renderBrowseView(main, params);
  } else if (path === '/report-lost') {
    await renderReportFormView(main, 'lost');
  } else if (path === '/report-found') {
    await renderReportFormView(main, 'found');
  } else if (path.startsWith('/edit-report/')) {
    const id = decodeURIComponent(path.slice('/edit-report/'.length));
    await renderReportFormView(main, 'lost', id);
  } else if (path.startsWith('/item/')) {
    const id = decodeURIComponent(path.slice('/item/'.length));
    await renderItemDetailView(main, id);
  } else if (path === '/claims') {
    await renderClaimsView(main);
  } else if (path === '/recoveries') {
    await renderRecoveriesView(main);
  } else if (path === '/admin') {
    await renderAdminView(main);
  } else if (path === '/profile') {
    renderProfileView(main);
  } else {
    main.innerHTML = `
      <div class="container">
        <div class="empty-state stack-sm">
          <h1>Page Not Found</h1>
          <p>The page you requested does not exist.</p>
          <div><a href="#/" class="btn btn-primary">Return Home</a></div>
        </div>
      </div>
    `;
  }

  main.focus();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

async function init() {
  try {
    await bootstrapAppState();
    subscribe(() => {
      const { path } = parseRoute();
      renderNavbar(path);
      renderChatbot();
    });
    window.addEventListener('hashchange', renderCurrentRoute);
    await renderCurrentRoute();
  } catch (err) {
    const main = document.getElementById('app-main');
    if (main) {
      main.innerHTML = `
        <div class="container">
          <div class="alert alert-danger">
            <strong>Unable to connect to CampusFound server:</strong> ${escapeHtml(err.message)}
          </div>
        </div>
      `;
    }
  }
}

init();
