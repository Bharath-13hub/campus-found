import { escapeHtml, formatDate, formatStatusLabel, statusBadgeClass } from '../utils.js';

export function renderReportCard(report) {
  const typeBadge =
    report.type === 'lost'
      ? '<span class="badge badge-lost">Lost Item</span>'
      : '<span class="badge badge-found">Found Item</span>';

  const statusBadge = `<span class="badge ${statusBadgeClass(report.status)}">${escapeHtml(
    formatStatusLabel(report.status)
  )}</span>`;

  const demoTag = report.isDemo ? '<span class="badge badge-neutral">Sample</span>' : '';

  return `
    <article class="card card-hover report-card">
      <div class="report-thumb">
        ${
          report.imageUrl
            ? `<img src="${escapeHtml(report.imageUrl)}" alt="${escapeHtml(report.title)}" loading="lazy" />`
            : `<span>📷 No photo uploaded (${escapeHtml(report.category)})</span>`
        }
      </div>

      <div class="row-between">
        <div class="row-wrap">${typeBadge} ${statusBadge}</div>
        ${demoTag}
      </div>

      <div>
        <h3 class="report-title">
          <a href="#/item/${encodeURIComponent(report.id)}">${escapeHtml(report.title)}</a>
        </h3>
        <p style="font-size:0.88rem; color:var(--text-secondary); margin-bottom:0;">
          ${escapeHtml(report.description.slice(0, 125))}${report.description.length > 125 ? '…' : ''}
        </p>
      </div>

      <div class="report-meta" style="margin-top:auto;">
        <span>📁 ${escapeHtml(report.category)}</span>
        <span>📍 ${escapeHtml(report.locationText)}${report.locationDetail ? ` — ${escapeHtml(report.locationDetail)}` : ''}</span>
        <span>📅 ${report.type === 'lost' ? 'Lost' : 'Found'} on ${formatDate(report.incidentDate)}</span>
      </div>

      <div class="row-between" style="padding-top:8px; border-top:1px solid var(--border-subtle);">
        <span class="form-hint">By ${escapeHtml(report.ownerName || 'Campus Student')}</span>
        <a href="#/item/${encodeURIComponent(report.id)}" class="btn btn-secondary btn-sm">View Details</a>
      </div>
    </article>
  `;
}
