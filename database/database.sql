CREATE DATABASE IF NOT EXISTS gym_fitness CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE gym_fitness;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin','trainer','member') NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS trainers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  specialization VARCHAR(150) DEFAULT NULL,
  phone VARCHAR(30) DEFAULT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS members (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  trainer_id INT DEFAULT NULL,
  phone VARCHAR(30) DEFAULT NULL,
  joined_on DATE NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (trainer_id) REFERENCES trainers(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS membership_plans (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  duration_days INT NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS memberships (
  id INT AUTO_INCREMENT PRIMARY KEY,
  member_id INT NOT NULL,
  plan_id INT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status ENUM('active','expired','cancelled') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_membership_dates(status, end_date),
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
  FOREIGN KEY (plan_id) REFERENCES membership_plans(id)
);

CREATE TABLE IF NOT EXISTS attendance (
  id INT AUTO_INCREMENT PRIMARY KEY,
  member_id INT NOT NULL,
  marked_by INT NOT NULL,
  attendance_date DATE NOT NULL,
  status ENUM('present','absent') NOT NULL DEFAULT 'present',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_member_attendance_day(member_id, attendance_date),
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
  FOREIGN KEY (marked_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  title VARCHAR(160) NOT NULL,
  message VARCHAR(500) NOT NULL,
  type VARCHAR(40) NOT NULL,
  notification_key VARCHAR(190) NOT NULL UNIQUE,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_unread(user_id, is_read, created_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Other Phase 2 tables can be added without changing the Phase 1 relationships.

-- Phase 2: workout planning, fitness measurements, payments and gym configuration.
CREATE TABLE IF NOT EXISTS workout_plans (
 id INT AUTO_INCREMENT PRIMARY KEY,
 title VARCHAR(160) NOT NULL,
 goal VARCHAR(160) DEFAULT NULL,
 notes TEXT,
 created_by INT NOT NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (created_by) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS workout_exercises (
 id INT AUTO_INCREMENT PRIMARY KEY,
 workout_plan_id INT NOT NULL,
 exercise_name VARCHAR(160) NOT NULL,
 sets INT NOT NULL DEFAULT 3,
 reps VARCHAR(40) NOT NULL DEFAULT '10',
 rest_seconds INT NOT NULL DEFAULT 60,
 sort_order INT NOT NULL DEFAULT 0,
 FOREIGN KEY (workout_plan_id) REFERENCES workout_plans(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS member_workout_plans (
 id INT AUTO_INCREMENT PRIMARY KEY,
 member_id INT NOT NULL,
 workout_plan_id INT NOT NULL,
 assigned_by INT NOT NULL,
 assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uq_member_workout(member_id,workout_plan_id),
 FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
 FOREIGN KEY (workout_plan_id) REFERENCES workout_plans(id) ON DELETE CASCADE,
 FOREIGN KEY (assigned_by) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS fitness_progress (
 id INT AUTO_INCREMENT PRIMARY KEY,
 member_id INT NOT NULL,
 weight_kg DECIMAL(6,2) NOT NULL,
 body_fat_percent DECIMAL(5,2) DEFAULT NULL,
 chest_cm DECIMAL(6,2) DEFAULT NULL,
 waist_cm DECIMAL(6,2) DEFAULT NULL,
 hips_cm DECIMAL(6,2) DEFAULT NULL,
 notes TEXT,
 recorded_on DATE NOT NULL,
 recorded_by INT NOT NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 INDEX idx_progress_member_date(member_id,recorded_on),
 FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
 FOREIGN KEY (recorded_by) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS payments (
 id INT AUTO_INCREMENT PRIMARY KEY,
 member_id INT NOT NULL,
 amount DECIMAL(10,2) NOT NULL,
 payment_method ENUM('cash','card','bank_transfer','online') NOT NULL DEFAULT 'cash',
 reference_no VARCHAR(120) DEFAULT NULL,
 notes VARCHAR(500) DEFAULT NULL,
 paid_on DATE NOT NULL,
 received_by INT NOT NULL,
 status ENUM('paid','refunded','void') NOT NULL DEFAULT 'paid',
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
 FOREIGN KEY (received_by) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS gym_settings (
 id INT PRIMARY KEY DEFAULT 1,
 gym_name VARCHAR(160) NOT NULL DEFAULT 'FLEXGYM',
 address VARCHAR(255) DEFAULT NULL,
 phone VARCHAR(40) DEFAULT NULL,
 email VARCHAR(190) DEFAULT NULL,
 currency VARCHAR(12) NOT NULL DEFAULT 'Rs.',
 opening_time TIME DEFAULT NULL,
 closing_time TIME DEFAULT NULL,
 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
INSERT IGNORE INTO gym_settings(id,gym_name,currency) VALUES(1,'FLEXGYM','Rs.');
