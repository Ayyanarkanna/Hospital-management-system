let currentPage = 1;

document.addEventListener('DOMContentLoaded', async () => {
  const user = await Auth.initShell({
    activePage: 'medicines',
    title: 'Medicine Inventory',
    subtitle: 'Track pharmacy stock, pricing, reorder alerts, and expiry dates',
  });
  if (!user) return;
  if (!Auth.hasRole('Admin')) document.getElementById('btn-add-med').style.display = 'none';

  document.getElementById('btn-add-med').addEventListener('click', () => {
    document.getElementById('med-modal-title').textContent = 'Add Medicine';
    document.getElementById('med-id').value = '';
    document.getElementById('med-form').reset();
    UI.openModal('med-modal');
  });
  document.getElementById('med-form').addEventListener('submit', saveMed);
  document.getElementById('search-input').addEventListener('input', UI.debounce(() => { currentPage = 1; loadMeds(); }, 300));
  document.getElementById('filter-stock').addEventListener('change', () => { currentPage = 1; loadMeds(); });
  loadMeds();
});

async function loadMeds() {
  const tbody = document.getElementById('med-tbody');
  tbody.innerHTML = UI.loadingRow(8);
  try {
    const res = await Api.get('/medicines', {
      page: currentPage,
      limit: 10,
      search: document.getElementById('search-input').value.trim(),
      lowStock: document.getElementById('filter-stock').value,
    });
    const rows = res.data || [];
    const isAdmin = Auth.hasRole('Admin');
    if (rows.length === 0) {
      tbody.innerHTML = UI.emptyRow(8, 'No medicines found.');
    } else {
      tbody.innerHTML = rows.map((m) => `
        <tr>
          <td><span class="code-pill">${UI.escapeHtml(m.MedicineCode)}</span></td>
          <td><span class="cell-primary">${UI.escapeHtml(m.MedicineName)}</span><span class="cell-sub">${UI.escapeHtml(m.GenericName || '')}</span></td>
          <td>${UI.escapeHtml(m.Category || '—')}</td>
          <td><span class="badge ${m.IsLowStock ? 'badge-danger' : 'badge-success'}">${m.StockQuantity} units</span></td>
          <td><strong>${UI.formatCurrency(m.UnitPrice)}</strong></td>
          <td>${m.IsExpired ? `<span class="badge badge-danger">Expired (${UI.formatDate(m.ExpiryDate)})</span>` : UI.formatDate(m.ExpiryDate)}</td>
          <td>${UI.escapeHtml(m.Manufacturer)}</td>
          <td style="text-align:right;">
            ${isAdmin ? `
            <div class="action-group">
              <button type="button" class="btn-icon" onclick='editMed(${JSON.stringify(m).replace(/'/g, "&#39;")})'><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
              <button type="button" class="btn-icon danger" onclick="deleteMed(${m.MedicineID}, '${UI.escapeHtml(m.MedicineName).replace(/'/g, "\\'")}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg></button>
            </div>` : '<span class="cell-sub">View only</span>'}
          </td>
        </tr>`).join('');
    }
    UI.renderPagination('med-pagination', res.meta, (p) => { currentPage = p; loadMeds(); });
  } catch (err) {
    tbody.innerHTML = UI.emptyRow(8, err.message);
  }
}

function editMed(m) {
  document.getElementById('med-modal-title').textContent = `Edit Medicine (${m.MedicineCode})`;
  document.getElementById('med-id').value = m.MedicineID;
  const f = document.getElementById('med-form');
  f.medicineName.value = m.MedicineName;
  f.genericName.value = m.GenericName || '';
  f.category.value = m.Category || '';
  f.manufacturer.value = m.Manufacturer;
  f.stockQuantity.value = m.StockQuantity;
  f.reorderLevel.value = m.ReorderLevel;
  f.unitPrice.value = m.UnitPrice;
  f.expiryDate.value = UI.toDateInput(m.ExpiryDate);
  UI.openModal('med-modal');
}

async function saveMed(e) {
  e.preventDefault();
  const f = e.target;
  const id = document.getElementById('med-id').value;
  const btn = document.getElementById('btn-save-med');
  const payload = {
    medicineName: f.medicineName.value.trim(),
    genericName: f.genericName.value.trim(),
    category: f.category.value.trim(),
    manufacturer: f.manufacturer.value.trim(),
    stockQuantity: Number(f.stockQuantity.value),
    reorderLevel: Number(f.reorderLevel.value),
    unitPrice: Number(f.unitPrice.value),
    expiryDate: f.expiryDate.value,
  };
  UI.setButtonLoading(btn, true);
  try {
    if (id) await Api.put(`/medicines/${id}`, payload);
    else await Api.post('/medicines', payload);
    UI.toast(id ? 'Medicine updated.' : 'Medicine added.');
    UI.closeModal('med-modal');
    loadMeds();
  } catch (err) {
    UI.toast(err.message, 'error');
  } finally {
    UI.setButtonLoading(btn, false);
  }
}

async function deleteMed(id, name) {
  if (!(await UI.confirm({ title: 'Delete Medicine', message: `Delete "${name}" from inventory?`, confirmText: 'Delete' }))) return;
  try {
    await Api.del(`/medicines/${id}`);
    UI.toast('Medicine deleted.');
    loadMeds();
  } catch (err) {
    UI.toast(err.message, 'error');
  }
}
