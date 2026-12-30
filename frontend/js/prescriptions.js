let currentPage = 1;
let medicines = [];
let consultations = [];

document.addEventListener('DOMContentLoaded', async () => {
  const user = await Auth.initShell({
    activePage: 'prescriptions',
    title: 'Prescription Management',
    subtitle: 'Issue multi-medicine prescriptions, dispense pharmacy stock, and print Rx',
  });
  if (!user) return;

  if (!Auth.hasRole('Admin', 'Doctor')) {
    document.getElementById('btn-new-rx').style.display = 'none';
  }

  await loadLookups();
  document.getElementById('btn-new-rx').addEventListener('click', () => openRxModal());
  document.getElementById('btn-add-med-row').addEventListener('click', addMedicineRow);
  document.getElementById('rx-form').addEventListener('submit', savePrescription);
  document.getElementById('search-input').addEventListener('input', UI.debounce(() => { currentPage = 1; loadPrescriptions(); }, 300));
  document.getElementById('filter-status').addEventListener('change', () => { currentPage = 1; loadPrescriptions(); });

  await loadPrescriptions();

  const urlCons = new URLSearchParams(window.location.search).get('consultationId');
  if (urlCons && Auth.hasRole('Admin', 'Doctor')) {
    openRxModal(Number(urlCons));
  }
});

async function loadLookups() {
  try {
    const [mRes, cRes] = await Promise.all([
      Api.get('/medicines', { all: 'true' }),
      Api.get('/consultations', { all: 'true' }),
    ]);
    medicines = mRes.data || [];
    consultations = cRes.data || [];

    document.getElementById('rx-consultation').innerHTML =
      '<option value="">Select Consultation</option>' +
      consultations.map((c) => `<option value="${c.ConsultationID}">${UI.escapeHtml(c.AppointmentCode)} — ${UI.escapeHtml(c.PatientName)} | ${UI.escapeHtml(c.Diagnosis)} (${UI.escapeHtml(c.DoctorName)})</option>`).join('');
  } catch (err) {
    UI.toast(err.message, 'error');
  }
}

function openRxModal(preselectConsId = null) {
  document.getElementById('rx-form').reset();
  document.getElementById('rx-items-container').innerHTML = '';
  addMedicineRow();
  if (preselectConsId) {
    document.getElementById('rx-consultation').value = String(preselectConsId);
  }
  UI.openModal('rx-modal');
}

function addMedicineRow() {
  const container = document.getElementById('rx-items-container');
  const row = document.createElement('div');
  row.className = 'item-builder-row';
  const medOpts = medicines
    .map((m) => `<option value="${m.MedicineID}">${UI.escapeHtml(m.MedicineName)} (Stock: ${m.StockQuantity}, ${UI.formatCurrency(m.UnitPrice)})</option>`)
    .join('');

  row.innerHTML = `
    <div class="form-group">
      <label>Medicine *</label>
      <select class="form-control rx-med" required><option value="">Select...</option>${medOpts}</select>
    </div>
    <div class="form-group">
      <label>Dosage *</label>
      <input type="text" class="form-control rx-dosage" placeholder="500mg" required />
    </div>
    <div class="form-group">
      <label>Frequency *</label>
      <input type="text" class="form-control rx-freq" placeholder="1-0-1" required />
    </div>
    <div class="form-group">
      <label>Days *</label>
      <input type="number" min="1" class="form-control rx-days" value="5" required />
    </div>
    <div class="form-group">
      <label>Qty *</label>
      <input type="number" min="1" class="form-control rx-qty" value="10" required />
    </div>
    <div class="form-group">
      <label>Instructions</label>
      <input type="text" class="form-control rx-inst" placeholder="After food" />
    </div>
    <button type="button" class="btn-icon danger" title="Remove" onclick="this.closest('.item-builder-row').remove()" style="margin-bottom:2px;">&times;</button>
  `;
  container.appendChild(row);
}

