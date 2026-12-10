import { api } from '../api.js';
import { state } from '../state.js';
import { renderReportCard } from '../components/reportCard.js';
import { escapeHtml } from '../utils.js';

export async function renderBrowseView(container, queryParams = {}) {
  const categories = state.config?.categories || [];
  const locations = state.config?.campusLocations || [];
  const statuses = state.config?.recoveryStates || [];

  const filters = {
    q: queryParams.q || '',
    type: queryParams.type || 'all',
    category: queryParams.category || 'all',
    location: queryParams.location || 'all',
    status: queryParams.status || 'all'
  };

  container.innerHTML = `
    <div class="container stack-lg">
      <div class="row-between">
        <div>
          <h1>Search &amp; Browse Items</h1>
          <p class="form-hint" style="margin:0;">Filter lost and found campus belongings by keyword, category, building, or recovery status.</p>
        </div>
        <div class="row-wrap">
          <a href="#/report-lost" class="btn btn-primary btn-sm">Report Lost</a>
          <a href="#/report-found" class="btn btn-accent btn-sm">Report Found</a>
        </div>
      </div>

      <form id="browse-filter-form" class="card stack-md" role="search">
        <div class="grid-4">
          <div class="form-group">
            <label class="form-label" for="filter-q">Keyword Search</label>
            <input id="filter-q" class="form-control" type="search" value="${escapeHtml(filters.q)}" placeholder="Laptop, AirPods, keys, blue..." />
          </div>
          <div class="form-group">
            <label class="form-label" for="filter-type">Report Type</label>
            <select id="filter-type" class="form-control">
              <option value="all">All Reports</option>
              <option value="lost" ${filters.type === 'lost' ? 'selected' : ''}>Lost Items</option>
              <option value="found" ${filters.type === 'found' ? 'selected' : ''}>Found Items</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="filter-category">Category</label>
            <select id="filter-category" class="form-control">
              <option value="all">All Categories</option>
              ${categories
                .map((c) => `<option value="${escapeHtml(c)}" ${filters.category === c ? 'selected' : ''}>${escapeHtml(c)}</option>`)
                .join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="filter-location">Campus Area</label>
            <select id="filter-location" class="form-control">
              <option value="all">All Campus Locations</option>
              ${locations
                .map((l) => `<option value="${escapeHtml(l.id)}" ${filters.location === l.id ? 'selected' : ''}>${escapeHtml(l.name)}</option>`)
                .join('')}
            </select>
          </div>
        </div>

        <div class="row-between">
          <div class="form-group" style="min-width:220px;">
            <label class="form-label" for="filter-status">Recovery Status</label>
            <select id="filter-status" class="form-control">
              <option value="all">All Active Statuses</option>
              ${statuses
                .filter((s) => s !== 'archived')
                .map((s) => `<option value="${escapeHtml(s)}" ${filters.status === s ? 'selected' : ''}>${escapeHtml(s.replace(/_/g, ' '))}</option>`)
                .join('')}
            </select>
          </div>

          <div class="row-wrap" style="align-self:flex-end;">
            <button type="button" class="btn btn-secondary" id="clear-filters-btn">Reset Filters</button>
            <button type="submit" class="btn btn-primary">Apply Search</button>
          </div>
        </div>
      </form>

      <div id="browse-results-region" aria-live="polite">
        <div class="loading-state"><div class="spinner"></div><p>Searching campus reports...</p></div>
      </div>
    </div>
  `;

  async function loadResults() {
    const region = document.getElementById('browse-results-region');
    if (!region) return;
    region.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>Loading matching items...</p></div>`;

    try {
      const data = await api.listReports(filters);
      const list = data.reports || [];

      if (list.length === 0) {
        region.innerHTML = `
          <div class="empty-state stack-sm">
            <strong>No reports matched your current filters.</strong>
            <p class="form-hint">Try broadening your keywords or checking nearby campus buildings.</p>
            <div><a href="#/report-lost" class="btn btn-primary btn-sm">Submit a Lost Report</a></div>
          </div>
        `;
        return;
      }

      region.innerHTML = `
        <p class="form-hint" style="margin-bottom:12px;">Showing <strong>${list.length}</strong> report(s)</p>
        <div class="grid-3">${list.map(renderReportCard).join('')}</div>
      `;
    } catch (err) {
      region.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
    }
  }

  document.getElementById('browse-filter-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    filters.q = document.getElementById('filter-q').value.trim();
    filters.type = document.getElementById('filter-type').value;
    filters.category = document.getElementById('filter-category').value;
    filters.location = document.getElementById('filter-location').value;
    filters.status = document.getElementById('filter-status').value;
    loadResults();
  });

  document.getElementById('clear-filters-btn')?.addEventListener('click', () => {
    filters.q = '';
    filters.type = 'all';
    filters.category = 'all';
    filters.location = 'all';
    filters.status = 'all';
    document.getElementById('filter-q').value = '';
    document.getElementById('filter-type').value = 'all';
    document.getElementById('filter-category').value = 'all';
    document.getElementById('filter-location').value = 'all';
    document.getElementById('filter-status').value = 'all';
    loadResults();
  });

  loadResults();
}
