const { pool } = require('../config/db');

async function findByIdentifier(identifier) {
  const [rows] = await pool.query(
    `SELECT u.*, d.DoctorID
     FROM Users u
     LEFT JOIN Doctors d ON d.UserID = u.UserID
     WHERE u.Username = ? OR u.Email = ?
     LIMIT 1`,
    [identifier, identifier]
  );
  return rows[0] || null;
}

async function findById(userId) {
  const [rows] = await pool.query(
    `SELECT u.UserID, u.FullName, u.Username, u.Email, u.Role, u.Phone, u.IsActive,
            u.LastLogin, u.CreatedAt, u.UpdatedAt, d.DoctorID
     FROM Users u
     LEFT JOIN Doctors d ON d.UserID = u.UserID
     WHERE u.UserID = ?
     LIMIT 1`,
    [userId]
  );
  return rows[0] || null;
}

async function findByIdWithPassword(userId) {
  const [rows] = await pool.query(
    `SELECT * FROM Users WHERE UserID = ? LIMIT 1`,
    [userId]
  );
  return rows[0] || null;
}

async function updateLastLogin(userId) {
  await pool.query(`UPDATE Users SET LastLogin = NOW() WHERE UserID = ?`, [userId]);
}

async function updatePassword(userId, passwordHash) {
  const [result] = await pool.query(
    `UPDATE Users SET PasswordHash = ? WHERE UserID = ?`,
    [passwordHash, userId]
  );
  return result.affectedRows > 0;
}

async function listUsers({ search, role, limit, offset }) {
  const conditions = [];
  const params = [];

  if (search) {
    conditions.push(`(u.FullName LIKE ? OR u.Username LIKE ? OR u.Email LIKE ?)`);
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  if (role) {
    conditions.push(`u.Role = ?`);
    params.push(role);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total FROM Users u ${where}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT u.UserID, u.FullName, u.Username, u.Email, u.Role, u.Phone, u.IsActive,
            u.LastLogin, u.CreatedAt, d.DoctorID, d.Name AS DoctorName
     FROM Users u
     LEFT JOIN Doctors d ON d.UserID = u.UserID
     ${where}
     ORDER BY u.CreatedAt DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return { rows, total: countRows[0].total };
}

async function createUser({ fullName, username, email, passwordHash, role, phone, isActive = 1 }) {
  const [result] = await pool.query(
    `INSERT INTO Users (FullName, Username, Email, PasswordHash, Role, Phone, IsActive)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [fullName, username, email, passwordHash, role, phone || null, isActive ? 1 : 0]
  );
  return findById(result.insertId);
}

async function updateUser(userId, { fullName, username, email, role, phone, isActive }) {
  const [result] = await pool.query(
    `UPDATE Users
     SET FullName = ?, Username = ?, Email = ?, Role = ?, Phone = ?, IsActive = ?
     WHERE UserID = ?`,
    [fullName, username, email, role, phone || null, isActive ? 1 : 0, userId]
  );
  return result.affectedRows > 0 ? findById(userId) : null;
}

async function deleteUser(userId) {
  const [result] = await pool.query(`DELETE FROM Users WHERE UserID = ?`, [userId]);
  return result.affectedRows > 0;
}

module.exports = {
  findByIdentifier,
  findById,
  findByIdWithPassword,
  updateLastLogin,
  updatePassword,
  listUsers,
  createUser,
  updateUser,
  deleteUser,
};