async function savePrescription(e) {
  e.preventDefault();
  const rows = Array.from(document.querySelectorAll('#rx-items-container .item-builder-row'));
  if (rows.length === 0) {
    UI.toast('Add at least one medicine row.', 'error');
    return;
  }

  const items = rows.map((r) => ({
    medicineId: Number(r.querySelector('.rx-med').value),
    dosage: r.querySelector('.rx-dosage').value.trim(),
    frequency: r.querySelector('.rx-freq').value.trim(),
    durationDays: Number(r.querySelector('.rx-days').value),
    quantity: Number(r.querySelector('.rx-qty').value),
    instructions: r.querySelector('.rx-inst').value.trim(),
  }));

  const btn = document.getElementById('btn-save-rx');
  UI.setButtonLoading(btn, true);
  try {
    await Api.post('/prescriptions', {
      consultationId: Number(document.getElementById('rx-consultation').value),
      generalInstructions: e.target.generalInstructions.value.trim(),
      items,
      dispenseNow: document.getElementById('rx-dispense-now').checked,
    });
    UI.toast('Prescription saved successfully!');
    UI.closeModal('rx-modal');
    await loadLookups();
    loadPrescriptions();
  } catch (err) {
    UI.toast(err.message, 'error');
  } finally {
    UI.setButtonLoading(btn, false);
  }
}

async function loadPrescriptions() {
  const tbody = document.getElementById('rx-tbody');
  tbody.innerHTML = UI.loadingRow(8);
  try {
    const res = await Api.get('/prescriptions', {
      page: currentPage,
      limit: 10,
      search: document.getElementById('search-input').value.trim(),
      status: document.getElementById('filter-status').value,
    });
    const rows = res.data || [];
    if (rows.length === 0) {
      tbody.innerHTML = UI.emptyRow(8, 'No prescriptions found.');
    } else {
      const canDispense = Auth.hasRole('Admin', 'Receptionist');
      tbody.innerHTML = rows.map((pr) => `
        <tr>
          <td><span class="code-pill">${UI.escapeHtml(pr.PrescriptionCode)}</span></td>
          <td><span class="cell-primary">${UI.escapeHtml(pr.PatientName)}</span><span class="cell-sub">${UI.escapeHtml(pr.PatientCode)}</span></td>
          <td>${UI.escapeHtml(pr.DoctorName)}</td>
          <td style="max-width:200px;">${UI.escapeHtml(pr.Diagnosis)}</td>
          <td><strong>${pr.ItemCount} item(s)</strong><span class="cell-sub">${UI.formatCurrency(pr.TotalAmount)}</span></td>
          <td>${UI.formatDate(pr.PrescriptionDate)}</td>
          <td>${UI.statusBadge(pr.DispenseStatus)}</td>
          <td style="text-align:right;">
            <div class="action-group">
              <button type="button" class="btn btn-secondary btn-sm" onclick="viewRx(${pr.PrescriptionID})">View / Print</button>
              ${canDispense && pr.DispenseStatus === 'Pending' ? `<button type="button" class="btn btn-teal btn-sm" onclick="dispenseRx(${pr.PrescriptionID})">Dispense</button>` : ''}
            </div>
          </td>
        </tr>`).join('');
    }
    UI.renderPagination('rx-pagination', res.meta, (p) => { currentPage = p; loadPrescriptions(); });
  } catch (err) {
    tbody.innerHTML = UI.emptyRow(8, err.message);
  }
}

async function dispenseRx(id) {
  const ok = await UI.confirm({
    title: 'Dispense Prescription',
    message: 'Dispensing will deduct the prescribed quantities from pharmacy medicine stock. Continue?',
    confirmText: 'Dispense Medicines',
    danger: false,
  });
  if (!ok) return;
  try {
    await Api.post(`/prescriptions/${id}/dispense`, {});
    UI.toast('Prescription dispensed and stock updated.');
    await loadLookups();
    loadPrescriptions();
  } catch (err) {
    UI.toast(err.message, 'error');
  }
}

