let currentPage = 1;
let allDoctors = [];

document.addEventListener('DOMContentLoaded', async () => {
  const user = await Auth.initShell({
    activePage: 'appointments',
    title: 'Appointment Management',
    subtitle: 'Book, confirm, track, and prevent conflicting doctor time slots',
  });
  if (!user) return;

  if (!Auth.hasRole('Admin', 'Receptionist')) {
    document.getElementById('btn-book-appt').style.display = 'none';
  }

  await loadLookups();
  document.getElementById('btn-book-appt').addEventListener('click', () => {
    document.getElementById('appt-form').reset();
    document.getElementById('appt-date').value = UI.toDateTimeLocalInput();
    filterDoctorsByDept();
    UI.openModal('appt-modal');
  });
  document.getElementById('appt-dept').addEventListener('change', filterDoctorsByDept);
  document.getElementById('appt-form').addEventListener('submit', bookAppointment);
  document.getElementById('search-input').addEventListener('input', UI.debounce(() => { currentPage = 1; loadAppointments(); }, 300));
  document.getElementById('filter-status').addEventListener('change', () => { currentPage = 1; loadAppointments(); });
  document.getElementById('filter-date').addEventListener('change', () => { currentPage = 1; loadAppointments(); });

  loadAppointments();
});

async function loadLookups() {
  try {
    const [pRes, dRes, docRes] = await Promise.all([
      Api.get('/patients', { all: 'true' }),
      Api.get('/departments', { all: 'true' }),
      Api.get('/doctors', { all: 'true' }),
    ]);
    const patients = pRes.data || [];
    const depts = dRes.data || [];
    allDoctors = docRes.data || [];

    document.getElementById('appt-patient').innerHTML =
      '<option value="">Select Patient</option>' +
      patients.map((p) => `<option value="${p.PatientID}">${UI.escapeHtml(p.FullName)} (${UI.escapeHtml(p.PatientCode)})</option>`).join('');

    document.getElementById('appt-dept').innerHTML =
      '<option value="">Select Department</option>' +
      depts.map((d) => `<option value="${d.DepartmentID}">${UI.escapeHtml(d.DepartmentName)}</option>`).join('');

    filterDoctorsByDept();
  } catch (err) {
    UI.toast(err.message, 'error');
  }
}

function filterDoctorsByDept() {
  const deptId = Number(document.getElementById('appt-dept').value);
  const filtered = deptId ? allDoctors.filter((d) => d.DepartmentID === deptId && d.AvailabilityStatus !== 'Inactive') : allDoctors.filter((d) => d.AvailabilityStatus !== 'Inactive');
  document.getElementById('appt-doctor').innerHTML =
    '<option value="">Select Doctor</option>' +
    filtered.map((d) => `<option value="${d.DoctorID}">${UI.escapeHtml(d.Name)} — ${UI.formatCurrency(d.ConsultationFee)}</option>`).join('');
}

async function loadAppointments() {
  const tbody = document.getElementById('appt-tbody');
  tbody.innerHTML = UI.loadingRow(7);
  try {
    const res = await Api.get('/appointments', {
      page: currentPage,
      limit: 10,
      search: document.getElementById('search-input').value.trim(),
      status: document.getElementById('filter-status').value,
      date: document.getElementById('filter-date').value,
    });
    const rows = res.data || [];
    if (rows.length === 0) {
      tbody.innerHTML = UI.emptyRow(7, 'No appointments found.');
    } else {
      tbody.innerHTML = rows.map((a) => `
        <tr>
          <td><span class="code-pill">${UI.escapeHtml(a.AppointmentCode)}</span></td>
          <td><span class="cell-primary">${UI.escapeHtml(a.PatientName)}</span><span class="cell-sub">${UI.escapeHtml(a.PatientCode)}</span></td>
          <td>${UI.escapeHtml(a.DepartmentName)}</td>
          <td>${UI.escapeHtml(a.DoctorName)}<span class="cell-sub">${UI.formatCurrency(a.ConsultationFee)}</span></td>
          <td>${UI.formatDateTime(a.AppointmentDate)}</td>
          <td>${UI.statusBadge(a.Status)}</td>
          <td style="text-align:right;">
            <div class="action-group">
              ${a.Status === 'Scheduled' ? `<button type="button" class="btn btn-teal btn-sm" onclick="updateStatus(${a.AppointmentID}, 'Confirmed')">Confirm</button>` : ''}
              ${(a.Status === 'Scheduled' || a.Status === 'Confirmed') && Auth.hasRole('Admin', 'Doctor') ? `<a href="/consultations.html?appointmentId=${a.AppointmentID}" class="btn btn-primary btn-sm">Consult</a>` : ''}
              ${a.Status !== 'Cancelled' && a.Status !== 'Completed' ? `<button type="button" class="btn btn-secondary btn-sm" onclick="updateStatus(${a.AppointmentID}, 'Cancelled')">Cancel</button>` : ''}
              ${Auth.hasRole('Admin') && !a.ConsultationID ? `<button type="button" class="btn-icon danger" title="Delete" onclick="deleteAppt(${a.AppointmentID})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg></button>` : ''}
            </div>
          </td>
        </tr>`).join('');
    }
    UI.renderPagination('appt-pagination', res.meta, (p) => { currentPage = p; loadAppointments(); });
  } catch (err) {
    tbody.innerHTML = UI.emptyRow(7, err.message);
  }
}

async function bookAppointment(e) {
  e.preventDefault();
  const f = e.target;
  const btn = document.getElementById('btn-save-appt');
  UI.setButtonLoading(btn, true, 'Booking...');
  try {
    await Api.post('/appointments', {
      patientId: Number(f.patientId.value),
      departmentId: Number(f.departmentId.value),
      doctorId: Number(f.doctorId.value),
      appointmentDate: f.appointmentDate.value,
      status: f.status.value,
      reason: f.reason.value.trim(),
    });
    UI.toast('Appointment booked successfully!');
    UI.closeModal('appt-modal');
    loadAppointments();
  } catch (err) {
    UI.toast(err.message, 'error');
  } finally {
    UI.setButtonLoading(btn, false);
  }
}

async function updateStatus(id, status) {
  if (status === 'Cancelled') {
    const ok = await UI.confirm({ title: 'Cancel Appointment', message: 'Cancel this appointment and free the doctor slot?', confirmText: 'Cancel Appointment' });
    if (!ok) return;
  }
  try {
    await Api.patch(`/appointments/${id}/status`, { status });
    UI.toast(`Appointment marked as ${status}.`);
    loadAppointments();
  } catch (err) {
    UI.toast(err.message, 'error');
  }
}

async function deleteAppt(id) {
  if (!(await UI.confirm({ title: 'Delete Appointment', message: 'Permanently delete this appointment?', confirmText: 'Delete' }))) return;
  try {
    await Api.del(`/appointments/${id}`);
    UI.toast('Appointment deleted.');
    loadAppointments();
  } catch (err) {
    UI.toast(err.message, 'error');
  }
}
