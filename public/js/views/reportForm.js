import { api } from '../api.js';
import { state, refreshNotifications } from '../state.js';
import { uploadImageToFirebaseStorage } from '../firebaseClient.js';
import { showToast } from '../components/toast.js';
import { escapeHtml, todayIsoDate } from '../utils.js';

export async function renderReportFormView(container, reportType = 'lost', editId = null) {
  if (!state.user) {
    showToast('Please sign in to submit or edit a report.', 'warn');
    window.location.hash = '#/login';
    return;
  }

  let existing = null;
  if (editId) {
    try {
      const res = await api.getReport(editId);
      existing = res.report;
      reportType = existing.type;
    } catch (err) {
      container.innerHTML = `<div class="container"><div class="alert alert-danger">${escapeHtml(err.message)}</div></div>`;
      return;
    }
  }

  const categories = state.config?.categories || [];
  const locations = state.config?.campusLocations || [];
  const maxMb = state.config?.maxUploadSizeMb || 5;
  const isLost = reportType === 'lost';

  let selectedFile = null;
  let uploadedImageUrl = existing?.imageUrl || '';
  let aiSuggestionState = existing?.aiSuggestedAttributes || null;

  container.innerHTML = `
    <div class="container" style="max-width: 820px;">
      <div class="card stack-lg">
        <div>
          <span class="badge ${isLost ? 'badge-lost' : 'badge-found'}">${isLost ? 'Lost Item Report' : 'Found Item Report'}</span>
          <h1 style="margin-top:8px;">${editId ? 'Edit Item Report' : isLost ? 'Report a Lost Belonging' : 'Report a Found Belonging'}</h1>
          <p class="form-hint">
            ${
              isLost
                ? 'Share clear public details so finders and AI matching can recognize your item, while keeping a private detail hidden for ownership verification.'
                : 'Describe where you found the item and hold back one private identifying detail so the true owner can verify ownership.'
            }
          </p>
        </div>

        <div id="report-form-error" class="alert alert-danger hidden" role="alert"></div>

        <form id="report-form" class="stack-lg">
          <!-- Photo Upload + AI Image Analysis -->
          <section class="stack-sm">
            <h2 style="font-size:1.05rem;">1. Optional Photo &amp; AI Attribute Recognition</h2>
            <div class="dropzone" id="photo-dropzone" tabindex="0" role="button" aria-label="Upload item photo">
              <input id="photo-input" type="file" accept="image/jpeg,image/png,image/webp,image/gif" class="sr-only" />
              <p style="margin:0; font-weight:600;">📷 Click or drag an item photo here</p>
              <p class="form-hint" style="margin:4px 0 0;">JPEG, PNG, WebP, or GIF up to ${maxMb} MB</p>
            </div>

            <div id="photo-preview-wrap" class="${uploadedImageUrl ? '' : 'hidden'} stack-sm">
              <img id="photo-preview-img" src="${escapeHtml(uploadedImageUrl)}" alt="Item preview" style="max-height:220px; border-radius:10px; object-fit:contain; background:#f1f5f9;" />
              <div class="row-wrap">
                <button type="button" class="btn btn-accent btn-sm" id="ai-analyze-btn">
                  ✨ Analyze Photo with Gemini AI
                </button>
                <button type="button" class="btn btn-secondary btn-sm" id="remove-photo-btn">Remove Photo</button>
              </div>
            </div>

            <div id="ai-suggestion-box" class="ai-box hidden" aria-live="polite"></div>
          </section>

          <!-- Public Details -->
          <section class="stack-md">
            <h2 style="font-size:1.05rem;">2. Item Details (Public Campus Listing)</h2>

            <div class="form-group">
              <label class="form-label" for="rep-title">Item Title *</label>
              <input
                id="rep-title"
                class="form-control"
                type="text"
                required
                minlength="3"
                maxlength="120"
                value="${escapeHtml(existing?.title || '')}"
                placeholder="e.g., Space Gray MacBook Air 13-inch in Navy Sleeve"
              />
            </div>

            <div class="grid-3">
              <div class="form-group">
                <label class="form-label" for="rep-category">Category *</label>
                <select id="rep-category" class="form-control" required>
                  <option value="">Select category</option>
                  ${categories
                    .map(
                      (c) =>
                        `<option value="${escapeHtml(c)}" ${existing?.category === c ? 'selected' : ''}>${escapeHtml(c)}</option>`
                    )
                    .join('')}
                </select>
              </div>

              <div class="form-group">
                <label class="form-label" for="rep-color">Primary Color(s)</label>
                <input id="rep-color" class="form-control" type="text" value="${escapeHtml(existing?.color || '')}" placeholder="e.g., Navy Blue" />
              </div>

              <div class="form-group">
                <label class="form-label" for="rep-brand">Brand / Make</label>
                <input id="rep-brand" class="form-control" type="text" value="${escapeHtml(existing?.brand || '')}" placeholder="e.g., Apple, Hydro Flask" />
              </div>
            </div>

            <div class="form-group">
              <label class="form-label" for="rep-description">Public Description *</label>
              <textarea
                id="rep-description"
                class="form-control"
                required
                minlength="10"
                maxlength="1500"
                placeholder="Describe visible appearance, size, case, or non-sensitive marks..."
              >${escapeHtml(existing?.description || '')}</textarea>
              <span class="form-hint">Avoid posting serial numbers, ID numbers, or secret contents publicly — put those in Section 4 below.</span>
            </div>

            <div class="form-group">
              <label class="form-label" for="rep-features">Visible Distinctive Features</label>
              <input
                id="rep-features"
                class="form-control"
                type="text"
                value="${escapeHtml(existing?.distinctiveFeatures || '')}"
                placeholder="e.g., Small dent on corner, blue sticker on lid"
              />
            </div>
          </section>

          <!-- Campus Location & Date -->
          <section class="stack-md">
            <h2 style="font-size:1.05rem;">3. Campus Location &amp; Date</h2>
            <div class="grid-2">
              <div class="form-group">
                <label class="form-label" for="rep-location-select">Campus Building / Area *</label>
                <select id="rep-location-select" class="form-control">
                  <option value="">Choose a campus building (or type custom below)</option>
                  ${locations
                    .map(
                      (l) =>
                        `<option value="${escapeHtml(l.id)}" ${existing?.locationId === l.id ? 'selected' : ''}>${escapeHtml(l.name)} (${escapeHtml(l.zone)})</option>`
                    )
                    .join('')}
                </select>
              </div>

              <div class="form-group">
                <label class="form-label" for="rep-location-text">Location Name / Alias *</label>
                <input
                  id="rep-location-text"
                  class="form-control"
                  type="text"
                  required
                  value="${escapeHtml(existing?.locationText || '')}"
                  placeholder="e.g., Memorial Library"
                />
              </div>
            </div>

            <div class="grid-2">
              <div class="form-group">
                <label class="form-label" for="rep-location-detail">Specific Room / Spot</label>
                <input
                  id="rep-location-detail"
                  class="form-control"
                  type="text"
                  value="${escapeHtml(existing?.locationDetail || '')}"
                  placeholder="e.g., 2nd floor quiet tables near north stairs"
                />
              </div>

              <div class="form-group">
                <label class="form-label" for="rep-date">${isLost ? 'Date Last Seen *' : 'Date Found *'}</label>
                <input
                  id="rep-date"
                  class="form-control"
                  type="date"
                  required
                  max="${todayIsoDate()}"
                  value="${escapeHtml(existing?.incidentDate || todayIsoDate())}"
                />
              </div>
            </div>
          </section>

          <!-- Private Verification Details -->
          <section class="card stack-md" style="background:var(--bg-subtle);">
            <div>
              <h2 style="font-size:1.05rem;">4. Private Ownership Verification (Hidden from Public)</h2>
              <p class="form-hint" style="margin:0;">
                🔒 Privacy notice: Expected answers and private identifiers are hidden from public listings and shown only to you and authorized campus staff.
              </p>
            </div>

            <div class="form-group">
              <label class="form-label" for="rep-verif-prompt">
                ${isLost ? 'Verification Question You Can Answer' : 'Verification Question for Claimants'}
              </label>
              <input
                id="rep-verif-prompt"
                class="form-control"
                type="text"
                value="${escapeHtml(existing?.privateDetails?.verificationPrompt || '')}"
                placeholder="e.g., What sticker or lock-screen wallpaper is on the device?"
              />
            </div>

            <div class="form-group">
              <label class="form-label" for="rep-private-id">Private Identifier / Expected Answer (Never Public)</label>
              <input
                id="rep-private-id"
                class="form-control"
                type="text"
                value="${escapeHtml(existing?.privateDetails?.privateIdentifier || '')}"
                placeholder="e.g., Last 4 digits of serial or exact item inside front pocket"
              />
            </div>

            <div class="form-group">
              <label class="form-label" for="rep-handoff">Preferred Safe Campus Handoff Spot</label>
              <input
                id="rep-handoff"
                class="form-control"
                type="text"
                value="${escapeHtml(existing?.privateDetails?.handoffPreference || '')}"
                placeholder="e.g., Student Union Information Desk or Campus Safety Office"
              />
            </div>
          </section>

          <div class="row-between">
            <a href="#/browse" class="btn btn-secondary">Cancel</a>
            <button type="submit" class="btn btn-primary btn-lg" id="report-submit-btn">
              ${editId ? 'Save Changes' : `Submit ${isLost ? 'Lost' : 'Found'} Report`}
            </button>
          </div>
        </form>
      </div>
    </div>
  `;

  const dropzone = document.getElementById('photo-dropzone');
  const photoInput = document.getElementById('photo-input');
  const previewWrap = document.getElementById('photo-preview-wrap');
  const previewImg = document.getElementById('photo-preview-img');
  const aiBox = document.getElementById('ai-suggestion-box');
  const locSelect = document.getElementById('rep-location-select');
  const locText = document.getElementById('rep-location-text');

  locSelect?.addEventListener('change', () => {
    const match = locations.find((l) => l.id === locSelect.value);
    if (match) locText.value = match.name;
  });

  function handleSelectedFile(file) {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      showToast('Please select a JPEG, PNG, WebP, or GIF image.', 'error');
      return;
    }
    if (file.size > maxMb * 1024 * 1024) {
      showToast(`Image must be smaller than ${maxMb} MB.`, 'error');
      return;
    }
    selectedFile = file;
    uploadedImageUrl = '';
    const reader = new FileReader();
    reader.onload = () => {
      previewImg.src = String(reader.result || '');
      previewWrap.classList.remove('hidden');
    };
    reader.readAsDataURL(file);
  }

  dropzone?.addEventListener('click', () => photoInput?.click());
  dropzone?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      photoInput?.click();
    }
  });
  dropzone?.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });
  dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
  dropzone?.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    handleSelectedFile(e.dataTransfer?.files?.[0]);
  });
  photoInput?.addEventListener('change', () => handleSelectedFile(photoInput.files?.[0]));

  document.getElementById('remove-photo-btn')?.addEventListener('click', () => {
    selectedFile = null;
    uploadedImageUrl = '';
    previewImg.src = '';
    previewWrap.classList.add('hidden');
    aiBox.classList.add('hidden');
    if (photoInput) photoInput.value = '';
  });

  document.getElementById('ai-analyze-btn')?.addEventListener('click', async () => {
    if (!selectedFile) {
      showToast('Select a new image file first to analyze it with AI.', 'info');
      return;
    }
    const btn = document.getElementById('ai-analyze-btn');
    btn.disabled = true;
    btn.textContent = 'Analyzing photo...';
    aiBox.classList.remove('hidden');
    aiBox.innerHTML = `<p style="margin:0;">Analyzing image attributes...</p>`;

    try {
      const fd = new FormData();
      fd.append('image', selectedFile);
      fd.append('reportType', reportType);
      const res = await api.analyzeImage(fd);

      if (!res.configured || !res.suggestions) {
        aiBox.innerHTML = `
          <strong>AI Photo Recognition Not Configured</strong>
          <p style="margin:6px 0 0; font-size:0.88rem;">${escapeHtml(res.disclaimer)}</p>
        `;
        return;
      }

      const s = res.suggestions;
      aiSuggestionState = {
        suggestedByAi: true,
        userReviewed: true,
        itemType: s.itemType,
        color: s.color,
        brand: s.brand,
        features: s.distinctiveFeatures
      };

      aiBox.innerHTML = `
        <div class="stack-sm">
          <div class="row-between">
            <strong>✨ AI Photo Suggestions (Review &amp; Edit Before Submitting)</strong>
            <button type="button" class="btn btn-primary btn-sm" id="apply-ai-suggestions-btn">Apply to Form Fields</button>
          </div>
          <p class="form-hint" style="margin:0;">${escapeHtml(res.disclaimer)}</p>
          <div style="font-size:0.88rem;">
            <div><strong>Suggested Title:</strong> ${escapeHtml(s.suggestedTitle)}</div>
            <div><strong>Category:</strong> ${escapeHtml(s.category)} | <strong>Color:</strong> ${escapeHtml(s.color || '—')} | <strong>Brand:</strong> ${escapeHtml(s.brand || '—')}</div>
            <div><strong>Features:</strong> ${escapeHtml((s.distinctiveFeatures || []).join(', ') || '—')}</div>
            <div><strong>Draft Description:</strong> ${escapeHtml(s.suggestedDescription)}</div>
          </div>
        </div>
      `;

      document.getElementById('apply-ai-suggestions-btn')?.addEventListener('click', () => {
        if (s.suggestedTitle && !document.getElementById('rep-title').value) {
          document.getElementById('rep-title').value = s.suggestedTitle;
        }
        if (s.category) document.getElementById('rep-category').value = s.category;
        if (s.color) document.getElementById('rep-color').value = s.color;
        if (s.brand) document.getElementById('rep-brand').value = s.brand;
        if (s.distinctiveFeatures?.length) {
          document.getElementById('rep-features').value = s.distinctiveFeatures.join(', ');
        }
        if (s.suggestedDescription) {
          document.getElementById('rep-description').value = s.suggestedDescription;
        }
        showToast('AI suggestions applied — please review and edit as needed.', 'success');
      });
    } catch (err) {
      aiBox.innerHTML = `<p style="margin:0; color:var(--danger-text);">${escapeHtml(err.message)}</p>`;
    } finally {
      btn.disabled = false;
      btn.textContent = '✨ Analyze Photo with Gemini AI';
    }
  });

  document.getElementById('report-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('report-form-error');
    const submitBtn = document.getElementById('report-submit-btn');
    errEl.classList.add('hidden');
    submitBtn.disabled = true;

    try {
      if (selectedFile && !uploadedImageUrl) {
        if (state.config?.firebaseAuthEnabled) {
          const fbUrl = await uploadImageToFirebaseStorage(selectedFile, state.user.uid);
          if (fbUrl) uploadedImageUrl = fbUrl;
        }
        if (!uploadedImageUrl) {
          const fd = new FormData();
          fd.append('image', selectedFile);
          const up = await api.uploadImageToServer(fd);
          uploadedImageUrl = up.imageUrl;
        }
      }

      const payload = {
        type: reportType,
        title: document.getElementById('rep-title').value.trim(),
        category: document.getElementById('rep-category').value,
        color: document.getElementById('rep-color').value.trim(),
        brand: document.getElementById('rep-brand').value.trim(),
        description: document.getElementById('rep-description').value.trim(),
        distinctiveFeatures: document.getElementById('rep-features').value.trim(),
        locationId: document.getElementById('rep-location-select').value,
        locationText: document.getElementById('rep-location-text').value.trim(),
        locationDetail: document.getElementById('rep-location-detail').value.trim(),
        incidentDate: document.getElementById('rep-date').value,
        imageUrl: uploadedImageUrl,
        aiSuggestedAttributes: aiSuggestionState,
        verificationPrompt: document.getElementById('rep-verif-prompt').value.trim(),
        privateIdentifier: document.getElementById('rep-private-id').value.trim(),
        handoffPreference: document.getElementById('rep-handoff').value.trim()
      };

      if (editId) {
        const res = await api.updateReport(editId, payload);
        showToast('Report updated successfully.', 'success');
        window.location.hash = `#/item/${encodeURIComponent(res.report.id)}`;
      } else {
        const res = await api.createReport(payload);
        await refreshNotifications();
        const matchCount = res.matches?.length || 0;
        showToast(
          matchCount > 0
            ? `Report submitted! ${matchCount} possible AI match suggestion(s) found.`
            : 'Report submitted successfully.',
          'success'
        );
        window.location.hash = `#/item/${encodeURIComponent(res.report.id)}`;
      }
    } catch (err) {
      errEl.textContent = err.message || 'Could not save report.';
      errEl.classList.remove('hidden');
    } finally {
      submitBtn.disabled = false;
    }
  });
}
