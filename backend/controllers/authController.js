const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const userModel = require('../models/userModel');
const { success, created, fail, AppError } = require('../utils/response');
const { JWT_SECRET } = require('../middleware/authMiddleware');
const { isNonEmptyString } = require('../utils/validators');

const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '8h';

async function login(req, res) {
  const { identifier, username, email, password } = req.body;
  const loginId = (identifier || username || email || '').trim();

  if (!isNonEmptyString(loginId) || !isNonEmptyString(password)) {
    throw new AppError('Please enter both username/email and password.', 400);
  }

  const user = await userModel.findByIdentifier(loginId);
  if (!user) {
    return fail(res, 'Invalid credentials. Please check your username and password.', 401);
  }

  if (!user.IsActive) {
    return fail(res, 'Your account has been deactivated. Contact an administrator.', 403);
  }

  const passwordMatch = await bcrypt.compare(password, user.PasswordHash);
  if (!passwordMatch) {
    return fail(res, 'Invalid credentials. Please check your username and password.', 401);
  }

  await userModel.updateLastLogin(user.UserID);

  const token = jwt.sign(
    {
      userId: user.UserID,
      username: user.Username,
      role: user.Role,
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );

  return success(
    res,
    {
      token,
      user: {
        userId: user.UserID,
        fullName: user.FullName,
        username: user.Username,
        email: user.Email,
        role: user.Role,
        phone: user.Phone,
        doctorId: user.DoctorID || null,
      },
    },
    'Login successful.'
  );
}

async function logout(req, res) {
  // Stateless JWT logout; client removes token
  return success(res, null, 'Logged out successfully.');
}

async function me(req, res) {
  const user = await userModel.findById(req.user.userId);
  if (!user) {
    throw new AppError('User not found.', 404);
  }
  return success(res, {
    userId: user.UserID,
    fullName: user.FullName,
    username: user.Username,
    email: user.Email,
    role: user.Role,
    phone: user.Phone,
    doctorId: user.DoctorID || null,
    lastLogin: user.LastLogin,
  });
}

async function changePassword(req, res) {
  const { currentPassword, newPassword, confirmPassword } = req.body;

  if (!isNonEmptyString(currentPassword) || !isNonEmptyString(newPassword)) {
    throw new AppError('Current password and new password are required.', 400);
  }
  if (newPassword.length < 6) {
    throw new AppError('New password must be at least 6 characters long.', 400);
  }
  if (confirmPassword !== undefined && newPassword !== confirmPassword) {
    throw new AppError('New password and confirmation do not match.', 400);
  }
  if (currentPassword === newPassword) {
    throw new AppError('New password must be different from the current password.', 400);
  }

  const user = await userModel.findByIdWithPassword(req.user.userId);
  if (!user) {
    throw new AppError('User not found.', 404);
  }

  const isMatch = await bcrypt.compare(currentPassword, user.PasswordHash);
  if (!isMatch) {
    return fail(res, 'Current password is incorrect.', 400);
  }

  const hash = await bcrypt.hash(newPassword, 10);
  await userModel.updatePassword(req.user.userId, hash);

  return success(res, null, 'Password updated successfully.');
}

module.exports = {
  login,
  logout,
  me,
  changePassword,
};
