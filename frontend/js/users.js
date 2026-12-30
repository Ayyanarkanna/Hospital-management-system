let currentPage = 1;

document.addEventListener('DOMContentLoaded', async () => {
  const user = await Auth.initShell({
    activePage: 'users',
    title: 'User Management',
    subtitle: 'Manage Admin, Doctor, and Receptionist accounts',
    allowedRoles: ['Admin'],
  });
  if (!user) return;

  document.getElementById('btn-add-user').addEventListener('click', () => {
    document.getElementById('user-modal-title').textContent = 'Add System User';
    document.getElementById('user-id').value = '';
    document.getElementById('user-form').reset();
    document.getElementById('user-pwd').required = true;
    document.getElementById('pwd-hint').textContent = 'Minimum 6 characters. Stored securely with bcrypt.';
    UI.openModal('user-modal');
  });
  document.getElementById('user-form').addEventListener('submit', saveUser);
  document.getElementById('search-input').addEventListener('input', UI.debounce(() => { currentPage = 1; loadUsers(); }, 300));
  document.getElementById('filter-role').addEventListener('change', () => { currentPage = 1; loadUsers(); });
  loadUsers();
});

async function loadUsers() {
  const tbody = document.getElementById('users-tbody');
  tbody.innerHTML = UI.loadingRow(7);
  try {
    const res = await Api.get('/users', {
      page: currentPage,
      limit: 10,
      search: document.getElementById('search-input').value.trim(),
      role: document.getElementById('filter-role').value,
    });
    const rows = res.data || [];
    if (rows.length === 0) {
      tbody.innerHTML = UI.emptyRow(7, 'No users found.');
    } else {
      tbody.innerHTML = rows.map((u) => `
        <tr>
          <td class="cell-primary">${UI.escapeHtml(u.FullName)}</td>
          <td><span class="code-pill">${UI.escapeHtml(u.Username)}</span></td>
          <td>${UI.escapeHtml(u.Email)}</td>
          <td><span class="badge ${u.Role === 'Admin' ? 'badge-purple' : u.Role === 'Doctor' ? 'badge-teal' : 'badge-info'}">${UI.escapeHtml(u.Role)}</span></td>
          <td>${u.LastLogin ? UI.formatDateTime(u.LastLogin) : '<span class="cell-sub">Never</span>'}</td>
          <td>${UI.statusBadge(u.IsActive ? 'Active' : 'Inactive')}</td>
          <td style="text-align:right;">
            <div class="action-group">
              <button type="button" class="btn-icon" onclick='editUser(${JSON.stringify(u).replace(/'/g, "&#39;")})'><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
              <button type="button" class="btn-icon danger" onclick="deleteUser(${u.UserID}, '${UI.escapeHtml(u.Username)}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg></button>
            </div>
          </td>
        </tr>`).join('');
    }
    UI.renderPagination('users-pagination', res.meta, (p) => { currentPage = p; loadUsers(); });
  } catch (err) {
    tbody.innerHTML = UI.emptyRow(7, err.message);
  }
}

function editUser(u) {
  document.getElementById('user-modal-title').textContent = `Edit User (${u.Username})`;
  document.getElementById('user-id').value = u.UserID;
  const f = document.getElementById('user-form');
  f.fullName.value = u.FullName;
  f.username.value = u.Username;
  f.email.value = u.Email;
  f.phone.value = u.Phone || '';
  f.role.value = u.Role;
  f.isActive.value = u.IsActive ? '1' : '0';
  f.password.value = '';
  f.password.required = false;
  document.getElementById('pwd-hint').textContent = 'Leave blank to keep the existing password.';
  UI.openModal('user-modal');
}

async function saveUser(e) {
  e.preventDefault();
  const f = e.target;
  const id = document.getElementById('user-id').value;
  const btn = document.getElementById('btn-save-user');
  const payload = {
    fullName: f.fullName.value.trim(),
    username: f.username.value.trim(),
    email: f.email.value.trim(),
    phone: f.phone.value.trim(),
    role: f.role.value,
    isActive: f.isActive.value === '1',
  };
  if (f.password.value) payload.password = f.password.value;

  UI.setButtonLoading(btn, true);
  try {
    if (id) await Api.put(`/users/${id}`, payload);
    else await Api.post('/users', payload);
    UI.toast(id ? 'User updated.' : 'User created.');
    UI.closeModal('user-modal');
    loadUsers();
  } catch (err) {
    UI.toast(err.message, 'error');
  } finally {
    UI.setButtonLoading(btn, false);
  }
}

async function deleteUser(id, username) {
  if (!(await UI.confirm({ title: 'Delete User', message: `Permanently delete user "${username}"?`, confirmText: 'Delete' }))) return;
  try {
    await Api.del(`/users/${id}`);
    UI.toast('User deleted.');
    loadUsers();
  } catch (err) {
    UI.toast(err.message, 'error');
  }
}
