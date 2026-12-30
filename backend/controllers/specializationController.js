const specializationModel = require('../models/specializationModel');
const { success, created, AppError } = require('../utils/response');
const { isNonEmptyString, parsePagination, cleanStr } = require('../utils/validators');

async function list(req, res) {
  const { page, limit, offset } = parsePagination(req.query, 10);
  const all = req.query.all === 'true';
  const { rows, total } = await specializationModel.listSpecializations({
    search: cleanStr(req.query.search),
    includeInactive: req.query.includeInactive === 'true',
    all,
    limit,
    offset,
  });
  return success(res, rows, 'Specializations retrieved successfully.', 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  });
}

async function create(req, res) {
  const specializationName = cleanStr(req.body.specializationName);
  if (!isNonEmptyString(specializationName)) {
    throw new AppError('Specialization name is required.', 400);
  }
  const item = await specializationModel.createSpecialization({
    specializationName,
    description: cleanStr(req.body.description),
    isActive: req.body.isActive === undefined ? 1 : req.body.isActive,
  });
  return created(res, item, 'Specialization created successfully.');
}

async function update(req, res) {
  const id = Number(req.params.id);
  const specializationName = cleanStr(req.body.specializationName);
  if (!isNonEmptyString(specializationName)) {
    throw new AppError('Specialization name is required.', 400);
  }
  const item = await specializationModel.updateSpecialization(id, {
    specializationName,
    description: cleanStr(req.body.description),
    isActive: req.body.isActive === undefined ? 1 : req.body.isActive,
  });
  if (!item) throw new AppError('Specialization not found.', 404);
  return success(res, item, 'Specialization updated successfully.');
}

async function remove(req, res) {
  const deleted = await specializationModel.deleteSpecialization(Number(req.params.id));
  if (!deleted) throw new AppError('Specialization not found.', 404);
  return success(res, null, 'Specialization deleted successfully.');
}

module.exports = { list, create, update, remove };
