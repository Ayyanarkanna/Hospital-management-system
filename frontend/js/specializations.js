let currentPage = 1;

document.addEventListener('DOMContentLoaded', async () => {
  const user = await Auth.initShell({
    activePage: 'specializations',
    title: 'Specialization Management',
    subtitle: 'Manage physician medical specialties',
  });
  if (!user) return;
  if (!Auth.hasRole('Admin')) document.getElementById('btn-add-spec').style.display = 'none';

  document.getElementById('btn-add-spec').addEventListener('click', () => {
    document.getElementById('spec-modal-title').textContent = 'Add Specialization';
    document.getElementById('spec-id').value = '';
    document.getElementById('spec-form').reset();
    UI.openModal('spec-modal');
  });
  document.getElementById('spec-form').addEventListener('submit', saveSpec);
  document.getElementById('search-input').addEventListener('input', UI.debounce(() => { currentPage = 1; loadSpecs(); }, 300));
  loadSpecs();
});

async function loadSpecs() {
  const tbody = document.getElementById('spec-tbody');
  tbody.innerHTML = UI.loadingRow(6);
  try {
    const res = await Api.get('/specializations', {
      page: currentPage,
      limit: 10,
      includeInactive: 'true',
      search: document.getElementById('search-input').value.trim(),
    });
    const rows = res.data || [];
    const isAdmin = Auth.hasRole('Admin');
    if (rows.length === 0) {
      tbody.innerHTML = UI.emptyRow(6, 'No specializations found.');
    } else {
      tbody.innerHTML = rows.map((s) => `
        <tr>
          <td><span class="code-pill">#${s.SpecializationID}</span></td>
          <td class="cell-primary">${UI.escapeHtml(s.SpecializationName)}</td>
          <td style="color:var(--text-secondary);max-width:340px;">${UI.escapeHtml(s.Description || '—')}</td>
          <td><span class="badge badge-teal">${s.DoctorCount || 0} doctor(s)</span></td>
          <td>${UI.statusBadge(s.IsActive ? 'Active' : 'Inactive')}</td>
          <td style="text-align:right;">
            ${isAdmin ? `
            <div class="action-group">
              <button type="button" class="btn-icon" onclick='editSpec(${JSON.stringify(s).replace(/'/g, "&#39;")})'><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
              <button type="button" class="btn-icon danger" onclick="deleteSpec(${s.SpecializationID}, '${UI.escapeHtml(s.SpecializationName).replace(/'/g, "\\'")}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg></button>
            </div>` : '<span class="cell-sub">View only</span>'}
          </td>
        </tr>`).join('');
    }
    UI.renderPagination('spec-pagination', res.meta, (p) => { currentPage = p; loadSpecs(); });
  } catch (err) {
    tbody.innerHTML = UI.emptyRow(6, err.message);
  }
}

function editSpec(s) {
  document.getElementById('spec-modal-title').textContent = 'Edit Specialization';
  document.getElementById('spec-id').value = s.SpecializationID;
  const f = document.getElementById('spec-form');
  f.specializationName.value = s.SpecializationName;
  f.description.value = s.Description || '';
  f.isActive.value = s.IsActive ? '1' : '0';
  UI.openModal('spec-modal');
}

async function saveSpec(e) {
  e.preventDefault();
  const f = e.target;
  const id = document.getElementById('spec-id').value;
  const btn = document.getElementById('btn-save-spec');
  const payload = {
    specializationName: f.specializationName.value.trim(),
    description: f.description.value.trim(),
    isActive: f.isActive.value === '1',
  };
  UI.setButtonLoading(btn, true);
  try {
    if (id) await Api.put(`/specializations/${id}`, payload);
    else await Api.post('/specializations', payload);
    UI.toast(id ? 'Specialization updated.' : 'Specialization created.');
    UI.closeModal('spec-modal');
    loadSpecs();
  } catch (err) {
    UI.toast(err.message, 'error');
  } finally {
    UI.setButtonLoading(btn, false);
  }
}

async function deleteSpec(id, name) {
  if (!(await UI.confirm({ title: 'Delete Specialization', message: `Delete "${name}"?`, confirmText: 'Delete' }))) return;
  try {
    await Api.del(`/specializations/${id}`);
    UI.toast('Specialization deleted.');
    loadSpecs();
  } catch (err) {
    UI.toast(err.message, 'error');
  }
}
