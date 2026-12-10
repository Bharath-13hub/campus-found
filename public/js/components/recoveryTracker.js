import { RECOVERY_STEPS, escapeHtml, formatDateTime, formatStatusLabel } from '../utils.js';

export function renderRecoveryStepper(currentState = 'reported') {
  const currentIdx = RECOVERY_STEPS.findIndex((s) => s.key === currentState);

  return `
    <div class="recovery-stepper" role="list" aria-label="Recovery progress">
      ${RECOVERY_STEPS.map((step, idx) => {
        let cls = 'step-node';
        if (currentIdx >= 0) {
          if (idx < currentIdx || currentState === 'recovered') cls += ' done';
          else if (idx === currentIdx) cls += ' current';
        }
        return `
          <div class="${cls}" role="listitem">
            <div>${idx + 1}. ${escapeHtml(step.label)}</div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

export function renderRecoveryTimeline(recovery) {
  const history = recovery?.history || [];
  if (history.length === 0) {
    return '<p class="form-hint">No status transitions recorded yet.</p>';
  }

  return `
    <div class="stack-sm">
      ${[...history]
        .reverse()
        .map(
          (entry) => `
          <div class="card" style="padding:12px;">
            <div class="row-between">
              <strong>${escapeHtml(formatStatusLabel(entry.state))}</strong>
              <span class="form-hint">${formatDateTime(entry.timestamp)}</span>
            </div>
            <p style="margin:4px 0 0; font-size:0.88rem;">${escapeHtml(entry.note)}</p>
            <span class="form-hint">Recorded by ${escapeHtml(entry.actor || 'System')}</span>
          </div>
        `
        )
        .join('')}
    </div>
  `;
}
