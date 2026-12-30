const { pool, testConnection } = require('../config/db');

const EXPECTED_TABLES = [
  'Users',
  'Departments',
  'Specializations',
  'Doctors',
  'Patients',
  'Appointments',
  'Consultations',
  'Medicines',
  'Prescriptions',
  'PrescriptionItems',
  'LabTests',
  'PatientTests',
  'Rooms',
  'Beds',
  'Admissions',
  'Billing',
  'BillItems',
  'Payments',
  'Discharges',
];

async function main() {
  try {
    await testConnection();
    console.log('Connected to MySQL successfully.');
    const [rows] = await pool.query('SHOW TABLES');
    const existing = rows.map((r) => Object.values(r)[0]);
    const existingLower = new Set(existing.map((t) => t.toLowerCase()));
    const missing = EXPECTED_TABLES.filter((t) => !existingLower.has(t.toLowerCase()));

    console.log(`Found ${existing.length} table(s).`);
    if (missing.length > 0) {
      console.warn('Missing tables:', missing.join(', '));
      console.warn('Please import database/medicare_hms.sql using MySQL Workbench or the mysql CLI.');
      process.exitCode = 1;
    } else {
      console.log('All 19 MediCare HMS tables are present!');
    }
  } catch (err) {
    console.error('Database check failed:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();
