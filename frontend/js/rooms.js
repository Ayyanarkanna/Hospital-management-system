document.addEventListener('DOMContentLoaded', async () => {
  const user = await Auth.initShell({
    activePage: 'rooms',
    title: 'Rooms & Bed Management',
    subtitle: 'Monitor real-time room occupancy, bed availability, and ward charges',
  });
  if (!user) return;
  if (!Auth.hasRole('Admin')) document.getElementById('btn-add-room').style.display = 'none';

  document.getElementById('btn-add-room').addEventListener('click', () => {
    document.getElementById('room-modal-title').textContent = 'Add Hospital Room';
    document.getElementById('room-id').value = '';
    document.getElementById('room-form').reset();
    document.getElementById('bed-count-group').style.display = 'flex';
    document.getElementById('room-form').bedCount.required = true;
    UI.openModal('room-modal');
  });
  document.getElementById('room-form').addEventListener('submit', saveRoom);
  document.getElementById('search-input').addEventListener('input', UI.debounce(loadRooms, 300));
  document.getElementById('filter-type').addEventListener('change', loadRooms);
  loadRooms();
});

async function loadRooms() {
  const grid = document.getElementById('rooms-grid');
  grid.innerHTML = '<div class="loading-bar" style="grid-column:1/-1;"><div class="spinner"></div> Loading rooms...</div>';
  try {
    const res = await Api.get('/rooms', {
      search: document.getElementById('search-input').value.trim(),
      roomType: document.getElementById('filter-type').value,
    });
    const rooms = res.data || [];

    let totalBeds = 0, avail = 0, occ = 0;
    rooms.forEach((r) => {
      totalBeds += Number(r.TotalBeds || 0);
      avail += Number(r.AvailableBeds || 0);
      occ += Number(r.OccupiedBeds || 0);
    });
    document.getElementById('bed-summary').innerHTML = `
      <div class="summary-pill"><span>Total Rooms</span><strong>${rooms.length}</strong></div>
      <div class="summary-pill"><span>Total Beds</span><strong>${totalBeds}</strong></div>
      <div class="summary-pill"><span>Available Beds</span><strong style="color:var(--success);">${avail}</strong></div>
      <div class="summary-pill"><span>Occupied Beds</span><strong style="color:var(--danger);">${occ}</strong></div>
    `;

    const isAdmin = Auth.hasRole('Admin');
    if (rooms.length === 0) {
      grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1;"><h4>No rooms found.</h4></div>';
      return;
    }

    grid.innerHTML = rooms.map((r) => `
      <div class="room-card">
        <div class="room-card-head">
          <div>
            <div style="display:flex;align-items:center;gap:8px;">
              <strong style="font-size:1.1rem;">Room ${UI.escapeHtml(r.RoomNumber)}</strong>
              ${UI.statusBadge(r.Status)}
            </div>
            <span class="cell-sub">${UI.escapeHtml(r.RoomType)}${r.Floor ? ' &bull; ' + UI.escapeHtml(r.Floor) : ''}</span>
          </div>
          <div style="text-align:right;">
            <strong style="color:var(--primary-dark);">${UI.formatCurrency(r.ChargePerDay)}</strong>
            <span class="cell-sub">per day</span>
          </div>
        </div>
        <div style="font-size:0.8rem;color:var(--text-secondary);">
          Available: <strong style="color:var(--success);">${r.AvailableBeds}</strong> / ${r.TotalBeds} &nbsp;|&nbsp;
          Occupied: <strong style="color:var(--danger);">${r.OccupiedBeds}</strong>
        </div>
        <div class="room-beds">
          ${(r.beds || []).map((b) => `
            <button type="button" class="bed-chip ${b.Status}" title="${b.Status === 'Occupied' ? 'Patient: ' + (b.PatientName || '') : 'Click to toggle Maintenance'}"
              onclick="onBedClick(${b.BedID}, '${b.Status}', '${UI.escapeHtml(b.BedNumber)}', '${UI.escapeHtml(b.PatientName || '')}')">
              <span>${UI.escapeHtml(b.BedNumber)}</span>
              <small>${b.Status === 'Occupied' ? UI.escapeHtml(b.PatientName || 'Occupied') : b.Status}</small>
            </button>`).join('')}
        </div>
        ${isAdmin ? `
        <div style="margin-top:14px;padding-top:10px;border-top:1px solid var(--border-light);display:flex;justify-content:flex-end;gap:6px;">
          <button type="button" class="btn btn-secondary btn-sm" onclick='editRoom(${JSON.stringify(r).replace(/'/g, "&#39;")})'>Edit</button>
          <button type="button" class="btn btn-danger btn-sm" onclick="deleteRoom(${r.RoomID}, '${UI.escapeHtml(r.RoomNumber)}')">Delete</button>
        </div>` : ''}
      </div>`).join('');
  } catch (err) {
    grid.innerHTML = `<div class="alert alert-danger" style="grid-column:1/-1;">${UI.escapeHtml(err.message)}</div>`;
  }
}

