let currentPage = 1;

document.addEventListener('DOMContentLoaded', async () => {
  const user = await Auth.initShell({
    activePage: 'discharges',
    title: 'Discharge Management',
    subtitle: 'Complete patient discharge, release allocated beds, and print discharge summaries',
  });
  if (!user) return;

  document.getElementById('btn-new-discharge').addEventListener('click', () => openDischargeModal());
  document.getElementById('dis-form').addEventListener('submit', saveDischarge);
  document.getElementById('search-input').addEventListener('input', UI.debounce(() => { currentPage = 1; loadDischarges(); }, 300));

  await loadDischarges();

  const urlAdm = new URLSearchParams(window.location.search).get('admissionId');
  if (urlAdm) {
    openDischargeModal(Number(urlAdm));
  }
});

async function openDischargeModal(preselectAdmId = null) {
  document.getElementById('dis-form').reset();
  document.getElementById('dis-date').value = UI.toDateTimeLocalInput();
  try {
    const res = await Api.get('/admissions', { status: 'Admitted', all: 'true' });
    const list = res.data || [];
    document.getElementById('dis-admission').innerHTML = list.length
      ? '<option value="">Select Admitted Patient</option>' +
        list.map((a) => `<option value="${a.AdmissionID}">${UI.escapeHtml(a.AdmissionCode)} — ${UI.escapeHtml(a.PatientName)} | Room ${UI.escapeHtml(a.RoomNumber)}/${UI.escapeHtml(a.BedNumber)} (${a.StayDays} day(s))</option>`).join('')
      : '<option value="">No active admissions to discharge</option>';
    if (preselectAdmId) {
      document.getElementById('dis-admission').value = String(preselectAdmId);
    }
    UI.openModal('dis-modal');
  } catch (err) {
    UI.toast(err.message, 'error');
  }
}

async function saveDischarge(e) {
  e.preventDefault();
  const f = e.target;
  const btn = document.getElementById('btn-save-dis');
  UI.setButtonLoading(btn, true, 'Discharging...');
  try {
    const res = await Api.post('/discharges', {
      admissionId: Number(f.admissionId.value),
      dischargeDate: f.dischargeDate.value || null,
      conditionAtDischarge: f.conditionAtDischarge.value,
      finalDiagnosis: f.finalDiagnosis.value.trim(),
      treatmentSummary: f.treatmentSummary.value.trim(),
      dischargeInstructions: f.dischargeInstructions.value.trim(),
      generateFinalBill: document.getElementById('dis-gen-bill').checked,
      additionalCharges: Number(f.additionalCharges.value || 0),
      discount: Number(f.discount.value || 0),
    });
    UI.toast('Patient discharged and bed released!');
    UI.closeModal('dis-modal');
    loadDischarges();
    viewSummary(res.data.DischargeID);
  } catch (err) {
    UI.toast(err.message, 'error');
  } finally {
    UI.setButtonLoading(btn, false);
  }
}

async function loadDischarges() {
  const tbody = document.getElementById('dis-tbody');
  tbody.innerHTML = UI.loadingRow(8);
  try {
    const res = await Api.get('/discharges', {
      page: currentPage,
      limit: 10,
      search: document.getElementById('search-input').value.trim(),
    });
    const rows = res.data || [];
    if (rows.length === 0) {
      tbody.innerHTML = UI.emptyRow(8, 'No discharges recorded yet.');
    } else {
      tbody.innerHTML = rows.map((d) => `
        <tr>
          <td><span class="code-pill">${UI.escapeHtml(d.DischargeCode)}</span></td>
          <td><span class="cell-primary">${UI.escapeHtml(d.PatientName)}</span><span class="cell-sub">${UI.escapeHtml(d.AdmissionCode)}</span></td>
          <td>${UI.escapeHtml(d.RoomNumber)} / ${UI.escapeHtml(d.BedNumber)}<span class="cell-sub">${UI.escapeHtml(d.RoomType)}</span></td>
          <td>${UI.escapeHtml(d.DoctorName)}</td>
          <td>${UI.formatDateTime(d.DischargeDate)}</td>
          <td>${UI.statusBadge(d.ConditionAtDischarge)}</td>
          <td>${d.InvoiceNumber ? `<strong>${UI.formatCurrency(d.FinalAmount)}</strong><span class="cell-sub">${UI.escapeHtml(d.InvoiceNumber)}</span>` : '<span class="cell-sub">No bill</span>'}</td>
          <td style="text-align:right;">
            <button type="button" class="btn btn-secondary btn-sm" onclick="viewSummary(${d.DischargeID})">Summary / Print</button>
          </td>
        </tr>`).join('');
    }
    UI.renderPagination('dis-pagination', res.meta, (p) => { currentPage = p; loadDischarges(); });
  } catch (err) {
    tbody.innerHTML = UI.emptyRow(8, err.message);
  }
}

