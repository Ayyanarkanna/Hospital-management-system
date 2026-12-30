const appointmentModel = require('../models/appointmentModel');
const { success, created, AppError } = require('../utils/response');
const { isPositiveInt, parsePagination, cleanStr, toMySQLDateTime } = require('../utils/validators');

const VALID_STATUS = ['Scheduled', 'Confirmed', 'Completed', 'Cancelled'];

async function list(req, res) {
  const { page, limit, offset } = parsePagination(req.query, 10);
  const all = req.query.all === 'true';

  // Doctors see only their own appointments unless Admin/Receptionist
  let doctorId = req.query.doctorId ? Number(req.query.doctorId) : null;
  if (req.user.role === 'Doctor' && req.user.doctorId) {
    doctorId = req.user.doctorId;
  }

  const { rows, total } = await appointmentModel.listAppointments({
    search: cleanStr(req.query.search),
    status: VALID_STATUS.includes(req.query.status) ? req.query.status : null,
    doctorId,
    patientId: req.query.patientId ? Number(req.query.patientId) : null,
    date: cleanStr(req.query.date),
    limit,
    offset,
    all,
  });

  return success(res, rows, 'Appointments retrieved successfully.', 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  });
}

async function getById(req, res) {
  const appt = await appointmentModel.findById(Number(req.params.id));
  if (!appt) throw new AppError('Appointment not found.', 404);
  if (req.user.role === 'Doctor' && req.user.doctorId && appt.DoctorID !== req.user.doctorId) {
    throw new AppError('Access denied to another doctor\'s appointment.', 403);
  }
  return success(res, appt);
}

async function create(req, res) {
  const patientId = Number(req.body.patientId);
  const departmentId = Number(req.body.departmentId);
  const doctorId = Number(req.body.doctorId);
  const appointmentDate = toMySQLDateTime(req.body.appointmentDate);
  const status = req.body.status || 'Scheduled';

  if (!isPositiveInt(patientId)) throw new AppError('Please select a valid patient.', 400);
  if (!isPositiveInt(departmentId)) throw new AppError('Please select a valid department.', 400);
  if (!isPositiveInt(doctorId)) throw new AppError('Please select a valid doctor.', 400);
  if (!appointmentDate) throw new AppError('Please select a valid appointment date and time.', 400);
  if (!['Scheduled', 'Confirmed'].includes(status)) {
    throw new AppError('Initial appointment status must be Scheduled or Confirmed.', 400);
  }

  const appt = await appointmentModel.createAppointment({
    patientId,
    departmentId,
    doctorId,
    appointmentDate,
    reason: cleanStr(req.body.reason),
    status,
    createdBy: req.user.userId,
  });

  return created(res, appt, 'Appointment booked successfully.');
}

async function updateStatus(req, res) {
  const id = Number(req.params.id);
  const { status } = req.body;
  if (!VALID_STATUS.includes(status)) {
    throw new AppError(`Invalid status. Must be one of: ${VALID_STATUS.join(', ')}.`, 400);
  }

  const existing = await appointmentModel.findById(id);
  if (!existing) throw new AppError('Appointment not found.', 404);
  if (req.user.role === 'Doctor' && req.user.doctorId && existing.DoctorID !== req.user.doctorId) {
    throw new AppError('You can only update your own appointments.', 403);
  }

  const updated = await appointmentModel.updateAppointmentStatus(id, status);
  return success(res, updated, `Appointment marked as ${status}.`);
}

async function remove(req, res) {
  const deleted = await appointmentModel.deleteAppointment(Number(req.params.id));
  if (!deleted) throw new AppError('Appointment not found.', 404);
  return success(res, null, 'Appointment deleted successfully.');
}

module.exports = { list, getById, create, updateStatus, remove };
