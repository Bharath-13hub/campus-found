import { api } from '../api.js';
import { state, refreshNotifications } from '../state.js';
import { renderRecoveryStepper, renderRecoveryTimeline } from '../components/recoveryTracker.js';
import { openModal, closeModal, showToast } from '../components/toast.js';
import { escapeHtml, formatDate, formatStatusLabel, statusBadgeClass } from '../utils.js';

export async function renderItemDetailView(container, reportId) {
  container.innerHTML = `
    <div class="container">
      <div class="loading-state"><div class="spinner"></div><p>Loading report details...</p></div>
    </div>
  `;

  try {
    const data = await api.getReport(reportId);
    const report = data.report;
    const matches = data.matches || [];
    const recovery = data.recovery;

    const isOwner = state.user && state.user.uid === report.ownerId;
    const isAdmin = state.user?.role === 'admin';
    const canClaim =
      state.user &&
      !isOwner &&
      !['recovered', 'archived'].includes(report.status);

    container.innerHTML = `
      <div class="container stack-lg">
        <div class="row-between">
          <a href="#/browse" class="btn btn-secondary btn-sm">← Back to Browse</a>
          <div class="row-wrap">
            ${
              isOwner || isAdmin
                ? `
                  <button type="button" class="btn btn-secondary btn-sm" id="recompute-match-btn">🔄 Refresh AI Matches</button>
                  <a href="#/edit-report/${encodeURIComponent(report.id)}" class="btn btn-secondary btn-sm">Edit Report</a>
                  <button type="button" class="btn btn-danger btn-sm" id="delete-report-btn">Delete Report</button>
                `
                : ''
            }
          </div>
        </div>

        <article class="card grid-2" style="align-items:start;">
          <div class="report-thumb" style="height:300px;">
            ${
              report.imageUrl
                ? `<img src="${escapeHtml(report.imageUrl)}" alt="${escapeHtml(report.title)}" />`
                : `<span>📷 No photo uploaded (${escapeHtml(report.category)})</span>`
            }
          </div>

          <div class="stack-md">
            <div class="row-wrap">
              <span class="badge ${report.type === 'lost' ? 'badge-lost' : 'badge-found'}">
                ${report.type === 'lost' ? 'Lost Item' : 'Found Item'}
              </span>
              <span class="badge ${statusBadgeClass(report.status)}">${escapeHtml(formatStatusLabel(report.status))}</span>
              ${report.isDemo ? '<span class="badge badge-neutral">Sample Data</span>' : ''}
            </div>

            <h1 style="margin:0;">${escapeHtml(report.title)}</h1>
            <p style="color:var(--text-secondary); margin:0;">${escapeHtml(report.description)}</p>

            <div class="stack-sm" style="font-size:0.92rem; background:var(--bg-subtle); padding:14px; border-radius:10px;">
              <div><strong>Category:</strong> ${escapeHtml(report.category)}</div>
              <div><strong>Location:</strong> ${escapeHtml(report.locationText)}${report.locationDetail ? ` — ${escapeHtml(report.locationDetail)}` : ''}</div>
              <div><strong>${report.type === 'lost' ? 'Date Lost' : 'Date Found'}:</strong> ${formatDate(report.incidentDate)}</div>
              ${report.color ? `<div><strong>Color:</strong> ${escapeHtml(report.color)}</div>` : ''}
              ${report.brand ? `<div><strong>Brand:</strong> ${escapeHtml(report.brand)}</div>` : ''}
              ${report.distinctiveFeatures ? `<div><strong>Visible Features:</strong> ${escapeHtml(report.distinctiveFeatures)}</div>` : ''}
              <div><strong>Reported by:</strong> ${escapeHtml(report.ownerName)}</div>
            </div>

            ${
              report.privateDetails
                ? `
                <div class="alert alert-warn">
                  <strong>🔒 Private Verification Details (Visible only to owner &amp; admins)</strong>
                  <div style="margin-top:6px; font-size:0.88rem;">
                    <div><strong>Question:</strong> ${escapeHtml(report.privateDetails.verificationPrompt || 'None set')}</div>
                    <div><strong>Expected Answer / Private ID:</strong> ${escapeHtml(report.privateDetails.privateIdentifier || 'None set')}</div>
                    <div><strong>Preferred Handoff:</strong> ${escapeHtml(report.privateDetails.handoffPreference || 'Not specified')}</div>
                  </div>
                </div>
              `
                : ''
            }

            <div class="row-wrap">
              ${
                canClaim
                  ? `<button type="button" class="btn btn-primary btn-lg" id="open-claim-modal-btn">
                      🔒 ${report.type === 'found' ? 'Submit Private Ownership Claim' : 'Submit Private Found/Return Info'}
                    </button>`
                  : !state.user
                  ? `<a href="#/login" class="btn btn-primary">Sign In to Submit a Private Claim</a>`
                  : ''
              }
            </div>
          </div>
        </article>

        <!-- Smart AI Match Suggestions -->
        <section class="card stack-md" aria-labelledby="item-matches-heading">
          <div>
            <h2 id="item-matches-heading" style="margin:0;">Smart AI Match Suggestions</h2>
            <p class="form-hint" style="margin:2px 0 0;">
              Transparent comparison across category, description, smart campus location proximity, and date window. Match suggestions are advisory only.
            </p>
          </div>

          ${
            matches.length === 0
              ? `<div class="empty-state">No high-confidence matches suggested for this report yet.</div>`
              : `<div class="stack-md">
                  ${matches
                    .map(
                      (m) => `
                      <div class="match-card stack-sm">
                        <div class="row-between">
                          <div class="row-wrap">
                            <span class="badge badge-info">${escapeHtml(m.confidenceLabel)} Confidence Suggestion</span>
                            <strong style="font-size:1.05rem;">
                              <a href="#/item/${encodeURIComponent(m.matchedReport.id)}">${escapeHtml(m.matchedReport.title)}</a>
                            </strong>
                          </div>
                          <span class="score-pill">${m.score}% Match</span>
                        </div>

                        <p style="margin:0; font-size:0.9rem;">${escapeHtml(m.explanation)}</p>
                        <p class="form-hint" style="margin:0;">ℹ️ ${escapeHtml(m.disclaimer || 'AI Match Suggestion — requires human verification before approving a claim.')}</p>

                        <div class="grid-2" style="gap:10px;">
                          ${(m.factors || [])
                            .map((f) => {
                              const pct = Math.round((f.points / f.max) * 100);
                              return `
                              <div style="background:#fff; padding:10px; border-radius:8px; border:1px solid var(--border-subtle);">
                                <div class="row-between" style="font-size:0.82rem; margin-bottom:4px;">
                                  <strong>${escapeHtml(f.name)}</strong>
                                  <span>${f.points}/${f.max}</span>
                                </div>
                                <div class="factor-bar-wrap">
                                  <div class="factor-bar-fill" style="width:${pct}%;"></div>
                                </div>
                                <div class="form-hint" style="margin-top:4px;">${escapeHtml(f.detail)}</div>
                              </div>
                            `;
                            })
                            .join('')}
                        </div>
                      </div>
                    `
                    )
                    .join('')}
                </div>`
          }
        </section>

        <!-- Recovery Lifecycle -->
        <section class="card stack-md" aria-labelledby="recovery-heading">
          <h2 id="recovery-heading" style="margin:0;">Recovery Progress Tracker</h2>
          ${renderRecoveryStepper(recovery?.currentState || report.status)}
          ${renderRecoveryTimeline(recovery)}
        </section>
      </div>
    `;

    document.getElementById('recompute-match-btn')?.addEventListener('click', async () => {
      try {
        const res = await api.recomputeMatches(report.id);
        await refreshNotifications();
        showToast(`Recomputed matches (${res.matches?.length || 0} suggestion(s)).`, 'success');
        renderItemDetailView(container, report.id);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    document.getElementById('delete-report-btn')?.addEventListener('click', async () => {
      if (!window.confirm('Are you sure you want to delete this report?')) return;
      try {
        await api.deleteReport(report.id);
        showToast('Report deleted.', 'info');
        window.location.hash = '#/browse';
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    document.getElementById('open-claim-modal-btn')?.addEventListener('click', () => {
      openClaimSubmissionModal(report, () => renderItemDetailView(container, report.id));
    });
  } catch (err) {
    container.innerHTML = `<div class="container"><div class="alert alert-danger">${escapeHtml(err.message)}</div></div>`;
  }
}

function openClaimSubmissionModal(report, onSubmitted) {
  const bodyHtml = `
    <form id="private-claim-form" class="stack-md">
      <div class="alert alert-info">
        <strong>🔒 Privacy Guarantee:</strong> Your contact information and verification answers are kept strictly private and are never shown on public listings.
      </div>

      ${
        report.verificationPrompt
          ? `
          <div class="card" style="padding:12px; background:var(--bg-subtle);">
            <strong>Verification Prompt from ${report.type === 'found' ? 'Finder' : 'Owner'}:</strong>
            <p style="margin:4px 0 0;">${escapeHtml(report.verificationPrompt)}</p>
          </div>
        `
          : ''
      }

      <div id="claim-modal-error" class="alert alert-danger hidden" role="alert"></div>

      <div class="form-group">
        <label class="form-label" for="claim-proof">Identifying Ownership Details *</label>
        <textarea
          id="claim-proof"
          class="form-control"
          required
          minlength="10"
          placeholder="Describe details NOT shown publicly (e.g., wallpaper, hidden sticker, exact contents, serial last 4 digits)..."
        ></textarea>
      </div>

      <div class="form-group">
        <label class="form-label" for="claim-distinctive">Additional Distinguishing Detail (Optional)</label>
        <input id="claim-distinctive" class="form-control" type="text" placeholder="e.g., Scratch near bottom clasp or case pocket item" />
      </div>

      <div class="form-group">
        <label class="form-label" for="claim-contact">Private Contact Method (for approved handoff) *</label>
        <input id="claim-contact" class="form-control" type="text" required value="${escapeHtml(state.user?.email || '')}" placeholder="campus-email@campus.edu" />
      </div>

      <div class="row-between">
        <button type="button" class="btn btn-secondary" id="claim-cancel-btn">Cancel</button>
        <button type="submit" class="btn btn-primary" id="claim-submit-btn">Submit Private Claim</button>
      </div>
    </form>
  `;

  openModal({
    title: `Submit Private Claim — ${report.title}`,
    bodyHtml,
    onMount: (backdrop) => {
      backdrop.querySelector('#claim-cancel-btn')?.addEventListener('click', closeModal);
      backdrop.querySelector('#private-claim-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const errEl = backdrop.querySelector('#claim-modal-error');
        const btn = backdrop.querySelector('#claim-submit-btn');
        errEl.classList.add('hidden');
        btn.disabled = true;

        try {
          await api.createClaim({
            reportId: report.id,
            ownershipProof: backdrop.querySelector('#claim-proof').value.trim(),
            distinctiveDetail: backdrop.querySelector('#claim-distinctive').value.trim(),
            preferredContact: backdrop.querySelector('#claim-contact').value.trim()
          });
          closeModal();
          await refreshNotifications();
          showToast('Private claim submitted! You will be notified as verification progresses.', 'success');
          if (onSubmitted) onSubmitted();
        } catch (err) {
          errEl.textContent = err.message;
          errEl.classList.remove('hidden');
        } finally {
          btn.disabled = false;
        }
      });
    }
  });
}