async function viewSummary(id) {
  const body = document.getElementById('dis-view-body');
  body.innerHTML = '<div class="loading-bar"><div class="spinner"></div> Loading discharge summary...</div>';
  UI.openModal('dis-view-modal');
  try {
    const res = await Api.get(`/discharges/${id}`);
    const d = res.data;
    body.innerHTML = `
      <div class="doc-preview">
        <div class="doc-header">
          <div class="doc-brand"><img src="/assets/logo.svg" alt="MediCare" /><div><h2>MediCare HMS</h2><p>Official Patient Discharge Summary</p></div></div>
          <div style="text-align:right;"><span class="code-pill" style="font-size:0.95rem;">${UI.escapeHtml(d.DischargeCode)}</span><div class="cell-sub" style="margin-top:4px;">Discharged: ${UI.formatDateTime(d.DischargeDate)}</div><div>${UI.statusBadge(d.ConditionAtDischarge)}</div></div>
        </div>
        <div class="doc-meta-grid">
          <div><strong>Patient:</strong> ${UI.escapeHtml(d.PatientName)} (${UI.escapeHtml(d.PatientCode)})<br/><strong>Gender / Blood:</strong> ${UI.escapeHtml(d.Gender)} / ${UI.escapeHtml(d.BloodGroup)}<br/><strong>Phone:</strong> ${UI.escapeHtml(d.PatientPhone)}</div>
          <div><strong>Admission ID:</strong> ${UI.escapeHtml(d.AdmissionCode)}<br/><strong>Admitted:</strong> ${UI.formatDateTime(d.AdmissionDate)}<br/><strong>Room / Bed:</strong> ${UI.escapeHtml(d.RoomNumber)} (${UI.escapeHtml(d.RoomType)}) / ${UI.escapeHtml(d.BedNumber)}</div>
        </div>
        <div style="display:grid;gap:12px;">
          <div><h4 style="color:var(--primary-dark);margin-bottom:4px;">Attending Physician</h4><p>${UI.escapeHtml(d.DoctorName)} — ${UI.escapeHtml(d.DepartmentName)}</p></div>
          <div><h4 style="color:var(--primary-dark);margin-bottom:4px;">Reason for Admission</h4><p>${UI.escapeHtml(d.ReasonForAdmission)}</p></div>
          <div><h4 style="color:var(--primary-dark);margin-bottom:4px;">Final Diagnosis</h4><p>${UI.escapeHtml(d.FinalDiagnosis)}</p></div>
          <div><h4 style="color:var(--primary-dark);margin-bottom:4px;">Treatment Summary</h4><p>${UI.escapeHtml(d.TreatmentSummary)}</p></div>
          ${d.DischargeInstructions ? `<div><h4 style="color:var(--primary-dark);margin-bottom:4px;">Discharge Instructions &amp; Follow-up</h4><p>${UI.escapeHtml(d.DischargeInstructions)}</p></div>` : ''}
          ${d.InvoiceNumber ? `<div style="padding:12px;background:var(--surface-alt);border-radius:8px;"><strong>Final Hospital Bill:</strong> ${UI.escapeHtml(d.InvoiceNumber)} &bull; Total: <strong>${UI.formatCurrency(d.FinalAmount)}</strong> &bull; Paid: ${UI.formatCurrency(d.PaidAmount)} &bull; Status: ${UI.statusBadge(d.PaymentStatus)}</div>` : ''}
        </div>
        <div style="margin-top:34px;display:flex;justify-content:space-between;font-size:0.84rem;color:var(--text-muted);">
          <div>Processed By: ${UI.escapeHtml(d.DischargedByName || '—')}</div>
          <div style="text-align:right;border-top:1px solid #94a3b8;padding-top:6px;min-width:190px;"><strong>${UI.escapeHtml(d.DoctorName)}</strong><br/>Physician Signature</div>
        </div>
      </div>`;
  } catch (err) {
    body.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(err.message)}</div>`;
  }
}
