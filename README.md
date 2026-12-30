# MediCare HMS – Hospital Management System

A complete, responsive, full-stack **Hospital Management System** built strictly with **HTML5, CSS3, Vanilla JavaScript, Node.js, Express.js, and MySQL**. Designed as a production-style final-year academic project covering the entire patient journey:

**Patient Registration → Appointment Booking → Doctor Consultation → Prescription → Laboratory Tests → Admission → Billing → Payment → Discharge**

---

## 1. Key Features

- **Role-Based Authentication & Security**:
  - Secure login/logout with **bcrypt** password hashing and **JWT** authentication.
  - Three roles: **Admin**, **Doctor**, and **Receptionist** with backend authorization middleware and frontend sidebar/page access control.
  - Change Password feature for logged-in users.
- **Dynamic Executive Dashboard**:
  - Live MySQL KPIs: Total Patients, Total Doctors, Total Appointments, Today's Appointments, Total Admissions, Available Beds, Total Revenue, Pending Payments.
  - Pure Vanilla JS SVG visualizations: Monthly Revenue bar chart, Patient Registration trend line chart, and Appointment Status donut chart.
  - Recent appointments, recent patient registrations, and live hospital alerts (low-stock medicines & pending lab tests).
- **Patient Management**: Unique Patient IDs (`PAT-YYYY-XXXX`), search by name/ID/phone, filters, update, safe delete/deactivate, and **comprehensive printable medical history**.
- **Doctors, Departments & Specializations**: Relational department & specialization modules linked via foreign keys to doctors with consultation fees and availability status.
- **Appointment Management**: Book appointments filtered by department, update status (`Scheduled`, `Confirmed`, `Completed`, `Cancelled`), and prevent duplicate active doctor time slots (both in transactional backend logic and a MySQL unique generated-column index).
- **Doctor Consultations**: Doctors view their appointments, record symptoms, diagnosis, vital signs, consultation notes, and follow-up dates, automatically marking appointments as completed.
- **Prescriptions & Pharmacy Medicines**: Multi-medicine prescriptions (`PrescriptionItems`), medicine stock & expiry tracking, reorder alerts, **transactional stock deduction on dispense** (blocks dispensing when stock is insufficient), and **printable prescriptions**.
- **Laboratory Management**: Configurable lab tests catalog (`LabTests`), patient lab orders (`PatientTests`), status workflow (`Pending → In Progress → Completed`), result entry, and **printable laboratory reports**.
- **Rooms & Beds**: Manage `General Ward`, `ICU`, and `Private Room` rooms, color-coded real-time bed chips (`Available`, `Occupied`, `Maintenance`), automatic bed count & availability tracking.
- **Patient Admissions**: Admit patients and allocate available beds inside a MySQL transaction. Prevents assigning the same bed to multiple active admissions (enforced in backend and DB).
- **Billing & Payments**: Backend-authoritative billing calculator aggregating consultation fees, medicine charges, lab charges, room stay charges, admission charges, and additional hospital charges. Supports discounts, partial/full payments via **Cash, UPI, Card, and Net Banking**, payment receipt history, and **printable invoices**.
- **Discharge Management**: Transactional patient discharge that updates admission status, automatically releases the allocated bed back to `Available`, optionally generates the final hospital bill, saves the discharge summary, and produces a **printable discharge summary**.
- **Admin User Management**: Full CRUD for Admin, Doctor, and Receptionist accounts.

---

## 2. Technology Stack

| Layer | Technologies |
|-------|--------------|
| **Frontend** | HTML5, CSS3, Vanilla JavaScript (ES6+, Fetch API, custom SVG charts) |
| **Backend** | Node.js, Express.js, `mysql2/promise`, `bcrypt`, `jsonwebtoken`, `helmet`, `cors`, `dotenv` |
| **Database** | MySQL 8.0+ (19 normalized relational tables, managed with MySQL Workbench) |
| **Tools** | Visual Studio Code, MySQL Workbench, Node.js, npm |

No React, Angular, Vue, PHP, Python, MongoDB, or third-party frontend frameworks are used.

