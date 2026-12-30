const { fail } = require('../utils/response');

/**
 * Centralized Express error handler
 */
function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  // Operational application errors
  if (err.isOperational) {
    return fail(res, err.message, err.statusCode || 400, err.errors || null);
  }

  // MySQL-specific error translation
  if (err && err.code) {
    switch (err.code) {
      case 'ER_DUP_ENTRY': {
        const msg = err.sqlMessage || '';
        if (msg.includes('uq_doctor_active_slot')) {
          return fail(res, 'This doctor already has an active appointment at the selected date and time.', 409);
        }
        if (msg.includes('uq_active_bed')) {
          return fail(res, 'The selected bed is currently occupied by another active admission.', 409);
        }
        if (msg.includes('Email')) {
          return fail(res, 'An account or record with this email address already exists.', 409);
        }
        if (msg.includes('Username')) {
          return fail(res, 'This username is already taken.', 409);
        }
        return fail(res, 'Duplicate record detected. This value must be unique.', 409);
      }
      case 'ER_ROW_IS_REFERENCED_2':
      case 'ER_ROW_IS_REFERENCED':
        return fail(
          res,
          'Cannot delete this record because it is linked to other hospital records.',
          409
        );
      case 'ER_NO_REFERENCED_ROW_2':
      case 'ER_NO_REFERENCED_ROW':
        return fail(res, 'One or more referenced records do not exist.', 400);
      case 'ER_CHECK_CONSTRAINT_VIOLATED':
        return fail(res, 'Data violates database validation rules (e.g., negative quantity or amount).', 400);
      case 'ER_DATA_TOO_LONG':
        return fail(res, 'One of the provided fields exceeds the maximum allowed length.', 400);
      case 'ECONNREFUSED':
      case 'ER_ACCESS_DENIED_ERROR':
      case 'ER_BAD_DB_ERROR':
        return fail(
          res,
          'Database connection error. Please verify MySQL is running and .env credentials are correct.',
          503
        );
      default:
        break;
    }
  }

  // Invalid JSON body
  if (err.type === 'entity.parse.failed') {
    return fail(res, 'Invalid JSON payload.', 400);
  }

  console.error('[MediCare HMS Error]', err);
  const message =
    process.env.NODE_ENV === 'production'
      ? 'An unexpected server error occurred.'
      : err.message || 'Internal server error';
  return fail(res, message, err.statusCode || 500);
}

/**
 * Wrapper to forward async route rejections to errorHandler
 */
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

module.exports = {
  errorHandler,
  asyncHandler,
};
