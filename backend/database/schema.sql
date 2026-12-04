-- StudyAI Normalized MySQL Database Schema (MySQL 8.0+)
-- Stores relational metadata, document text/chunks for RAG, AI materials, quizzes, flashcards, planner & progress.
-- Uploaded binary files are stored on disk (backend/storage/uploads) and referenced via storage_path.

CREATE DATABASE IF NOT EXISTS studyai_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE studyai_db;

-- 1. Users
CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(191) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  academic_level VARCHAR(80) DEFAULT 'Undergraduate',
  institution VARCHAR(160) DEFAULT NULL,
  branch VARCHAR(120) DEFAULT NULL,
  semester VARCHAR(60) DEFAULT NULL,
  target_exam VARCHAR(160) DEFAULT NULL,
  daily_study_goal_hours DECIMAL(4,2) NOT NULL DEFAULT 3.00,
  avatar_color VARCHAR(20) NOT NULL DEFAULT '#7656B8',
  preferences_json JSON DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Courses
CREATE TABLE IF NOT EXISTS courses (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(180) NOT NULL,
  code VARCHAR(40) DEFAULT NULL,
  description TEXT DEFAULT NULL,
  term VARCHAR(60) DEFAULT NULL,
  exam_date DATE DEFAULT NULL,
  color_hex VARCHAR(16) NOT NULL DEFAULT '#4f46e5',
  status ENUM('active', 'completed', 'archived') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_courses_user (user_id),
  INDEX idx_courses_exam_date (exam_date),
  CONSTRAINT fk_courses_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Subjects
CREATE TABLE IF NOT EXISTS subjects (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  course_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(180) NOT NULL,
  code VARCHAR(40) DEFAULT NULL,
  description TEXT DEFAULT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_subjects_course (course_id),
  INDEX idx_subjects_user (user_id),
  CONSTRAINT fk_subjects_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
  CONSTRAINT fk_subjects_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Documents (Supports unassigned dashboard uploads as well as course/subject/topic-scoped uploads)
CREATE TABLE IF NOT EXISTS documents (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  course_id BIGINT UNSIGNED DEFAULT NULL,
  subject_id BIGINT UNSIGNED DEFAULT NULL,
  module_id BIGINT UNSIGNED DEFAULT NULL,
  topic_id BIGINT UNSIGNED DEFAULT NULL,
  original_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(255) NOT NULL,
  storage_path VARCHAR(500) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  file_extension VARCHAR(16) NOT NULL,
  file_size_bytes BIGINT UNSIGNED NOT NULL,
  document_category ENUM('notes', 'syllabus', 'question_paper', 'textbook', 'assignment', 'other') NOT NULL DEFAULT 'notes',
  extraction_status ENUM('pending', 'completed', 'low_confidence', 'failed') NOT NULL DEFAULT 'pending',
  extraction_method ENUM('pdf_text', 'docx_text', 'ocr_image', 'none') NOT NULL DEFAULT 'none',
  ocr_confidence DECIMAL(5,2) DEFAULT NULL,
  page_count INT UNSIGNED NOT NULL DEFAULT 1,
  extracted_text LONGTEXT DEFAULT NULL,
  extraction_warnings TEXT DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_documents_stored_name (stored_name),
  INDEX idx_documents_user (user_id),
  INDEX idx_documents_course (course_id),
  INDEX idx_documents_subject (subject_id),
  INDEX idx_documents_module (module_id),
  INDEX idx_documents_topic (topic_id),
  CONSTRAINT fk_documents_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_documents_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL,
  CONSTRAINT fk_documents_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Syllabi
CREATE TABLE IF NOT EXISTS syllabi (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  course_id BIGINT UNSIGNED NOT NULL,
  subject_id BIGINT UNSIGNED DEFAULT NULL,
  document_id BIGINT UNSIGNED DEFAULT NULL,
  title VARCHAR(200) NOT NULL,
  raw_text LONGTEXT DEFAULT NULL,
  extracted_json JSON DEFAULT NULL,
  is_parsed TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_syllabi_user (user_id),
  INDEX idx_syllabi_course (course_id),
  INDEX idx_syllabi_subject (subject_id),
  CONSTRAINT fk_syllabi_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_syllabi_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
  CONSTRAINT fk_syllabi_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
  CONSTRAINT fk_syllabi_document FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Modules
CREATE TABLE IF NOT EXISTS modules (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  course_id BIGINT UNSIGNED NOT NULL,
  subject_id BIGINT UNSIGNED DEFAULT NULL,
  syllabus_id BIGINT UNSIGNED DEFAULT NULL,
  title VARCHAR(200) NOT NULL,
  description TEXT DEFAULT NULL,
  module_number INT NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_modules_user (user_id),
  INDEX idx_modules_course (course_id),
  INDEX idx_modules_subject (subject_id),
  INDEX idx_modules_syllabus (syllabus_id),
  CONSTRAINT fk_modules_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_modules_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
  CONSTRAINT fk_modules_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
  CONSTRAINT fk_modules_syllabus FOREIGN KEY (syllabus_id) REFERENCES syllabi(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Topics
CREATE TABLE IF NOT EXISTS topics (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  course_id BIGINT UNSIGNED NOT NULL,
  subject_id BIGINT UNSIGNED DEFAULT NULL,
  module_id BIGINT UNSIGNED DEFAULT NULL,
  title VARCHAR(220) NOT NULL,
  description TEXT DEFAULT NULL,
  status ENUM('pending', 'in_progress', 'completed', 'needs_revision') NOT NULL DEFAULT 'pending',
  priority ENUM('low', 'medium', 'high') NOT NULL DEFAULT 'medium',
  estimated_hours DECIMAL(4,2) NOT NULL DEFAULT 1.50,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_topics_user (user_id),
  INDEX idx_topics_course (course_id),
  INDEX idx_topics_subject (subject_id),
  INDEX idx_topics_module (module_id),
  INDEX idx_topics_status (status),
  CONSTRAINT fk_topics_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_topics_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
  CONSTRAINT fk_topics_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
  CONSTRAINT fk_topics_module FOREIGN KEY (module_id) REFERENCES modules(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Add foreign key from documents.topic_id -> topics.id and documents.module_id -> modules.id
ALTER TABLE documents
  ADD CONSTRAINT fk_documents_module FOREIGN KEY (module_id) REFERENCES modules(id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_documents_topic FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE SET NULL;

-- 8. Document Chunks (for Retrieval-Augmented Generation & page-level citations)
CREATE TABLE IF NOT EXISTS document_chunks (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  document_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  page_number INT UNSIGNED NOT NULL DEFAULT 1,
  chunk_index INT UNSIGNED NOT NULL DEFAULT 0,
  content TEXT NOT NULL,
  token_estimate INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_chunks_document (document_id),
  INDEX idx_chunks_user (user_id),
  FULLTEXT KEY ft_chunks_content (content),
  CONSTRAINT fk_chunks_document FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
  CONSTRAINT fk_chunks_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Generated Materials (AI outputs saved to library & history)
CREATE TABLE IF NOT EXISTS generated_materials (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  course_id BIGINT UNSIGNED DEFAULT NULL,
  subject_id BIGINT UNSIGNED DEFAULT NULL,
  module_id BIGINT UNSIGNED DEFAULT NULL,
  topic_id BIGINT UNSIGNED DEFAULT NULL,
  document_id BIGINT UNSIGNED DEFAULT NULL,
  title VARCHAR(220) NOT NULL,
  tool_type ENUM(
    'document_analysis',
    'short_summary',
    'detailed_summary',
    'revision_notes',
    'important_topics',
    'important_qa',
    'two_mark',
    'five_mark',
    'ten_mark',
    'mcq',
    'numerical_solution',
    'step_by_step_derivations',
    'flashcards',
    'syllabus_extraction'
  ) NOT NULL,
  content_markdown LONGTEXT NOT NULL,
  structured_data JSON DEFAULT NULL,
  source_references JSON DEFAULT NULL,
  prompt_context TEXT DEFAULT NULL,
  model_used VARCHAR(80) DEFAULT NULL,
  tokens_used INT UNSIGNED NOT NULL DEFAULT 0,
  is_saved_to_library TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_materials_user (user_id),
  INDEX idx_materials_course (course_id),
  INDEX idx_materials_module (module_id),
  INDEX idx_materials_topic (topic_id),
  INDEX idx_materials_tool (tool_type),
  INDEX idx_materials_created (created_at),
  CONSTRAINT fk_materials_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_materials_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL,
  CONSTRAINT fk_materials_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
  CONSTRAINT fk_materials_module FOREIGN KEY (module_id) REFERENCES modules(id) ON DELETE SET NULL,
  CONSTRAINT fk_materials_topic FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE SET NULL,
  CONSTRAINT fk_materials_document FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Quizzes
CREATE TABLE IF NOT EXISTS quizzes (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  course_id BIGINT UNSIGNED DEFAULT NULL,
  subject_id BIGINT UNSIGNED DEFAULT NULL,
  module_id BIGINT UNSIGNED DEFAULT NULL,
  topic_id BIGINT UNSIGNED DEFAULT NULL,
  document_id BIGINT UNSIGNED DEFAULT NULL,
  title VARCHAR(220) NOT NULL,
  difficulty ENUM('easy', 'medium', 'hard') NOT NULL DEFAULT 'medium',
  question_count INT UNSIGNED NOT NULL DEFAULT 0,
  source_references JSON DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_quizzes_user (user_id),
  INDEX idx_quizzes_course (course_id),
  INDEX idx_quizzes_topic (topic_id),
  CONSTRAINT fk_quizzes_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_quizzes_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL,
  CONSTRAINT fk_quizzes_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
  CONSTRAINT fk_quizzes_topic FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE SET NULL,
  CONSTRAINT fk_quizzes_document FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Quiz Questions
CREATE TABLE IF NOT EXISTS quiz_questions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  quiz_id BIGINT UNSIGNED NOT NULL,
  topic_id BIGINT UNSIGNED DEFAULT NULL,
  topic_label VARCHAR(180) DEFAULT NULL,
  question_text TEXT NOT NULL,
  options_json JSON NOT NULL,
  correct_option_index TINYINT UNSIGNED NOT NULL,
  explanation TEXT DEFAULT NULL,
  source_citation VARCHAR(255) DEFAULT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  INDEX idx_quiz_questions_quiz (quiz_id),
  INDEX idx_quiz_questions_topic (topic_id),
  CONSTRAINT fk_quiz_questions_quiz FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE,
  CONSTRAINT fk_quiz_questions_topic FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. Quiz Attempts
CREATE TABLE IF NOT EXISTS quiz_attempts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  quiz_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  total_questions INT UNSIGNED NOT NULL,
  correct_answers INT UNSIGNED NOT NULL,
  score_percentage DECIMAL(5,2) NOT NULL,
  answers_json JSON NOT NULL,
  weak_topics_json JSON DEFAULT NULL,
  duration_seconds INT UNSIGNED NOT NULL DEFAULT 0,
  completed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_attempts_quiz (quiz_id),
  INDEX idx_attempts_user (user_id),
  INDEX idx_attempts_completed (completed_at),
  CONSTRAINT fk_attempts_quiz FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE,
  CONSTRAINT fk_attempts_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. Flashcards
CREATE TABLE IF NOT EXISTS flashcards (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  course_id BIGINT UNSIGNED DEFAULT NULL,
  subject_id BIGINT UNSIGNED DEFAULT NULL,
  module_id BIGINT UNSIGNED DEFAULT NULL,
  topic_id BIGINT UNSIGNED DEFAULT NULL,
  document_id BIGINT UNSIGNED DEFAULT NULL,
  deck_name VARCHAR(180) NOT NULL DEFAULT 'General Deck',
  front_text TEXT NOT NULL,
  back_text TEXT NOT NULL,
  hint_text VARCHAR(255) DEFAULT NULL,
  source_citation VARCHAR(255) DEFAULT NULL,
  difficulty_rating ENUM('new', 'easy', 'difficult') NOT NULL DEFAULT 'new',
  review_count INT UNSIGNED NOT NULL DEFAULT 0,
  last_reviewed_at TIMESTAMP NULL DEFAULT NULL,
  next_review_at TIMESTAMP NULL DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_flashcards_user (user_id),
  INDEX idx_flashcards_course (course_id),
  INDEX idx_flashcards_topic (topic_id),
  INDEX idx_flashcards_rating (difficulty_rating),
  CONSTRAINT fk_flashcards_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_flashcards_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL,
  CONSTRAINT fk_flashcards_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
  CONSTRAINT fk_flashcards_topic FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE SET NULL,
  CONSTRAINT fk_flashcards_document FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 14. Study Plans
CREATE TABLE IF NOT EXISTS study_plans (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  course_id BIGINT UNSIGNED DEFAULT NULL,
  title VARCHAR(200) NOT NULL,
  exam_date DATE NOT NULL,
  daily_study_hours DECIMAL(4,2) NOT NULL DEFAULT 2.00,
  preferred_start_time TIME NOT NULL DEFAULT '18:00:00',
  status ENUM('active', 'completed', 'archived') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_plans_user (user_id),
  INDEX idx_plans_course (course_id),
  INDEX idx_plans_exam (exam_date),
  CONSTRAINT fk_plans_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_plans_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 15. Study Tasks
CREATE TABLE IF NOT EXISTS study_tasks (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  plan_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  course_id BIGINT UNSIGNED DEFAULT NULL,
  topic_id BIGINT UNSIGNED DEFAULT NULL,
  title VARCHAR(220) NOT NULL,
  task_type ENUM('study', 'revision', 'quiz', 'flashcards', 'practice') NOT NULL DEFAULT 'study',
  scheduled_date DATE NOT NULL,
  start_time TIME DEFAULT NULL,
  duration_minutes INT UNSIGNED NOT NULL DEFAULT 60,
  status ENUM('pending', 'completed', 'skipped') NOT NULL DEFAULT 'pending',
  reminder_enabled TINYINT(1) NOT NULL DEFAULT 1,
  reminder_time DATETIME DEFAULT NULL,
  notes TEXT DEFAULT NULL,
  completed_at TIMESTAMP NULL DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_tasks_plan (plan_id),
  INDEX idx_tasks_user_date (user_id, scheduled_date),
  INDEX idx_tasks_status (status),
  CONSTRAINT fk_tasks_plan FOREIGN KEY (plan_id) REFERENCES study_plans(id) ON DELETE CASCADE,
  CONSTRAINT fk_tasks_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_tasks_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL,
  CONSTRAINT fk_tasks_topic FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 16. Progress Tracking (Topic & Course progress snapshots)
CREATE TABLE IF NOT EXISTS progress (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  course_id BIGINT UNSIGNED DEFAULT NULL,
  subject_id BIGINT UNSIGNED DEFAULT NULL,
  module_id BIGINT UNSIGNED DEFAULT NULL,
  topic_id BIGINT UNSIGNED DEFAULT NULL,
  completion_percentage DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  quiz_average DECIMAL(5,2) DEFAULT NULL,
  study_minutes_logged INT UNSIGNED NOT NULL DEFAULT 0,
  is_weak_topic TINYINT(1) NOT NULL DEFAULT 0,
  last_activity_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_progress_scope (user_id, course_id, subject_id, topic_id),
  INDEX idx_progress_user (user_id),
  INDEX idx_progress_weak (user_id, is_weak_topic),
  CONSTRAINT fk_progress_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_progress_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
  CONSTRAINT fk_progress_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
  CONSTRAINT fk_progress_topic FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 17. AI Usage Logs (Usage limits & auditability)
CREATE TABLE IF NOT EXISTS ai_usage_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  tool_type VARCHAR(60) NOT NULL,
  model_used VARCHAR(80) NOT NULL,
  estimated_tokens INT UNSIGNED NOT NULL DEFAULT 0,
  status ENUM('success', 'error') NOT NULL DEFAULT 'success',
  error_message VARCHAR(500) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_ai_usage_user_date (user_id, created_at),
  CONSTRAINT fk_ai_usage_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
