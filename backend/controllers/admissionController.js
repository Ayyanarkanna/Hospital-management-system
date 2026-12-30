const admissionModel = require('../models/admissionModel');
const { success, created, AppError } = require('../utils/response');
const { isNonEmptyString, isPositiveInt, isNonNegativeNumber, parsePagination, cleanStr, toMySQLDateTime } = require('../utils/validators');

async function list(req, res) {
  const { page, limit, offset } = parsePagination(req.query, 10);
  const all = req.query.all === 'true';
  const { rows, total } = await admissionModel.listAdmissions({
    search: cleanStr(req.query.search),
    status: ['Admitted', 'Discharged'].includes(req.query.status) ? req.query.status : null,
    patientId: req.query.patientId ? Number(req.query.patientId) : null,
    doctorId: req.query.doctorId ? Number(req.query.doctorId) : null,
    limit,
    offset,
    all,
  });

  return success(res, rows, 'Admissions retrieved successfully.', 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  });
}

async function getById(req, res) {
  const adm = await admissionModel.findById(Number(req.params.id));
  if (!adm) throw new AppError('Admission not found.', 404);
  return success(res, adm);
}

async function create(req, res) {
  const patientId = Number(req.body.patientId);
  const doctorId = Number(req.body.doctorId);
  const bedId = Number(req.body.bedId);
  const reasonForAdmission = cleanStr(req.body.reasonForAdmission);
  const admissionCharge = req.body.admissionCharge !== undefined ? Number(req.body.admissionCharge) : 500;

  if (!isPositiveInt(patientId)) throw new AppError('Please select a valid patient.', 400);
  if (!isPositiveInt(doctorId)) throw new AppError('Please select an attending doctor.', 400);
  if (!isPositiveInt(bedId)) throw new AppError('Please select an available bed.', 400);
  if (!isNonEmptyString(reasonForAdmission)) throw new AppError('Reason for admission is required.', 400);
  if (!isNonNegativeNumber(admissionCharge)) throw new AppError('Admission charge must be non-negative.', 400);

  const adm = await admissionModel.createAdmission({
    patientId,
    doctorId,
    bedId,
    admissionDate: toMySQLDateTime(req.body.admissionDate),
    reasonForAdmission,
    admissionCharge,
    admittedBy: req.user.userId,
  });

  return created(res, adm, 'Patient admitted and bed allocated successfully.');
}

async function update(req, res) {
  const id = Number(req.params.id);
  const updated = await admissionModel.updateAdmission(id, {
    doctorId: req.body.doctorId ? Number(req.body.doctorId) : null,
    reasonForAdmission: cleanStr(req.body.reasonForAdmission),
    admissionCharge: req.body.admissionCharge !== undefined ? Number(req.body.admissionCharge) : undefined,
  });
  if (!updated) throw new AppError('Admission not found.', 404);
  return success(res, updated, 'Admission updated successfully.');
}

module.exports = { list, getById, create, update };
