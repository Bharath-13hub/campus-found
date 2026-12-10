import { api } from '../api.js';
import { state } from '../state.js';
import { renderReportCard } from '../components/reportCard.js';

export async function renderLandingView(container) {
  let recentReports = [];
  try {
    const data = await api.listReports();
    recentReports = (data.reports || []).slice(0, 3);
  } catch {
    recentReports = [];
  }

  container.innerHTML = `
    <div class="container stack-lg">
      <section class="hero">
        <span class="hero-eyebrow">🎓 Privacy-First Campus Lost &amp; Found</span>
        <h1>Reunite with lost campus belongings — safely and intelligently.</h1>
        <p>
          Report lost or found items in under a minute, get explainable AI match suggestions across campus buildings, and verify ownership privately before any contact details are shared.
        </p>

        <form class="hero-search" id="hero-search-form" role="search">
          <label for="hero-search-input" class="sr-only">Search lost and found items</label>
          <input
            id="hero-search-input"
            type="search"
            placeholder="Search MacBook, Hydro Flask, student ID, library..."
          />
          <button type="submit" class="btn btn-accent btn-lg">Search Items</button>
        </form>

        <div class="row-wrap" style="margin-top:18px;">
          <a href="#/report-lost" class="btn btn-secondary">Report Lost Item</a>
          <a href="#/report-found" class="btn btn-secondary">Report Found Item</a>
          ${
            !state.user
              ? `<a href="#/register" class="btn btn-ghost" style="color:#fff; border-color:rgba(255,255,255,0.35);">Student Sign Up →</a>`
              : `<a href="#/dashboard" class="btn btn-ghost" style="color:#fff; border-color:rgba(255,255,255,0.35);">Go to Dashboard →</a>`
          }
        </div>
      </section>

      <section aria-labelledby="how-heading">
        <h2 id="how-heading" style="margin-bottom:14px;">How CampusFound Protects Students &amp; Speeds Up Returns</h2>
        <div class="grid-3">
          <article class="card">
            <h3>🤖 Explainable AI Assistance</h3>
            <p style="color:var(--text-secondary);">
              Optional photo analysis suggests item type, color, and brand for you to review. Smart matching compares category, campus building proximity, and date windows with transparent confidence scores.
            </p>
          </article>
          <article class="card">
            <h3>🔒 Private Ownership Verification</h3>
            <p style="color:var(--text-secondary);">
              Claimants answer hidden verification questions (like lock-screen details or stickers) privately. Student contact info stays hidden until verification is approved.
            </p>
          </article>
          <article class="card">
            <h3>📦 Trackable Handoff Lifecycle</h3>
            <p style="color:var(--text-secondary);">
              Follow every item from <code>reported</code> and <code>possible_match</code> through <code>verification_pending</code>, <code>ready_for_return</code>, and human-confirmed <code>recovered</code>.
            </p>
          </article>
        </div>
      </section>

      <section aria-labelledby="recent-heading" class="stack-md">
        <div class="row-between">
          <div>
            <h2 id="recent-heading" style="margin:0;">Recent Campus Reports</h2>
            <p class="form-hint" style="margin:2px 0 0;">Public previews hide private verification notes and claimant details.</p>
          </div>
          <a href="#/browse" class="btn btn-secondary btn-sm">Browse All Reports →</a>
        </div>

        ${
          recentReports.length
            ? `<div class="grid-3">${recentReports.map(renderReportCard).join('')}</div>`
            : `<div class="empty-state">No reports yet. Be the first to report a lost or found item!</div>`
        }
      </section>
    </div>
  `;

  document.getElementById('hero-search-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = document.getElementById('hero-search-input')?.value?.trim() || '';
    window.location.hash = q ? `#/browse?q=${encodeURIComponent(q)}` : '#/browse';
  });
}
