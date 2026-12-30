let orderPage = 1;
let testPage = 1;

document.addEventListener('DOMContentLoaded', async () => {
  const user = await Auth.initShell({
    activePage: 'laboratory',
    title: 'Laboratory Management',
    subtitle: 'Manage lab tests catalog, patient orders, results, and printable reports',
  });
  if (!user) return;
  if (!Auth.hasRole('Admin')) {
    document.getElementById('btn-add-test').style.display = 'none';
  }

  // Tabs
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
    });
  });

  await loadLookups();
  document.getElementById('btn-assign-test').addEventListener('click', () => { document.getElementById('assign-form').reset(); UI.openModal('assign-modal'); });
  document.getElementById('btn-add-test').addEventListener('click', () => {
    document.getElementById('test-modal-title').textContent = 'Add Lab Test';
    document.getElementById('test-id').value = '';
    document.getElementById('test-form').reset();
    UI.openModal('test-modal');
  });

  document.getElementById('assign-form').addEventListener('submit', assignOrder);
  document.getElementById('result-form').addEventListener('submit', saveResult);
  document.getElementById('test-form').addEventListener('submit', saveTest);
  document.getElementById('order-search').addEventListener('input', UI.debounce(() => { orderPage = 1; loadOrders(); }, 300));
  document.getElementById('order-status-filter').addEventListener('change', () => { orderPage = 1; loadOrders(); });
  document.getElementById('test-search').addEventListener('input', UI.debounce(() => { testPage = 1; loadTests(); }, 300));

  loadOrders();
  loadTests();
});

async function loadLookups() {
  try {
    const [pRes, dRes, tRes] = await Promise.all([
      Api.get('/patients', { all: 'true' }),
      Api.get('/doctors', { all: 'true' }),
      Api.get('/lab/tests', { all: 'true' }),
    ]);
    document.getElementById('assign-patient').innerHTML =
      '<option value="">Select Patient</option>' +
      (pRes.data || []).map((p) => `<option value="${p.PatientID}">${UI.escapeHtml(p.FullName)} (${UI.escapeHtml(p.PatientCode)})</option>`).join('');
    document.getElementById('assign-doctor').innerHTML =
      '<option value="">None / Self-Requested</option>' +
      (dRes.data || []).map((d) => `<option value="${d.DoctorID}">${UI.escapeHtml(d.Name)}</option>`).join('');
    document.getElementById('assign-test').innerHTML =
      '<option value="">Select Lab Test</option>' +
      (tRes.data || []).map((t) => `<option value="${t.LabTestID}">${UI.escapeHtml(t.TestName)} — ${UI.formatCurrency(t.Price)}</option>`).join('');
  } catch (err) {
    UI.toast(err.message, 'error');
  }
}

async function loadOrders() {
  const tbody = document.getElementById('orders-tbody');
  tbody.innerHTML = UI.loadingRow(8);
  try {
    const res = await Api.get('/lab/orders', {
      page: orderPage,
      limit: 10,
      search: document.getElementById('order-search').value.trim(),
      status: document.getElementById('order-status-filter').value,
    });
    const rows = res.data || [];
    if (rows.length === 0) {
      tbody.innerHTML = UI.emptyRow(8, 'No lab test orders found.');
    } else {
      tbody.innerHTML = rows.map((o) => `
        <tr>
          <td><span class="code-pill">${UI.escapeHtml(o.LabOrderCode)}</span></td>
          <td><span class="cell-primary">${UI.escapeHtml(o.PatientName)}</span><span class="cell-sub">${UI.escapeHtml(o.PatientCode)}</span></td>
          <td><span class="cell-primary">${UI.escapeHtml(o.TestName)}</span><span class="cell-sub">${UI.escapeHtml(o.Category)}</span></td>
          <td><strong>${UI.formatCurrency(o.TestFee)}</strong></td>
          <td>${o.ResultValue ? `<strong>${UI.escapeHtml(o.ResultValue)}</strong> ${UI.escapeHtml(o.Unit || '')}` : '<span class="cell-sub">Pending</span>'}</td>
          <td>${UI.formatDate(o.OrderDate)}</td>
          <td>${UI.statusBadge(o.Status)}</td>
          <td style="text-align:right;">
            <div class="action-group">
              <button type="button" class="btn btn-teal btn-sm" onclick='openResultModal(${JSON.stringify(o).replace(/'/g, "&#39;")})'>Result</button>
              <button type="button" class="btn btn-secondary btn-sm" onclick="printReport(${o.PatientTestID})">Report</button>
            </div>
          </td>
        </tr>`).join('');
    }
    UI.renderPagination('orders-pagination', res.meta, (p) => { orderPage = p; loadOrders(); });
  } catch (err) {
    tbody.innerHTML = UI.emptyRow(8, err.message);
  }
}

