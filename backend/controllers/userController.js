const bcrypt = require('bcrypt');
const userModel = require('../models/userModel');
const { success, created, AppError } = require('../utils/response');
const { isNonEmptyString, isValidEmail, parsePagination, cleanStr } = require('../utils/validators');

const VALID_ROLES = ['Admin', 'Doctor', 'Receptionist'];

async function list(req, res) {
  const { page, limit, offset } = parsePagination(req.query, 10);
  const search = cleanStr(req.query.search);
  const role = VALID_ROLES.includes(req.query.role) ? req.query.role : null;

  const { rows, total } = await userModel.listUsers({ search, role, limit, offset });
  return success(res, rows, 'Users retrieved successfully.', 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  });
}

async function getById(req, res) {
  const user = await userModel.findById(Number(req.params.id));
  if (!user) throw new AppError('User not found.', 404);
  return success(res, user);
}

async function create(req, res) {
  const { fullName, username, email, password, role, phone, isActive } = req.body;

  if (!isNonEmptyString(fullName) || !isNonEmptyString(username) || !isValidEmail(email)) {
    throw new AppError('Full name, username, and valid email address are required.', 400);
  }
  if (!isNonEmptyString(password) || password.length < 6) {
    throw new AppError('Password is required and must be at least 6 characters long.', 400);
  }
  if (!VALID_ROLES.includes(role)) {
    throw new AppError(`Invalid role. Must be one of: ${VALID_ROLES.join(', ')}.`, 400);
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await userModel.createUser({
    fullName: fullName.trim(),
    username: username.trim().toLowerCase(),
    email: email.trim().toLowerCase(),
    passwordHash,
    role,
    phone: cleanStr(phone),
    isActive: isActive === undefined ? 1 : isActive ? 1 : 0,
  });

  return created(res, user, 'User created successfully.');
}

async function update(req, res) {
  const userId = Number(req.params.id);
  const { fullName, username, email, role, phone, isActive, password } = req.body;

  if (!isNonEmptyString(fullName) || !isNonEmptyString(username) || !isValidEmail(email)) {
    throw new AppError('Full name, username, and valid email address are required.', 400);
  }
  if (!VALID_ROLES.includes(role)) {
    throw new AppError(`Invalid role. Must be one of: ${VALID_ROLES.join(', ')}.`, 400);
  }

  if (userId === req.user.userId && (isActive === false || isActive === 0)) {
    throw new AppError('You cannot deactivate your own account.', 400);
  }

  const updated = await userModel.updateUser(userId, {
    fullName: fullName.trim(),
    username: username.trim().toLowerCase(),
    email: email.trim().toLowerCase(),
    role,
    phone: cleanStr(phone),
    isActive: isActive === undefined ? 1 : isActive ? 1 : 0,
  });

  if (!updated) throw new AppError('User not found.', 404);

  if (isNonEmptyString(password)) {
    if (password.length < 6) {
      throw new AppError('Password must be at least 6 characters long.', 400);
    }
    const hash = await bcrypt.hash(password, 10);
    await userModel.updatePassword(userId, hash);
  }

  return success(res, updated, 'User updated successfully.');
}

async function remove(req, res) {
  const userId = Number(req.params.id);
  if (userId === req.user.userId) {
    throw new AppError('You cannot delete your own account.', 400);
  }
  const deleted = await userModel.deleteUser(userId);
  if (!deleted) throw new AppError('User not found.', 404);
  return success(res, null, 'User deleted successfully.');
}

module.exports = {
  list,
  getById,
  create,
  update,
  remove,
};
