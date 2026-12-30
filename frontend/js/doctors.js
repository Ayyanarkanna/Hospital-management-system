let currentPage = 1;
let departments = [];
let specializations = [];

document.addEventListener('DOMContentLoaded', async () => {
  const user = await Auth.initShell({
    activePage: 'doctors',
    title: 'Doctor Management',
    subtitle: 'Manage hospital physicians, fees, departments, and availability',
  });
  if (!user) return;

  if (!Auth.hasRole('Admin')) {
    document.getElementById('btn-add-doctor').style.display = 'none';
  }

  await loadLookups();
  document.getElementById('btn-add-doctor').addEventListener('click', openAddModal);
  document.getElementById('doctor-form').addEventListener('submit', saveDoctor);
  document.getElementById('search-input').addEventListener('input', UI.debounce(() => { currentPage = 1; loadDoctors(); }, 300));
  document.getElementById('filter-dept').addEventListener('change', () => { currentPage = 1; loadDoctors(); });
  document.getElementById('filter-status').addEventListener('change', () => { currentPage = 1; loadDoctors(); });
  loadDoctors();
});

async function loadLookups() {
  try {
    const [dRes, sRes] = await Promise.all([
      Api.get('/departments', { all: 'true' }),
      Api.get('/specializations', { all: 'true' }),
    ]);
    departments = dRes.data || [];
    specializations = sRes.data || [];

    const deptOpts = departments.map((d) => `<option value="${d.DepartmentID}">${UI.escapeHtml(d.DepartmentName)}</option>`).join('');
    document.getElementById('filter-dept').innerHTML = `<option value="">All Departments</option>${deptOpts}`;
    document.getElementById('doc-dept').innerHTML = `<option value="">Select Department</option>${deptOpts}`;

    const specOpts = specializations.map((s) => `<option value="${s.SpecializationID}">${UI.escapeHtml(s.SpecializationName)}</option>`).join('');
    document.getElementById('doc-spec').innerHTML = `<option value="">Select Specialization</option>${specOpts}`;
  } catch (err) {
    UI.toast(err.message, 'error');
  }
}

async function loadDoctors() {
  const tbody = document.getElementById('doctors-tbody');
  tbody.innerHTML = UI.loadingRow(8);

  try {
    const res = await Api.get('/doctors', {
      page: currentPage,
      limit: 10,
      search: document.getElementById('search-input').value.trim(),
      departmentId: document.getElementById('filter-dept').value,
      status: document.getElementById('filter-status').value,
    });
    const rows = res.data || [];
    const isAdmin = Auth.hasRole('Admin');

    if (rows.length === 0) {
      tbody.innerHTML = UI.emptyRow(8, 'No doctors found.');
    } else {
      tbody.innerHTML = rows.map((d) => `
        <tr>
          <td><span class="code-pill">${UI.escapeHtml(d.DoctorCode)}</span></td>
          <td><span class="cell-primary">${UI.escapeHtml(d.Name)}</span><span class="cell-sub">${UI.escapeHtml(d.Qualification || d.Email)}</span></td>
          <td>${UI.escapeHtml(d.DepartmentName)}</td>
          <td>${UI.escapeHtml(d.SpecializationName)}</td>
          <td><strong>${UI.formatCurrency(d.ConsultationFee)}</strong></td>
          <td>${UI.escapeHtml(d.Phone)}</td>
          <td>${UI.statusBadge(d.AvailabilityStatus)}</td>
          <td style="text-align:right;">
            ${isAdmin ? `
            <div class="action-group">
              <button type="button" class="btn-icon" title="Edit" onclick='openEditModal(${JSON.stringify(d).replace(/'/g, "&#39;")})'>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
              </button>
              <button type="button" class="btn-icon danger" title="Delete" onclick="deleteDoctor(${d.DoctorID}, '${UI.escapeHtml(d.Name).replace(/'/g, "\\'")}')">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
              </button>
            </div>` : '<span class="cell-sub">View only</span>'}
          </td>
        </tr>`).join('');
    }
    UI.renderPagination('doctors-pagination', res.meta, (p) => { currentPage = p; loadDoctors(); });
  } catch (err) {
    tbody.innerHTML = UI.emptyRow(8, err.message);
  }
}

function openAddModal() {
  document.getElementById('doctor-modal-title').textContent = 'Add New Doctor';
  document.getElementById('doctor-id').value = '';
  document.getElementById('doctor-form').reset();
  UI.openModal('doctor-modal');
}

function openEditModal(d) {
  document.getElementById('doctor-modal-title').textContent = `Edit Doctor (${d.DoctorCode})`;
  document.getElementById('doctor-id').value = d.DoctorID;
  const f = document.getElementById('doctor-form');
  f.name.value = d.Name || '';
  f.qualification.value = d.Qualification || '';
  f.departmentId.value = d.DepartmentID || '';
  f.specializationId.value = d.SpecializationID || '';
  f.phone.value = d.Phone || '';
  f.email.value = d.Email || '';
  f.consultationFee.value = d.ConsultationFee;
  f.availabilityStatus.value = d.AvailabilityStatus || 'Available';
  UI.openModal('doctor-modal');
}

async function saveDoctor(e) {
  e.preventDefault();
  const f = e.target;
  const id = document.getElementById('doctor-id').value;
  const btn = document.getElementById('btn-save-doctor');
  const payload = {
    name: f.name.value.trim(),
    qualification: f.qualification.value.trim(),
    departmentId: Number(f.departmentId.value),
    specializationId: Number(f.specializationId.value),
    phone: f.phone.value.trim(),
    email: f.email.value.trim(),
    consultationFee: Number(f.consultationFee.value),
    availabilityStatus: f.availabilityStatus.value,
  };

  UI.setButtonLoading(btn, true);
  try {
    if (id) {
      await Api.put(`/doctors/${id}`, payload);
      UI.toast('Doctor updated successfully.');
    } else {
      await Api.post('/doctors', payload);
      UI.toast('Doctor added successfully.');
    }
    UI.closeModal('doctor-modal');
    loadDoctors();
  } catch (err) {
    UI.toast(err.message, 'error');
  } finally {
    UI.setButtonLoading(btn, false);
  }
}

async function deleteDoctor(id, name) {
  const ok = await UI.confirm({
    title: 'Delete Doctor',
    message: `Are you sure you want to delete ${name}?`,
    confirmText: 'Delete',
  });
  if (!ok) return;
  try {
    await Api.del(`/doctors/${id}`);
    UI.toast('Doctor deleted successfully.');
    loadDoctors();
  } catch (err) {
    UI.toast(err.message, 'error');
  }
}
