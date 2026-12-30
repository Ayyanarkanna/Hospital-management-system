const doctorModel = require('../models/doctorModel');
const { success, created, AppError } = require('../utils/response');
const {
  isNonEmptyString,
  isValidEmail,
  isValidPhone,
  isPositiveInt,
  isNonNegativeNumber,
  parsePagination,
  cleanStr,
} = require('../utils/validators');

const VALID_STATUS = ['Available', 'Busy', 'On Leave', 'Inactive'];

function validateDoctorPayload(body) {
  const name = cleanStr(body.name);
  const departmentId = Number(body.departmentId);
  const specializationId = Number(body.specializationId);
  const phone = cleanStr(body.phone);
  const email = cleanStr(body.email);
  const consultationFee = Number(body.consultationFee);
  const availabilityStatus = body.availabilityStatus || 'Available';

  if (!isNonEmptyString(name)) throw new AppError('Doctor name is required.', 400);
  if (!isPositiveInt(departmentId)) throw new AppError('Valid department is required.', 400);
  if (!isPositiveInt(specializationId)) throw new AppError('Valid specialization is required.', 400);
  if (!phone || !isValidPhone(phone)) throw new AppError('Valid phone number is required.', 400);
  if (!email || !isValidEmail(email)) throw new AppError('Valid email address is required.', 400);
  if (!isNonNegativeNumber(consultationFee)) throw new AppError('Consultation fee must be a non-negative number.', 400);
  if (!VALID_STATUS.includes(availabilityStatus)) throw new AppError('Invalid availability status.', 400);

  return {
    name,
    departmentId,
    specializationId,
    phone,
    email: email.toLowerCase(),
    qualification: cleanStr(body.qualification),
    consultationFee,
    availabilityStatus,
    userId: body.userId ? Number(body.userId) : null,
  };
}

async function list(req, res) {
  const { page, limit, offset } = parsePagination(req.query, 10);
  const all = req.query.all === 'true';
  const { rows, total } = await doctorModel.listDoctors({
    search: cleanStr(req.query.search),
    departmentId: req.query.departmentId || null,
    specializationId: req.query.specializationId || null,
    status: VALID_STATUS.includes(req.query.status) ? req.query.status : null,
    all,
    limit,
    offset,
  });

  return success(res, rows, 'Doctors retrieved successfully.', 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  });
}

async function getById(req, res) {
  const doctor = await doctorModel.findById(Number(req.params.id));
  if (!doctor) throw new AppError('Doctor not found.', 404);
  return success(res, doctor);
}

async function create(req, res) {
  const data = validateDoctorPayload(req.body);
  const doctor = await doctorModel.createDoctor(data);
  return created(res, doctor, 'Doctor added successfully.');
}

async function update(req, res) {
  const id = Number(req.params.id);
  const data = validateDoctorPayload(req.body);
  const doctor = await doctorModel.updateDoctor(id, data);
  if (!doctor) throw new AppError('Doctor not found.', 404);
  return success(res, doctor, 'Doctor updated successfully.');
}

async function remove(req, res) {
  const deleted = await doctorModel.deleteDoctor(Number(req.params.id));
  if (!deleted) throw new AppError('Doctor not found.', 404);
  return success(res, null, 'Doctor deleted successfully.');
}

module.exports = { list, getById, create, update, remove };
