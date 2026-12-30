let currentPage = 1;
let currentUser = null;

document.addEventListener('DOMContentLoaded', async () => {
  currentUser = await Auth.initShell({
    activePage: 'patients',
    title: 'Patient Management',
    subtitle: 'Register, search, update, and view complete patient medical history',
  });
  if (!currentUser) return;

  if (!Auth.hasRole('Admin', 'Receptionist')) {
    document.getElementById('btn-add-patient').style.display = 'none';
  }

  document.getElementById('btn-add-patient').addEventListener('click', openAddModal);
  document.getElementById('patient-form').addEventListener('submit', savePatient);
  document.getElementById('search-input').addEventListener('input', UI.debounce(() => { currentPage = 1; loadPatients(); }, 300));
  document.getElementById('filter-gender').addEventListener('change', () => { currentPage = 1; loadPatients(); });
  document.getElementById('filter-blood').addEventListener('change', () => { currentPage = 1; loadPatients(); });

  loadPatients();
});

async function loadPatients() {
  const tbody = document.getElementById('patients-tbody');
  tbody.innerHTML = UI.loadingRow(8);

  try {
    const res = await Api.get('/patients', {
      page: currentPage,
      limit: 10,
      search: document.getElementById('search-input').value.trim(),
      gender: document.getElementById('filter-gender').value,
      bloodGroup: document.getElementById('filter-blood').value,
    });

    const rows = res.data || [];
    if (rows.length === 0) {
      tbody.innerHTML = UI.emptyRow(8, 'No patients found.');
    } else {
      const canEdit = Auth.hasRole('Admin', 'Receptionist');
      const canDelete = Auth.hasRole('Admin');
      tbody.innerHTML = rows.map((p) => `
        <tr>
          <td><span class="code-pill">${UI.escapeHtml(p.PatientCode)}</span></td>
          <td><span class="cell-primary">${UI.escapeHtml(p.FullName)}</span><span class="cell-sub">${UI.escapeHtml(p.Email || 'No email')}</span></td>
          <td>${p.Age !== null ? p.Age + ' yrs' : '—'} / ${UI.escapeHtml(p.Gender)}</td>
          <td><span class="badge badge-danger">${UI.escapeHtml(p.BloodGroup)}</span></td>
          <td>${UI.escapeHtml(p.Phone)}</td>
          <td>${UI.formatDate(p.RegistrationDate)}</td>
          <td>${p.ActiveAdmissionCount > 0 ? '<span class="badge badge-info">Admitted</span>' : UI.statusBadge(p.IsActive ? 'Active' : 'Inactive')}</td>
          <td style="text-align:right;">
            <div class="action-group">
              <button type="button" class="btn-icon teal" title="View Medical History" onclick="viewHistory(${p.PatientID})">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
              </button>
              ${canEdit ? `<button type="button" class="btn-icon" title="Edit" onclick='openEditModal(${JSON.stringify(p).replace(/'/g, "&#39;")})'>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
              </button>` : ''}
              ${canDelete ? `<button type="button" class="btn-icon danger" title="Delete" onclick="deletePatient(${p.PatientID}, '${UI.escapeHtml(p.FullName).replace(/'/g, "\\'")}')">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
              </button>` : ''}
            </div>
          </td>
        </tr>`).join('');
    }
    UI.renderPagination('patients-pagination', res.meta, (p) => { currentPage = p; loadPatients(); });
  } catch (err) {
    tbody.innerHTML = UI.emptyRow(8, err.message);
    UI.toast(err.message, 'error');
  }
}

function openAddModal() {
  document.getElementById('patient-modal-title').textContent = 'Register New Patient';
  document.getElementById('patient-id').value = '';
  document.getElementById('patient-form').reset();
  UI.openModal('patient-modal');
}

