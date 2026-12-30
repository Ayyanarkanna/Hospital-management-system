/**
 * Consistent JSON response helpers for MediCare HMS API
 */
function success(res, data = null, message = 'Success', statusCode = 200, meta = null) {
  const payload = {
    success: true,
    message,
    data,
  };
  if (meta) {
    payload.meta = meta;
  }
  return res.status(statusCode).json(payload);
}

function created(res, data = null, message = 'Created successfully') {
  return success(res, data, message, 201);
}

function fail(res, message = 'Request failed', statusCode = 400, errors = null) {
  const payload = {
    success: false,
    message,
  };
  if (errors) {
    payload.errors = errors;
  }
  return res.status(statusCode).json(payload);
}

class AppError extends Error {
  constructor(message, statusCode = 400, errors = null) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    this.isOperational = true;
  }
}

module.exports = {
  success,
  created,
  fail,
  AppError,
};
