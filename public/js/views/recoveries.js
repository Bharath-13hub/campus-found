import { api } from '../api.js';
import { state } from '../state.js';
import { renderRecoveryStepper, renderRecoveryTimeline } from '../components/recoveryTracker.js';
import { escapeHtml, formatStatusLabel, statusBadgeClass } from '../utils.js';

export async function renderRecoveriesView(container) {
  if (!state.user) {
    window.location.hash = '#/login';
    return;
  }

  container.innerHTML = `<div class="container"><div class="loading-state"><div class="spinner"></div><p>Loading recovery timelines...</p></div></div>`;

  try {
    const data = await api.listRecoveries();
    const recoveries = data.recoveries || [];

    container.innerHTML = `
      <div class="container stack-lg">
        <div>
          <h1>Recovery Tracking</h1>
          <p class="form-hint" style="margin:0;">
            Track every item's progress from initial report through private verification and confirmed campus return.
          </p>
        </div>

        ${
          recoveries.length === 0
            ? `<div class="empty-state">No active recovery timelines yet.</div>`
            : `<div class="stack-lg">
                ${recoveries
                  .map(
                    (rec) => `
                    <article class="card stack-md">
                      <div class="row-between">
                        <div>
                          <h2 style="margin:0; font-size:1.2rem;">
                            <a href="#/item/${encodeURIComponent(rec.reportId)}">${escapeHtml(rec.report?.title || rec.reportId)}</a>
                          </h2>
                          <span class="form-hint">
                            ${rec.handoffLocation ? `Handoff Spot: ${escapeHtml(rec.handoffLocation)}` : 'Handoff location pending verification'}
                          </span>
                        </div>
                        <span class="badge ${statusBadgeClass(rec.currentState)}">${escapeHtml(formatStatusLabel(rec.currentState))}</span>
                      </div>

                      ${renderRecoveryStepper(rec.currentState)}
                      ${renderRecoveryTimeline(rec)}
                    </article>
                  `
                  )
                  .join('')}
              </div>`
        }
      </div>
    `;
  } catch (err) {
    container.innerHTML = `<div class="container"><div class="alert alert-danger">${escapeHtml(err.message)}</div></div>`;
  }
}
