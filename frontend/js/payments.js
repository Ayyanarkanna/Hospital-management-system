let currentPage = 1;
let pendingBills = [];

document.addEventListener('DOMContentLoaded', async () => {
  const user = await Auth.initShell({
    activePage: 'payments',
    title: 'Payment History',
    subtitle: 'Track Cash, UPI, Card, and Net Banking receipts',
    allowedRoles: ['Admin', 'Receptionist'],
  });
  if (!user) return;

  document.getElementById('btn-record-pay').addEventListener('click', openPayModal);
  document.getElementById('pay-bill-select').addEventListener('change', (e) => {
    const b = pendingBills.find((x) => x.BillID === Number(e.target.value));
    if (b) document.getElementById('pay-amount').value = Number(b.PendingAmount).toFixed(2);
  });
  document.getElementById('pay-form').addEventListener('submit', savePayment);
  document.getElementById('search-input').addEventListener('input', UI.debounce(() => { currentPage = 1; loadPayments(); }, 300));
  document.getElementById('filter-method').addEventListener('change', () => { currentPage = 1; loadPayments(); });

  loadPayments();
});

async function openPayModal() {
  document.getElementById('pay-form').reset();
  try {
    const res = await Api.get('/billing', { all: 'true' });
    pendingBills = (res.data || []).filter((b) => b.PaymentStatus !== 'Paid' && Number(b.PendingAmount) > 0);
    document.getElementById('pay-bill-select').innerHTML = pendingBills.length
      ? '<option value="">Select Invoice</option>' +
        pendingBills.map((b) => `<option value="${b.BillID}">${UI.escapeHtml(b.InvoiceNumber)} — ${UI.escapeHtml(b.PatientName)} (Due: ${UI.formatCurrency(b.PendingAmount)})</option>`).join('')
      : '<option value="">All invoices are fully paid</option>';
    UI.openModal('pay-modal');
  } catch (err) {
    UI.toast(err.message, 'error');
  }
}

async function savePayment(e) {
  e.preventDefault();
  const f = e.target;
  const btn = document.getElementById('btn-save-pay');
  UI.setButtonLoading(btn, true, 'Recording...');
  try {
    await Api.post('/billing/payments', {
      billId: Number(f.billId.value),
      amount: Number(f.amount.value),
      paymentMethod: f.paymentMethod.value,
      transactionReference: f.transactionReference.value.trim(),
      notes: f.notes.value.trim(),
    });
    UI.toast('Payment recorded successfully.');
    UI.closeModal('pay-modal');
    loadPayments();
  } catch (err) {
    UI.toast(err.message, 'error');
  } finally {
    UI.setButtonLoading(btn, false);
  }
}

async function loadPayments() {
  const tbody = document.getElementById('pay-tbody');
  tbody.innerHTML = UI.loadingRow(8);
  try {
    const res = await Api.get('/billing/payments', {
      page: currentPage,
      limit: 10,
      search: document.getElementById('search-input').value.trim(),
      paymentMethod: document.getElementById('filter-method').value,
    });
    const rows = res.data || [];
    if (rows.length === 0) {
      tbody.innerHTML = UI.emptyRow(8, 'No payments recorded yet.');
    } else {
      tbody.innerHTML = rows.map((p) => `
        <tr>
          <td><span class="code-pill">${UI.escapeHtml(p.ReceiptNumber)}</span></td>
          <td>${UI.escapeHtml(p.InvoiceNumber)}</td>
          <td><span class="cell-primary">${UI.escapeHtml(p.PatientName)}</span><span class="cell-sub">${UI.escapeHtml(p.PatientCode)}</span></td>
          <td><span class="badge badge-teal">${UI.escapeHtml(p.PaymentMethod)}</span></td>
          <td>${UI.escapeHtml(p.TransactionReference || '—')}</td>
          <td>${UI.escapeHtml(p.ReceivedByName || '—')}</td>
          <td>${UI.formatDateTime(p.PaymentDate)}</td>
          <td style="text-align:right;color:var(--success);font-weight:800;">${UI.formatCurrency(p.Amount)}</td>
        </tr>`).join('');
    }
    UI.renderPagination('pay-pagination', res.meta, (p) => { currentPage = p; loadPayments(); });
  } catch (err) {
    tbody.innerHTML = UI.emptyRow(8, err.message);
  }
}
