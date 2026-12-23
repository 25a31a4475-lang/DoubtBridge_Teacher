-- ============================================================================
-- DOUBT BRIDGE - MySQL Database Schema
-- Timezone: Asia/Kolkata (+05:30)
-- Engine: InnoDB, Charset: utf8mb4 (supports Telugu & Unicode math symbols)
-- Contains all 18 required tables with foreign keys and indexes.
-- ============================================================================

CREATE DATABASE IF NOT EXISTS doubt_bridge
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE doubt_bridge;

SET time_zone = '+05:30';

-- 1. users
CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(191) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('student', 'teacher') NOT NULL,
  phone VARCHAR(30) NULL,
  avatar_url VARCHAR(500) NULL,
  preferred_language ENUM('en', 'te') NOT NULL DEFAULT 'en',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_role (role),
  INDEX idx_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. student_profiles
CREATE TABLE IF NOT EXISTS student_profiles (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL UNIQUE,
  roll_number VARCHAR(60) NULL,
  grade_level VARCHAR(60) NULL DEFAULT 'Undergraduate',
  institution VARCHAR(160) NULL,
  stream VARCHAR(80) NULL,
  bio TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_student_profiles_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. teacher_profiles
CREATE TABLE IF NOT EXISTS teacher_profiles (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL UNIQUE,
  employee_id VARCHAR(60) NULL,
  department VARCHAR(120) NULL,
  specialization VARCHAR(160) NULL,
  qualification VARCHAR(160) NULL,
  years_experience INT UNSIGNED NULL DEFAULT 0,
  alert_threshold_default INT UNSIGNED NOT NULL DEFAULT 10,
  bio TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_teacher_profiles_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. subjects
CREATE TABLE IF NOT EXISTS subjects (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  slug VARCHAR(100) NOT NULL UNIQUE,
  description VARCHAR(500) NULL,
  color_hex VARCHAR(16) NOT NULL DEFAULT '#2563EB',
  icon_name VARCHAR(50) NOT NULL DEFAULT 'BookOpen',
  default_topics_json JSON NULL,
  pending_alert_threshold INT UNSIGNED NOT NULL DEFAULT 10,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. doubts
CREATE TABLE IF NOT EXISTS doubts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id INT UNSIGNED NOT NULL,
  subject_id INT UNSIGNED NULL,
  topic VARCHAR(160) NULL,
  title VARCHAR(255) NOT NULL,
  question_text LONGTEXT NOT NULL,
  extracted_ocr_text LONGTEXT NULL,
  input_type ENUM('text', 'image', 'voice') NOT NULL DEFAULT 'text',
  voice_language ENUM('en', 'te') NULL,
  status ENUM('pending', 'ai_answered', 'waiting_for_teacher', 'teacher_answered', 'waiting_for_session', 'resolved') NOT NULL DEFAULT 'pending',
  ai_classified_subject VARCHAR(100) NULL,
  ai_classified_topic VARCHAR(160) NULL,
  ai_confidence ENUM('high', 'medium', 'low', 'unavailable') NULL,
  escalated_to_teacher TINYINT(1) NOT NULL DEFAULT 0,
  escalation_reason VARCHAR(500) NULL,
  similarity_group_key VARCHAR(120) NULL,
  view_count INT UNSIGNED NOT NULL DEFAULT 0,
  is_faq TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  resolved_at DATETIME NULL,
  INDEX idx_doubts_student (student_id),
  INDEX idx_doubts_subject (subject_id),
  INDEX idx_doubts_status (status),
  INDEX idx_doubts_topic (topic),
  INDEX idx_doubts_created (created_at),
  INDEX idx_doubts_similarity (similarity_group_key),
  CONSTRAINT fk_doubts_student
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_doubts_subject
    FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. answers
CREATE TABLE IF NOT EXISTS answers (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  doubt_id INT UNSIGNED NOT NULL,
  author_type ENUM('ai', 'teacher') NOT NULL,
  teacher_id INT UNSIGNED NULL,
  content LONGTEXT NOT NULL,
  step_by_step LONGTEXT NULL,
  example_text LONGTEXT NULL,
  telugu_explanation LONGTEXT NULL,
  practice_questions LONGTEXT NULL,
  ai_model VARCHAR(100) NULL,
  ai_confidence_score DECIMAL(4, 2) NULL,
  is_primary TINYINT(1) NOT NULL DEFAULT 1,
  is_session_solution TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_answers_doubt (doubt_id),
  INDEX idx_answers_author (author_type),
  INDEX idx_answers_teacher (teacher_id),
  CONSTRAINT fk_answers_doubt
    FOREIGN KEY (doubt_id) REFERENCES doubts(id) ON DELETE CASCADE,
  CONSTRAINT fk_answers_teacher
    FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. conversations
CREATE TABLE IF NOT EXISTS conversations (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  doubt_id INT UNSIGNED NOT NULL UNIQUE,
  student_id INT UNSIGNED NOT NULL,
  title VARCHAR(255) NOT NULL,
  last_message_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_conversations_student (student_id),
  CONSTRAINT fk_conversations_doubt
    FOREIGN KEY (doubt_id) REFERENCES doubts(id) ON DELETE CASCADE,
  CONSTRAINT fk_conversations_student
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. conversation_messages
CREATE TABLE IF NOT EXISTS conversation_messages (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  conversation_id INT UNSIGNED NOT NULL,
  sender_role ENUM('student', 'ai', 'teacher', 'system') NOT NULL,
  sender_user_id INT UNSIGNED NULL,
  action_type VARCHAR(60) NULL,
  content LONGTEXT NOT NULL,
  language ENUM('en', 'te') NOT NULL DEFAULT 'en',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_conv_messages_conv (conversation_id),
  INDEX idx_conv_messages_created (created_at),
  CONSTRAINT fk_conv_messages_conversation
    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
  CONSTRAINT fk_conv_messages_user
    FOREIGN KEY (sender_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. uploaded_files
CREATE TABLE IF NOT EXISTS uploaded_files (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  uploaded_by INT UNSIGNED NOT NULL,
  doubt_id INT UNSIGNED NULL,
  answer_id INT UNSIGNED NULL,
  purpose ENUM('doubt_image', 'teacher_attachment', 'avatar') NOT NULL DEFAULT 'doubt_image',
  original_filename VARCHAR(255) NOT NULL,
  stored_filename VARCHAR(255) NOT NULL UNIQUE,
  mime_type VARCHAR(120) NOT NULL,
  file_size_bytes INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_uploaded_files_doubt (doubt_id),
  INDEX idx_uploaded_files_answer (answer_id),
  CONSTRAINT fk_uploaded_files_user
    FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_uploaded_files_doubt
    FOREIGN KEY (doubt_id) REFERENCES doubts(id) ON DELETE CASCADE,
  CONSTRAINT fk_uploaded_files_answer
    FOREIGN KEY (answer_id) REFERENCES answers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. notifications
CREATE TABLE IF NOT EXISTS notifications (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  notification_type VARCHAR(80) NOT NULL,
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  related_entity_type VARCHAR(60) NULL,
  related_entity_id INT UNSIGNED NULL,
  dedupe_key VARCHAR(191) NULL UNIQUE,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  read_at DATETIME NULL,
  INDEX idx_notifications_user_read (user_id, is_read),
  INDEX idx_notifications_created (created_at),
  CONSTRAINT fk_notifications_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. doubt_sessions
CREATE TABLE IF NOT EXISTS doubt_sessions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  description TEXT NULL,
  subject_id INT UNSIGNED NOT NULL,
  teacher_id INT UNSIGNED NOT NULL,
  session_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  meeting_mode ENUM('online', 'classroom', 'hybrid') NOT NULL DEFAULT 'online',
  meeting_link VARCHAR(500) NULL,
  classroom_location VARCHAR(255) NULL,
  visibility ENUM('all_students', 'selected_students') NOT NULL DEFAULT 'all_students',
  status ENUM('scheduled', 'registration_open', 'starting_soon', 'live', 'completed', 'cancelled') NOT NULL DEFAULT 'registration_open',
  max_students INT UNSIGNED NULL,
  pending_doubts_snapshot INT UNSIGNED NOT NULL DEFAULT 0,
  session_notes LONGTEXT NULL,
  cancellation_reason VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_sessions_subject (subject_id),
  INDEX idx_sessions_teacher (teacher_id),
  INDEX idx_sessions_date (session_date, start_time),
  INDEX idx_sessions_status (status),
  CONSTRAINT fk_sessions_subject
    FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE RESTRICT,
  CONSTRAINT fk_sessions_teacher
    FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. session_topics
CREATE TABLE IF NOT EXISTS session_topics (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id INT UNSIGNED NOT NULL,
  topic_name VARCHAR(160) NOT NULL,
  UNIQUE KEY uq_session_topic (session_id, topic_name),
  CONSTRAINT fk_session_topics_session
    FOREIGN KEY (session_id) REFERENCES doubt_sessions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. session_registrations
CREATE TABLE IF NOT EXISTS session_registrations (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id INT UNSIGNED NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  status ENUM('invited', 'registered', 'cancelled') NOT NULL DEFAULT 'registered',
  registered_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_session_student (session_id, student_id),
  INDEX idx_reg_student (student_id),
  CONSTRAINT fk_session_reg_session
    FOREIGN KEY (session_id) REFERENCES doubt_sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_session_reg_student
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 14. session_attendance
CREATE TABLE IF NOT EXISTS session_attendance (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id INT UNSIGNED NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  attendance_status ENUM('present', 'absent') NOT NULL,
  marked_by INT UNSIGNED NULL,
  remarks VARCHAR(255) NULL,
  marked_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_attendance_session_student (session_id, student_id),
  CONSTRAINT fk_attendance_session
    FOREIGN KEY (session_id) REFERENCES doubt_sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_attendance_student
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_attendance_marker
    FOREIGN KEY (marked_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 15. session_doubts
CREATE TABLE IF NOT EXISTS session_doubts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id INT UNSIGNED NOT NULL,
  doubt_id INT UNSIGNED NOT NULL,
  cluster_label VARCHAR(160) NULL,
  selected_for_discussion TINYINT(1) NOT NULL DEFAULT 1,
  discussed TINYINT(1) NOT NULL DEFAULT 0,
  teacher_solution LONGTEXT NULL,
  added_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_session_doubt (session_id, doubt_id),
  CONSTRAINT fk_session_doubts_session
    FOREIGN KEY (session_id) REFERENCES doubt_sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_session_doubts_doubt
    FOREIGN KEY (doubt_id) REFERENCES doubts(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 16. session_materials
CREATE TABLE IF NOT EXISTS session_materials (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id INT UNSIGNED NOT NULL,
  uploaded_by INT UNSIGNED NOT NULL,
  title VARCHAR(255) NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  stored_filename VARCHAR(255) NOT NULL UNIQUE,
  mime_type VARCHAR(120) NOT NULL,
  file_size_bytes INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_session_materials_session
    FOREIGN KEY (session_id) REFERENCES doubt_sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_session_materials_user
    FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 17. student_feedback
CREATE TABLE IF NOT EXISTS student_feedback (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id INT UNSIGNED NOT NULL,
  doubt_id INT UNSIGNED NOT NULL,
  answer_id INT UNSIGNED NULL,
  rating TINYINT UNSIGNED NOT NULL,
  is_helpful TINYINT(1) NOT NULL DEFAULT 1,
  comment TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_feedback_student_doubt (student_id, doubt_id, answer_id),
  CONSTRAINT fk_feedback_student
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_feedback_doubt
    FOREIGN KEY (doubt_id) REFERENCES doubts(id) ON DELETE CASCADE,
  CONSTRAINT fk_feedback_answer
    FOREIGN KEY (answer_id) REFERENCES answers(id) ON DELETE SET NULL,
  CONSTRAINT chk_feedback_rating CHECK (rating BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 18. saved_answers
CREATE TABLE IF NOT EXISTS saved_answers (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id INT UNSIGNED NOT NULL,
  doubt_id INT UNSIGNED NOT NULL,
  answer_id INT UNSIGNED NULL,
  note VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_saved_student_doubt (student_id, doubt_id),
  CONSTRAINT fk_saved_student
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_saved_doubt
    FOREIGN KEY (doubt_id) REFERENCES doubts(id) ON DELETE CASCADE,
  CONSTRAINT fk_saved_answer
    FOREIGN KEY (answer_id) REFERENCES answers(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
