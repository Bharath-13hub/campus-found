import { api } from '../api.js';
import { state, setSession, refreshNotifications } from '../state.js';
import { signInWithFirebase, signUpWithFirebase } from '../firebaseClient.js';
import { showToast } from '../components/toast.js';

export function renderAuthView(container, mode = 'login') {
  const isRegister = mode === 'register';
  const isFirebase = Boolean(state.config?.firebaseAuthEnabled);
  const isPostgres = Boolean(state.config?.postgresConnected);
  const isDemo = Boolean(state.config?.demoMode);

  container.innerHTML = `
    <div class="container" style="max-width: 560px;">
      <div class="card stack-md">
        <div>
          <h1>${isRegister ? 'Create Student Account' : 'Sign In to CampusFound'}</h1>
          <p class="form-hint">
            ${
              isFirebase
                ? 'Authenticated securely with Firebase Authentication.'
                : isPostgres
                ? 'Accounts and reports are stored persistently in Supabase PostgreSQL.'
                : 'Running in Demo Mode — create a demo student account or sign in with a sample persona below.'
            }
          </p>
        </div>

        <div id="auth-error" class="alert alert-danger hidden" role="alert"></div>

        <form id="auth-form" class="stack-md">
          ${
            isRegister
              ? `
              <div class="form-group">
                <label class="form-label" for="auth-name">Full Name</label>
                <input class="form-control" id="auth-name" type="text" required minlength="2" placeholder="e.g., Jordan Taylor" />
              </div>
              <div class="grid-2">
                <div class="form-group">
                  <label class="form-label" for="auth-dept">Department / Major</label>
                  <input class="form-control" id="auth-dept" type="text" placeholder="e.g., Computer Science" />
                </div>
                <div class="form-group">
                  <label class="form-label" for="auth-year">Class Year</label>
                  <select class="form-control" id="auth-year">
                    <option value="">Select year</option>
                    <option value="Freshman">Freshman</option>
                    <option value="Sophomore">Sophomore</option>
                    <option value="Junior">Junior</option>
                    <option value="Senior">Senior</option>
                    <option value="Graduate">Graduate</option>
                  </select>
                </div>
              </div>
            `
              : ''
          }

          <div class="form-group">
            <label class="form-label" for="auth-email">Campus Email</label>
            <input class="form-control" id="auth-email" type="email" required placeholder="student@campus.edu" />
          </div>

          ${
            isFirebase || isPostgres || isRegister
              ? `
              <div class="form-group">
                <label class="form-label" for="auth-password">Password</label>
                <input class="form-control" id="auth-password" type="password" ${isFirebase || isPostgres ? 'required minlength="6"' : ''} placeholder="At least 6 characters" />
              </div>
            `
              : ''
          }

          <button type="submit" class="btn btn-primary btn-lg" id="auth-submit-btn">
            ${isRegister ? 'Create Student Account' : 'Sign In'}
          </button>
        </form>

        ${
          isDemo && !isFirebase
            ? `
            <div class="card" style="background:var(--bg-subtle); border-style:dashed;">
              <h3 style="font-size:0.95rem; margin-bottom:8px;">Quick Demo Personas (Sample Data Only)</h3>
              <p class="form-hint" style="margin-bottom:10px;">
                Test student vs. administrator role permissions instantly:
              </p>
              <div class="row-wrap">
                <button type="button" class="btn btn-secondary btn-sm demo-login-btn" data-id="demo_student_maya">
                  Sign in as Student (Maya)
                </button>
                <button type="button" class="btn btn-secondary btn-sm demo-login-btn" data-id="demo_student_liam">
                  Sign in as Student (Liam)
                </button>
                <button type="button" class="btn btn-accent btn-sm demo-login-btn" data-id="demo_admin_elena">
                  Sign in as Admin (Elena)
                </button>
              </div>
            </div>
          `
            : ''
        }

        <div style="text-align:center; font-size:0.9rem;">
          ${
            isRegister
              ? `Already have an account? <a href="#/login">Sign in here</a>`
              : `New to CampusFound? <a href="#/register">Create a student account</a>`
          }
        </div>
      </div>
    </div>
  `;

  const errEl = document.getElementById('auth-error');
  const showError = (msg) => {
    errEl.textContent = msg;
    errEl.classList.remove('hidden');
  };

  document.getElementById('auth-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    errEl.classList.add('hidden');
    const submitBtn = document.getElementById('auth-submit-btn');
    submitBtn.disabled = true;

    try {
      const email = document.getElementById('auth-email').value.trim();
      const password = document.getElementById('auth-password')?.value || '';

      if (isFirebase) {
        if (isRegister) {
          const displayName = document.getElementById('auth-name').value.trim();
          const department = document.getElementById('auth-dept').value.trim();
          const studentYear = document.getElementById('auth-year').value;
          const { token } = await signUpWithFirebase({ email, password, displayName });
          setSession({ user: null, token });
          const res = await api.register({ displayName, email, department, studentYear });
          setSession({ user: res.user, token });
        } else {
          const { token } = await signInWithFirebase({ email, password });
          setSession({ user: null, token });
          const res = await api.login({});
          setSession({ user: res.user, token });
        }
      } else if (isRegister) {
        const displayName = document.getElementById('auth-name').value.trim();
        const department = document.getElementById('auth-dept').value.trim();
        const studentYear = document.getElementById('auth-year').value;
        const res = await api.register({ displayName, email, password, department, studentYear });
        setSession({ user: res.user, token: res.token });
      } else {
        const res = await api.login({ email, password });
        setSession({ user: res.user, token: res.token });
      }

      await refreshNotifications();
      showToast(isRegister ? 'Welcome to CampusFound!' : 'Signed in successfully.', 'success');
      window.location.hash = state.user?.role === 'admin' ? '#/admin' : '#/dashboard';
    } catch (err) {
      showError(err.message || 'Authentication failed.');
    } finally {
      submitBtn.disabled = false;
    }
  });

  container.querySelectorAll('.demo-login-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      errEl.classList.add('hidden');
      try {
        const res = await api.login({ demoAccountId: btn.dataset.id });
        setSession({ user: res.user, token: res.token });
        await refreshNotifications();
        showToast(`Signed in as ${res.user.displayName}`, 'success');
        window.location.hash = res.user.role === 'admin' ? '#/admin' : '#/dashboard';
      } catch (err) {
        showError(err.message);
      }
    });
  });
}