---

## 3. Project Folder Structure

```text
MediCare/
├── backend/
│   ├── config/
│   │   └── db.js                 # mysql2 pool & transaction helper
│   ├── controllers/              # Request validation & HTTP handlers (16 modules)
│   ├── middleware/
│   │   ├── authMiddleware.js     # JWT verification & role authorization
│   │   └── errorHandler.js       # Centralized MySQL & app error handler
│   ├── models/                   # Parameterized SQL queries & transactions (14 modules)
│   ├── routes/                   # Express route definitions (16 modules)
│   ├── utils/
│   │   ├── checkDb.js            # Verifies MySQL connection & all 19 tables
│   │   ├── hashPassword.js       # CLI helper to generate bcrypt hashes
│   │   ├── idGenerator.js        # Human-readable unique code generator
│   │   ├── response.js           # Consistent JSON response & AppError helpers
│   │   └── validators.js         # Validation, pagination & date helpers
│   ├── server.js                 # Express entry point serving API & frontend
│   └── package.json
├── frontend/
│   ├── assets/logo.svg
│   ├── css/
│   │   ├── styles.css            # White/blue/teal medical design system
│   │   └── print.css             # Clean print layouts for clinical documents
│   ├── js/                       # api.js, auth.js, ui.js, charts.js + 16 page scripts
│   ├── index.html
│   ├── login.html
│   ├── dashboard.html
│   ├── patients.html
│   ├── doctors.html
│   ├── departments.html
│   ├── specializations.html
│   ├── appointments.html
│   ├── consultations.html
│   ├── prescriptions.html
│   ├── medicines.html
│   ├── laboratory.html
│   ├── rooms.html
│   ├── admissions.html
│   ├── billing.html
│   ├── payments.html
│   ├── discharges.html
│   └── users.html
├── database/
│   └── medicare_hms.sql          # Full schema (19 tables) + sample seed data
├── .env.example
├── .gitignore
└── README.md
```

---

## 4. Database Schema (19 Normalized Tables)

Database name: **`medicare_hms`**

1. `Users` — Login accounts, bcrypt hashes, roles (`Admin`, `Doctor`, `Receptionist`)
2. `Departments` — Clinical departments
3. `Specializations` — Medical specializations
4. `Doctors` — Linked to `Departments`, `Specializations`, and optionally `Users`
5. `Patients` — Patient demographics & unique `PatientCode`
6. `Appointments` — Prevents duplicate doctor slots via unique generated key `ActiveSlotKey`
7. `Consultations` — One-to-one linked to `Appointments`
8. `Medicines` — Inventory with `CHECK (StockQuantity >= 0)` & reorder levels
9. `Prescriptions` — Linked to `Consultations`, tracks dispense status
10. `PrescriptionItems` — Multi-medicine line items per prescription
11. `LabTests` — Diagnostic test catalog & pricing
12. `PatientTests` — Patient lab orders, results & completion timestamps
13. `Rooms` — `General Ward`, `ICU`, `Private Room` with daily rates
14. `Beds` — Individual beds linked to `Rooms`
15. `Admissions` — Prevents double bed allocation via unique generated key `ActiveBedKey`
16. `Billing` — Invoices with backend-calculated subtotals, discounts & balances
17. `BillItems` — Normalized line items referencing consultations, Rx, lab tests, rooms & admissions
18. `Payments` — Receipts supporting `Cash`, `UPI`, `Card`, `Net Banking`
19. `Discharges` — Discharge summaries linked to `Admissions` and final `Billing`

---

## 5. System Requirements

- **Node.js** v18+ (LTS recommended)
- **npm** v9+
- **MySQL Server** 8.0+
- **MySQL Workbench** 8.0+
- Modern web browser (Chrome, Edge, Firefox)

---

## 6. Installation & Setup Guide

### Step 1: Import the Database using MySQL Workbench

1. Open **MySQL Workbench** and connect to your local MySQL server.
2. Go to **File → Open SQL Script...** and select `database/medicare_hms.sql`.
3. Click the **Execute (⚡)** icon to run the entire script.
4. Refresh the **Schemas** pane and confirm **`medicare_hms`** appears with all **19 tables** and sample data.

