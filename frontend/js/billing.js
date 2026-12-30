let currentPage = 1;
let allAdmissions = [];

document.addEventListener('DOMContentLoaded', async () => {
  const user = await Auth.initShell({
    activePage: 'billing',
    title: 'Billing & Invoices',
    subtitle: 'Auto-calculate consultation, medicine, lab, and room charges on the backend',
    allowedRoles: ['Admin', 'Receptionist'],
  });
  if (!user) return;

  await loadLookups();
  document.getElementById('btn-generate-bill').addEventListener('click', () => {
    document.getElementById('bill-form').reset();
    document.getElementById('bill-preview-box').innerHTML = '<div class="alert alert-info">Select a patient and click <strong>Calculate Charges</strong> to preview unbilled items.</div>';
    UI.openModal('bill-modal');
  });
  document.getElementById('bill-patient').addEventListener('change', onPatientChange);
  document.getElementById('btn-preview-bill').addEventListener('click', previewCharges);
  document.getElementById('bill-form').addEventListener('submit', generateBill);
  document.getElementById('pay-form').addEventListener('submit', submitPayment);
  document.getElementById('search-input').addEventListener('input', UI.debounce(() => { currentPage = 1; loadBills(); }, 300));
  document.getElementById('filter-status').addEventListener('change', () => { currentPage = 1; loadBills(); });

  loadBills();
});

async function loadLookups() {
  try {
    const [pRes, aRes] = await Promise.all([
      Api.get('/patients', { all: 'true' }),
      Api.get('/admissions', { all: 'true' }),
    ]);
    allAdmissions = aRes.data || [];
    document.getElementById('bill-patient').innerHTML =
      '<option value="">Select Patient</option>' +
      (pRes.data || []).map((p) => `<option value="${p.PatientID}">${UI.escapeHtml(p.FullName)} (${UI.escapeHtml(p.PatientCode)})</option>`).join('');
  } catch (err) {
    UI.toast(err.message, 'error');
  }
}

function onPatientChange() {
  const pid = Number(document.getElementById('bill-patient').value);
  const patAdms = allAdmissions.filter((a) => a.PatientID === pid);
  document.getElementById('bill-admission').innerHTML =
    '<option value="">No admission linked</option>' +
    patAdms.map((a) => `<option value="${a.AdmissionID}">${UI.escapeHtml(a.AdmissionCode)} — ${UI.escapeHtml(a.RoomNumber)}/${UI.escapeHtml(a.BedNumber)} (${UI.escapeHtml(a.Status)})</option>`).join('');
  if (pid) previewCharges();
}

