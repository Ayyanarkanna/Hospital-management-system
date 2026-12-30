document.addEventListener('DOMContentLoaded', async () => {
  const user = await Auth.initShell({
    activePage: 'dashboard',
    title: 'Hospital Dashboard',
    subtitle: 'Real-time overview of MediCare HMS operations',
  });
  if (!user) return;

  if (user.role === 'Doctor') {
    document.querySelectorAll('.role-finance-link').forEach((el) => (el.style.display = 'none'));
  }

  document.getElementById('recent-appointments-body').innerHTML = UI.loadingRow(4);
  document.getElementById('recent-patients-body').innerHTML = UI.loadingRow(4);

  try {
    const res = await Api.get('/dashboard/stats');
    const { kpis, doctorStats, charts, recentAppointments, recentPatients } = res.data;

    document.getElementById('kpi-patients').textContent = Number(kpis.totalPatients || 0).toLocaleString();
    document.getElementById('kpi-doctors').textContent = Number(kpis.totalDoctors || 0).toLocaleString();
    document.getElementById('kpi-appointments').textContent = Number(kpis.totalAppointments || 0).toLocaleString();
    document.getElementById('kpi-today').textContent = Number(kpis.todayAppointments || 0).toLocaleString();
    document.getElementById('kpi-admissions').textContent = Number(kpis.totalAdmissions || 0).toLocaleString();
    document.getElementById('kpi-beds').textContent = Number(kpis.availableBeds || 0).toLocaleString();
    document.getElementById('kpi-beds-note').textContent = `Out of ${kpis.totalBeds || 0} active beds`;
    document.getElementById('kpi-revenue').textContent = UI.formatCurrency(kpis.totalRevenue || 0);
    document.getElementById('kpi-pending').textContent = UI.formatCurrency(kpis.pendingPayments || 0);

    const banner = document.getElementById('role-banner');
    if (user.role === 'Doctor' && doctorStats) {
      banner.style.display = 'flex';
      banner.innerHTML = `<strong>Doctor Overview:</strong> Today's appointments: <strong>${doctorStats.myTodayAppointments}</strong> &bull; Upcoming: <strong>${doctorStats.myUpcomingAppointments}</strong> &bull; Completed consultations: <strong>${doctorStats.myConsultations}</strong> &bull; Your admitted patients: <strong>${doctorStats.myAdmittedPatients}</strong>`;
    } else if (Number(kpis.lowStockMedicines) > 0 || Number(kpis.pendingLabTests) > 0) {
      banner.style.display = 'flex';
      banner.innerHTML = `<strong>Hospital Alerts:</strong> <span>${kpis.lowStockMedicines} medicine(s) are at or below reorder stock level.</span> &bull; <span>${kpis.pendingLabTests} laboratory test(s) are pending or in progress.</span>`;
    }

    // Charts
    Charts.barChart('chart-revenue', charts.monthlyRevenue, {
      valueKey: 'revenue',
      labelKey: 'label',
      color: '#0284c7',
      formatValue: (v) => UI.formatCurrency(v),
    });

    Charts.donutChart('chart-appointments', charts.appointmentStatuses);

    Charts.lineChart('chart-registrations', charts.patientRegistrations, {
      valueKey: 'count',
      labelKey: 'label',
      color: '#0d9488',
    });

    // Recent Appointments
    const apptBody = document.getElementById('recent-appointments-body');
    if (!recentAppointments || recentAppointments.length === 0) {
      apptBody.innerHTML = UI.emptyRow(4, 'No appointments recorded yet.');
    } else {
      apptBody.innerHTML = recentAppointments
        .map(
          (a) => `
        <tr>
          <td><span class="cell-primary">${UI.escapeHtml(a.PatientName)}</span><span class="cell-sub">${UI.escapeHtml(a.PatientCode)}</span></td>
          <td>${UI.escapeHtml(a.DoctorName)}<span class="cell-sub">${UI.escapeHtml(a.DepartmentName)}</span></td>
          <td>${UI.formatDateTime(a.AppointmentDate)}</td>
          <td>${UI.statusBadge(a.Status)}</td>
        </tr>`
        )
        .join('');
    }

    // Recent Patients
    const patBody = document.getElementById('recent-patients-body');
    if (!recentPatients || recentPatients.length === 0) {
      patBody.innerHTML = UI.emptyRow(4, 'No patients registered yet.');
    } else {
      patBody.innerHTML = recentPatients
        .map(
          (p) => `
        <tr>
          <td><span class="code-pill">${UI.escapeHtml(p.PatientCode)}</span></td>
          <td><span class="cell-primary">${UI.escapeHtml(p.FullName)}</span><span class="cell-sub">${UI.escapeHtml(p.Phone)}</span></td>
          <td><span class="badge badge-danger">${UI.escapeHtml(p.BloodGroup)}</span></td>
          <td>${UI.formatDate(p.RegistrationDate)}</td>
        </tr>`
        )
        .join('');
    }
  } catch (err) {
    UI.toast(err.message, 'error');
  }
});
