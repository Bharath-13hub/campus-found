import { api } from '../api.js';
import { state } from '../state.js';
import { openVerificationModal } from './claims.js';
import { showToast } from '../components/toast.js';
import { escapeHtml, formatDate, formatDateTime, formatStatusLabel, statusBadgeClass } from '../utils.js';

let activeTab = 'analytics';

export async function renderAdminView(container) {
  if (!state.user || state.user.role !== 'admin') {
    container.innerHTML = `
      <div class="container" style="max-width:600px;">
        <div class="alert alert-danger stack-sm">
          <strong>Administrator Access Required</strong>
          <p style="margin:0;">This console is restricted to authorized campus administrators.</p>
          <div><a href="#/login" class="btn btn-primary btn-sm">Sign In with Admin Account</a></div>
        </div>
      </div>
    `;
    return;
  }

  container.innerHTML = `<div class="container"><div class="loading-state"><div class="spinner"></div><p>Loading administrator console...</p></div></div>`;

  try {
    const [analyticsRes, reportsRes, claimsRes, auditRes] = await Promise.all([
      api.adminAnalytics(),
      api.adminReports(),
      api.adminClaims(),
      api.adminAudit()
    ]);

    const a = analyticsRes.analytics;
    const reports = reportsRes.reports || [];
    const claims = claimsRes.claims || [];
    const audit = auditRes.events || [];
    const locations = state.config?.campusLocations || [];

    container.innerHTML = `
      <div class="container stack-lg">
        <div class="row-between">
          <div>
            <h1>Administrator Console</h1>
            <p class="form-hint" style="margin:0;">Manage campus reports, verify private claims, configure campus zones, and monitor aggregate recovery analytics.</p>
          </div>
          <span class="badge badge-info">Admin Role Verified</span>
        </div>

        <div class="tabs" role="tablist" aria-label="Admin sections">
          <button type="button" class="tab-btn ${activeTab === 'analytics' ? 'active' : ''}" data-tab="analytics" role="tab">📊 Analytics</button>
          <button type="button" class="tab-btn ${activeTab === 'reports' ? 'active' : ''}" data-tab="reports" role="tab">📋 Reports (${reports.length})</button>
          <button type="button" class="tab-btn ${activeTab === 'claims' ? 'active' : ''}" data-tab="claims" role="tab">🔒 Claims (${claims.length})</button>
          <button type="button" class="tab-btn ${activeTab === 'config' ? 'active' : ''}" data-tab="config" role="tab">🏫 Locations &amp; Audit</button>
        </div>

        <div id="admin-tab-content"></div>
      </div>
    `;

    const tabRoot = document.getElementById('admin-tab-content');

    function renderTabContent() {
      if (activeTab === 'analytics') {
        const maxCat = Math.max(1, ...Object.values(a.categoryBreakdown || {}));
        const maxStatus = Math.max(1, ...Object.values(a.statusBreakdown || {}));

        tabRoot.innerHTML = `
          <div class="stack-lg">
            <div class="alert alert-info">
              Privacy-preserving analytics: all metrics below are strictly aggregated counts with zero student personally identifiable information.
            </div>

            <div class="grid-4">
              <div class="stat-tile">
                <div class="stat-value">${a.totalReports}</div>
                <div class="stat-label">Active Reports (${a.lostCount} Lost / ${a.foundCount} Found)</div>
              </div>
              <div class="stat-tile">
                <div class="stat-value">${a.possibleMatchesCount}</div>
                <div class="stat-label">AI Match Suggestions</div>
              </div>
              <div class="stat-tile">
                <div class="stat-value">${a.approvedClaimsCount} <span style="font-size:1rem; color:var(--text-muted);">(${a.pendingClaimsCount} pending)</span></div>
                <div class="stat-label">Approved Claims</div>
              </div>
              <div class="stat-tile">
                <div class="stat-value">${a.recoveryRatePercent}%</div>
                <div class="stat-label">Recovery Rate (${a.recoveredCount} Recovered)</div>
              </div>
            </div>

            <div class="grid-2">
              <section class="card stack-sm">
                <h2 style="font-size:1.1rem;">Reports by Category</h2>
                ${Object.entries(a.categoryBreakdown || {})
                  .map(([cat, count]) => {
                    const pct = Math.round((count / maxCat) * 100);
                    return `
                    <div>
                      <div class="row-between" style="font-size:0.88rem; margin-bottom:4px;">
                        <span>${escapeHtml(cat)}</span><strong>${count}</strong>
                      </div>
                      <div class="factor-bar-wrap"><div class="factor-bar-fill" style="width:${pct}%;"></div></div>
                    </div>
                  `;
                  })
                  .join('') || '<p class="form-hint">No category data yet.</p>'}
              </section>

              <section class="card stack-sm">
                <h2 style="font-size:1.1rem;">Reports by Recovery State</h2>
                ${Object.entries(a.statusBreakdown || {})
                  .map(([st, count]) => {
                    const pct = Math.round((count / maxStatus) * 100);
                    return `
                    <div>
                      <div class="row-between" style="font-size:0.88rem; margin-bottom:4px;">
                        <span>${escapeHtml(formatStatusLabel(st))}</span><strong>${count}</strong>
                      </div>
                      <div class="factor-bar-wrap"><div class="factor-bar-fill" style="width:${pct}%; background:var(--brand-accent);"></div></div>
                    </div>
                  `;
                  })
                  .join('') || '<p class="form-hint">No status data yet.</p>'}
                ${
                  a.avgRecoveryHours !== null
                    ? `<p class="form-hint" style="margin-top:8px;">Average time to recovery: <strong>${a.avgRecoveryHours} hour(s)</strong></p>`
                    : ''
                }
              </section>
            </div>
          </div>
        `;
      } else if (activeTab === 'reports') {
        const statuses = state.config?.recoveryStates || [];
        tabRoot.innerHTML = `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Type</th>
                  <th>Location &amp; Date</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${reports
                  .map(
                    (r) => `
                    <tr>
                      <td>
                        <strong><a href="#/item/${encodeURIComponent(r.id)}">${escapeHtml(r.title)}</a></strong>
                        <div class="form-hint">${escapeHtml(r.category)} • By ${escapeHtml(r.ownerName)}</div>
                      </td>
                      <td><span class="badge ${r.type === 'lost' ? 'badge-lost' : 'badge-found'}">${escapeHtml(r.type)}</span></td>
                      <td>
                        <div>${escapeHtml(r.locationText)}</div>
                        <div class="form-hint">${formatDate(r.incidentDate)}</div>
                      </td>
                      <td>
                        <select class="form-control admin-status-select" data-id="${escapeHtml(r.id)}" aria-label="Status for ${escapeHtml(r.title)}">
                          ${statuses
                            .map(
                              (s) =>
                                `<option value="${escapeHtml(s)}" ${r.status === s ? 'selected' : ''}>${escapeHtml(formatStatusLabel(s))}</option>`
                            )
                            .join('')}
                        </select>
                      </td>
                      <td>
                        <div class="row-wrap">
                          <a href="#/edit-report/${encodeURIComponent(r.id)}" class="btn btn-secondary btn-sm">Edit</a>
                          <button type="button" class="btn btn-danger btn-sm admin-del-report" data-id="${escapeHtml(r.id)}">Remove</button>
                        </div>
                      </td>
                    </tr>
                  `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        `;

        tabRoot.querySelectorAll('.admin-status-select').forEach((sel) => {
          sel.addEventListener('change', async () => {
            try {
              await api.adminUpdateReport(sel.dataset.id, { status: sel.value });
              showToast(`Report status updated to ${formatStatusLabel(sel.value)}.`, 'success');
              renderAdminView(container);
            } catch (err) {
              showToast(err.message, 'error');
            }
          });
        });

        tabRoot.querySelectorAll('.admin-del-report').forEach((btn) => {
          btn.addEventListener('click', async () => {
            if (!window.confirm('Permanently remove this report?')) return;
            try {
              await api.adminDeleteReport(btn.dataset.id);
              showToast('Report removed.', 'info');
              renderAdminView(container);
            } catch (err) {
              showToast(err.message, 'error');
            }
          });
        });
      } else if (activeTab === 'claims') {
        tabRoot.innerHTML = claims.length === 0
          ? `<div class="empty-state">No claims submitted yet.</div>`
          : `<div class="stack-md">
              ${claims
                .map(
                  (c) => `
                  <article class="card stack-sm">
                    <div class="row-between">
                      <div>
                        <strong>${escapeHtml(c.report?.title || c.reportId)}</strong>
                        <div class="form-hint">Claimant: ${escapeHtml(c.claimantName)} (${escapeHtml(c.preferredContact)}) • ${formatDateTime(c.createdAt)}</div>
                      </div>
                      <span class="badge ${statusBadgeClass(c.status)}">${escapeHtml(formatStatusLabel(c.status))}</span>
                    </div>
                    <div class="grid-2">
                      <div style="background:var(--bg-subtle); padding:10px; border-radius:8px; font-size:0.88rem;">
                        <strong>Claimant Evidence:</strong>
                        <p style="margin:4px 0 0;">${escapeHtml(c.ownershipProof)}</p>
                      </div>
                      <div style="background:var(--lost-bg); padding:10px; border-radius:8px; font-size:0.88rem;">
                        <strong>Stored Private Identifier:</strong>
                        <p style="margin:4px 0 0;">${escapeHtml(c.report?.privateDetails?.privateIdentifier || 'None recorded')}</p>
                      </div>
                    </div>
                    <div>
                      <button type="button" class="btn btn-primary btn-sm admin-verify-btn" data-id="${escapeHtml(c.id)}">
                        Verify / Update Claim Status
                      </button>
                    </div>
                  </article>
                `
                )
                .join('')}
            </div>`;

        tabRoot.querySelectorAll('.admin-verify-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            const claim = claims.find((c) => c.id === btn.dataset.id);
            if (claim) openVerificationModal(claim, () => renderAdminView(container));
          });
        });
      } else if (activeTab === 'config') {
        tabRoot.innerHTML = `
          <div class="grid-2" style="align-items:start;">
            <section class="card stack-md">
              <h2 style="font-size:1.1rem;">Configurable Campus Locations (${locations.length})</h2>
              <form id="add-location-form" class="stack-sm">
                <div class="form-group">
                  <label class="form-label" for="loc-name">Building / Area Name</label>
                  <input id="loc-name" class="form-control" type="text" required placeholder="e.g., Health &amp; Wellness Annex" />
                </div>
                <div class="form-group">
                  <label class="form-label" for="loc-zone">Campus Zone</label>
                  <input id="loc-zone" class="form-control" type="text" placeholder="e.g., South Campus" />
                </div>
                <div class="form-group">
                  <label class="form-label" for="loc-aliases">Aliases (comma-separated)</label>
                  <input id="loc-aliases" class="form-control" type="text" placeholder="health center, clinic, wellness annex" />
                </div>
                <button type="submit" class="btn btn-primary btn-sm">Add Campus Location</button>
              </form>

              <div class="stack-sm">
                ${locations
                  .map(
                    (l) => `
                    <div style="padding:8px 10px; background:var(--bg-subtle); border-radius:8px; font-size:0.85rem;">
                      <strong>${escapeHtml(l.name)}</strong> <span class="form-hint">(${escapeHtml(l.zone)})</span>
                      <div class="form-hint">Aliases: ${escapeHtml((l.aliases || []).join(', ') || 'none')}</div>
                    </div>
                  `
                  )
                  .join('')}
              </div>
            </section>

            <section class="card stack-sm">
              <h2 style="font-size:1.1rem;">Moderation &amp; Verification Audit Log</h2>
              ${
                audit.length === 0
                  ? `<p class="form-hint">No audit events recorded yet.</p>`
                  : audit
                      .map(
                        (ev) => `
                        <div style="padding:10px; border-bottom:1px solid var(--border-subtle); font-size:0.86rem;">
                          <div class="row-between">
                            <strong>${escapeHtml(ev.action)}</strong>
                            <span class="form-hint">${formatDateTime(ev.timestamp)}</span>
                          </div>
                          <div>${escapeHtml(ev.summary)}</div>
                          <div class="form-hint">Actor: ${escapeHtml(ev.actorName)}</div>
                        </div>
                      `
                      )
                      .join('')
              }
            </section>
          </div>
        `;

        document.getElementById('add-location-form')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            const name = document.getElementById('loc-name').value.trim();
            const zone = document.getElementById('loc-zone').value.trim() || 'Campus';
            const aliases = document
              .getElementById('loc-aliases')
              .value.split(',')
              .map((x) => x.trim())
              .filter(Boolean);
            const res = await api.adminSaveLocation({ name, zone, aliases });
            state.config.campusLocations.push(res.location);
            showToast('Campus location added for smart matching.', 'success');
            renderAdminView(container);
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      }
    }

    container.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.tab;
        container.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        renderTabContent();
      });
    });

    renderTabContent();
  } catch (err) {
    container.innerHTML = `<div class="container"><div class="alert alert-danger">${escapeHtml(err.message)}</div></div>`;
  }
}