*(Alternatively via CLI:)*
```bash
mysql -u root -p < database/medicare_hms.sql
```

### Step 2: Configure Environment Variables

1. Copy `.env.example` to `.env` in the project root:
   ```bash
   cp .env.example .env
   ```
   *(On Windows PowerShell: `Copy-Item .env.example .env`)*
2. Edit `.env` with your MySQL credentials and a strong `JWT_SECRET`:
   ```env
   PORT=5000
   NODE_ENV=development
   DB_HOST=localhost
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=your_mysql_password
   DB_NAME=medicare_hms
   JWT_SECRET=your_super_secret_random_key
   JWT_EXPIRES_IN=8h
   ```

### Step 3: Install Backend Dependencies

```bash
cd backend
npm install
```

### Step 4: Verify Database Connection

```bash
npm run init-db
```
Expected output:
```text
Connected to MySQL successfully.
Found 19 table(s).
All 19 MediCare HMS tables are present!
```

### Step 5: Start the Server

```bash
npm start
```
*(For development auto-reload: `npm run dev`)*

Open your browser at: **http://localhost:5000**

---

## 7. Default Login Credentials (Testing)

| Role | Username | Email | Password |
|------|----------|-------|----------|
| **Admin** | `admin` | `admin@medicarehms.local` | `Admin@123` |
| **Doctor** | `dr.sharma` | `sharma@medicarehms.local` | `Doctor@123` |
| **Receptionist** | `reception` | `reception@medicarehms.local` | `Recep@123` |

> **Security Tip:** Use the **Change Password** option inside the app after first login in any real deployment. You can also generate fresh bcrypt hashes anytime with:
> `npm run hash-password -- YourNewPassword`

---

## 8. Role-Based Access Matrix

| Module | Admin | Doctor | Receptionist |
|--------|-------|--------|--------------|
| Dashboard | Full | Doctor overview + hospital KPIs | Full |
| Patients | Full CRUD + History | View + History | Register / Edit / View |
| Doctors / Departments / Specializations | Full CRUD | View | View |
| Appointments | Full CRUD | View own / Consult / Update status | Book / Confirm / Cancel |
| Consultations | Full | Create & edit own | View |
| Prescriptions | Create / Dispense / Print | Create / View / Print | View / Dispense / Print |
| Medicines | Full CRUD | View | View |
| Laboratory | Full CRUD + Results | Assign / Results / Print | Assign / Results / Print |
| Rooms & Beds | Full CRUD | View | View / Toggle maintenance |
| Admissions | Full | View / Edit | Admit / View |
| Billing & Payments | Full | — | Generate bills / Record payments |
| Discharges | Full | Discharge / Summary | Discharge / Summary |
| Users | Full CRUD | — | — |

---

## 9. End-to-End Verification Checklist

1. Log in as **Receptionist** → Register a new patient → Note generated `PAT-YYYY-XXXX`.
2. Book an appointment for the patient with a doctor → Try booking the same doctor/time slot again (should be blocked with `409`).
3. Log in as **Doctor** → Open the appointment → Record consultation (symptoms, diagnosis, vitals) → Verify appointment changes to `Completed`.
4. Create a prescription with multiple medicines → Save (status `Pending`).
5. Log in as **Receptionist** → Dispense the prescription → Verify medicine stock decreased automatically in **Medicines**.
6. Go to **Laboratory** → Assign a lab test → Record result and mark `Completed` → Print lab report.
7. Go to **Admissions** → Admit the patient to an available bed → Verify bed turns **Occupied** in **Rooms & Beds**.
8. Go to **Discharges** → Discharge the patient with auto-bill enabled → Verify bed turns **Available** again and final invoice is created.
9. Go to **Billing** → Record a partial or full payment (Cash/UPI/Card/Net Banking) → Verify invoice status updates (`Partially Paid` → `Paid`) and Dashboard KPIs update live.
#   H o s p i t a l - m a n a g e m e n t - s y s t e m  
 