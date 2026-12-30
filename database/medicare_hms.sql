-- ============================================================================
-- MediCare HMS - Hospital Management System
-- Complete Normalized Relational Database Schema & Seed Data (MySQL 8.0+)
-- Compatible with MySQL Workbench direct import
-- ============================================================================

DROP DATABASE IF EXISTS medicare_hms;
CREATE DATABASE medicare_hms
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE medicare_hms;

-- ----------------------------------------------------------------------------
-- 1. Users (Authentication & Role-Based Access Control)
-- ----------------------------------------------------------------------------
CREATE TABLE Users (
  UserID INT AUTO_INCREMENT PRIMARY KEY,
  FullName VARCHAR(120) NOT NULL,
  Username VARCHAR(60) NOT NULL,
  Email VARCHAR(150) NOT NULL,
  PasswordHash VARCHAR(255) NOT NULL,
  Role ENUM('Admin', 'Doctor', 'Receptionist') NOT NULL,
  Phone VARCHAR(25) NULL,
  IsActive TINYINT(1) NOT NULL DEFAULT 1,
  LastLogin DATETIME NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_users_username UNIQUE (Username),
  CONSTRAINT uq_users_email UNIQUE (Email),
  INDEX idx_users_role (Role)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 2. Departments
-- ----------------------------------------------------------------------------
CREATE TABLE Departments (
  DepartmentID INT AUTO_INCREMENT PRIMARY KEY,
  DepartmentName VARCHAR(100) NOT NULL,
  Description TEXT NULL,
  IsActive TINYINT(1) NOT NULL DEFAULT 1,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_departments_name UNIQUE (DepartmentName)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 3. Specializations
-- ----------------------------------------------------------------------------
CREATE TABLE Specializations (
  SpecializationID INT AUTO_INCREMENT PRIMARY KEY,
  SpecializationName VARCHAR(100) NOT NULL,
  Description TEXT NULL,
  IsActive TINYINT(1) NOT NULL DEFAULT 1,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_specializations_name UNIQUE (SpecializationName)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 4. Doctors
-- ----------------------------------------------------------------------------
CREATE TABLE Doctors (
  DoctorID INT AUTO_INCREMENT PRIMARY KEY,
  DoctorCode VARCHAR(20) NOT NULL,
  UserID INT NULL,
  Name VARCHAR(120) NOT NULL,
  SpecializationID INT NOT NULL,
  DepartmentID INT NOT NULL,
  Phone VARCHAR(25) NOT NULL,
  Email VARCHAR(150) NOT NULL,
  Qualification VARCHAR(150) NULL,
  ConsultationFee DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  AvailabilityStatus ENUM('Available', 'Busy', 'On Leave', 'Inactive') NOT NULL DEFAULT 'Available',
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_doctors_code UNIQUE (DoctorCode),
  CONSTRAINT uq_doctors_userid UNIQUE (UserID),
  CONSTRAINT uq_doctors_email UNIQUE (Email),
  CONSTRAINT chk_doctors_fee CHECK (ConsultationFee >= 0),
  CONSTRAINT fk_doctors_user FOREIGN KEY (UserID) REFERENCES Users(UserID)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_doctors_specialization FOREIGN KEY (SpecializationID) REFERENCES Specializations(SpecializationID)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_doctors_department FOREIGN KEY (DepartmentID) REFERENCES Departments(DepartmentID)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  INDEX idx_doctors_name (Name),
  INDEX idx_doctors_dept (DepartmentID),
  INDEX idx_doctors_spec (SpecializationID)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 5. Patients
-- ----------------------------------------------------------------------------
CREATE TABLE Patients (
  PatientID INT AUTO_INCREMENT PRIMARY KEY,
  PatientCode VARCHAR(20) NOT NULL,
  FullName VARCHAR(120) NOT NULL,
  DateOfBirth DATE NOT NULL,
  Gender ENUM('Male', 'Female', 'Other') NOT NULL,
  Phone VARCHAR(25) NOT NULL,
  Email VARCHAR(150) NULL,
  Address VARCHAR(255) NOT NULL,
  BloodGroup ENUM('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown') NOT NULL DEFAULT 'Unknown',
  EmergencyContactName VARCHAR(120) NULL,
  EmergencyContactPhone VARCHAR(25) NULL,
  IsActive TINYINT(1) NOT NULL DEFAULT 1,
  RegistrationDate DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_patients_code UNIQUE (PatientCode),
  INDEX idx_patients_name (FullName),
  INDEX idx_patients_phone (Phone),
  INDEX idx_patients_regdate (RegistrationDate)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 6. Appointments (prevents duplicate active doctor slot via generated column)
-- ----------------------------------------------------------------------------
CREATE TABLE Appointments (
  AppointmentID INT AUTO_INCREMENT PRIMARY KEY,
  AppointmentCode VARCHAR(25) NOT NULL,
  PatientID INT NOT NULL,
  DepartmentID INT NOT NULL,
  DoctorID INT NOT NULL,
  AppointmentDate DATETIME NOT NULL,
  Reason VARCHAR(255) NULL,
  Status ENUM('Scheduled', 'Confirmed', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Scheduled',
  CreatedBy INT NULL,
  ActiveSlotKey VARCHAR(60) GENERATED ALWAYS AS (
    IF(Status IN ('Scheduled', 'Confirmed', 'Completed'),
       CONCAT(DoctorID, '|', LEFT(CAST(AppointmentDate AS CHAR(19)), 16)),
       NULL)
  ) STORED,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_appointments_code UNIQUE (AppointmentCode),
  CONSTRAINT uq_doctor_active_slot UNIQUE (ActiveSlotKey),
  CONSTRAINT fk_appointments_patient FOREIGN KEY (PatientID) REFERENCES Patients(PatientID)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_appointments_department FOREIGN KEY (DepartmentID) REFERENCES Departments(DepartmentID)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_appointments_doctor FOREIGN KEY (DoctorID) REFERENCES Doctors(DoctorID)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_appointments_createdby FOREIGN KEY (CreatedBy) REFERENCES Users(UserID)
    ON DELETE SET NULL ON UPDATE CASCADE,
  INDEX idx_appointments_date (AppointmentDate),
  INDEX idx_appointments_status (Status),
  INDEX idx_appointments_doctor (DoctorID),
  INDEX idx_appointments_patient (PatientID)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 7. Consultations
-- ----------------------------------------------------------------------------
CREATE TABLE Consultations (
  ConsultationID INT AUTO_INCREMENT PRIMARY KEY,
  AppointmentID INT NOT NULL,
  PatientID INT NOT NULL,
  DoctorID INT NOT NULL,
  ConsultationDate DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  Symptoms TEXT NOT NULL,
  Diagnosis TEXT NOT NULL,
  ConsultationNotes TEXT NULL,
  VitalSigns VARCHAR(255) NULL,
  FollowUpDate DATE NULL,
  Status ENUM('In Progress', 'Completed') NOT NULL DEFAULT 'Completed',
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_consultations_appointment UNIQUE (AppointmentID),
  CONSTRAINT fk_consultations_appointment FOREIGN KEY (AppointmentID) REFERENCES Appointments(AppointmentID)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_consultations_patient FOREIGN KEY (PatientID) REFERENCES Patients(PatientID)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_consultations_doctor FOREIGN KEY (DoctorID) REFERENCES Doctors(DoctorID)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  INDEX idx_consultations_patient (PatientID),
  INDEX idx_consultations_doctor (DoctorID),
  INDEX idx_consultations_date (ConsultationDate)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 8. Medicines (Pharmacy Inventory)
-- ----------------------------------------------------------------------------
CREATE TABLE Medicines (
  MedicineID INT AUTO_INCREMENT PRIMARY KEY,
  MedicineCode VARCHAR(25) NOT NULL,
  MedicineName VARCHAR(150) NOT NULL,
  GenericName VARCHAR(150) NULL,
  Category VARCHAR(80) NULL,
  StockQuantity INT NOT NULL DEFAULT 0,
  ReorderLevel INT NOT NULL DEFAULT 10,
  UnitPrice DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  ExpiryDate DATE NOT NULL,
  Manufacturer VARCHAR(150) NOT NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_medicines_code UNIQUE (MedicineCode),
  CONSTRAINT chk_medicines_stock CHECK (StockQuantity >= 0),
  CONSTRAINT chk_medicines_reorder CHECK (ReorderLevel >= 0),
  CONSTRAINT chk_medicines_price CHECK (UnitPrice >= 0),
  INDEX idx_medicines_name (MedicineName),
  INDEX idx_medicines_expiry (ExpiryDate)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 9. Prescriptions
-- ----------------------------------------------------------------------------
CREATE TABLE Prescriptions (
  PrescriptionID INT AUTO_INCREMENT PRIMARY KEY,
  PrescriptionCode VARCHAR(25) NOT NULL,
  ConsultationID INT NOT NULL,
  PatientID INT NOT NULL,
  DoctorID INT NOT NULL,
  PrescriptionDate DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  GeneralInstructions TEXT NULL,
  DispenseStatus ENUM('Pending', 'Dispensed', 'Cancelled') NOT NULL DEFAULT 'Pending',
  DispensedAt DATETIME NULL,
  DispensedBy INT NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_prescriptions_code UNIQUE (PrescriptionCode),
  CONSTRAINT fk_prescriptions_consultation FOREIGN KEY (ConsultationID) REFERENCES Consultations(ConsultationID)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_prescriptions_patient FOREIGN KEY (PatientID) REFERENCES Patients(PatientID)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_prescriptions_doctor FOREIGN KEY (DoctorID) REFERENCES Doctors(DoctorID)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_prescriptions_dispensedby FOREIGN KEY (DispensedBy) REFERENCES Users(UserID)
    ON DELETE SET NULL ON UPDATE CASCADE,
  INDEX idx_prescriptions_patient (PatientID),
  INDEX idx_prescriptions_status (DispenseStatus)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 10. PrescriptionItems (Supports multiple medicines per prescription)
-- ----------------------------------------------------------------------------
CREATE TABLE PrescriptionItems (
  PrescriptionItemID INT AUTO_INCREMENT PRIMARY KEY,
  PrescriptionID INT NOT NULL,
  MedicineID INT NOT NULL,
  Dosage VARCHAR(80) NOT NULL,
  Frequency VARCHAR(80) NOT NULL,
  DurationDays INT NOT NULL,
  Quantity INT NOT NULL,
  UnitPrice DECIMAL(10, 2) NOT NULL,
  Instructions VARCHAR(255) NULL,
  CONSTRAINT chk_pi_days CHECK (DurationDays > 0),
  CONSTRAINT chk_pi_qty CHECK (Quantity > 0),
  CONSTRAINT chk_pi_price CHECK (UnitPrice >= 0),
  CONSTRAINT fk_pi_prescription FOREIGN KEY (PrescriptionID) REFERENCES Prescriptions(PrescriptionID)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_pi_medicine FOREIGN KEY (MedicineID) REFERENCES Medicines(MedicineID)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  INDEX idx_pi_prescription (PrescriptionID),
  INDEX idx_pi_medicine (MedicineID)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 11. LabTests (Catalog)
-- ----------------------------------------------------------------------------
CREATE TABLE LabTests (
  LabTestID INT AUTO_INCREMENT PRIMARY KEY,
  TestCode VARCHAR(25) NOT NULL,
  TestName VARCHAR(150) NOT NULL,
  Category VARCHAR(80) NOT NULL,
  Description TEXT NULL,
  NormalRange VARCHAR(150) NULL,
  Unit VARCHAR(40) NULL,
  Price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  IsActive TINYINT(1) NOT NULL DEFAULT 1,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_labtests_code UNIQUE (TestCode),
  CONSTRAINT uq_labtests_name UNIQUE (TestName),
  CONSTRAINT chk_labtests_price CHECK (Price >= 0),
  INDEX idx_labtests_category (Category)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 12. PatientTests (Lab Orders & Results)
-- ----------------------------------------------------------------------------
CREATE TABLE PatientTests (
  PatientTestID INT AUTO_INCREMENT PRIMARY KEY,
  LabOrderCode VARCHAR(25) NOT NULL,
  PatientID INT NOT NULL,
  DoctorID INT NULL,
  ConsultationID INT NULL,
  LabTestID INT NOT NULL,
  OrderDate DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  TestFee DECIMAL(10, 2) NOT NULL,
  ResultValue TEXT NULL,
  Remarks TEXT NULL,
  Status ENUM('Pending', 'In Progress', 'Completed') NOT NULL DEFAULT 'Pending',
  CompletedDate DATETIME NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_patienttests_code UNIQUE (LabOrderCode),
  CONSTRAINT chk_patienttests_fee CHECK (TestFee >= 0),
  CONSTRAINT fk_patienttests_patient FOREIGN KEY (PatientID) REFERENCES Patients(PatientID)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_patienttests_doctor FOREIGN KEY (DoctorID) REFERENCES Doctors(DoctorID)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_patienttests_consultation FOREIGN KEY (ConsultationID) REFERENCES Consultations(ConsultationID)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_patienttests_test FOREIGN KEY (LabTestID) REFERENCES LabTests(LabTestID)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  INDEX idx_patienttests_patient (PatientID),
  INDEX idx_patienttests_status (Status),
  INDEX idx_patienttests_orderdate (OrderDate)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 13. Rooms
-- ----------------------------------------------------------------------------
CREATE TABLE Rooms (
  RoomID INT AUTO_INCREMENT PRIMARY KEY,
  RoomNumber VARCHAR(20) NOT NULL,
  RoomType ENUM('General Ward', 'ICU', 'Private Room') NOT NULL,
  Floor VARCHAR(30) NULL,
  BedCount INT NOT NULL,
  ChargePerDay DECIMAL(10, 2) NOT NULL,
  Description VARCHAR(255) NULL,
  Status ENUM('Active', 'Maintenance') NOT NULL DEFAULT 'Active',
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_rooms_number UNIQUE (RoomNumber),
  CONSTRAINT chk_rooms_bedcount CHECK (BedCount > 0),
  CONSTRAINT chk_rooms_charge CHECK (ChargePerDay >= 0),
  INDEX idx_rooms_type (RoomType)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 14. Beds
-- ----------------------------------------------------------------------------
CREATE TABLE Beds (
  BedID INT AUTO_INCREMENT PRIMARY KEY,
  RoomID INT NOT NULL,
  BedNumber VARCHAR(20) NOT NULL,
  Status ENUM('Available', 'Occupied', 'Maintenance') NOT NULL DEFAULT 'Available',
  CONSTRAINT uq_room_bed UNIQUE (RoomID, BedNumber),
  CONSTRAINT fk_beds_room FOREIGN KEY (RoomID) REFERENCES Rooms(RoomID)
    ON DELETE CASCADE ON UPDATE CASCADE,
  INDEX idx_beds_status (Status)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 15. Admissions (prevents same bed assigned to multiple active admissions)
-- ----------------------------------------------------------------------------
CREATE TABLE Admissions (
  AdmissionID INT AUTO_INCREMENT PRIMARY KEY,
  AdmissionCode VARCHAR(25) NOT NULL,
  PatientID INT NOT NULL,
  DoctorID INT NOT NULL,
  BedID INT NOT NULL,
  AdmissionDate DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  DischargeDate DATETIME NULL,
  ReasonForAdmission TEXT NOT NULL,
  AdmissionCharge DECIMAL(10, 2) NOT NULL DEFAULT 500.00,
  Status ENUM('Admitted', 'Discharged') NOT NULL DEFAULT 'Admitted',
  AdmittedBy INT NULL,
  ActiveBedKey INT GENERATED ALWAYS AS (
    IF(Status = 'Admitted', BedID, NULL)
  ) STORED,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_admissions_code UNIQUE (AdmissionCode),
  CONSTRAINT uq_active_bed UNIQUE (ActiveBedKey),
  CONSTRAINT chk_admissions_charge CHECK (AdmissionCharge >= 0),
  CONSTRAINT fk_admissions_patient FOREIGN KEY (PatientID) REFERENCES Patients(PatientID)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_admissions_doctor FOREIGN KEY (DoctorID) REFERENCES Doctors(DoctorID)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_admissions_bed FOREIGN KEY (BedID) REFERENCES Beds(BedID)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_admissions_admittedby FOREIGN KEY (AdmittedBy) REFERENCES Users(UserID)
    ON DELETE SET NULL ON UPDATE CASCADE,
  INDEX idx_admissions_patient (PatientID),
  INDEX idx_admissions_status (Status),
  INDEX idx_admissions_date (AdmissionDate)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 16. Billing
-- ----------------------------------------------------------------------------
CREATE TABLE Billing (
  BillID INT AUTO_INCREMENT PRIMARY KEY,
  InvoiceNumber VARCHAR(30) NOT NULL,
  PatientID INT NOT NULL,
  AdmissionID INT NULL,
  AppointmentID INT NULL,
  BillDate DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ConsultationCharges DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  MedicineCharges DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  LabCharges DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  RoomCharges DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  AdmissionCharges DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  AdditionalCharges DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  Subtotal DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  Discount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  FinalAmount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  PaidAmount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  PendingAmount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  PaymentStatus ENUM('Pending', 'Partially Paid', 'Paid') NOT NULL DEFAULT 'Pending',
  Notes TEXT NULL,
  CreatedBy INT NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_billing_invoice UNIQUE (InvoiceNumber),
  CONSTRAINT chk_billing_subtotal CHECK (Subtotal >= 0),
  CONSTRAINT chk_billing_discount CHECK (Discount >= 0),
  CONSTRAINT chk_billing_final CHECK (FinalAmount >= 0),
  CONSTRAINT chk_billing_paid CHECK (PaidAmount >= 0),
  CONSTRAINT chk_billing_pending CHECK (PendingAmount >= 0),
  CONSTRAINT fk_billing_patient FOREIGN KEY (PatientID) REFERENCES Patients(PatientID)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_billing_admission FOREIGN KEY (AdmissionID) REFERENCES Admissions(AdmissionID)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_billing_appointment FOREIGN KEY (AppointmentID) REFERENCES Appointments(AppointmentID)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_billing_createdby FOREIGN KEY (CreatedBy) REFERENCES Users(UserID)
    ON DELETE SET NULL ON UPDATE CASCADE,
  INDEX idx_billing_patient (PatientID),
  INDEX idx_billing_status (PaymentStatus),
  INDEX idx_billing_date (BillDate)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 17. BillItems
-- ----------------------------------------------------------------------------
CREATE TABLE BillItems (
  BillItemID INT AUTO_INCREMENT PRIMARY KEY,
  BillID INT NOT NULL,
  ItemType ENUM('Consultation', 'Medicine', 'Lab Test', 'Room', 'Admission', 'Additional') NOT NULL,
  ReferenceID INT NULL,
  Description VARCHAR(255) NOT NULL,
  Quantity INT NOT NULL DEFAULT 1,
  UnitPrice DECIMAL(10, 2) NOT NULL,
  TotalPrice DECIMAL(12, 2) NOT NULL,
  CONSTRAINT chk_billitems_qty CHECK (Quantity > 0),
  CONSTRAINT chk_billitems_unit CHECK (UnitPrice >= 0),
  CONSTRAINT chk_billitems_total CHECK (TotalPrice >= 0),
  CONSTRAINT fk_billitems_bill FOREIGN KEY (BillID) REFERENCES Billing(BillID)
    ON DELETE CASCADE ON UPDATE CASCADE,
  INDEX idx_billitems_bill (BillID),
  INDEX idx_billitems_ref (ItemType, ReferenceID)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 18. Payments
-- ----------------------------------------------------------------------------
CREATE TABLE Payments (
  PaymentID INT AUTO_INCREMENT PRIMARY KEY,
  ReceiptNumber VARCHAR(30) NOT NULL,
  BillID INT NOT NULL,
  PatientID INT NOT NULL,
  PaymentDate DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  Amount DECIMAL(12, 2) NOT NULL,
  PaymentMethod ENUM('Cash', 'UPI', 'Card', 'Net Banking') NOT NULL,
  TransactionReference VARCHAR(100) NULL,
  Notes VARCHAR(255) NULL,
  ReceivedBy INT NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_payments_receipt UNIQUE (ReceiptNumber),
  CONSTRAINT chk_payments_amount CHECK (Amount > 0),
  CONSTRAINT fk_payments_bill FOREIGN KEY (BillID) REFERENCES Billing(BillID)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_payments_patient FOREIGN KEY (PatientID) REFERENCES Patients(PatientID)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_payments_receivedby FOREIGN KEY (ReceivedBy) REFERENCES Users(UserID)
    ON DELETE SET NULL ON UPDATE CASCADE,
  INDEX idx_payments_bill (BillID),
  INDEX idx_payments_date (PaymentDate),
  INDEX idx_payments_method (PaymentMethod)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 19. Discharges
-- ----------------------------------------------------------------------------
CREATE TABLE Discharges (
  DischargeID INT AUTO_INCREMENT PRIMARY KEY,
  DischargeCode VARCHAR(25) NOT NULL,
  AdmissionID INT NOT NULL,
  PatientID INT NOT NULL,
  DoctorID INT NOT NULL,
  BillID INT NULL,
  DischargeDate DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FinalDiagnosis TEXT NOT NULL,
  TreatmentSummary TEXT NOT NULL,
  DischargeInstructions TEXT NULL,
  ConditionAtDischarge ENUM('Recovered', 'Improved', 'Stable', 'Referred', 'Other') NOT NULL DEFAULT 'Recovered',
  DischargedBy INT NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_discharges_code UNIQUE (DischargeCode),
  CONSTRAINT uq_discharges_admission UNIQUE (AdmissionID),
  CONSTRAINT fk_discharges_admission FOREIGN KEY (AdmissionID) REFERENCES Admissions(AdmissionID)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_discharges_patient FOREIGN KEY (PatientID) REFERENCES Patients(PatientID)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_discharges_doctor FOREIGN KEY (DoctorID) REFERENCES Doctors(DoctorID)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_discharges_bill FOREIGN KEY (BillID) REFERENCES Billing(BillID)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_discharges_dischargedby FOREIGN KEY (DischargedBy) REFERENCES Users(UserID)
    ON DELETE SET NULL ON UPDATE CASCADE,
  INDEX idx_discharges_patient (PatientID),
  INDEX idx_discharges_date (DischargeDate)
) ENGINE=InnoDB;


-- ============================================================================
-- SAMPLE SEED DATA
-- Default passwords (bcrypt hashed with cost factor 10):
--   Admin        : admin      / Admin@123
--   Doctor       : dr.sharma  / Doctor@123
--   Receptionist : reception  / Recep@123
-- ============================================================================

INSERT INTO Users (FullName, Username, Email, PasswordHash, Role, Phone, IsActive) VALUES
('System Administrator', 'admin', 'admin@medicarehms.local', '$2b$10$di47TCZDZJqcmEvtpo7aKe3diUH72OiQtpfJ8zJHjBzH4spAUF8vO', 'Admin', '9000000001', 1),
('Dr. Rajesh Sharma', 'dr.sharma', 'sharma@medicarehms.local', '$2b$10$ez0JfCvPOkI/hzqnKfUjIuONa4XEkbek/RLU5uSaQiHbLEpMcMBB.', 'Doctor', '9811100001', 1),
('Ananya Verma', 'reception', 'reception@medicarehms.local', '$2b$10$XdGSRFow9/E.caFVRtAbY.zkhfc/NOPFWs4S7LvhbORAH9Cb0vxY.', 'Receptionist', '9822200001', 1);

INSERT INTO Departments (DepartmentName, Description) VALUES
('Cardiology', 'Diagnosis and treatment of heart and blood vessel disorders'),
('General Medicine', 'Primary adult healthcare, acute and chronic disease management'),
('Orthopedics', 'Bone, joint, ligament, and musculoskeletal care'),
('Pediatrics', 'Comprehensive medical care for infants, children, and adolescents'),
('Neurology', 'Disorders of the brain, spinal cord, and nervous system');

INSERT INTO Specializations (SpecializationName, Description) VALUES
('Interventional Cardiologist', 'Angioplasty, stenting, and cardiac diagnostics'),
('Internal Medicine Physician', 'Systemic and multi-organ adult medicine'),
('Orthopedic Surgeon', 'Fracture management, spine, and joint replacement'),
('Pediatrician', 'Child growth, immunization, and pediatric emergencies'),
('Neurologist', 'Stroke, epilepsy, and neurodegenerative care');

INSERT INTO Doctors (DoctorCode, UserID, Name, SpecializationID, DepartmentID, Phone, Email, Qualification, ConsultationFee, AvailabilityStatus) VALUES
('DOC-0001', 2, 'Dr. Rajesh Sharma', 1, 1, '9811100001', 'sharma@medicarehms.local', 'MBBS, MD, DM (Cardiology)', 800.00, 'Available'),
('DOC-0002', NULL, 'Dr. Meera Iyer', 2, 2, '9811100002', 'meera.iyer@medicarehms.local', 'MBBS, MD (Internal Medicine)', 500.00, 'Available'),
('DOC-0003', NULL, 'Dr. Vikram Patel', 3, 3, '9811100003', 'vikram.patel@medicarehms.local', 'MBBS, MS (Orthopedics)', 700.00, 'Available'),
('DOC-0004', NULL, 'Dr. Kavita Rao', 4, 4, '9811100004', 'kavita.rao@medicarehms.local', 'MBBS, MD (Pediatrics)', 600.00, 'Available'),
('DOC-0005', NULL, 'Dr. Arjun Menon', 5, 5, '9811100005', 'arjun.menon@medicarehms.local', 'MBBS, DM (Neurology)', 900.00, 'Busy');

INSERT INTO Patients (PatientCode, FullName, DateOfBirth, Gender, Phone, Email, Address, BloodGroup, EmergencyContactName, EmergencyContactPhone, RegistrationDate) VALUES
('PAT-2026-0001', 'Aarav Nair', '1990-05-14', 'Male', '9876543210', 'aarav.nair@example.com', '12 MG Road, Bengaluru', 'O+', 'Suresh Nair', '9876543200', DATE_SUB(NOW(), INTERVAL 95 DAY)),
('PAT-2026-0002', 'Priya Deshmukh', '1986-11-22', 'Female', '9876543211', 'priya.d@example.com', '45 FC Road, Pune', 'A+', 'Rohan Deshmukh', '9876543201', DATE_SUB(NOW(), INTERVAL 65 DAY)),
('PAT-2026-0003', 'Karthik Subramanian', '1978-03-08', 'Male', '9876543212', 'karthik.s@example.com', '88 Anna Nagar, Chennai', 'B+', 'Lakshmi S', '9876543202', DATE_SUB(NOW(), INTERVAL 40 DAY)),
('PAT-2026-0004', 'Sneha Kulkarni', '2016-09-10', 'Female', '9876543213', 'sneha.parent@example.com', '21 Indiranagar, Bengaluru', 'AB+', 'Deepak Kulkarni', '9876543203', DATE_SUB(NOW(), INTERVAL 18 DAY)),
('PAT-2026-0005', 'Mohammed Farhan', '1995-07-30', 'Male', '9876543214', 'farhan.m@example.com', '5 Banjara Hills, Hyderabad', 'O-', 'Salim Khan', '9876543204', DATE_SUB(NOW(), INTERVAL 5 DAY)),
('PAT-2026-0006', 'Neha Joshi', '1992-01-19', 'Female', '9876543215', 'neha.joshi@example.com', '14 Sector 18, Noida', 'A-', 'Amit Joshi', '9876543205', NOW());

INSERT INTO Medicines (MedicineCode, MedicineName, GenericName, Category, StockQuantity, ReorderLevel, UnitPrice, ExpiryDate, Manufacturer) VALUES
('MED-0001', 'Paracetamol 500mg', 'Acetaminophen', 'Analgesic', 240, 30, 3.50, '2028-06-30', 'Cipla Ltd'),
('MED-0002', 'Amoxicillin 500mg', 'Amoxicillin Trihydrate', 'Antibiotic', 120, 25, 12.00, '2027-12-31', 'Sun Pharma'),
('MED-0003', 'Atorvastatin 10mg', 'Atorvastatin Calcium', 'Cardiac', 85, 20, 18.50, '2028-03-31', 'Dr. Reddy''s'),
('MED-0004', 'Pantoprazole 40mg', 'Pantoprazole Sodium', 'Antacid', 180, 25, 9.00, '2028-09-30', 'Lupin Ltd'),
('MED-0005', 'Azithromycin 500mg', 'Azithromycin', 'Antibiotic', 8, 15, 26.00, '2027-10-31', 'Zydus Healthcare'),
('MED-0006', 'Ibuprofen 400mg', 'Ibuprofen', 'NSAID', 150, 20, 5.00, '2028-04-30', 'Abbott India');

INSERT INTO LabTests (TestCode, TestName, Category, Description, NormalRange, Unit, Price) VALUES
('LAB-0001', 'Complete Blood Count (CBC)', 'Hematology', 'Evaluates RBC, WBC, hemoglobin, and platelets', 'Hb: 12.0 - 17.5', 'g/dL', 450.00),
('LAB-0002', 'Fasting Blood Sugar (FBS)', 'Biochemistry', 'Blood glucose level after 8-hour fast', '70 - 100', 'mg/dL', 180.00),
('LAB-0003', 'Lipid Profile', 'Biochemistry', 'Total cholesterol, HDL, LDL, and triglycerides', '< 200', 'mg/dL', 850.00),
('LAB-0004', 'ECG (12-Lead)', 'Cardiology', 'Electrical activity of the heart', 'Normal sinus rhythm', 'bpm', 400.00),
('LAB-0005', 'Chest X-Ray (PA View)', 'Radiology', 'Imaging of lungs, heart, and thoracic cavity', 'Clear lung fields', 'N/A', 600.00);

INSERT INTO Rooms (RoomNumber, RoomType, Floor, BedCount, ChargePerDay, Description, Status) VALUES
('GW-101', 'General Ward', '1st Floor', 4, 1200.00, 'Standard 4-bed general ward with nursing call', 'Active'),
('PR-201', 'Private Room', '2nd Floor', 2, 3500.00, 'Air-conditioned private suite with attendant sofa', 'Active'),
('ICU-301', 'ICU', '3rd Floor', 3, 7500.00, 'Intensive Care Unit with ventilator & multipara monitor', 'Active');

INSERT INTO Beds (RoomID, BedNumber, Status) VALUES
(1, 'B-01', 'Occupied'),
(1, 'B-02', 'Available'),
(1, 'B-03', 'Available'),
(1, 'B-04', 'Available'),
(2, 'B-01', 'Available'),
(2, 'B-02', 'Available'),
(3, 'B-01', 'Available'),
(3, 'B-02', 'Available'),
(3, 'B-03', 'Maintenance');

-- Sample Appointments (past, today & upcoming)
INSERT INTO Appointments (AppointmentCode, PatientID, DepartmentID, DoctorID, AppointmentDate, Reason, Status, CreatedBy) VALUES
('APT-2026-0001', 1, 1, 1, CONCAT(DATE_SUB(CURDATE(), INTERVAL 40 DAY), ' 10:00:00'), 'Chest discomfort & routine checkup', 'Completed', 3),
('APT-2026-0002', 2, 2, 2, CONCAT(DATE_SUB(CURDATE(), INTERVAL 20 DAY), ' 11:30:00'), 'Persistent fever and fatigue', 'Completed', 3),
('APT-2026-0003', 3, 3, 3, CONCAT(CURDATE(), ' 10:30:00'), 'Right knee joint pain', 'Confirmed', 3),
('APT-2026-0004', 5, 1, 1, CONCAT(CURDATE(), ' 14:00:00'), 'Follow-up ECG review', 'Scheduled', 3),
('APT-2026-0005', 4, 4, 4, CONCAT(DATE_ADD(CURDATE(), INTERVAL 2 DAY), ' 09:30:00'), 'Annual vaccination & checkup', 'Scheduled', 3),
('APT-2026-0006', 6, 2, 2, CONCAT(DATE_SUB(CURDATE(), INTERVAL 2 DAY), ' 15:00:00'), 'Migraine episode', 'Cancelled', 3);

INSERT INTO Consultations (AppointmentID, PatientID, DoctorID, ConsultationDate, Symptoms, Diagnosis, ConsultationNotes, VitalSigns, FollowUpDate, Status) VALUES
(1, 1, 1, CONCAT(DATE_SUB(CURDATE(), INTERVAL 40 DAY), ' 10:20:00'), 'Mild chest tightness on exertion', 'Borderline Hypertension & Dyslipidemia', 'Advised low-sodium diet, daily walking, and lipid profile.', 'BP 142/88, Pulse 82, SpO2 98%', DATE_ADD(CURDATE(), INTERVAL 15 DAY), 'Completed'),
(2, 2, 2, CONCAT(DATE_SUB(CURDATE(), INTERVAL 20 DAY), ' 11:45:00'), 'High fever for 3 days, body ache', 'Acute Viral Fever', 'Hydration, antipyretics, and rest advised.', 'BP 118/76, Pulse 94, Temp 101.4°F', NULL, 'Completed');

INSERT INTO Prescriptions (PrescriptionCode, ConsultationID, PatientID, DoctorID, PrescriptionDate, GeneralInstructions, DispenseStatus, DispensedAt, DispensedBy) VALUES
('RX-2026-0001', 1, 1, 1, CONCAT(DATE_SUB(CURDATE(), INTERVAL 40 DAY), ' 10:30:00'), 'Take medicines after dinner. Monitor BP weekly.', 'Dispensed', CONCAT(DATE_SUB(CURDATE(), INTERVAL 40 DAY), ' 10:45:00'), 3),
('RX-2026-0002', 2, 2, 2, CONCAT(DATE_SUB(CURDATE(), INTERVAL 20 DAY), ' 12:00:00'), 'Drink plenty of fluids and take adequate rest.', 'Dispensed', CONCAT(DATE_SUB(CURDATE(), INTERVAL 20 DAY), ' 12:15:00'), 3);

INSERT INTO PrescriptionItems (PrescriptionID, MedicineID, Dosage, Frequency, DurationDays, Quantity, UnitPrice, Instructions) VALUES
(1, 3, '10mg', '0-0-1', 30, 30, 18.50, 'After dinner'),
(1, 4, '40mg', '1-0-0', 15, 15, 9.00, 'Before breakfast'),
(2, 1, '500mg', '1-1-1', 5, 15, 3.50, 'After meals');

INSERT INTO PatientTests (LabOrderCode, PatientID, DoctorID, ConsultationID, LabTestID, OrderDate, TestFee, ResultValue, Remarks, Status, CompletedDate) VALUES
('LBO-2026-0001', 1, 1, 1, 3, CONCAT(DATE_SUB(CURDATE(), INTERVAL 40 DAY), ' 10:35:00'), 850.00, '218', 'Slightly elevated total cholesterol', 'Completed', CONCAT(DATE_SUB(CURDATE(), INTERVAL 39 DAY), ' 16:00:00')),
('LBO-2026-0002', 1, 1, 1, 4, CONCAT(DATE_SUB(CURDATE(), INTERVAL 40 DAY), ' 10:35:00'), 400.00, 'Normal sinus rhythm', 'No acute ischemic changes', 'Completed', CONCAT(DATE_SUB(CURDATE(), INTERVAL 40 DAY), ' 11:30:00')),
('LBO-2026-0003', 3, 3, NULL, 1, CONCAT(CURDATE(), ' 09:45:00'), 450.00, NULL, 'Pre-evaluation blood work', 'Pending', NULL);

-- Admissions: 1 discharged, 1 currently admitted (occupies BedID 1 = GW-101/B-01)
INSERT INTO Admissions (AdmissionCode, PatientID, DoctorID, BedID, AdmissionDate, DischargeDate, ReasonForAdmission, AdmissionCharge, Status, AdmittedBy) VALUES
('ADM-2026-0001', 2, 2, 5, CONCAT(DATE_SUB(CURDATE(), INTERVAL 20 DAY), ' 13:00:00'), CONCAT(DATE_SUB(CURDATE(), INTERVAL 18 DAY), ' 11:00:00'), 'IV fluid management for high-grade viral fever', 500.00, 'Discharged', 3),
('ADM-2026-0002', 3, 3, 1, CONCAT(DATE_SUB(CURDATE(), INTERVAL 2 DAY), ' 14:00:00'), NULL, 'Severe knee swelling under observation', 500.00, 'Admitted', 3);

-- Billing (Invoices for Patient 1 and Patient 2)
INSERT INTO Billing (InvoiceNumber, PatientID, AdmissionID, AppointmentID, BillDate, ConsultationCharges, MedicineCharges, LabCharges, RoomCharges, AdmissionCharges, AdditionalCharges, Subtotal, Discount, FinalAmount, PaidAmount, PendingAmount, PaymentStatus, Notes, CreatedBy) VALUES
('INV-2026-0001', 1, NULL, 1, CONCAT(DATE_SUB(CURDATE(), INTERVAL 39 DAY), ' 17:00:00'), 800.00, 690.00, 1250.00, 0.00, 0.00, 0.00, 2740.00, 140.00, 2600.00, 2600.00, 0.00, 'Paid', 'OPD Cardiology consultation, Rx & labs', 3),
('INV-2026-0002', 2, 1, 2, CONCAT(DATE_SUB(CURDATE(), INTERVAL 18 DAY), ' 11:15:00'), 500.00, 52.50, 0.00, 7000.00, 500.00, 250.00, 8302.50, 302.50, 8000.00, 5000.00, 3000.00, 'Partially Paid', 'Final inpatient bill for ADM-2026-0001', 3);

INSERT INTO BillItems (BillID, ItemType, ReferenceID, Description, Quantity, UnitPrice, TotalPrice) VALUES
(1, 'Consultation', 1, 'Consultation Fee - Dr. Rajesh Sharma (APT-2026-0001)', 1, 800.00, 800.00),
(1, 'Medicine', 1, 'Atorvastatin 10mg (RX-2026-0001)', 30, 18.50, 555.00),
(1, 'Medicine', 2, 'Pantoprazole 40mg (RX-2026-0001)', 15, 9.00, 135.00),
(1, 'Lab Test', 1, 'Lab Test - Lipid Profile (LBO-2026-0001)', 1, 850.00, 850.00),
(1, 'Lab Test', 2, 'Lab Test - ECG (12-Lead) (LBO-2026-0002)', 1, 400.00, 400.00),
(2, 'Consultation', 2, 'Consultation Fee - Dr. Meera Iyer (APT-2026-0002)', 1, 500.00, 500.00),
(2, 'Medicine', 3, 'Paracetamol 500mg (RX-2026-0002)', 15, 3.50, 52.50),
(2, 'Room', 1, 'Private Room - Room PR-201 / Bed B-01 (2 days)', 2, 3500.00, 7000.00),
(2, 'Admission', 1, 'Admission Charge (ADM-2026-0001)', 1, 500.00, 500.00),
(2, 'Additional', NULL, 'IV Drip & Nursing Consumables', 1, 250.00, 250.00);

INSERT INTO Payments (ReceiptNumber, BillID, PatientID, PaymentDate, Amount, PaymentMethod, TransactionReference, Notes, ReceivedBy) VALUES
('RCP-2026-0001', 1, 1, CONCAT(DATE_SUB(CURDATE(), INTERVAL 39 DAY), ' 17:10:00'), 2600.00, 'UPI', 'UPI20260001987', 'Full settlement via UPI', 3),
('RCP-2026-0002', 2, 2, CONCAT(DATE_SUB(CURDATE(), INTERVAL 18 DAY), ' 11:30:00'), 3000.00, 'Card', 'CARD44120089', 'Initial admission payment', 3),
('RCP-2026-0003', 2, 2, CONCAT(DATE_SUB(CURDATE(), INTERVAL 10 DAY), ' 14:00:00'), 2000.00, 'Cash', NULL, 'Partial settlement', 3);

INSERT INTO Discharges (DischargeCode, AdmissionID, PatientID, DoctorID, BillID, DischargeDate, FinalDiagnosis, TreatmentSummary, DischargeInstructions, ConditionAtDischarge, DischargedBy) VALUES
('DIS-2026-0001', 1, 2, 2, 2, CONCAT(DATE_SUB(CURDATE(), INTERVAL 18 DAY), ' 11:00:00'), 'Recovered Acute Viral Fever', 'Managed with IV fluids, antipyretics, and supportive monitoring for 2 days.', 'Continue oral hydration, rest for 3 days, return if fever recurs.', 'Recovered', 2);
