let currentPage = 1;
let openAppts = [];

document.addEventListener('DOMContentLoaded', async () => {
  const user = await Auth.initShell({
    activePage: 'consultations',
    title: 'Doctor Consultations',
    subtitle: 'Record symptoms, diagnoses, vitals, and complete consultations',
  });
  if (!user) return;

  if (!Auth.hasRole('Admin', 'Doctor')) {
    document.getElementById('btn-add-cons').style.display = 'none';
  }

  document.getElementById('btn-add-cons').addEventListener('click', () => openCreateModal());
  document.getElementById('cons-appt').addEventListener('change', showSelectedApptInfo);
  document.getElementById('cons-form').addEventListener('submit', saveConsultation);
  document.getElementById('search-input').addEventListener('input', UI.debounce(() => { currentPage = 1; loadConsultations(); }, 300));

  await loadOpenAppointments();
  await loadConsultations();

  const urlAppt = new URLSearchParams(window.location.search).get('appointmentId');
  if (urlAppt && Auth.hasRole('Admin', 'Doctor')) {
    openCreateModal(Number(urlAppt));
  }
});

async function loadOpenAppointments() {
  try {
    const res = await Api.get('/appointments', { all: 'true' });
    openAppts = (res.data || []).filter((a) => !a.ConsultationID && a.Status !== 'Cancelled');
    document.getElementById('cons-appt').innerHTML =
      '<option value="">Select Appointment</option>' +
      openAppts.map((a) => `<option value="${a.AppointmentID}">${UI.escapeHtml(a.AppointmentCode)} — ${UI.escapeHtml(a.PatientName)} (${UI.escapeHtml(a.DoctorName)}, ${UI.formatDateTime(a.AppointmentDate)})</option>`).join('');
  } catch (err) {
    UI.toast(err.message, 'error');
  }
}

function showSelectedApptInfo() {
  const id = Number(document.getElementById('cons-appt').value);
  const box = document.getElementById('cons-patient-preview');
  const appt = openAppts.find((a) => a.AppointmentID === id);
  if (!appt) {
    box.style.display = 'none';
    return;
  }
  box.style.display = 'flex';
  box.innerHTML = `Patient: <strong>${UI.escapeHtml(appt.PatientName)}</strong> (${UI.escapeHtml(appt.PatientCode)}) &bull; Dept: ${UI.escapeHtml(appt.DepartmentName)} &bull; Reason: ${UI.escapeHtml(appt.Reason || 'General Checkup')}`;
}

async function loadConsultations() {
  const tbody = document.getElementById('cons-tbody');
  tbody.innerHTML = UI.loadingRow(8);
  try {
    const res = await Api.get('/consultations', {
      page: currentPage,
      limit: 10,
      search: document.getElementById('search-input').value.trim(),
    });
    const rows = res.data || [];
    const canEdit = Auth.hasRole('Admin', 'Doctor');
    if (rows.length === 0) {
      tbody.innerHTML = UI.emptyRow(8, 'No consultations recorded yet.');
    } else {
      tbody.innerHTML = rows.map((c) => `
        <tr>
          <td><span class="code-pill">${UI.escapeHtml(c.AppointmentCode)}</span></td>
          <td><span class="cell-primary">${UI.escapeHtml(c.PatientName)}</span><span class="cell-sub">${UI.escapeHtml(c.PatientCode)}</span></td>
          <td>${UI.escapeHtml(c.DoctorName)}</td>
          <td style="max-width:200px;">${UI.escapeHtml(c.Symptoms)}</td>
          <td style="max-width:200px;"><strong>${UI.escapeHtml(c.Diagnosis)}</strong></td>
          <td>${UI.formatDate(c.ConsultationDate)}</td>
          <td>${UI.statusBadge(c.Status)}</td>
          <td style="text-align:right;">
            <div class="action-group">
              ${canEdit ? `<a href="/prescriptions.html?consultationId=${c.ConsultationID}" class="btn btn-teal btn-sm">+ Rx</a>
              <button type="button" class="btn-icon" title="Edit" onclick='openEditModal(${JSON.stringify(c).replace(/'/g, "&#39;")})'><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>` : '<span class="cell-sub">View only</span>'}
            </div>
          </td>
        </tr>`).join('');
    }
    UI.renderPagination('cons-pagination', res.meta, (p) => { currentPage = p; loadConsultations(); });
  } catch (err) {
    tbody.innerHTML = UI.emptyRow(8, err.message);
  }
}

async function openCreateModal(preselectApptId = null) {
  await loadOpenAppointments();
  document.getElementById('cons-modal-title').textContent = 'Record Doctor Consultation';
  document.getElementById('cons-id').value = '';
  document.getElementById('cons-form').reset();
  document.getElementById('cons-appt-group').style.display = 'flex';
  document.getElementById('cons-appt').required = true;
  if (preselectApptId) {
    document.getElementById('cons-appt').value = String(preselectApptId);
    showSelectedApptInfo();
  } else {
    document.getElementById('cons-patient-preview').style.display = 'none';
  }
  UI.openModal('cons-modal');
}

function openEditModal(c) {
  document.getElementById('cons-modal-title').textContent = `Edit Consultation (${c.AppointmentCode})`;
  document.getElementById('cons-id').value = c.ConsultationID;
  document.getElementById('cons-appt-group').style.display = 'none';
  document.getElementById('cons-appt').required = false;
  const f = document.getElementById('cons-form');
  f.symptoms.value = c.Symptoms || '';
  f.diagnosis.value = c.Diagnosis || '';
  f.vitalSigns.value = c.VitalSigns || '';
  f.followUpDate.value = UI.toDateInput(c.FollowUpDate);
  f.consultationNotes.value = c.ConsultationNotes || '';
  f.status.value = c.Status || 'Completed';
  UI.openModal('cons-modal');
}

async function saveConsultation(e) {
  e.preventDefault();
  const f = e.target;
  const id = document.getElementById('cons-id').value;
  const btn = document.getElementById('btn-save-cons');

  const payload = {
    appointmentId: id ? undefined : Number(f.appointmentId.value),
    symptoms: f.symptoms.value.trim(),
    diagnosis: f.diagnosis.value.trim(),
    vitalSigns: f.vitalSigns.value.trim(),
    followUpDate: f.followUpDate.value || null,
    consultationNotes: f.consultationNotes.value.trim(),
    status: f.status.value,
  };

  UI.setButtonLoading(btn, true);
  try {
    if (id) {
      await Api.put(`/consultations/${id}`, payload);
      UI.toast('Consultation updated.');
    } else {
      await Api.post('/consultations', payload);
      UI.toast('Consultation recorded and appointment completed.');
    }
    UI.closeModal('cons-modal');
    await loadOpenAppointments();
    loadConsultations();
  } catch (err) {
    UI.toast(err.message, 'error');
  } finally {
    UI.setButtonLoading(btn, false);
  }
}