function openEditModal(p) {
  document.getElementById('patient-modal-title').textContent = `Edit Patient (${p.PatientCode})`;
  document.getElementById('patient-id').value = p.PatientID;
  const f = document.getElementById('patient-form');
  f.fullName.value = p.FullName || '';
  f.dateOfBirth.value = UI.toDateInput(p.DateOfBirth);
  f.gender.value = p.Gender || '';
  f.bloodGroup.value = p.BloodGroup || 'Unknown';
  f.phone.value = p.Phone || '';
  f.email.value = p.Email || '';
  f.address.value = p.Address || '';
  f.emergencyContactName.value = p.EmergencyContactName || '';
  f.emergencyContactPhone.value = p.EmergencyContactPhone || '';
  UI.openModal('patient-modal');
}

async function savePatient(e) {
  e.preventDefault();
  const f = e.target;
  const id = document.getElementById('patient-id').value;
  const btn = document.getElementById('btn-save-patient');

  const payload = {
    fullName: f.fullName.value.trim(),
    dateOfBirth: f.dateOfBirth.value,
    gender: f.gender.value,
    bloodGroup: f.bloodGroup.value,
    phone: f.phone.value.trim(),
    email: f.email.value.trim(),
    address: f.address.value.trim(),
    emergencyContactName: f.emergencyContactName.value.trim(),
    emergencyContactPhone: f.emergencyContactPhone.value.trim(),
  };

  UI.setButtonLoading(btn, true, 'Saving...');
  try {
    if (id) {
      await Api.put(`/patients/${id}`, payload);
      UI.toast('Patient updated successfully.');
    } else {
      const res = await Api.post('/patients', payload);
      UI.toast(`Patient registered with ID ${res.data.PatientCode}.`);
    }
    UI.closeModal('patient-modal');
    loadPatients();
  } catch (err) {
    UI.toast(err.message, 'error');
  } finally {
    UI.setButtonLoading(btn, false);
  }
}

async function deletePatient(id, name) {
  const ok = await UI.confirm({
    title: 'Delete / Deactivate Patient',
    message: `Are you sure you want to delete ${name}? If linked medical records exist, the patient will be safely deactivated.`,
    confirmText: 'Proceed',
  });
  if (!ok) return;
  try {
    const res = await Api.del(`/patients/${id}`);
    UI.toast(res.message, 'success');
    loadPatients();
  } catch (err) {
    UI.toast(err.message, 'error');
  }
}