async function previewCharges() {
  const patientId = Number(document.getElementById('bill-patient').value);
  const box = document.getElementById('bill-preview-box');
  if (!patientId) {
    box.innerHTML = '<div class="alert alert-danger">Please select a patient first.</div>';
    return;
  }
  box.innerHTML = '<div class="loading-bar" style="padding:16px;"><div class="spinner"></div> Calculating charges...</div>';
  try {
    const res = await Api.get('/billing/preview', {
      patientId,
      admissionId: document.getElementById('bill-admission').value || null,
      additionalCharges: document.getElementById('bill-extra').value || 0,
    });
    const d = res.data;
    const disc = Number(document.getElementById('bill-discount').value) || 0;
    const finalAmt = Math.max(0, Number(d.subtotal) - disc);

    if (!d.items || d.items.length === 0) {
      box.innerHTML = '<div class="alert alert-info">No unbilled consultations, medicines, lab tests, or admissions found for this patient.</div>';
      return;
    }

    box.innerHTML = `
      <table class="data-table" style="border:1px solid var(--border);border-radius:8px;overflow:hidden;">
        <thead><tr><th>Type</th><th>Description</th><th>Qty</th><th style="text-align:right;">Total</th></tr></thead>
        <tbody>
          ${d.items.map((i) => `<tr><td><span class="badge badge-info">${UI.escapeHtml(i.itemType)}</span></td><td>${UI.escapeHtml(i.description)}</td><td>${i.quantity}</td><td style="text-align:right;">${UI.formatCurrency(i.totalPrice)}</td></tr>`).join('')}
        </tbody>
      </table>
      <div class="doc-totals" style="margin-top:10px;">
        <div class="doc-total-row"><span>Subtotal</span><strong>${UI.formatCurrency(d.subtotal)}</strong></div>
        <div class="doc-total-row"><span>Discount</span><span>- ${UI.formatCurrency(disc)}</span></div>
        <div class="doc-total-row grand"><span>Estimated Final</span><span>${UI.formatCurrency(finalAmt)}</span></div>
      </div>`;
  } catch (err) {
    box.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(err.message)}</div>`;
  }
}

async function generateBill(e) {
  e.preventDefault();
  const f = e.target;
  const btn = document.getElementById('btn-save-bill');
  UI.setButtonLoading(btn, true, 'Generating...');
  try {
    const res = await Api.post('/billing', {
      patientId: Number(f.patientId.value),
      admissionId: f.admissionId.value ? Number(f.admissionId.value) : null,
      additionalCharges: Number(f.additionalCharges.value || 0),
      discount: Number(f.discount.value || 0),
      notes: f.notes.value.trim(),
    });
    UI.toast(`Invoice ${res.data.InvoiceNumber} generated successfully!`);
    UI.closeModal('bill-modal');
    loadBills();
    viewInvoice(res.data.BillID);
  } catch (err) {
    UI.toast(err.message, 'error');
  } finally {
    UI.setButtonLoading(btn, false);
  }
}

async function loadBills() {
  const tbody = document.getElementById('bill-tbody');
  tbody.innerHTML = UI.loadingRow(8);
  try {
    const res = await Api.get('/billing', {
      page: currentPage,
      limit: 10,
      search: document.getElementById('search-input').value.trim(),
      status: document.getElementById('filter-status').value,
    });
    const rows = res.data || [];
    if (rows.length === 0) {
      tbody.innerHTML = UI.emptyRow(8, 'No invoices generated yet.');
    } else {
      tbody.innerHTML = rows.map((b) => `
        <tr>
          <td><span class="code-pill">${UI.escapeHtml(b.InvoiceNumber)}</span><span class="cell-sub">${UI.formatDate(b.BillDate)}</span></td>
          <td><span class="cell-primary">${UI.escapeHtml(b.PatientName)}</span><span class="cell-sub">${UI.escapeHtml(b.PatientCode)}</span></td>
          <td>${UI.formatCurrency(b.Subtotal)}</td>
          <td>${UI.formatCurrency(b.Discount)}</td>
          <td><strong>${UI.formatCurrency(b.FinalAmount)}</strong></td>
          <td><span style="color:var(--success);font-weight:600;">${UI.formatCurrency(b.PaidAmount)}</span><span class="cell-sub" style="color:${b.PendingAmount > 0 ? 'var(--danger)' : 'var(--text-muted)'};">Due: ${UI.formatCurrency(b.PendingAmount)}</span></td>
          <td>${UI.statusBadge(b.PaymentStatus)}</td>
          <td style="text-align:right;">
            <div class="action-group">
              <button type="button" class="btn btn-secondary btn-sm" onclick="viewInvoice(${b.BillID})">Invoice</button>
              ${b.PaymentStatus !== 'Paid' ? `<button type="button" class="btn btn-success btn-sm" onclick='openPayModal(${JSON.stringify(b).replace(/'/g, "&#39;")})'>Pay</button>` : ''}
            </div>
          </td>
        </tr>`).join('');
    }
    UI.renderPagination('bill-pagination', res.meta, (p) => { currentPage = p; loadBills(); });
  } catch (err) {
    tbody.innerHTML = UI.emptyRow(8, err.message);
  }
}

function openPayModal(b) {
  document.getElementById('pay-form').reset();
  document.getElementById('pay-bill-id').value = b.BillID;
  document.getElementById('pay-amount').value = Number(b.PendingAmount).toFixed(2);
  document.getElementById('pay-amount').max = Number(b.PendingAmount).toFixed(2);
  document.getElementById('pay-bill-summary').innerHTML = `<strong>${UI.escapeHtml(b.InvoiceNumber)}</strong> — ${UI.escapeHtml(b.PatientName)}<br/>Pending Balance: <strong>${UI.formatCurrency(b.PendingAmount)}</strong>`;
  UI.openModal('pay-modal');
}

async function submitPayment(e) {
  e.preventDefault();
  const f = e.target;
  const billId = Number(document.getElementById('pay-bill-id').value);
  const btn = document.getElementById('btn-save-pay');
  UI.setButtonLoading(btn, true, 'Recording...');
  try {
    await Api.post(`/billing/${billId}/payments`, {
      amount: Number(f.amount.value),
      paymentMethod: f.paymentMethod.value,
      transactionReference: f.transactionReference.value.trim(),
      notes: f.notes.value.trim(),
    });
    UI.toast('Payment recorded successfully!');
    UI.closeModal('pay-modal');
    loadBills();
  } catch (err) {
    UI.toast(err.message, 'error');
  } finally {
    UI.setButtonLoading(btn, false);
  }
}

async function viewInvoice(id) {
  const body = document.getElementById('invoice-body');
  body.innerHTML = '<div class="loading-bar"><div class="spinner"></div> Loading invoice...</div>';
  UI.openModal('invoice-modal');
  try {
    const res = await Api.get(`/billing/${id}`);
    const b = res.data;
    body.innerHTML = `
      <div class="doc-preview">
        <div class="doc-header">
          <div class="doc-brand"><img src="/assets/logo.svg" alt="MediCare" /><div><h2>MediCare HMS</h2><p>Hospital Tax Invoice &amp; Statement</p></div></div>
          <div style="text-align:right;"><span class="code-pill" style="font-size:0.95rem;">${UI.escapeHtml(b.InvoiceNumber)}</span><div class="cell-sub" style="margin-top:4px;">Date: ${UI.formatDateTime(b.BillDate)}</div><div style="margin-top:4px;">${UI.statusBadge(b.PaymentStatus)}</div></div>
        </div>
        <div class="doc-meta-grid">
          <div><strong>Billed To:</strong> ${UI.escapeHtml(b.PatientName)} (${UI.escapeHtml(b.PatientCode)})<br/><strong>Phone:</strong> ${UI.escapeHtml(b.PatientPhone)}<br/><strong>Address:</strong> ${UI.escapeHtml(b.PatientAddress)}</div>
          <div><strong>Admission:</strong> ${UI.escapeHtml(b.AdmissionCode || 'OPD / Walk-in')}<br/><strong>Prepared By:</strong> ${UI.escapeHtml(b.CreatedByName || 'System')}</div>
        </div>
        <table class="data-table">
          <thead><tr><th>#</th><th>Category</th><th>Description</th><th>Qty</th><th>Rate</th><th style="text-align:right;">Total</th></tr></thead>
          <tbody>
            ${(b.items || []).map((i, idx) => `
              <tr>
                <td>${idx + 1}</td>
                <td>${UI.escapeHtml(i.ItemType)}</td>
                <td>${UI.escapeHtml(i.Description)}</td>
                <td>${i.Quantity}</td>
                <td>${UI.formatCurrency(i.UnitPrice)}</td>
                <td style="text-align:right;">${UI.formatCurrency(i.TotalPrice)}</td>
              </tr>`).join('')}
          </tbody>
        </table>
        <div class="doc-totals">
          <div class="doc-total-row"><span>Subtotal</span><span>${UI.formatCurrency(b.Subtotal)}</span></div>
          <div class="doc-total-row"><span>Discount</span><span>- ${UI.formatCurrency(b.Discount)}</span></div>
          <div class="doc-total-row grand"><span>Final Amount</span><span>${UI.formatCurrency(b.FinalAmount)}</span></div>
          <div class="doc-total-row" style="color:var(--success);"><span>Paid Amount</span><strong>${UI.formatCurrency(b.PaidAmount)}</strong></div>
          <div class="doc-total-row" style="color:${b.PendingAmount > 0 ? 'var(--danger)' : 'var(--text-muted)'};"><span>Pending Balance</span><strong>${UI.formatCurrency(b.PendingAmount)}</strong></div>
        </div>
        ${(b.payments && b.payments.length > 0) ? `
          <h4 style="margin:18px 0 6px;color:var(--primary-dark);">Payment Receipts</h4>
          <table class="data-table"><thead><tr><th>Receipt #</th><th>Date</th><th>Method</th><th>Reference</th><th style="text-align:right;">Amount</th></tr></thead><tbody>
          ${b.payments.map((p) => `<tr><td>${UI.escapeHtml(p.ReceiptNumber)}</td><td>${UI.formatDateTime(p.PaymentDate)}</td><td>${UI.escapeHtml(p.PaymentMethod)}</td><td>${UI.escapeHtml(p.TransactionReference || '—')}</td><td style="text-align:right;">${UI.formatCurrency(p.Amount)}</td></tr>`).join('')}
          </tbody></table>` : ''}
      </div>`;
  } catch (err) {
    body.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(err.message)}</div>`;
  }
}
