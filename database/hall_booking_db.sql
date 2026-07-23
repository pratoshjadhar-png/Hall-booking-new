-- ============================================
-- Hall Booking App - MySQL Database Setup
-- ============================================

CREATE DATABASE IF NOT EXISTS hall_booking_db;
USE hall_booking_db;

-- ─────────────────────────────────────────
-- TABLE: admins
-- ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS admins (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    email       VARCHAR(255) NOT NULL UNIQUE,
    password    VARCHAR(255) NOT NULL,          -- bcrypt hashed
    name        VARCHAR(255) NOT NULL,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ─────────────────────────────────────────
-- TABLE: bookings
-- ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS bookings (
    id                  VARCHAR(36)  PRIMARY KEY,   -- UUID
    booking_ref_id      CHAR(2)      NOT NULL,       -- 2-digit ref e.g. "01"
    hall_name           VARCHAR(255) NOT NULL,
    date                DATE         NOT NULL,
    time_from           TIME         NOT NULL,
    time_to             TIME         NOT NULL,
    purpose             TEXT         NOT NULL,
    department          VARCHAR(255) NOT NULL,
    booking_type        ENUM('faculty','club','other') NOT NULL DEFAULT 'faculty',
    faculty_name        VARCHAR(255) NOT NULL,
    other_specification VARCHAR(500) DEFAULT NULL,
    mobile              VARCHAR(20)  NOT NULL,
    email               VARCHAR(255) NOT NULL,
    status              ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
    created_at          DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ─────────────────────────────────────────
-- SAMPLE DATA: default admin account
-- password: admin123  (bcrypt hash below)
-- ─────────────────────────────────────────
INSERT INTO admins (email, password, name) VALUES (
    'admin@aissms.edu.in',
    '$2b$12$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW',
    'Admin'
);

-- ─────────────────────────────────────────
-- SAMPLE DATA: example bookings
-- ─────────────────────────────────────────
INSERT INTO bookings (id, booking_ref_id, hall_name, date, time_from, time_to, purpose, department, booking_type, faculty_name, mobile, email, status)
VALUES
    (UUID(), '01', 'Seminar Hall A', CURDATE(), '09:00', '11:00', 'Technical Workshop', 'Computer Engineering', 'faculty', 'Dr. Sharma', '9876543210', 'faculty@aissms.edu.in', 'approved'),
    (UUID(), '02', 'Seminar Hall B', CURDATE(), '13:00', '15:00', 'Cultural Event', 'IT Department', 'club', 'Student Council', '9123456780', 'club@aissms.edu.in', 'pending');

-- ─────────────────────────────────────────
-- USEFUL QUERIES
-- ─────────────────────────────────────────

-- Get all pending bookings
-- SELECT * FROM bookings WHERE status = 'pending' ORDER BY created_at DESC;

-- Check for time slot conflicts
-- SELECT * FROM bookings
-- WHERE hall_name = 'Seminar Hall A'
--   AND date = '2024-12-01'
--   AND status IN ('pending', 'approved')
--   AND time_from < '11:00'
--   AND time_to   > '09:00';

-- Approve a booking
-- UPDATE bookings SET status = 'approved' WHERE id = '<uuid>';

-- Get booking by ref ID
-- SELECT * FROM bookings WHERE booking_ref_id = '01';