async function onBedClick(bedId, status, bedNum, patientName) {
  if (status === 'Occupied') {
    UI.toast(`Bed ${bedNum} is occupied by ${patientName}. Discharge the patient to release it.`, 'info');
    return;
  }
  if (!Auth.hasRole('Admin', 'Receptionist')) return;
  const next = status === 'Available' ? 'Maintenance' : 'Available';
  if (!(await UI.confirm({ title: 'Update Bed Status', message: `Set Bed ${bedNum} status to "${next}"?`, confirmText: 'Update', danger: false }))) return;
  try {
    await Api.patch(`/rooms/beds/${bedId}/status`, { status: next });
    UI.toast(`Bed ${bedNum} is now ${next}.`);
    loadRooms();
  } catch (err) {
    UI.toast(err.message, 'error');
  }
}

function editRoom(r) {
  document.getElementById('room-modal-title').textContent = `Edit Room ${r.RoomNumber}`;
  document.getElementById('room-id').value = r.RoomID;
  const f = document.getElementById('room-form');
  f.roomNumber.value = r.RoomNumber;
  f.roomType.value = r.RoomType;
  f.floor.value = r.Floor || '';
  f.chargePerDay.value = r.ChargePerDay;
  f.status.value = r.Status;
  f.description.value = r.Description || '';
  document.getElementById('bed-count-group').style.display = 'none';
  f.bedCount.required = false;
  UI.openModal('room-modal');
}

async function saveRoom(e) {
  e.preventDefault();
  const f = e.target;
  const id = document.getElementById('room-id').value;
  const btn = document.getElementById('btn-save-room');
  const payload = {
    roomNumber: f.roomNumber.value.trim(),
    roomType: f.roomType.value,
    floor: f.floor.value.trim(),
    bedCount: Number(f.bedCount.value),
    chargePerDay: Number(f.chargePerDay.value),
    status: f.status.value,
    description: f.description.value.trim(),
  };
  UI.setButtonLoading(btn, true);
  try {
    if (id) await Api.put(`/rooms/${id}`, payload);
    else await Api.post('/rooms', payload);
    UI.toast(id ? 'Room updated.' : 'Room & beds created.');
    UI.closeModal('room-modal');
    loadRooms();
  } catch (err) {
    UI.toast(err.message, 'error');
  } finally {
    UI.setButtonLoading(btn, false);
  }
}

async function deleteRoom(id, num) {
  if (!(await UI.confirm({ title: 'Delete Room', message: `Delete Room ${num} and all its beds?`, confirmText: 'Delete' }))) return;
  try {
    await Api.del(`/rooms/${id}`);
    UI.toast('Room deleted.');
    loadRooms();
  } catch (err) {
    UI.toast(err.message, 'error');
  }
}
