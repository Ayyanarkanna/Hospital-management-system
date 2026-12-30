/* ==========================================================================
   MediCare HMS - Shared UI Utilities (Toasts, Modals, Confirm, Formatters)
   ========================================================================== */

const UI = {
  escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  formatCurrency(val) {
    const num = Number(val) || 0;
    return '₹' + num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  },

  formatDate(val) {
    if (!val) return '—';
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return String(val);
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  },

  formatDateTime(val) {
    if (!val) return '—';
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return String(val);
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  },

  toDateInput(val) {
    if (!val) return '';
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return String(val).slice(0, 10);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  },

  toDateTimeLocalInput(val) {
    const d = val ? new Date(val) : new Date();
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  },

  statusBadge(status) {
    const map = {
      Available: 'badge-success',
      Completed: 'badge-success',
      Paid: 'badge-success',
      Dispensed: 'badge-success',
      Active: 'badge-success',
      Recovered: 'badge-success',
      Confirmed: 'badge-teal',
      Improved: 'badge-teal',
      Stable: 'badge-info',
      Scheduled: 'badge-info',
      Admitted: 'badge-info',
      'In Progress': 'badge-purple',
      Pending: 'badge-warning',
      'Partially Paid': 'badge-warning',
      Busy: 'badge-warning',
      'On Leave': 'badge-warning',
      Maintenance: 'badge-warning',
      Referred: 'badge-purple',
      Cancelled: 'badge-danger',
      Occupied: 'badge-danger',
      Inactive: 'badge-neutral',
      Discharged: 'badge-neutral',
    };
    const cls = map[status] || 'badge-neutral';
    return `<span class="badge ${cls}">${UI.escapeHtml(status || '—')}</span>`;
  },

  toast(message, type = 'success', title = null) {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }

    const titles = {
      success: 'Success',
      error: 'Error',
      warning: 'Warning',
      info: 'Information',
    };

    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `
      <div style="flex:1">
        <div class="toast-title">${UI.escapeHtml(title || titles[type] || 'Notice')}</div>
        <div class="toast-msg">${UI.escapeHtml(message)}</div>
      </div>
      <button style="border:none;background:none;cursor:pointer;color:#94a3b8;font-size:1.1rem;" aria-label="Close">&times;</button>
    `;
    el.querySelector('button').onclick = () => el.remove();
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 250);
    }, 4200);
  },

  openModal(id) {
    const el = document.getElementById(id);
    if (el) {
      el.classList.add('open');
      document.body.style.overflow = 'hidden';
    }
  },

  closeModal(id) {
    const el = document.getElementById(id);
    if (el) {
      el.classList.remove('open');
      if (!document.querySelector('.modal-backdrop.open')) {
        document.body.style.overflow = '';
      }
    }
  },

  confirm({ title = 'Confirm Action', message = 'Are you sure?', confirmText = 'Confirm', danger = true }) {
    return new Promise((resolve) => {
      let backdrop = document.getElementById('mc-confirm-modal');
      if (!backdrop) {
        backdrop = document.createElement('div');
        backdrop.id = 'mc-confirm-modal';
        backdrop.className = 'modal-backdrop';
        backdrop.innerHTML = `
          <div class="modal modal-sm">
            <div class="modal-header">
              <h3 id="mc-confirm-title"></h3>
              <button type="button" class="modal-close" id="mc-confirm-x">&times;</button>
            </div>
            <div class="modal-body">
              <p id="mc-confirm-msg" style="color:var(--text-secondary);"></p>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" id="mc-confirm-cancel">Cancel</button>
              <button type="button" class="btn" id="mc-confirm-ok"></button>
            </div>
          </div>
        `;
        document.body.appendChild(backdrop);
      }

      document.getElementById('mc-confirm-title').textContent = title;
      document.getElementById('mc-confirm-msg').textContent = message;
      const okBtn = document.getElementById('mc-confirm-ok');
      okBtn.textContent = confirmText;
      okBtn.className = `btn ${danger ? 'btn-danger' : 'btn-primary'}`;

      const cleanup = (result) => {
        backdrop.classList.remove('open');
        if (!document.querySelector('.modal-backdrop.open')) {
          document.body.style.overflow = '';
        }
        resolve(result);
      };

      document.getElementById('mc-confirm-ok').onclick = () => cleanup(true);
      document.getElementById('mc-confirm-cancel').onclick = () => cleanup(false);
      document.getElementById('mc-confirm-x').onclick = () => cleanup(false);

      backdrop.classList.add('open');
      document.body.style.overflow = 'hidden';
    });
  },

  renderPagination(containerId, meta, onPageChange) {
    const el = document.getElementById(containerId);
    if (!el || !meta) return;
    const { page, limit, total, totalPages } = meta;
    if (total === 0) {
      el.innerHTML = '<span>No records found</span>';
      return;
    }
    const start = (page - 1) * limit + 1;
    const end = Math.min(page * limit, total);

    let buttons = `<button class="page-btn" ${page <= 1 ? 'disabled' : ''} data-p="${page - 1}">&lsaquo;</button>`;
    const startP = Math.max(1, page - 2);
    const endP = Math.min(totalPages, page + 2);
    for (let p = startP; p <= endP; p += 1) {
      buttons += `<button class="page-btn ${p === page ? 'active' : ''}" data-p="${p}">${p}</button>`;
    }
    buttons += `<button class="page-btn" ${page >= totalPages ? 'disabled' : ''} data-p="${page + 1}">&rsaquo;</button>`;

    el.innerHTML = `
      <span>Showing <strong>${start}–${end}</strong> of <strong>${total}</strong> record(s)</span>
      <div class="pagination-controls">${buttons}</div>
    `;
    el.querySelectorAll('.page-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = Number(btn.dataset.p);
        if (target && target !== page && target >= 1 && target <= totalPages) {
          onPageChange(target);
        }
      });
    });
  },

  debounce(fn, wait = 300) {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), wait);
    };
  },

  loadingRow(colspan) {
    return `<tr><td colspan="${colspan}"><div class="loading-bar"><div class="spinner"></div> Loading data...</div></td></tr>`;
  },

  emptyRow(colspan, message = 'No records found.') {
    return `<tr><td colspan="${colspan}"><div class="empty-state"><h4>${UI.escapeHtml(message)}</h4><p>Try adjusting your search or add a new record.</p></div></td></tr>`;
  },

  setButtonLoading(btn, isLoading, loadingText = 'Saving...') {
    if (!btn) return;
    if (isLoading) {
      btn.dataset.origHtml = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = `<span class="spinner" style="width:14px;height:14px;border-width:2px;"></span> ${loadingText}`;
    } else {
      btn.disabled = false;
      if (btn.dataset.origHtml) {
        btn.innerHTML = btn.dataset.origHtml;
      }
    }
  },
};

// Close modals on backdrop click
document.addEventListener('click', (e) => {
  if (e.target.classList && e.target.classList.contains('modal-backdrop') && e.target.id !== 'mc-confirm-modal') {
    e.target.classList.remove('open');
    if (!document.querySelector('.modal-backdrop.open')) {
      document.body.style.overflow = '';
    }
  }
});

window.UI = UI;
