const departmentModel = require('../models/departmentModel');
const { success, created, AppError } = require('../utils/response');
const { isNonEmptyString, parsePagination, cleanStr } = require('../utils/validators');

async function list(req, res) {
  const { page, limit, offset } = parsePagination(req.query, 10);
  const all = req.query.all === 'true';
  const { rows, total } = await departmentModel.listDepartments({
    search: cleanStr(req.query.search),
    includeInactive: req.query.includeInactive === 'true',
    all,
    limit,
    offset,
  });
  return success(res, rows, 'Departments retrieved successfully.', 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  });
}

async function create(req, res) {
  const departmentName = cleanStr(req.body.departmentName);
  if (!isNonEmptyString(departmentName)) {
    throw new AppError('Department name is required.', 400);
  }
  const dept = await departmentModel.createDepartment({
    departmentName,
    description: cleanStr(req.body.description),
    isActive: req.body.isActive === undefined ? 1 : req.body.isActive,
  });
  return created(res, dept, 'Department created successfully.');
}

async function update(req, res) {
  const id = Number(req.params.id);
  const departmentName = cleanStr(req.body.departmentName);
  if (!isNonEmptyString(departmentName)) {
    throw new AppError('Department name is required.', 400);
  }
  const dept = await departmentModel.updateDepartment(id, {
    departmentName,
    description: cleanStr(req.body.description),
    isActive: req.body.isActive === undefined ? 1 : req.body.isActive,
  });
  if (!dept) throw new AppError('Department not found.', 404);
  return success(res, dept, 'Department updated successfully.');
}

async function remove(req, res) {
  const deleted = await departmentModel.deleteDepartment(Number(req.params.id));
  if (!deleted) throw new AppError('Department not found.', 404);
  return success(res, null, 'Department deleted successfully.');
}

module.exports = { list, create, update, remove };
