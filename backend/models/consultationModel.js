const { pool, withTransaction } = require('../config/db');
const { AppError } = require('../utils/response');

async function listConsultations({ search, doctorId, patientId, limit = 10, offset = 0, all = false }) {
  const conditions = [];
  const params = [];

  if (search) {
    conditions.push(`(p.FullName LIKE ? OR p.PatientCode LIKE ? OR d.Name LIKE ? OR c.Diagnosis LIKE ? OR a.AppointmentCode LIKE ?)`);
    const like = `%${search}%`;
    params.push(like, like, like, like, like);
  }
  if (doctorId) {
    conditions.push('c.DoctorID = ?');
    params.push(Number(doctorId));
  }
  if (patientId) {
    conditions.push('c.PatientID = ?');
    params.push(Number(patientId));
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM Consultations c
     JOIN Patients p ON p.PatientID = c.PatientID
     JOIN Doctors d ON d.DoctorID = c.DoctorID
     JOIN Appointments a ON a.AppointmentID = c.AppointmentID
     ${where}`,
    params
  );

  let sql = `
    SELECT c.*,
           a.AppointmentCode, a.AppointmentDate,
           p.FullName AS PatientName, p.PatientCode, p.Gender, p.BloodGroup,
           d.Name AS DoctorName, dep.DepartmentName
    FROM Consultations c
    JOIN Appointments a ON a.AppointmentID = c.AppointmentID
    JOIN Patients p ON p.PatientID = c.PatientID
    JOIN Doctors d ON d.DoctorID = c.DoctorID
    JOIN Departments dep ON dep.DepartmentID = a.DepartmentID
    ${where}
    ORDER BY c.ConsultationDate DESC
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
    `SELECT c.*,
            a.AppointmentCode, a.AppointmentDate,
            p.FullName AS PatientName, p.PatientCode, p.Phone AS PatientPhone,
            p.DateOfBirth, p.Gender, p.BloodGroup,
            d.Name AS DoctorName, d.ConsultationFee,
            dep.DepartmentName
     FROM Consultations c
     JOIN Appointments a ON a.AppointmentID = c.AppointmentID
     JOIN Patients p ON p.PatientID = c.PatientID
     JOIN Doctors d ON d.DoctorID = c.DoctorID
     JOIN Departments dep ON dep.DepartmentID = a.DepartmentID
     WHERE c.ConsultationID = ?
     LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

async function createConsultation({ appointmentId, symptoms, diagnosis, consultationNotes, vitalSigns, followUpDate, status = 'Completed', requestingDoctorId }) {
  return withTransaction(async (conn) => {
    const [apptRows] = await conn.query(
      `SELECT * FROM Appointments WHERE AppointmentID = ? FOR UPDATE`,
      [appointmentId]
    );
    if (apptRows.length === 0) {
      throw new AppError('Appointment not found.', 404);
    }
    const appt = apptRows[0];
    if (appt.Status === 'Cancelled') {
      throw new AppError('Cannot create consultation for a cancelled appointment.', 400);
    }
    if (requestingDoctorId && Number(requestingDoctorId) !== Number(appt.DoctorID)) {
      throw new AppError('You can only record consultations for your own appointments.', 403);
    }

    const [existing] = await conn.query(
      `SELECT ConsultationID FROM Consultations WHERE AppointmentID = ? LIMIT 1`,
      [appointmentId]
    );
    if (existing.length > 0) {
      throw new AppError('A consultation already exists for this appointment.', 409);
    }

    const [result] = await conn.query(
      `INSERT INTO Consultations
       (AppointmentID, PatientID, DoctorID, Symptoms, Diagnosis, ConsultationNotes, VitalSigns, FollowUpDate, Status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        appointmentId,
        appt.PatientID,
        appt.DoctorID,
        symptoms,
        diagnosis,
        consultationNotes || null,
        vitalSigns || null,
        followUpDate || null,
        status,
      ]
    );

    if (status === 'Completed') {
      await conn.query(`UPDATE Appointments SET Status = 'Completed' WHERE AppointmentID = ?`, [appointmentId]);
    }

    const [rows] = await conn.query(
      `SELECT c.*, a.AppointmentCode, p.FullName AS PatientName, d.Name AS DoctorName
       FROM Consultations c
       JOIN Appointments a ON a.AppointmentID = c.AppointmentID
       JOIN Patients p ON p.PatientID = c.PatientID
       JOIN Doctors d ON d.DoctorID = c.DoctorID
       WHERE c.ConsultationID = ?`,
      [result.insertId]
    );
    return rows[0];
  });
}

async function updateConsultation(id, { symptoms, diagnosis, consultationNotes, vitalSigns, followUpDate, status }) {
  return withTransaction(async (conn) => {
    const [existing] = await conn.query(
      `SELECT * FROM Consultations WHERE ConsultationID = ? FOR UPDATE`,
      [id]
    );
    if (existing.length === 0) return null;

    await conn.query(
      `UPDATE Consultations
       SET Symptoms = ?, Diagnosis = ?, ConsultationNotes = ?, VitalSigns = ?, FollowUpDate = ?, Status = ?
       WHERE ConsultationID = ?`,
      [
        symptoms,
        diagnosis,
        consultationNotes || null,
        vitalSigns || null,
        followUpDate || null,
        status || existing[0].Status,
        id,
      ]
    );

    if (status === 'Completed') {
      await conn.query(`UPDATE Appointments SET Status = 'Completed' WHERE AppointmentID = ?`, [
        existing[0].AppointmentID,
      ]);
    }

    const [rows] = await conn.query(
      `SELECT c.*, a.AppointmentCode, p.FullName AS PatientName, d.Name AS DoctorName
       FROM Consultations c
       JOIN Appointments a ON a.AppointmentID = c.AppointmentID
       JOIN Patients p ON p.PatientID = c.PatientID
       JOIN Doctors d ON d.DoctorID = c.DoctorID
       WHERE c.ConsultationID = ?`,
      [id]
    );
    return rows[0];
  });
}

module.exports = {
  listConsultations,
  findById,
  createConsultation,
  updateConsultation,
};
