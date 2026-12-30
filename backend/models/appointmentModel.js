const { pool, withTransaction } = require('../config/db');
const { generateCode } = require('../utils/idGenerator');
const { AppError } = require('../utils/response');

async function listAppointments({ search, status, doctorId, patientId, date, limit = 10, offset = 0, all = false }) {
  const conditions = [];
  const params = [];

  if (search) {
    conditions.push(`(a.AppointmentCode LIKE ? OR p.FullName LIKE ? OR p.PatientCode LIKE ? OR d.Name LIKE ?)`);
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }
  if (status) {
    conditions.push('a.Status = ?');
    params.push(status);
  }
  if (doctorId) {
    conditions.push('a.DoctorID = ?');
    params.push(Number(doctorId));
  }
  if (patientId) {
    conditions.push('a.PatientID = ?');
    params.push(Number(patientId));
  }
  if (date) {
    conditions.push('DATE(a.AppointmentDate) = ?');
    params.push(date);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM Appointments a
     JOIN Patients p ON p.PatientID = a.PatientID
     JOIN Doctors d ON d.DoctorID = a.DoctorID
     ${where}`,
    params
  );

  let sql = `
    SELECT a.AppointmentID, a.AppointmentCode, a.PatientID, a.DepartmentID, a.DoctorID,
           a.AppointmentDate, a.Reason, a.Status, a.CreatedBy, a.CreatedAt, a.UpdatedAt,
           p.FullName AS PatientName, p.PatientCode, p.Phone AS PatientPhone,
           d.Name AS DoctorName, d.ConsultationFee,
           dep.DepartmentName,
           (SELECT c.ConsultationID FROM Consultations c WHERE c.AppointmentID = a.AppointmentID LIMIT 1) AS ConsultationID
    FROM Appointments a
    JOIN Patients p ON p.PatientID = a.PatientID
    JOIN Doctors d ON d.DoctorID = a.DoctorID
    JOIN Departments dep ON dep.DepartmentID = a.DepartmentID
    ${where}
    ORDER BY a.AppointmentDate DESC
  `;
  const queryParams = [...params];
  if (!all) {
    sql += ' LIMIT ? OFFSET ?';
    queryParams.push(limit, offset);
  }

  const [rows] = await pool.query(sql, queryParams);
  return { rows, total: countRows[0].total };
}

async function findById(id) {
  const [rows] = await pool.query(
    `SELECT a.AppointmentID, a.AppointmentCode, a.PatientID, a.DepartmentID, a.DoctorID,
            a.AppointmentDate, a.Reason, a.Status, a.CreatedBy, a.CreatedAt, a.UpdatedAt,
            p.FullName AS PatientName, p.PatientCode, p.Phone AS PatientPhone, p.Gender, p.BloodGroup,
            d.Name AS DoctorName, d.ConsultationFee,
            dep.DepartmentName,
            (SELECT c.ConsultationID FROM Consultations c WHERE c.AppointmentID = a.AppointmentID LIMIT 1) AS ConsultationID
     FROM Appointments a
     JOIN Patients p ON p.PatientID = a.PatientID
     JOIN Doctors d ON d.DoctorID = a.DoctorID
     JOIN Departments dep ON dep.DepartmentID = a.DepartmentID
     WHERE a.AppointmentID = ?
     LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

async function createAppointment({ patientId, departmentId, doctorId, appointmentDate, reason, status = 'Scheduled', createdBy }) {
  return withTransaction(async (conn) => {
    // Verify doctor belongs to selected department
    const [docRows] = await conn.query(
      `SELECT DoctorID, DepartmentID, AvailabilityStatus FROM Doctors WHERE DoctorID = ? LIMIT 1`,
      [doctorId]
    );
    if (docRows.length === 0) {
      throw new AppError('Selected doctor does not exist.', 404);
    }
    if (docRows[0].DepartmentID !== Number(departmentId)) {
      throw new AppError('Selected doctor does not belong to the chosen department.', 400);
    }
    if (docRows[0].AvailabilityStatus === 'Inactive') {
      throw new AppError('Selected doctor is currently inactive.', 400);
    }

    // Check duplicate active slot (same doctor, same minute)
    const [dupRows] = await conn.query(
      `SELECT AppointmentID FROM Appointments
       WHERE DoctorID = ?
         AND DATE_FORMAT(AppointmentDate, '%Y-%m-%d %H:%i') = DATE_FORMAT(?, '%Y-%m-%d %H:%i')
         AND Status IN ('Scheduled', 'Confirmed', 'Completed')
       LIMIT 1
       FOR UPDATE`,
      [doctorId, appointmentDate]
    );
    if (dupRows.length > 0) {
      throw new AppError('This doctor already has an appointment booked for the selected time slot.', 409);
    }

    const code = await generateCode(conn, 'Appointments', 'AppointmentCode', 'APT', true);
    const [result] = await conn.query(
      `INSERT INTO Appointments
       (AppointmentCode, PatientID, DepartmentID, DoctorID, AppointmentDate, Reason, Status, CreatedBy)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [code, patientId, departmentId, doctorId, appointmentDate, reason || null, status, createdBy || null]
    );

    const [rows] = await conn.query(
      `SELECT a.AppointmentID, a.AppointmentCode, a.PatientID, a.DepartmentID, a.DoctorID,
              a.AppointmentDate, a.Reason, a.Status, a.CreatedAt,
              p.FullName AS PatientName, p.PatientCode,
              d.Name AS DoctorName, dep.DepartmentName
       FROM Appointments a
       JOIN Patients p ON p.PatientID = a.PatientID
       JOIN Doctors d ON d.DoctorID = a.DoctorID
       JOIN Departments dep ON dep.DepartmentID = a.DepartmentID
       WHERE a.AppointmentID = ?`,
      [result.insertId]
    );
    return rows[0];
  });
}

async function updateAppointmentStatus(id, status) {
  return withTransaction(async (conn) => {
    const [existing] = await conn.query(
      `SELECT * FROM Appointments WHERE AppointmentID = ? FOR UPDATE`,
      [id]
    );
    if (existing.length === 0) return null;

    if (status !== 'Cancelled' && existing[0].Status === 'Cancelled') {
      const [dup] = await conn.query(
        `SELECT AppointmentID FROM Appointments
         WHERE DoctorID = ?
           AND AppointmentID <> ?
           AND DATE_FORMAT(AppointmentDate, '%Y-%m-%d %H:%i') = DATE_FORMAT(?, '%Y-%m-%d %H:%i')
           AND Status IN ('Scheduled', 'Confirmed', 'Completed')
         LIMIT 1`,
        [existing[0].DoctorID, id, existing[0].AppointmentDate]
      );
      if (dup.length > 0) {
        throw new AppError('Cannot reactivate this appointment because the doctor slot is already booked.', 409);
      }
    }

    await conn.query(`UPDATE Appointments SET Status = ? WHERE AppointmentID = ?`, [status, id]);
    const [rows] = await conn.query(
      `SELECT a.AppointmentID, a.AppointmentCode, a.PatientID, a.DepartmentID, a.DoctorID,
              a.AppointmentDate, a.Reason, a.Status,
              p.FullName AS PatientName, d.Name AS DoctorName, dep.DepartmentName
       FROM Appointments a
       JOIN Patients p ON p.PatientID = a.PatientID
       JOIN Doctors d ON d.DoctorID = a.DoctorID
       JOIN Departments dep ON dep.DepartmentID = a.DepartmentID
       WHERE a.AppointmentID = ?`,
      [id]
    );
    return rows[0];
  });
}

async function deleteAppointment(id) {
  const [result] = await pool.query(`DELETE FROM Appointments WHERE AppointmentID = ?`, [id]);
  return result.affectedRows > 0;
}

module.exports = {
  listAppointments,
  findById,
  createAppointment,
  updateAppointmentStatus,
  deleteAppointment,
};
