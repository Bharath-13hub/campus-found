import { api } from '../api.js';
import { state } from '../state.js';
import { openModal, closeModal, showToast } from '../components/toast.js';
import { escapeHtml, formatDateTime, formatStatusLabel, statusBadgeClass } from '../utils.js';

export async function renderClaimsView(container) {
  if (!state.user) {
    window.location.hash = '#/login';
    return;
  }

  container.innerHTML = `<div class="container"><div class="loading-state"><div class="spinner"></div><p>Loading private claims...</p></div></div>`;

  try {
    const data = await api.listClaims();
    const all = data.claims || [];
    const submittedByMe = all.filter((c) => c.claimantId === state.user.uid);
    const awaitingMyVerification = all.filter((c) => c.reportOwnerId === state.user.uid);

    container.innerHTML = `
      <div class="container stack-lg">
        <div>
          <h1>Private Claims &amp; Ownership Verification</h1>
          <p class="form-hint" style="margin:0;">
            🔒 Claim answers and contact details remain private and are revealed only to authorized reviewers during verification.
          </p>
        </div>

        <section class="stack-md" aria-labelledby="submitted-claims-heading">
          <h2 id="submitted-claims-heading" style="margin:0;">Claims You Submitted (${submittedByMe.length})</h2>
          ${
            submittedByMe.length === 0
              ? `<div class="empty-state">You have not submitted any private claims yet.</div>`
              : `<div class="stack-md">
                  ${submittedByMe
                    .map(
                      (c) => `
                      <article class="card stack-sm">
                        <div class="row-between">
                          <div>
                            <strong><a href="#/item/${encodeURIComponent(c.reportId)}">${escapeHtml(c.report?.title || c.reportId)}</a></strong>
                            <div class="form-hint">Submitted ${formatDateTime(c.createdAt)}</div>
                          </div>
                          <span class="badge ${statusBadgeClass(c.status)}">${escapeHtml(formatStatusLabel(c.status))}</span>
                        </div>
                        <div style="font-size:0.9rem; background:var(--bg-subtle); padding:10px; border-radius:8px;">
                          <strong>Your Ownership Evidence:</strong> ${escapeHtml(c.ownershipProof)}
                        </div>
                        ${
                          c.reviewerNote
                            ? `<div class="alert alert-info"><strong>Reviewer Note:</strong> ${escapeHtml(c.reviewerNote)}</div>`
                            : ''
                        }
                      </article>
                    `
                    )
                    .join('')}
                </div>`
          }
        </section>

        <section class="stack-md" aria-labelledby="incoming-claims-heading">
          <h2 id="incoming-claims-heading" style="margin:0;">Claims on Items You Reported (${awaitingMyVerification.length})</h2>
          ${
            awaitingMyVerification.length === 0
              ? `<div class="empty-state">No claims on your reported items right now.</div>`
              : `<div class="stack-md">
                  ${awaitingMyVerification
                    .map(
                      (c) => `
                      <article class="card stack-sm">
                        <div class="row-between">
                          <div>
                            <strong><a href="#/item/${encodeURIComponent(c.reportId)}">${escapeHtml(c.report?.title || c.reportId)}</a></strong>
                            <div class="form-hint">Claimant: ${escapeHtml(c.claimantName)} • Contact: ${escapeHtml(c.preferredContact)}</div>
                          </div>
                          <span class="badge ${statusBadgeClass(c.status)}">${escapeHtml(formatStatusLabel(c.status))}</span>
                        </div>

                        <div class="grid-2">
                          <div style="background:var(--bg-subtle); padding:12px; border-radius:8px; font-size:0.88rem;">
                            <strong>Claimant's Verification Answer:</strong>
                            <p style="margin:4px 0 0;">${escapeHtml(c.ownershipProof)}</p>
                            ${c.distinctiveDetail ? `<p class="form-hint" style="margin:4px 0 0;">Extra detail: ${escapeHtml(c.distinctiveDetail)}</p>` : ''}
                          </div>
                          <div style="background:var(--lost-bg); padding:12px; border-radius:8px; font-size:0.88rem;">
                            <strong>Your Private Expected Identifier:</strong>
                            <p style="margin:4px 0 0;">${escapeHtml(c.report?.privateDetails?.privateIdentifier || 'No private identifier stored')}</p>
                          </div>
                        </div>

                        <div class="row-wrap">
                          <button type="button" class="btn btn-primary btn-sm verify-claim-btn" data-id="${escapeHtml(c.id)}">
                            Review &amp; Record Verification Outcome
                          </button>
                        </div>
                      </article>
                    `
                    )
                    .join('')}
                </div>`
          }
        </section>
      </div>
    `;

    container.querySelectorAll('.verify-claim-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const claim = all.find((x) => x.id === btn.dataset.id);
        if (claim) openVerificationModal(claim, () => renderClaimsView(container));
      });
    });
  } catch (err) {
    container.innerHTML = `<div class="container"><div class="alert alert-danger">${escapeHtml(err.message)}</div></div>`;
  }
}

export function openVerificationModal(claim, onUpdated) {
  openModal({
    title: 'Record Ownership Verification Outcome',
    bodyHtml: `
      <form id="verify-claim-form" class="stack-md">
        <p class="form-hint" style="margin:0;">
          Human confirmation is required before approving a claim or marking an item recovered.
        </p>

        <div class="form-group">
          <label class="form-label" for="verif-decision">Verification Decision</label>
          <select id="verif-decision" class="form-control" required>
            <option value="verification_pending" ${claim.status === 'verification_pending' ? 'selected' : ''}>Verification Pending (Needs More Check)</option>
            <option value="ready_for_return" ${claim.status === 'ready_for_return' ? 'selected' : ''}>Approve Ownership — Ready for Return</option>
            <option value="recovered" ${claim.status === 'recovered' ? 'selected' : ''}>Confirm Handoff Completed — Mark Recovered</option>
            <option value="rejected">Reject Claim (Evidence Does Not Match)</option>
          </select>
        </div>

        <div class="form-group">
          <label class="form-label" for="verif-handoff">Safe Campus Handoff Location</label>
          <input id="verif-handoff" class="form-control" type="text" value="${escapeHtml(claim.report?.privateDetails?.handoffPreference || claim.report?.locationText || '')}" placeholder="e.g., Campus Safety Office Room 104" />
        </div>

        <div class="form-group">
          <label class="form-label" for="verif-note">Reviewer Note (Shared with Claimant)</label>
          <textarea id="verif-note" class="form-control" placeholder="e.g., Sticker and serial details matched. Bring student ID for pickup.">${escapeHtml(claim.reviewerNote || '')}</textarea>
        </div>

        <div class="row-between">
          <button type="button" class="btn btn-secondary" id="verif-cancel">Cancel</button>
          <button type="submit" class="btn btn-primary" id="verif-save">Save Verification Status</button>
        </div>
      </form>
    `,
    onMount: (backdrop) => {
      backdrop.querySelector('#verif-cancel')?.addEventListener('click', closeModal);
      backdrop.querySelector('#verify-claim-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = backdrop.querySelector('#verif-save');
        btn.disabled = true;
        try {
          await api.verifyClaim(claim.id, {
            decision: backdrop.querySelector('#verif-decision').value,
            handoffLocation: backdrop.querySelector('#verif-handoff').value.trim(),
            reviewerNote: backdrop.querySelector('#verif-note').value.trim()
          });
          closeModal();
          showToast('Verification outcome recorded and claimant notified.', 'success');
          if (onUpdated) onUpdated();
        } catch (err) {
          showToast(err.message, 'error');
        } finally {
          btn.disabled = false;
        }
      });
    }
  });
}