async function viewHistory(patientId) {
  const body = document.getElementById('history-body');
  body.innerHTML = '<div class="loading-bar"><div class="spinner"></div> Loading patient history...</div>';
  UI.openModal('history-modal');

  try {
    const res = await Api.get(`/patients/${patientId}/history`);
    const { patient, appointments, consultations, prescriptions, labTests, admissions, bills, discharges } = res.data;

    body.innerHTML = `
      <div class="doc-preview">
        <div class="doc-header">
          <div class="doc-brand">
            <img src="/assets/logo.svg" alt="MediCare" />
            <div><h2>MediCare HMS</h2><p>Comprehensive Patient Medical History</p></div>
          </div>
          <div style="text-align:right;">
            <div class="code-pill" style="font-size:0.95rem;">${UI.escapeHtml(patient.PatientCode)}</div>
            <div class="cell-sub" style="margin-top:4px;">Registered: ${UI.formatDate(patient.RegistrationDate)}</div>
          </div>
        </div>
        <div class="doc-meta-grid">
          <div><strong>Name:</strong> ${UI.escapeHtml(patient.FullName)}<br/><strong>Age / Gender:</strong> ${patient.Age} yrs / ${UI.escapeHtml(patient.Gender)}<br/><strong>Blood Group:</strong> ${UI.escapeHtml(patient.BloodGroup)}</div>
          <div><strong>Phone:</strong> ${UI.escapeHtml(patient.Phone)}<br/><strong>Email:</strong> ${UI.escapeHtml(patient.Email || '—')}<br/><strong>Address:</strong> ${UI.escapeHtml(patient.Address)}</div>
        </div>

        <h4 style="margin:14px 0 6px;color:var(--primary-dark);">Consultations (${consultations.length})</h4>
        ${consultations.length === 0 ? '<p class="cell-sub">No consultations recorded.</p>' : `
          <table class="data-table"><thead><tr><th>Date</th><th>Doctor</th><th>Symptoms</th><th>Diagnosis</th></tr></thead><tbody>
          ${consultations.map((c) => `<tr><td>${UI.formatDate(c.ConsultationDate)}</td><td>${UI.escapeHtml(c.DoctorName)}</td><td>${UI.escapeHtml(c.Symptoms)}</td><td>${UI.escapeHtml(c.Diagnosis)}</td></tr>`).join('')}
          </tbody></table>`}

        <h4 style="margin:16px 0 6px;color:var(--primary-dark);">Prescriptions (${prescriptions.length})</h4>
        ${prescriptions.length === 0 ? '<p class="cell-sub">No prescriptions recorded.</p>' : prescriptions.map((pr) => `
          <div style="border:1px solid var(--border);border-radius:8px;padding:10px 12px;margin-bottom:8px;">
            <div style="display:flex;justify-content:space-between;"><strong>${UI.escapeHtml(pr.PrescriptionCode)}</strong> ${UI.statusBadge(pr.DispenseStatus)}</div>
            <span class="cell-sub">${UI.formatDate(pr.PrescriptionDate)} &bull; ${UI.escapeHtml(pr.DoctorName)}</span>
            <ul style="margin:6px 0 0 18px;font-size:0.84rem;">
              ${(pr.items || []).map((i) => `<li><strong>${UI.escapeHtml(i.MedicineName)}</strong> — ${UI.escapeHtml(i.Dosage)}, ${UI.escapeHtml(i.Frequency)} for ${i.DurationDays} days (Qty: ${i.Quantity})</li>`).join('')}
            </ul>
          </div>`).join('')}

        <h4 style="margin:16px 0 6px;color:var(--primary-dark);">Laboratory Tests (${labTests.length})</h4>
        ${labTests.length === 0 ? '<p class="cell-sub">No laboratory tests ordered.</p>' : `
          <table class="data-table"><thead><tr><th>Order</th><th>Test</th><th>Result</th><th>Status</th></tr></thead><tbody>
          ${labTests.map((t) => `<tr><td>${UI.escapeHtml(t.LabOrderCode)}</td><td>${UI.escapeHtml(t.TestName)}</td><td>${UI.escapeHtml(t.ResultValue || 'Pending')} ${UI.escapeHtml(t.Unit || '')}</td><td>${UI.statusBadge(t.Status)}</td></tr>`).join('')}
          </tbody></table>`}

        <h4 style="margin:16px 0 6px;color:var(--primary-dark);">Admissions &amp; Discharges (${admissions.length})</h4>
        ${admissions.length === 0 ? '<p class="cell-sub">No inpatient admissions.</p>' : `
          <table class="data-table"><thead><tr><th>Code</th><th>Room / Bed</th><th>Admitted</th><th>Discharged</th><th>Status</th></tr></thead><tbody>
          ${admissions.map((a) => `<tr><td>${UI.escapeHtml(a.AdmissionCode)}</td><td>${UI.escapeHtml(a.RoomNumber)} (${UI.escapeHtml(a.RoomType)}) / ${UI.escapeHtml(a.BedNumber)}</td><td>${UI.formatDate(a.AdmissionDate)}</td><td>${UI.formatDate(a.DischargeDate)}</td><td>${UI.statusBadge(a.Status)}</td></tr>`).join('')}
          </tbody></table>`}

        <h4 style="margin:16px 0 6px;color:var(--primary-dark);">Appointments (${appointments.length}) &amp; Invoices (${bills.length})</h4>
        <p class="cell-sub">Total Appointments: ${appointments.length} &bull; Total Invoices: ${bills.length} &bull; Discharges: ${discharges.length}</p>
      </div>
    `;
  } catch (err) {
    body.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(err.message)}</div>`;
  }
}