async function assignOrder(e) {
  e.preventDefault();
  const f = e.target;
  const btn = document.getElementById('btn-save-assign');
  UI.setButtonLoading(btn, true);
  try {
    await Api.post('/lab/orders', {
      patientId: Number(f.patientId.value),
      labTestId: Number(f.labTestId.value),
      doctorId: f.doctorId.value ? Number(f.doctorId.value) : null,
      remarks: f.remarks.value.trim(),
    });
    UI.toast('Lab test assigned successfully.');
    UI.closeModal('assign-modal');
    loadOrders();
  } catch (err) {
    UI.toast(err.message, 'error');
  } finally {
    UI.setButtonLoading(btn, false);
  }
}

function openResultModal(o) {
  document.getElementById('result-order-id').value = o.PatientTestID;
  document.getElementById('result-test-meta').innerHTML = `<strong>${UI.escapeHtml(o.TestName)}</strong> for ${UI.escapeHtml(o.PatientName)}<br/>Normal Range: ${UI.escapeHtml(o.NormalRange || 'N/A')} ${UI.escapeHtml(o.Unit || '')}`;
  const f = document.getElementById('result-form');
  f.status.value = o.Status || 'Pending';
  f.resultValue.value = o.ResultValue || '';
  f.remarks.value = o.Remarks || '';
  UI.openModal('result-modal');
}

async function saveResult(e) {
  e.preventDefault();
  const id = document.getElementById('result-order-id').value;
  const f = e.target;
  const btn = document.getElementById('btn-save-result');
  UI.setButtonLoading(btn, true);
  try {
    await Api.put(`/lab/orders/${id}`, {
      status: f.status.value,
      resultValue: f.resultValue.value.trim(),
      remarks: f.remarks.value.trim(),
    });
    UI.toast('Lab test result saved.');
    UI.closeModal('result-modal');
    loadOrders();
  } catch (err) {
    UI.toast(err.message, 'error');
  } finally {
    UI.setButtonLoading(btn, false);
  }
}

