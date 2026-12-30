let currentPage = 1;

document.addEventListener('DOMContentLoaded', async () => {
  const user = await Auth.initShell({
    activePage: 'admissions',
    title: 'Patient Admissions',
    subtitle: 'Admit patients, allocate available beds, and track inpatient stays',
  });
  if (!user) return;
  if (!Auth.hasRole('Admin', 'Receptionist')) {
    document.getElementById('btn-admit').style.display = 'none';
  }

  document.getElementById('btn-admit').addEventListener('click', openAdmitModal);
  document.getElementById('adm-form').addEventListener('submit', saveAdmission);
  document.getElementById('search-input').addEventListener('input', UI.debounce(() => { currentPage = 1; loadAdmissions(); }, 300));
  document.getElementById('filter-status').addEventListener('change', () => { currentPage = 1; loadAdmissions(); });
  loadAdmissions();
});

async function openAdmitModal() {
  document.getElementById('adm-form').reset();
  document.getElementById('adm-date').value = UI.toDateTimeLocalInput();
  try {
    const [pRes, dRes, bRes] = await Promise.all([
      Api.get('/patients', { all: 'true' }),
      Api.get('/doctors', { all: 'true' }),
      Api.get('/rooms/available-beds'),
    ]);
    document.getElementById('adm-patient').innerHTML =
      '<option value="">Select Patient</option>' +
      (pRes.data || []).map((p) => `<option value="${p.PatientID}">${UI.escapeHtml(p.FullName)} (${UI.escapeHtml(p.PatientCode)})</option>`).join('');
    document.getElementById('adm-doctor').innerHTML =
      '<option value="">Select Doctor</option>' +
      (dRes.data || []).map((d) => `<option value="${d.DoctorID}">${UI.escapeHtml(d.Name)} (${UI.escapeHtml(d.DepartmentName)})</option>`).join('');
    const beds = bRes.data || [];
    document.getElementById('adm-bed').innerHTML = beds.length
      ? '<option value="">Select Available Bed</option>' +
        beds.map((b) => `<option value="${b.BedID}">${UI.escapeHtml(b.RoomType)} — Room ${UI.escapeHtml(b.RoomNumber)} / Bed ${UI.escapeHtml(b.BedNumber)} (${UI.formatCurrency(b.ChargePerDay)}/day)</option>`).join('')
      : '<option value="">No available beds</option>';
    UI.openModal('adm-modal');
  } catch (err) {
    UI.toast(err.message, 'error');
  }
}

async function saveAdmission(e) {
  e.preventDefault();
  const f = e.target;
  const btn = document.getElementById('btn-save-adm');
  UI.setButtonLoading(btn, true, 'Admitting...');
  try {
    await Api.post('/admissions', {
      patientId: Number(f.patientId.value),
      doctorId: Number(f.doctorId.value),
      bedId: Number(f.bedId.value),
      admissionDate: f.admissionDate.value || null,
      admissionCharge: Number(f.admissionCharge.value || 0),
      reasonForAdmission: f.reasonForAdmission.value.trim(),
    });
    UI.toast('Patient admitted and bed allocated.');
    UI.closeModal('adm-modal');
    loadAdmissions();
  } catch (err) {
    UI.toast(err.message, 'error');
  } finally {
    UI.setButtonLoading(btn, false);
  }
}

async function loadAdmissions() {
  const tbody = document.getElementById('adm-tbody');
  tbody.innerHTML = UI.loadingRow(8);
  try {
    const res = await Api.get('/admissions', {
      page: currentPage,
      limit: 10,
      search: document.getElementById('search-input').value.trim(),
      status: document.getElementById('filter-status').value,
    });
    const rows = res.data || [];
    if (rows.length === 0) {
      tbody.innerHTML = UI.emptyRow(8, 'No admissions found.');
    } else {
      tbody.innerHTML = rows.map((a) => `
        <tr>
          <td><span class="code-pill">${UI.escapeHtml(a.AdmissionCode)}</span></td>
          <td><span class="cell-primary">${UI.escapeHtml(a.PatientName)}</span><span class="cell-sub">${UI.escapeHtml(a.PatientCode)}</span></td>
          <td>${UI.escapeHtml(a.DoctorName)}</td>
          <td><strong>${UI.escapeHtml(a.RoomNumber)} / ${UI.escapeHtml(a.BedNumber)}</strong><span class="cell-sub">${UI.escapeHtml(a.RoomType)} (${UI.formatCurrency(a.ChargePerDay)}/day)</span></td>
          <td>${UI.formatDateTime(a.AdmissionDate)}</td>
          <td>${a.StayDays} day(s)</td>
          <td>${UI.statusBadge(a.Status)}</td>
          <td style="text-align:right;">
            <div class="action-group">
              ${a.Status === 'Admitted' ? `<a href="/discharges.html?admissionId=${a.AdmissionID}" class="btn btn-teal btn-sm">Discharge</a>` : `<span class="cell-sub">${UI.formatDate(a.DischargeDate)}</span>`}
            </div>
          </td>
        </tr>`).join('');
    }
    UI.renderPagination('adm-pagination', res.meta, (p) => { currentPage = p; loadAdmissions(); });
  } catch (err) {
    tbody.innerHTML = UI.emptyRow(8, err.message);
  }
}
