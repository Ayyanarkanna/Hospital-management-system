const patientModel = require('../models/patientModel');
const { success, created, AppError } = require('../utils/response');
const { isNonEmptyString, isValidEmail, isValidPhone, parsePagination, cleanStr, toMySQLDate } = require('../utils/validators');

const VALID_GENDERS = ['Male', 'Female', 'Other'];
const VALID_BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'];

function validatePatientPayload(body) {
  const fullName = cleanStr(body.fullName);
  const dateOfBirth = toMySQLDate(body.dateOfBirth);
  const gender = body.gender;
  const phone = cleanStr(body.phone);
  const email = cleanStr(body.email);
  const address = cleanStr(body.address);
  const bloodGroup = body.bloodGroup || 'Unknown';

  if (!isNonEmptyString(fullName)) throw new AppError('Full name is required.', 400);
  if (!dateOfBirth) throw new AppError('Valid date of birth is required.', 400);
  if (!VALID_GENDERS.includes(gender)) throw new AppError('Valid gender is required.', 400);
  if (!phone || !isValidPhone(phone)) throw new AppError('Valid phone number is required.', 400);
  if (email && !isValidEmail(email)) throw new AppError('Please provide a valid email address.', 400);
  if (!isNonEmptyString(address)) throw new AppError('Address is required.', 400);
  if (!VALID_BLOOD.includes(bloodGroup)) throw new AppError('Invalid blood group.', 400);

  return {
    fullName,
    dateOfBirth,
    gender,
    phone,
    email,
    address,
    bloodGroup,
    emergencyContactName: cleanStr(body.emergencyContactName),
    emergencyContactPhone: cleanStr(body.emergencyContactPhone),
    isActive: body.isActive,
  };
}

async function list(req, res) {
  const { page, limit, offset } = parsePagination(req.query, 10);
  const all = req.query.all === 'true';
  const { rows, total } = await patientModel.listPatients({
    search: cleanStr(req.query.search),
    bloodGroup: VALID_BLOOD.includes(req.query.bloodGroup) ? req.query.bloodGroup : null,
    gender: VALID_GENDERS.includes(req.query.gender) ? req.query.gender : null,
    includeInactive: req.query.includeInactive === 'true',
    all,
    limit,
    offset,
  });

  return success(res, rows, 'Patients retrieved successfully.', 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  });
}

async function getById(req, res) {
  const patient = await patientModel.findById(Number(req.params.id));
  if (!patient) throw new AppError('Patient not found.', 404);
  return success(res, patient);
}

async function getHistory(req, res) {
  const history = await patientModel.getMedicalHistory(Number(req.params.id));
  if (!history) throw new AppError('Patient not found.', 404);
  return success(res, history, 'Patient medical history retrieved.');
}

async function create(req, res) {
  const data = validatePatientPayload(req.body);
  const patient = await patientModel.createPatient(data);
  return created(res, patient, 'Patient registered successfully.');
}

async function update(req, res) {
  const id = Number(req.params.id);
  const data = validatePatientPayload(req.body);
  const patient = await patientModel.updatePatient(id, data);
  if (!patient) throw new AppError('Patient not found.', 404);
  return success(res, patient, 'Patient updated successfully.');
}

async function remove(req, res) {
  const id = Number(req.params.id);
  const result = await patientModel.deactivateOrDeletePatient(id);
  if (!result) throw new AppError('Patient not found.', 404);
  return success(res, result, result.message);
}

module.exports = {
  list,
  getById,
  getHistory,
  create,
  update,
  remove,
};
