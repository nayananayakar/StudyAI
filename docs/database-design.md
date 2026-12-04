# StudyAI Database Design

## Relational Schema Summary

StudyAI uses MySQL 8.0 (`utf8mb4_unicode_ci`, `InnoDB`) with 17 application tables (plus `schema_migrations`) and 53 foreign-key relationships:

| Table | Purpose | Key Relationships |
| --- | --- | --- |
| `users` | Student accounts, college/branch/semester & preferences JSON | Root entity (`uq_users_email`) |
| `courses` | Student courses & exam dates | `user_id -> users.id` (CASCADE) |
| `subjects` | Course subdivisions | `course_id -> courses.id`, `user_id -> users.id` |
| `documents` | Uploaded file metadata & extracted text | Nullable `course_id`, `subject_id`, `module_id`, `topic_id` (`SET NULL`) |
| `document_chunks` | Page-tagged text segments + `FULLTEXT` index for RAG | `document_id -> documents.id` (CASCADE) |
| `syllabi` | Raw syllabus text & parsed JSON snapshot | `course_id -> courses.id`, `document_id -> documents.id` |
| `modules` | Course units/modules | `course_id -> courses.id`, `syllabus_id -> syllabi.id` |
| `topics` | Granular study topics with status & priority | `module_id -> modules.id` (CASCADE) |
| `generated_materials` | AI-generated outputs, edited notes & citations | `user_id`, optional `course_id`, `subject_id`, `module_id`, `topic_id`, `document_id` |
| `quizzes` | Generated or saved quizzes | `user_id`, optional `course_id`, `subject_id`, `topic_id` |
| `quiz_questions` | MCQ items, options JSON, answer index, citations | `quiz_id -> quizzes.id` (CASCADE) |
| `quiz_attempts` | Submitted quiz scores & weak-topic snapshots | `quiz_id -> quizzes.id`, `user_id -> users.id` |
| `flashcards` | Active-recall cards with spaced review timestamps | `user_id`, optional `course_id`, `subject_id`, `topic_id` |
| `study_plans` | Exam countdown plans & daily hour budgets | `user_id`, optional `course_id` |
| `study_tasks` | Scheduled study, revision & quiz sessions | `plan_id -> study_plans.id` (CASCADE) |
| `progress` | Topic/course completion, quiz averages, weak flags | Unique `(user_id, course_id, subject_id, topic_id)` |
| `ai_usage_logs` | Per-user daily Gemini token/request tracking | `user_id -> users.id` (CASCADE) |

## Design Decisions

- **Dashboard Unassigned Uploads**: `documents.course_id`, `subject_id`, `module_id`, and `topic_id` are nullable (`ON DELETE SET NULL`) so students can upload materials directly from the Dashboard without assigning a course first.
- **File Storage Separation**: Binary files live on disk under `backend/storage/uploads/`; MySQL stores only metadata, storage path, and extracted text/chunks.
- **Migrations**: Managed sequentially via SQL files in `backend/database/migrations/` (`001`–`003`) and applied idempotently by `backend/database/migrate.js`.
