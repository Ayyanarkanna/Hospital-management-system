const { pool, withTransaction } = require('../config/db');
const { AppError } = require('../utils/response');

async function listRooms({ search, roomType, status }) {
  const conditions = [];
  const params = [];

  if (search) {
    conditions.push('(r.RoomNumber LIKE ? OR r.Description LIKE ? OR r.Floor LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  if (roomType) {
    conditions.push('r.RoomType = ?');
    params.push(roomType);
  }
  if (status) {
    conditions.push('r.Status = ?');
    params.push(status);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const [rooms] = await pool.query(
    `SELECT r.*,
            (SELECT COUNT(*) FROM Beds b WHERE b.RoomID = r.RoomID) AS TotalBeds,
            (SELECT COUNT(*) FROM Beds b WHERE b.RoomID = r.RoomID AND b.Status = 'Available') AS AvailableBeds,
            (SELECT COUNT(*) FROM Beds b WHERE b.RoomID = r.RoomID AND b.Status = 'Occupied') AS OccupiedBeds
     FROM Rooms r
     ${where}
     ORDER BY r.RoomType ASC, r.RoomNumber ASC`,
    params
  );

  for (const room of rooms) {
    const [beds] = await pool.query(
      `SELECT b.*,
              ad.AdmissionID, ad.AdmissionCode, p.FullName AS PatientName, p.PatientCode
       FROM Beds b
       LEFT JOIN Admissions ad ON ad.BedID = b.BedID AND ad.Status = 'Admitted'
       LEFT JOIN Patients p ON p.PatientID = ad.PatientID
       WHERE b.RoomID = ?
       ORDER BY b.BedNumber ASC`,
      [room.RoomID]
    );
    room.beds = beds;
  }

  return rooms;
}

async function listAvailableBeds(roomType = null) {
  const conditions = [`b.Status = 'Available'`, `r.Status = 'Active'`];
  const params = [];
  if (roomType) {
    conditions.push('r.RoomType = ?');
    params.push(roomType);
  }
  const [rows] = await pool.query(
    `SELECT b.BedID, b.BedNumber, b.Status, r.RoomID, r.RoomNumber, r.RoomType, r.Floor, r.ChargePerDay
     FROM Beds b
     JOIN Rooms r ON r.RoomID = b.RoomID
     WHERE ${conditions.join(' AND ')}
     ORDER BY r.RoomType ASC, r.RoomNumber ASC, b.BedNumber ASC`,
    params
  );
  return rows;
}

async function createRoom({ roomNumber, roomType, floor, bedCount, chargePerDay, description, status = 'Active' }) {
  return withTransaction(async (conn) => {
    const [result] = await conn.query(
      `INSERT INTO Rooms (RoomNumber, RoomType, Floor, BedCount, ChargePerDay, Description, Status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [roomNumber, roomType, floor || null, bedCount, chargePerDay, description || null, status]
    );
    const roomId = result.insertId;

    for (let i = 1; i <= Number(bedCount); i += 1) {
      await conn.query(
        `INSERT INTO Beds (RoomID, BedNumber, Status) VALUES (?, ?, 'Available')`,
        [roomId, `B-${String(i).padStart(2, '0')}`]
      );
    }

    const [rows] = await conn.query(`SELECT * FROM Rooms WHERE RoomID = ?`, [roomId]);
    const [beds] = await conn.query(`SELECT * FROM Beds WHERE RoomID = ? ORDER BY BedNumber ASC`, [roomId]);
    rows[0].beds = beds;
    return rows[0];
  });
}

async function updateRoom(id, { roomNumber, roomType, floor, chargePerDay, description, status }) {
  const [result] = await pool.query(
    `UPDATE Rooms
     SET RoomNumber = ?, RoomType = ?, Floor = ?, ChargePerDay = ?, Description = ?, Status = ?
     WHERE RoomID = ?`,
    [roomNumber, roomType, floor || null, chargePerDay, description || null, status || 'Active', id]
  );
  if (result.affectedRows === 0) return null;
  const [rows] = await pool.query(`SELECT * FROM Rooms WHERE RoomID = ?`, [id]);
  const [beds] = await pool.query(`SELECT * FROM Beds WHERE RoomID = ? ORDER BY BedNumber ASC`, [id]);
  rows[0].beds = beds;
  return rows[0];
}

async function addBedToRoom(roomId, bedNumber) {
  return withTransaction(async (conn) => {
    const [roomRows] = await conn.query(`SELECT * FROM Rooms WHERE RoomID = ? FOR UPDATE`, [roomId]);
    if (roomRows.length === 0) throw new AppError('Room not found.', 404);

    const [res] = await conn.query(
      `INSERT INTO Beds (RoomID, BedNumber, Status) VALUES (?, ?, 'Available')`,
      [roomId, bedNumber]
    );
    await conn.query(
      `UPDATE Rooms SET BedCount = (SELECT COUNT(*) FROM Beds WHERE RoomID = ?) WHERE RoomID = ?`,
      [roomId, roomId]
    );
    const [bed] = await conn.query(`SELECT * FROM Beds WHERE BedID = ?`, [res.insertId]);
    return bed[0];
  });
}

async function updateBedStatus(bedId, status) {
  return withTransaction(async (conn) => {
    const [bedRows] = await conn.query(`SELECT * FROM Beds WHERE BedID = ? FOR UPDATE`, [bedId]);
    if (bedRows.length === 0) return null;

    if (status === 'Available' || status === 'Maintenance') {
      const [activeAdm] = await conn.query(
        `SELECT AdmissionID FROM Admissions WHERE BedID = ? AND Status = 'Admitted' LIMIT 1`,
        [bedId]
      );
      if (activeAdm.length > 0) {
        throw new AppError('Cannot change status of a bed currently assigned to an admitted patient.', 409);
      }
    }

    await conn.query(`UPDATE Beds SET Status = ? WHERE BedID = ?`, [status, bedId]);
    const [updated] = await conn.query(`SELECT * FROM Beds WHERE BedID = ?`, [bedId]);
    return updated[0];
  });
}

async function deleteRoom(id) {
  const [occ] = await pool.query(
    `SELECT COUNT(*) AS cnt FROM Beds WHERE RoomID = ? AND Status = 'Occupied'`,
    [id]
  );
  if (occ[0].cnt > 0) {
    throw new AppError('Cannot delete a room with occupied beds.', 409);
  }
  const [result] = await pool.query(`DELETE FROM Rooms WHERE RoomID = ?`, [id]);
  return result.affectedRows > 0;
}

module.exports = {
  listRooms,
  listAvailableBeds,
  createRoom,
  updateRoom,
  addBedToRoom,
  updateBedStatus,
  deleteRoom,
};
