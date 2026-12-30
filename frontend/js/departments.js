let currentPage = 1;

document.addEventListener('DOMContentLoaded', async () => {
  const user = await Auth.initShell({
    activePage: 'departments',
    title: 'Department Management',
    subtitle: 'Organize hospital clinical departments',
  });
  if (!user) return;
  if (!Auth.hasRole('Admin')) document.getElementById('btn-add-dept').style.display = 'none';

  document.getElementById('btn-add-dept').addEventListener('click', () => {
    document.getElementById('dept-modal-title').textContent = 'Add Department';
    document.getElementById('dept-id').value = '';
    document.getElementById('dept-form').reset();
    UI.openModal('dept-modal');
  });
  document.getElementById('dept-form').addEventListener('submit', saveDept);
  document.getElementById('search-input').addEventListener('input', UI.debounce(() => { currentPage = 1; loadDepts(); }, 300));
  loadDepts();
});

async function loadDepts() {
  const tbody = document.getElementById('dept-tbody');
  tbody.innerHTML = UI.loadingRow(6);
  try {
    const res = await Api.get('/departments', {
      page: currentPage,
      limit: 10,
      includeInactive: 'true',
      search: document.getElementById('search-input').value.trim(),
    });
    const rows = res.data || [];
    const isAdmin = Auth.hasRole('Admin');
    if (rows.length === 0) {
      tbody.innerHTML = UI.emptyRow(6, 'No departments found.');
    } else {
      tbody.innerHTML = rows.map((d) => `
        <tr>
          <td><span class="code-pill">#${d.DepartmentID}</span></td>
          <td class="cell-primary">${UI.escapeHtml(d.DepartmentName)}</td>
          <td style="color:var(--text-secondary);max-width:340px;">${UI.escapeHtml(d.Description || '—')}</td>
          <td><span class="badge badge-info">${d.DoctorCount || 0} doctor(s)</span></td>
          <td>${UI.statusBadge(d.IsActive ? 'Active' : 'Inactive')}</td>
          <td style="text-align:right;">
            ${isAdmin ? `
            <div class="action-group">
              <button type="button" class="btn-icon" onclick='editDept(${JSON.stringify(d).replace(/'/g, "&#39;")})'><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
              <button type="button" class="btn-icon danger" onclick="deleteDept(${d.DepartmentID}, '${UI.escapeHtml(d.DepartmentName).replace(/'/g, "\\'")}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg></button>
            </div>` : '<span class="cell-sub">View only</span>'}
          </td>
        </tr>`).join('');
    }
    UI.renderPagination('dept-pagination', res.meta, (p) => { currentPage = p; loadDepts(); });
  } catch (err) {
    tbody.innerHTML = UI.emptyRow(6, err.message);
  }
}

function editDept(d) {
  document.getElementById('dept-modal-title').textContent = 'Edit Department';
  document.getElementById('dept-id').value = d.DepartmentID;
  const f = document.getElementById('dept-form');
  f.departmentName.value = d.DepartmentName;
  f.description.value = d.Description || '';
  f.isActive.value = d.IsActive ? '1' : '0';
  UI.openModal('dept-modal');
}

async function saveDept(e) {
  e.preventDefault();
  const f = e.target;
  const id = document.getElementById('dept-id').value;
  const btn = document.getElementById('btn-save-dept');
  const payload = {
    departmentName: f.departmentName.value.trim(),
    description: f.description.value.trim(),
    isActive: f.isActive.value === '1',
  };
  UI.setButtonLoading(btn, true);
  try {
    if (id) await Api.put(`/departments/${id}`, payload);
    else await Api.post('/departments', payload);
    UI.toast(id ? 'Department updated.' : 'Department created.');
    UI.closeModal('dept-modal');
    loadDepts();
  } catch (err) {
    UI.toast(err.message, 'error');
  } finally {
    UI.setButtonLoading(btn, false);
  }
}

async function deleteDept(id, name) {
  if (!(await UI.confirm({ title: 'Delete Department', message: `Delete department "${name}"?`, confirmText: 'Delete' }))) return;
  try {
    await Api.del(`/departments/${id}`);
    UI.toast('Department deleted.');
    loadDepts();
  } catch (err) {
    UI.toast(err.message, 'error');
  }
}