async function printReport(id) {
  const body = document.getElementById('report-body');
  body.innerHTML = '<div class="loading-bar"><div class="spinner"></div> Loading report...</div>';
  UI.openModal('report-modal');
  try {
    const res = await Api.get(`/lab/orders/${id}`);
    const r = res.data;
    body.innerHTML = `
      <div class="doc-preview">
        <div class="doc-header">
          <div class="doc-brand"><img src="/assets/logo.svg" alt="MediCare" /><div><h2>MediCare HMS Diagnostic Lab</h2><p>Clinical Laboratory Investigation Report</p></div></div>
          <div style="text-align:right;"><span class="code-pill">${UI.escapeHtml(r.LabOrderCode)}</span><div class="cell-sub" style="margin-top:4px;">Ordered: ${UI.formatDate(r.OrderDate)}</div><div>${UI.statusBadge(r.Status)}</div></div>
        </div>
        <div class="doc-meta-grid">
          <div><strong>Patient:</strong> ${UI.escapeHtml(r.PatientName)} (${UI.escapeHtml(r.PatientCode)})<br/><strong>Gender / Blood:</strong> ${UI.escapeHtml(r.Gender)} / ${UI.escapeHtml(r.BloodGroup)}</div>
          <div><strong>Referring Doctor:</strong> ${UI.escapeHtml(r.DoctorName || 'Self / Walk-in')}<br/><strong>Completed:</strong> ${r.CompletedDate ? UI.formatDateTime(r.CompletedDate) : 'Pending'}</div>
        </div>
        <table class="data-table">
          <thead><tr><th>Investigation</th><th>Category</th><th>Result</th><th>Unit</th><th>Reference Range</th></tr></thead>
          <tbody>
            <tr>
              <td class="cell-primary">${UI.escapeHtml(r.TestName)}</td>
              <td>${UI.escapeHtml(r.Category)}</td>
              <td><strong style="font-size:1rem;color:var(--primary-dark);">${UI.escapeHtml(r.ResultValue || 'Pending')}</strong></td>
              <td>${UI.escapeHtml(r.Unit || '—')}</td>
              <td>${UI.escapeHtml(r.NormalRange || '—')}</td>
            </tr>
          </tbody>
        </table>
        ${r.Remarks ? `<div style="margin-top:16px;padding:12px;background:var(--surface-alt);border-radius:8px;"><strong>Remarks:</strong> ${UI.escapeHtml(r.Remarks)}</div>` : ''}
      </div>`;
  } catch (err) {
    body.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(err.message)}</div>`;
  }
}

async function loadTests() {
  const tbody = document.getElementById('tests-tbody');
  tbody.innerHTML = UI.loadingRow(7);
  try {
    const res = await Api.get('/lab/tests', {
      page: testPage,
      limit: 10,
      search: document.getElementById('test-search').value.trim(),
    });
    const rows = res.data || [];
    const isAdmin = Auth.hasRole('Admin');
    if (rows.length === 0) {
      tbody.innerHTML = UI.emptyRow(7, 'No lab tests in catalog.');
    } else {
      tbody.innerHTML = rows.map((t) => `
        <tr>
          <td><span class="code-pill">${UI.escapeHtml(t.TestCode)}</span></td>
          <td class="cell-primary">${UI.escapeHtml(t.TestName)}</td>
          <td>${UI.escapeHtml(t.Category)}</td>
          <td>${UI.escapeHtml(t.NormalRange || '—')}</td>
          <td>${UI.escapeHtml(t.Unit || '—')}</td>
          <td><strong>${UI.formatCurrency(t.Price)}</strong></td>
          <td style="text-align:right;">
            ${isAdmin ? `
            <div class="action-group">
              <button type="button" class="btn-icon" onclick='editTest(${JSON.stringify(t).replace(/'/g, "&#39;")})'><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
              <button type="button" class="btn-icon danger" onclick="deleteTest(${t.LabTestID}, '${UI.escapeHtml(t.TestName).replace(/'/g, "\\'")}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg></button>
            </div>` : '<span class="cell-sub">View only</span>'}
          </td>
        </tr>`).join('');
    }
    UI.renderPagination('tests-pagination', res.meta, (p) => { testPage = p; loadTests(); });
  } catch (err) {
    tbody.innerHTML = UI.emptyRow(7, err.message);
  }
}

function editTest(t) {
  document.getElementById('test-modal-title').textContent = 'Edit Lab Test';
  document.getElementById('test-id').value = t.LabTestID;
  const f = document.getElementById('test-form');
  f.testName.value = t.TestName;
  f.category.value = t.Category;
  f.price.value = t.Price;
  f.unit.value = t.Unit || '';
  f.normalRange.value = t.NormalRange || '';
  f.description.value = t.Description || '';
  UI.openModal('test-modal');
}

async function saveTest(e) {
  e.preventDefault();
  const f = e.target;
  const id = document.getElementById('test-id').value;
  const btn = document.getElementById('btn-save-test');
  const payload = {
    testName: f.testName.value.trim(),
    category: f.category.value.trim(),
    price: Number(f.price.value),
    unit: f.unit.value.trim(),
    normalRange: f.normalRange.value.trim(),
    description: f.description.value.trim(),
  };
  UI.setButtonLoading(btn, true);
  try {
    if (id) await Api.put(`/lab/tests/${id}`, payload);
    else await Api.post('/lab/tests', payload);
    UI.toast(id ? 'Lab test updated.' : 'Lab test added.');
    UI.closeModal('test-modal');
    await loadLookups();
    loadTests();
  } catch (err) {
    UI.toast(err.message, 'error');
  } finally {
    UI.setButtonLoading(btn, false);
  }
}

async function deleteTest(id, name) {
  if (!(await UI.confirm({ title: 'Delete Lab Test', message: `Delete "${name}" from catalog?`, confirmText: 'Delete' }))) return;
  try {
    await Api.del(`/lab/tests/${id}`);
    UI.toast('Lab test deleted.');
    await loadLookups();
    loadTests();
  } catch (err) {
    UI.toast(err.message, 'error');
  }
}
