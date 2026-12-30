/* ==========================================================================
   MediCare HMS - Layout Shell, Sidebar Navigation & Auth Guard
   ========================================================================== */

const NAV_ITEMS = [
  { section: 'Main' },
  { id: 'dashboard', label: 'Dashboard', href: '/dashboard.html', roles: ['Admin', 'Doctor', 'Receptionist'], icon: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>' },
  { section: 'Clinical & Operations' },
  { id: 'patients', label: 'Patients', href: '/patients.html', roles: ['Admin', 'Doctor', 'Receptionist'], icon: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>' },
  { id: 'doctors', label: 'Doctors', href: '/doctors.html', roles: ['Admin', 'Doctor', 'Receptionist'], icon: '<path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6 6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3"/><path d="M8 15v1a6 6 0 0 0 6 6 6 6 0 0 0 6-6v-4"/><circle cx="20" cy="10" r="2"/>' },
  { id: 'departments', label: 'Departments', href: '/departments.html', roles: ['Admin', 'Doctor', 'Receptionist'], icon: '<path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/>' },
  { id: 'specializations', label: 'Specializations', href: '/specializations.html', roles: ['Admin', 'Doctor', 'Receptionist'], icon: '<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>' },
  { id: 'appointments', label: 'Appointments', href: '/appointments.html', roles: ['Admin', 'Doctor', 'Receptionist'], icon: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>' },
  { id: 'consultations', label: 'Consultations', href: '/consultations.html', roles: ['Admin', 'Doctor', 'Receptionist'], icon: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="15" x2="15" y2="15"/><line x1="12" y1="12" x2="12" y2="18"/>' },
  { section: 'Pharmacy & Diagnostics' },
  { id: 'prescriptions', label: 'Prescriptions', href: '/prescriptions.html', roles: ['Admin', 'Doctor', 'Receptionist'], icon: '<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6"/><path d="M9 16h4"/>' },
  { id: 'medicines', label: 'Medicines', href: '/medicines.html', roles: ['Admin', 'Doctor', 'Receptionist'], icon: '<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/>' },
  { id: 'laboratory', label: 'Laboratory', href: '/laboratory.html', roles: ['Admin', 'Doctor', 'Receptionist'], icon: '<path d="M9 3h6"/><path d="M10 9V3"/><path d="M14 9V3"/><path d="M4.5 19.5a2 2 0 0 0 1.7 3h11.6a2 2 0 0 0 1.7-3L14 9h-4l-5.5 10.5Z"/>' },
  { section: 'Inpatient & Finance' },
  { id: 'rooms', label: 'Rooms & Beds', href: '/rooms.html', roles: ['Admin', 'Doctor', 'Receptionist'], icon: '<path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/>' },
  { id: 'admissions', label: 'Admissions', href: '/admissions.html', roles: ['Admin', 'Doctor', 'Receptionist'], icon: '<path d="M19 21V5a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v16"/><path d="M12 7v6"/><path d="M9 10h6"/>' },
  { id: 'billing', label: 'Billing', href: '/billing.html', roles: ['Admin', 'Receptionist'], icon: '<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/>' },
  { id: 'payments', label: 'Payments', href: '/payments.html', roles: ['Admin', 'Receptionist'], icon: '<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>' },
  { id: 'discharges', label: 'Discharges', href: '/discharges.html', roles: ['Admin', 'Doctor', 'Receptionist'], icon: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>' },
  { section: 'Administration' },
  { id: 'users', label: 'Users', href: '/users.html', roles: ['Admin'], icon: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>' },
];

const Auth = {
  user: null,

  hasRole(...roles) {
    return this.user && roles.includes(this.user.role);
  },

  async initShell({ activePage, title, subtitle = '', allowedRoles = ['Admin', 'Doctor', 'Receptionist'] }) {
    const token = Api.getToken();
    if (!token) {
      window.location.href = '/login.html';
      return null;
    }

    try {
      const res = await Api.get('/auth/me');
      this.user = res.data;
      Api.setSession(token, res.data);
    } catch {
      Api.clearSession();
      window.location.href = '/login.html';
      return null;
    }

    if (!allowedRoles.includes(this.user.role)) {
      document.body.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;background:var(--bg);">
          <div class="card" style="max-width:440px;width:100%;padding:32px;text-align:center;">
            <h2 style="color:var(--danger);margin-bottom:8px;">Access Denied</h2>
            <p style="color:var(--text-secondary);margin-bottom:20px;">
              Your role (<strong>${UI.escapeHtml(this.user.role)}</strong>) does not have permission to access this page.
            </p>
            <a href="/dashboard.html" class="btn btn-primary">Return to Dashboard</a>
          </div>
        </div>`;
      return null;
    }

    this.renderSidebar(activePage);
    this.renderTopbar(title, subtitle);
    this.ensurePasswordModal();
    return this.user;
  },

  renderSidebar(activePage) {
    const sidebar = document.getElementById('app-sidebar');
    if (!sidebar) return;

    const visibleItems = NAV_ITEMS.filter((item) => {
      if (item.section) return true;
      return item.roles.includes(this.user.role);
    });

    // Drop trailing/empty section headers
    const cleaned = [];
    for (let i = 0; i < visibleItems.length; i += 1) {
      const cur = visibleItems[i];
      if (cur.section) {
        const next = visibleItems[i + 1];
        if (!next || next.section) continue;
      }
      cleaned.push(cur);
    }

    const navHtml = cleaned
      .map((item) => {
        if (item.section) {
          return `<div class="nav-section-label">${UI.escapeHtml(item.section)}</div>`;
        }
        const activeCls = item.id === activePage ? 'active' : '';
        return `
          <a href="${item.href}" class="nav-link ${activeCls}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${item.icon}</svg>
            <span>${UI.escapeHtml(item.label)}</span>
          </a>`;
      })
      .join('');

    sidebar.innerHTML = `
      <div class="sidebar-brand">
        <img src="/assets/logo.svg" alt="MediCare HMS Logo" />
        <div class="sidebar-brand-text">
          <h1>MediCare HMS</h1>
          <span>Hospital System</span>
        </div>
      </div>
      <nav class="sidebar-nav">
        ${navHtml}
        <div class="nav-section-label">Account</div>
        <button type="button" class="nav-link" id="btn-open-change-pwd">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          <span>Change Password</span>
        </button>
        <button type="button" class="nav-link logout-link" id="btn-sidebar-logout">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
          <span>Logout</span>
        </button>
      </nav>
    `;

    document.getElementById('btn-sidebar-logout').addEventListener('click', () => this.logout());
    document.getElementById('btn-open-change-pwd').addEventListener('click', () => {
      document.getElementById('change-pwd-form').reset();
      UI.openModal('change-pwd-modal');
    });
  },

  renderTopbar(title, subtitle) {
    const topbar = document.getElementById('app-topbar');
    if (!topbar) return;

    const initials = (this.user.fullName || 'U')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0].toUpperCase())
      .join('');

    topbar.innerHTML = `
      <div class="topbar-left">
        <button type="button" class="menu-toggle" id="btn-menu-toggle" aria-label="Toggle Menu">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
        </button>
        <div class="page-heading">
          <h2>${UI.escapeHtml(title)}</h2>
          ${subtitle ? `<p>${UI.escapeHtml(subtitle)}</p>` : ''}
        </div>
      </div>
      <div class="topbar-right">
        <div class="user-chip">
          <div class="user-avatar">${UI.escapeHtml(initials)}</div>
          <div class="user-meta">
            <span class="user-name">${UI.escapeHtml(this.user.fullName)}</span>
            <span class="user-role">${UI.escapeHtml(this.user.role)}</span>
          </div>
        </div>
        <button type="button" class="btn btn-secondary btn-sm no-print" id="btn-topbar-logout">Logout</button>
      </div>
    `;

    document.getElementById('btn-topbar-logout').addEventListener('click', () => this.logout());

    const toggleBtn = document.getElementById('btn-menu-toggle');
    const sidebar = document.getElementById('app-sidebar');
    const overlay = document.getElementById('sidebar-overlay');
    if (toggleBtn && sidebar && overlay) {
      toggleBtn.addEventListener('click', () => {
        sidebar.classList.toggle('open');
        overlay.classList.toggle('open');
      });
      overlay.addEventListener('click', () => {
        sidebar.classList.remove('open');
        overlay.classList.remove('open');
      });
    }
  },

  ensurePasswordModal() {
    if (document.getElementById('change-pwd-modal')) return;
    const div = document.createElement('div');
    div.innerHTML = `
      <div class="modal-backdrop" id="change-pwd-modal">
        <div class="modal modal-sm">
          <div class="modal-header">
            <h3>Change Password</h3>
            <button type="button" class="modal-close" onclick="UI.closeModal('change-pwd-modal')">&times;</button>
          </div>
          <form id="change-pwd-form">
            <div class="modal-body" style="display:grid;gap:14px;">
              <div class="form-group">
                <label>Current Password <span class="req">*</span></label>
                <input type="password" class="form-control" name="currentPassword" required />
              </div>
              <div class="form-group">
                <label>New Password <span class="req">*</span></label>
                <input type="password" class="form-control" name="newPassword" minlength="6" required />
                <span class="form-hint">Minimum 6 characters</span>
              </div>
              <div class="form-group">
                <label>Confirm New Password <span class="req">*</span></label>
                <input type="password" class="form-control" name="confirmPassword" minlength="6" required />
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" onclick="UI.closeModal('change-pwd-modal')">Cancel</button>
              <button type="submit" class="btn btn-primary" id="btn-save-pwd">Update Password</button>
            </div>
          </form>
        </div>
      </div>
    `;
    document.body.appendChild(div.firstElementChild);

    document.getElementById('change-pwd-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.target;
      const btn = document.getElementById('btn-save-pwd');
      const payload = {
        currentPassword: form.currentPassword.value,
        newPassword: form.newPassword.value,
        confirmPassword: form.confirmPassword.value,
      };
      if (payload.newPassword !== payload.confirmPassword) {
        UI.toast('New passwords do not match.', 'error');
        return;
      }
      UI.setButtonLoading(btn, true, 'Updating...');
      try {
        await Api.put('/auth/change-password', payload);
        UI.toast('Password changed successfully!', 'success');
        UI.closeModal('change-pwd-modal');
      } catch (err) {
        UI.toast(err.message, 'error');
      } finally {
        UI.setButtonLoading(btn, false);
      }
    });
  },

  async logout() {
    try {
      await Api.post('/auth/logout', {});
    } catch {
      // ignore
    }
    Api.clearSession();
    window.location.href = '/login.html';
  },
};

window.Auth = Auth;
