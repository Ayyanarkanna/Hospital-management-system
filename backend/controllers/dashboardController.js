const { pool } = require('../config/db');
const { success } = require('../utils/response');

async function getStats(req, res) {
  const isDoctor = req.user.role === 'Doctor' && req.user.doctorId;

  const [kpiRows] = await pool.query(`
    SELECT
      (SELECT COUNT(*) FROM Patients WHERE IsActive = 1) AS totalPatients,
      (SELECT COUNT(*) FROM Doctors) AS totalDoctors,
      (SELECT COUNT(*) FROM Appointments) AS totalAppointments,
      (SELECT COUNT(*) FROM Appointments WHERE DATE(AppointmentDate) = CURDATE() AND Status <> 'Cancelled') AS todayAppointments,
      (SELECT COUNT(*) FROM Admissions WHERE Status = 'Admitted') AS totalAdmissions,
      (SELECT COUNT(*) FROM Beds b JOIN Rooms r ON r.RoomID = b.RoomID WHERE b.Status = 'Available' AND r.Status = 'Active') AS availableBeds,
      (SELECT COUNT(*) FROM Beds b JOIN Rooms r ON r.RoomID = b.RoomID WHERE r.Status = 'Active') AS totalBeds,
      (SELECT COALESCE(SUM(Amount), 0) FROM Payments) AS totalRevenue,
      (SELECT COALESCE(SUM(PendingAmount), 0) FROM Billing WHERE PaymentStatus IN ('Pending', 'Partially Paid')) AS pendingPayments,
      (SELECT COUNT(*) FROM Medicines WHERE StockQuantity <= ReorderLevel) AS lowStockMedicines,
      (SELECT COUNT(*) FROM PatientTests WHERE Status IN ('Pending', 'In Progress')) AS pendingLabTests
  `);

  // Monthly revenue (last 6 months including current)
  const [monthlyRevenue] = await pool.query(`
    SELECT DATE_FORMAT(PaymentDate, '%Y-%m') AS monthKey,
           DATE_FORMAT(PaymentDate, '%b %Y') AS label,
           COALESCE(SUM(Amount), 0) AS revenue
    FROM Payments
    WHERE PaymentDate >= DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 5 MONTH)
    GROUP BY monthKey, label
    ORDER BY monthKey ASC
  `);

  // Patient registration stats (last 6 months)
  const [patientRegistrations] = await pool.query(`
    SELECT DATE_FORMAT(RegistrationDate, '%Y-%m') AS monthKey,
           DATE_FORMAT(RegistrationDate, '%b %Y') AS label,
           COUNT(*) AS count
    FROM Patients
    WHERE RegistrationDate >= DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 5 MONTH)
    GROUP BY monthKey, label
    ORDER BY monthKey ASC
  `);

  // Appointment status distribution
  const apptParams = [];
  let apptWhere = '';
  if (isDoctor) {
    apptWhere = 'WHERE DoctorID = ?';
    apptParams.push(req.user.doctorId);
  }
  const [appointmentStatuses] = await pool.query(
    `SELECT Status AS status, COUNT(*) AS count
     FROM Appointments
     ${apptWhere}
     GROUP BY Status`,
    apptParams
  );

  // Recent appointments
  const recentApptParams = [];
  let recentApptWhere = '';
  if (isDoctor) {
    recentApptWhere = 'WHERE a.DoctorID = ?';
    recentApptParams.push(req.user.doctorId);
  }
  const [recentAppointments] = await pool.query(
    `SELECT a.AppointmentID, a.AppointmentCode, a.AppointmentDate, a.Status, a.Reason,
            p.FullName AS PatientName, p.PatientCode,
            d.Name AS DoctorName, dep.DepartmentName
     FROM Appointments a
     JOIN Patients p ON p.PatientID = a.PatientID
     JOIN Doctors d ON d.DoctorID = a.DoctorID
     JOIN Departments dep ON dep.DepartmentID = a.DepartmentID
     ${recentApptWhere}
     ORDER BY a.AppointmentDate DESC
     LIMIT 8`,
    recentApptParams
  );

  // Recent patient registrations
  const [recentPatients] = await pool.query(`
    SELECT PatientID, PatientCode, FullName, Gender, BloodGroup, Phone, RegistrationDate
    FROM Patients
    WHERE IsActive = 1
    ORDER BY RegistrationDate DESC, PatientID DESC
    LIMIT 6
  `);

  // Doctor-specific quick metrics
  let doctorStats = null;
  if (isDoctor) {
    const [dRows] = await pool.query(
      `SELECT
         (SELECT COUNT(*) FROM Appointments WHERE DoctorID = ? AND DATE(AppointmentDate) = CURDATE() AND Status <> 'Cancelled') AS myTodayAppointments,
         (SELECT COUNT(*) FROM Appointments WHERE DoctorID = ? AND Status IN ('Scheduled', 'Confirmed')) AS myUpcomingAppointments,
         (SELECT COUNT(*) FROM Consultations WHERE DoctorID = ?) AS myConsultations,
         (SELECT COUNT(*) FROM Admissions WHERE DoctorID = ? AND Status = 'Admitted') AS myAdmittedPatients`,
      [req.user.doctorId, req.user.doctorId, req.user.doctorId, req.user.doctorId]
    );
    doctorStats = dRows[0];
  }

  return success(res, {
    kpis: kpiRows[0],
    doctorStats,
    charts: {
      monthlyRevenue,
      patientRegistrations,
      appointmentStatuses,
    },
    recentAppointments,
    recentPatients,
  });
}

module.exports = {
  getStats,
};
