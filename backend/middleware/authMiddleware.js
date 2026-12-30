const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const { fail } = require('../utils/response');

const JWT_SECRET = process.env.JWT_SECRET || 'medicare_hms_dev_secret_change_in_production_2026';

/**
 * Verify JWT token and attach user object to req.user
 */
async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return fail(res, 'Authentication required. Please log in.', 401);
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return fail(res, 'Authentication token missing.', 401);
    }

    const decoded = jwt.verify(token, JWT_SECRET);

    const [rows] = await pool.query(
      `SELECT u.UserID, u.FullName, u.Username, u.Email, u.Role, u.Phone, u.IsActive,
              d.DoctorID
       FROM Users u
       LEFT JOIN Doctors d ON d.UserID = u.UserID
       WHERE u.UserID = ?
       LIMIT 1`,
      [decoded.userId]
    );

    if (rows.length === 0 || !rows[0].IsActive) {
      return fail(res, 'User account is inactive or no longer exists.', 401);
    }

    req.user = {
      userId: rows[0].UserID,
      fullName: rows[0].FullName,
      username: rows[0].Username,
      email: rows[0].Email,
      role: rows[0].Role,
      phone: rows[0].Phone,
      doctorId: rows[0].DoctorID || null,
    };

    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return fail(res, 'Session expired. Please log in again.', 401);
    }
    if (err.name === 'JsonWebTokenError') {
      return fail(res, 'Invalid authentication token.', 401);
    }
    next(err);
  }
}

/**
 * Role-based access control middleware
 */
function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return fail(res, 'Authentication required.', 401);
    }
    if (!allowedRoles.includes(req.user.role)) {
      return fail(
        res,
        `Access denied. This action requires role: ${allowedRoles.join(' or ')}.`,
        403
      );
    }
    next();
  };
}

module.exports = {
  authenticate,
  authorize,
  JWT_SECRET,
};
