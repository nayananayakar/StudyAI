-- Migration 003: Profile fields (branch, semester, preferences), module-level scoping, and derivations tool

ALTER TABLE users
  ADD COLUMN branch VARCHAR(120) DEFAULT NULL AFTER institution,
  ADD COLUMN semester VARCHAR(60) DEFAULT NULL AFTER branch,
  ADD COLUMN preferences_json JSON DEFAULT NULL AFTER avatar_color;

ALTER TABLE documents
  ADD COLUMN module_id BIGINT UNSIGNED DEFAULT NULL AFTER subject_id,
  ADD INDEX idx_documents_module (module_id),
  ADD CONSTRAINT fk_documents_module FOREIGN KEY (module_id) REFERENCES modules(id) ON DELETE SET NULL;

ALTER TABLE generated_materials
  ADD COLUMN module_id BIGINT UNSIGNED DEFAULT NULL AFTER subject_id,
  MODIFY COLUMN tool_type ENUM(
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
  ADD INDEX idx_materials_module (module_id),
  ADD CONSTRAINT fk_materials_module FOREIGN KEY (module_id) REFERENCES modules(id) ON DELETE SET NULL;
