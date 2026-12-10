import { api } from '../api.js';
import { state, refreshNotifications } from '../state.js';
import { renderReportCard } from '../components/reportCard.js';
import { escapeHtml, formatDateTime, formatStatusLabel, statusBadgeClass } from '../utils.js';

export async function renderDashboardView(container) {
  if (!state.user) {
    window.location.hash = '#/login';
    return;
  }

  container.innerHTML = `
    <div class="container">
      <div class="loading-state"><div class="spinner"></div><p>Loading your dashboard...</p></div>
    </div>
  `;

  try {
    const [myReportsRes, matchesRes, claimsRes, notifsRes] = await Promise.all([
      api.listReports({ mine: '1' }),
      api.listMatches(),
      api.listClaims(),
      api.listNotifications()
    ]);

    const myReports = myReportsRes.reports || [];
    const matches = matchesRes.matches || [];
    const claims = claimsRes.claims || [];
    const notifs = notifsRes.notifications || [];
    const unreadNotifs = notifs.filter((n) => !n.read);

    container.innerHTML = `
      <div class="container stack-lg">
        <div class="row-between">
          <div>
            <h1>Welcome, ${escapeHtml(state.user.displayName)}</h1>
            <p class="form-hint" style="margin:0;">Manage your lost &amp; found reports, review AI match suggestions, and track claims.</p>
          </div>
          <div class="row-wrap">
            <a href="#/report-lost" class="btn btn-primary">+ Report Lost Item</a>
            <a href="#/report-found" class="btn btn-accent">+ Report Found Item</a>
          </div>
        </div>

        <div class="grid-4">
          <div class="stat-tile">
            <div class="stat-value">${myReports.length}</div>
            <div class="stat-label">Your Active Reports</div>
          </div>
          <div class="stat-tile">
            <div class="stat-value">${matches.length}</div>
            <div class="stat-label">AI Match Suggestions</div>
          </div>
          <div class="stat-tile">
            <div class="stat-value">${claims.length}</div>
            <div class="stat-label">Private Claims Involved</div>
          </div>
          <div class="stat-tile">
            <div class="stat-value">${unreadNotifs.length}</div>
            <div class="stat-label">Unread Alerts</div>
          </div>
        </div>

        ${
          unreadNotifs.length
            ? `
            <section class="card stack-sm" aria-labelledby="alerts-heading">
              <div class="row-between">
                <h2 id="alerts-heading" style="margin:0; font-size:1.15rem;">Recent Unread Alerts</h2>
                <button type="button" class="btn btn-secondary btn-sm" id="dash-mark-read-btn">Mark all read</button>
              </div>
              ${unreadNotifs
                .slice(0, 4)
                .map(
                  (n) => `
                  <div class="alert alert-info row-between">
                    <div>
                      <strong>${escapeHtml(n.title)}</strong>
                      <div style="font-size:0.86rem;">${escapeHtml(n.message)}</div>
                    </div>
                    ${
                      n.relatedReportId
                        ? `<a href="#/item/${encodeURIComponent(n.relatedReportId)}" class="btn btn-primary btn-sm">Inspect</a>`
                        : ''
                    }
                  </div>
                `
                )
                .join('')}
            </section>
          `
            : ''
        }

        <section class="stack-md" aria-labelledby="matches-heading">
          <div class="row-between">
            <div>
              <h2 id="matches-heading" style="margin:0;">Suggested AI Matches</h2>
              <p class="form-hint" style="margin:2px 0 0;">Suggestions based on category, description, campus location, and date window. Human review required.</p>
            </div>
          </div>
          ${
            matches.length === 0
              ? `<div class="empty-state">No AI match suggestions yet. Submit a report or check Search &amp; Browse.</div>`
              : `<div class="grid-2">
                  ${matches
                    .slice(0, 4)
                    .map(
                      (m) => `
                      <article class="match-card stack-sm">
                        <div class="row-between">
                          <span class="badge badge-info">AI Suggestion • ${escapeHtml(m.confidenceLabel)} Confidence</span>
                          <span class="score-pill">${m.score}%</span>
                        </div>
                        <div style="font-size:0.92rem;">
                          <div><strong>Lost:</strong> <a href="#/item/${encodeURIComponent(m.lostReport.id)}">${escapeHtml(m.lostReport.title)}</a></div>
                          <div><strong>Found:</strong> <a href="#/item/${encodeURIComponent(m.foundReport.id)}">${escapeHtml(m.foundReport.title)}</a></div>
                        </div>
                        <p class="form-hint" style="margin:0;">${escapeHtml(m.explanation)}</p>
                        <div class="row-wrap">
                          <a href="#/item/${encodeURIComponent(m.foundReport.id)}" class="btn btn-primary btn-sm">Review &amp; Claim Found Item</a>
                        </div>
                      </article>
                    `
                    )
                    .join('')}
                </div>`
          }
        </section>

        <section class="stack-md" aria-labelledby="my-reports-heading">
          <div class="row-between">
            <h2 id="my-reports-heading" style="margin:0;">Your Recent Reports</h2>
            <a href="#/claims" class="btn btn-secondary btn-sm">Manage Claims (${claims.length}) →</a>
          </div>
          ${
            myReports.length === 0
              ? `<div class="empty-state">You haven't submitted any reports yet.</div>`
              : `<div class="grid-3">${myReports.map(renderReportCard).join('')}</div>`
          }
        </section>

        ${
          claims.length
            ? `
            <section class="stack-md" aria-labelledby="claims-summary-heading">
              <div class="row-between">
                <h2 id="claims-summary-heading" style="margin:0;">Claim &amp; Recovery Progress</h2>
                <a href="#/recoveries" class="btn btn-secondary btn-sm">Full Recovery Tracker →</a>
              </div>
              <div class="table-wrap">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Status</th>
                      <th>Updated</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${claims
                      .slice(0, 5)
                      .map(
                        (c) => `
                        <tr>
                          <td>${escapeHtml(c.report?.title || c.reportId)}</td>
                          <td><span class="badge ${statusBadgeClass(c.status)}">${escapeHtml(formatStatusLabel(c.status))}</span></td>
                          <td>${formatDateTime(c.updatedAt)}</td>
                          <td><a href="#/claims" class="btn btn-secondary btn-sm">Open</a></td>
                        </tr>
                      `
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>
            </section>
          `
            : ''
        }
      </div>
    `;

    document.getElementById('dash-mark-read-btn')?.addEventListener('click', async () => {
      await api.markAllNotificationsRead();
      await refreshNotifications();
      renderDashboardView(container);
    });
  } catch (err) {
    container.innerHTML = `<div class="container"><div class="alert alert-danger">${escapeHtml(err.message)}</div></div>`;
  }
}
