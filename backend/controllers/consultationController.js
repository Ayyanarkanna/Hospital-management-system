const consultationModel = require('../models/consultationModel');
const { success, created, AppError } = require('../utils/response');
const { isNonEmptyString, isPositiveInt, parsePagination, cleanStr, toMySQLDate } = require('../utils/validators');

async function list(req, res) {
  const { page, limit, offset } = parsePagination(req.query, 10);
  const all = req.query.all === 'true';

  let doctorId = req.query.doctorId ? Number(req.query.doctorId) : null;
  if (req.user.role === 'Doctor' && req.user.doctorId) {
    doctorId = req.user.doctorId;
  }

  const { rows, total } = await consultationModel.listConsultations({
    search: cleanStr(req.query.search),
    doctorId,
    patientId: req.query.patientId ? Number(req.query.patientId) : null,
    limit,
    offset,
    all,
  });

  return success(res, rows, 'Consultations retrieved successfully.', 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  });
}

async function getById(req, res) {
  const cons = await consultationModel.findById(Number(req.params.id));
  if (!cons) throw new AppError('Consultation not found.', 404);
  if (req.user.role === 'Doctor' && req.user.doctorId && cons.DoctorID !== req.user.doctorId) {
    throw new AppError('Access denied to another doctor\'s consultation.', 403);
  }
  return success(res, cons);
}

async function create(req, res) {
  const appointmentId = Number(req.body.appointmentId);
  const symptoms = cleanStr(req.body.symptoms);
  const diagnosis = cleanStr(req.body.diagnosis);
  const status = req.body.status === 'In Progress' ? 'In Progress' : 'Completed';

  if (!isPositiveInt(appointmentId)) throw new AppError('Valid appointment is required.', 400);
  if (!isNonEmptyString(symptoms)) throw new AppError('Symptoms are required.', 400);
  if (!isNonEmptyString(diagnosis)) throw new AppError('Diagnosis is required.', 400);

  const requestingDoctorId = req.user.role === 'Doctor' ? req.user.doctorId : null;
  const cons = await consultationModel.createConsultation({
    appointmentId,
    symptoms,
    diagnosis,
    consultationNotes: cleanStr(req.body.consultationNotes),
    vitalSigns: cleanStr(req.body.vitalSigns),
    followUpDate: toMySQLDate(req.body.followUpDate),
    status,
    requestingDoctorId,
  });

  return created(res, cons, 'Consultation saved successfully.');
}

async function update(req, res) {
  const id = Number(req.params.id);
  const existing = await consultationModel.findById(id);
  if (!existing) throw new AppError('Consultation not found.', 404);
  if (req.user.role === 'Doctor' && req.user.doctorId && existing.DoctorID !== req.user.doctorId) {
    throw new AppError('You can only edit your own consultations.', 403);
  }

  const symptoms = cleanStr(req.body.symptoms);
  const diagnosis = cleanStr(req.body.diagnosis);
  if (!isNonEmptyString(symptoms) || !isNonEmptyString(diagnosis)) {
    throw new AppError('Symptoms and diagnosis are required.', 400);
  }

  const updated = await consultationModel.updateConsultation(id, {
    symptoms,
    diagnosis,
    consultationNotes: cleanStr(req.body.consultationNotes),
    vitalSigns: cleanStr(req.body.vitalSigns),
    followUpDate: toMySQLDate(req.body.followUpDate),
    status: req.body.status === 'In Progress' ? 'In Progress' : 'Completed',
  });
  return success(res, updated, 'Consultation updated successfully.');
}

module.exports = { list, getById, create, update };
