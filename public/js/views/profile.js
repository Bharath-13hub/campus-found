import { api } from '../api.js';
import { state, setSession, logout } from '../state.js';
import { showToast } from '../components/toast.js';
import { escapeHtml } from '../utils.js';

export function renderProfileView(container) {
  if (!state.user) {
    window.location.hash = '#/login';
    return;
  }

  const u = state.user;

  container.innerHTML = `
    <div class="container" style="max-width:640px;">
      <div class="card stack-md">
        <div class="row-between">
          <div>
            <h1>Account &amp; Notification Settings</h1>
            <p class="form-hint" style="margin:0;">${escapeHtml(u.email)}</p>
          </div>
          <span class="badge badge-info">${escapeHtml(u.role.toUpperCase())}</span>
        </div>

        <form id="profile-form" class="stack-md">
          <div class="form-group">
            <label class="form-label" for="prof-name">Display Name</label>
            <input id="prof-name" class="form-control" type="text" required value="${escapeHtml(u.displayName || '')}" />
          </div>

          <div class="grid-2">
            <div class="form-group">
              <label class="form-label" for="prof-dept">Department / Major</label>
              <input id="prof-dept" class="form-control" type="text" value="${escapeHtml(u.department || '')}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="prof-year">Class Year</label>
              <input id="prof-year" class="form-control" type="text" value="${escapeHtml(u.studentYear || '')}" />
            </div>
          </div>

          <div class="card" style="background:var(--bg-subtle); padding:14px;">
            <strong style="display:block; margin-bottom:8px;">Notification Channels</strong>
            <label class="row-wrap" style="font-size:0.9rem; margin-bottom:6px; cursor:pointer;">
              <input type="checkbox" id="prof-notify-inapp" ${u.notifyInApp !== false ? 'checked' : ''} />
              <span>In-App Notification Center (match alerts &amp; claim updates)</span>
            </label>
            <label class="row-wrap" style="font-size:0.9rem; cursor:pointer;">
              <input type="checkbox" id="prof-notify-email" ${u.notifyEmail ? 'checked' : ''} />
              <span>Optional Email / Push Relay (when configured by campus IT)</span>
            </label>
          </div>

          <div class="row-between">
            <button type="button" class="btn btn-danger" id="prof-logout-btn">Sign Out</button>
            <button type="submit" class="btn btn-primary" id="prof-save-btn">Save Profile</button>
          </div>
        </form>
      </div>
    </div>
  `;

  document.getElementById('profile-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('prof-save-btn');
    btn.disabled = true;
    try {
      const res = await api.updateMe({
        displayName: document.getElementById('prof-name').value.trim(),
        department: document.getElementById('prof-dept').value.trim(),
        studentYear: document.getElementById('prof-year').value.trim(),
        notifyInApp: document.getElementById('prof-notify-inapp').checked,
        notifyEmail: document.getElementById('prof-notify-email').checked
      });
      setSession({ user: res.user });
      showToast('Profile settings saved.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById('prof-logout-btn')?.addEventListener('click', async () => {
    await logout();
    showToast('Signed out.', 'info');
    window.location.hash = '#/';
  });
}