async function viewRx(id) {
  const body = document.getElementById('rx-view-body');
  body.innerHTML = '<div class="loading-bar"><div class="spinner"></div> Loading prescription...</div>';
  UI.openModal('rx-view-modal');
  try {
    const res = await Api.get(`/prescriptions/${id}`);
    const pr = res.data;
    const total = (pr.items || []).reduce((s, i) => s + Number(i.LineTotal || 0), 0);

    body.innerHTML = `
      <div class="doc-preview">
        <div class="doc-header">
          <div class="doc-brand">
            <img src="/assets/logo.svg" alt="MediCare" />
            <div><h2>MediCare HMS</h2><p>Medical Prescription &amp; Pharmacy Order</p></div>
          </div>
          <div style="text-align:right;">
            <span class="code-pill" style="font-size:0.95rem;">${UI.escapeHtml(pr.PrescriptionCode)}</span>
            <div class="cell-sub" style="margin-top:4px;">Date: ${UI.formatDate(pr.PrescriptionDate)}</div>
            <div style="margin-top:4px;">${UI.statusBadge(pr.DispenseStatus)}</div>
          </div>
        </div>
        <div class="doc-meta-grid">
          <div><strong>Patient:</strong> ${UI.escapeHtml(pr.PatientName)} (${UI.escapeHtml(pr.PatientCode)})<br/><strong>Gender / Blood:</strong> ${UI.escapeHtml(pr.Gender)} / ${UI.escapeHtml(pr.BloodGroup)}<br/><strong>Phone:</strong> ${UI.escapeHtml(pr.PatientPhone)}</div>
          <div><strong>Doctor:</strong> ${UI.escapeHtml(pr.DoctorName)}<br/><strong>Dept / Spec:</strong> ${UI.escapeHtml(pr.DepartmentName)} &bull; ${UI.escapeHtml(pr.SpecializationName)}<br/><strong>Diagnosis:</strong> ${UI.escapeHtml(pr.Diagnosis)}</div>
        </div>
        <table class="data-table">
          <thead><tr><th>#</th><th>Medicine</th><th>Dosage</th><th>Frequency</th><th>Days</th><th>Qty</th><th>Instructions</th><th style="text-align:right;">Amount</th></tr></thead>
          <tbody>
            ${(pr.items || []).map((item, idx) => `
              <tr>
                <td>${idx + 1}</td>
                <td class="cell-primary">${UI.escapeHtml(item.MedicineName)}</td>
                <td>${UI.escapeHtml(item.Dosage)}</td>
                <td>${UI.escapeHtml(item.Frequency)}</td>
                <td>${item.DurationDays}</td>
                <td>${item.Quantity}</td>
                <td>${UI.escapeHtml(item.Instructions || '—')}</td>
                <td style="text-align:right;">${UI.formatCurrency(item.LineTotal)}</td>
              </tr>`).join('')}
          </tbody>
        </table>
        <div class="doc-totals">
          <div class="doc-total-row grand"><span>Estimated Total</span><span>${UI.formatCurrency(total)}</span></div>
        </div>
        ${pr.GeneralInstructions ? `<div style="margin-top:16px;padding:12px;background:var(--surface-alt);border-radius:8px;"><strong>General Instructions:</strong> ${UI.escapeHtml(pr.GeneralInstructions)}</div>` : ''}
        <div style="margin-top:34px;display:flex;justify-content:space-between;font-size:0.84rem;color:var(--text-muted);">
          <div>Dispensed By: ${UI.escapeHtml(pr.DispensedByName || 'Pending')}</div>
          <div style="text-align:right;border-top:1px solid #94a3b8;padding-top:6px;min-width:180px;"><strong>${UI.escapeHtml(pr.DoctorName)}</strong><br/>Authorized Signature</div>
        </div>
      </div>`;
  } catch (err) {
    body.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(err.message)}</div>`;
  }
}
