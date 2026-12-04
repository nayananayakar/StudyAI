# StudyAI REST API Documentation

Base URL: `http://localhost:5000/api`

All authenticated routes require `Authorization: Bearer <jwt_token>`.

## Health
- `GET /health` — Service, MySQL connectivity, and Gemini API configuration status.

## Authentication (`/auth`)
- `POST /auth/register` — Register a new student account (`fullName`, `email`, `password`, optional `academicLevel`, `institution`, `branch`, `semester`, `targetExam`, `dailyStudyGoalHours`).
- `POST /auth/login` — Authenticate and receive JWT token + user profile.
- `POST /auth/logout` — Authenticated logout acknowledgment.
- `GET /auth/me` — Fetch current user profile.
- `PATCH /auth/profile` — Update profile details, branch/semester, daily study goal, `avatarColor`, and `preferences`.
- `PATCH /auth/password` — Change account password.

## Documents (`/documents`)
- `GET /documents` — List user documents (optional filters: `courseId`, `subjectId`, `moduleId`, `topicId`, `category`, `unassignedOnly`).
- `POST /documents/upload` — Upload `multipart/form-data` (`file` in PDF up to 100 MB, DOCX up to 25 MB, JPG/JPEG/PNG up to 15 MB; optional `courseId`, `subjectId`, `moduleId`, `topicId`, `documentCategory`).
- `GET /documents/:id` — Get document metadata & extracted text.
- `GET /documents/:id/file` — Stream authorized document preview (pass `?download=1` for attachment download).
- `PATCH /documents/:id` — Reassign document to `courseId`, `subjectId`, `moduleId`, `topicId`, or `documentCategory`.
- `DELETE /documents/:id` — Delete document from DB and disk.

## Courses & Syllabi (`/courses`)
- `GET /courses` | `POST /courses`
- `GET /courses/:id` | `PATCH /courses/:id` | `DELETE /courses/:id`
- `POST /courses/:id/subjects` | `PATCH /courses/subjects/:subjectId` | `DELETE /courses/subjects/:subjectId`
- `POST /courses/:id/syllabus/extract` — Extract modules & topics from pasted text or an uploaded syllabus document (`saveToCourse: false` returns editable structure for review; `modules` saves reviewed structure).
- `POST /courses/:id/modules` | `PATCH /courses/modules/:moduleId` | `DELETE /courses/modules/:moduleId`
- `POST /courses/:id/topics` | `PATCH /courses/topics/:topicId` | `DELETE /courses/topics/:topicId`

## AI Learning Tools (`/ai`)
- `GET /ai/status` — Gemini configuration status and daily user quota usage.
- `POST /ai/generate` — Generate grounded content for `toolType`:
  `document_analysis`, `short_summary`, `detailed_summary`, `revision_notes`, `important_topics`, `important_qa`, `two_mark`, `five_mark`, `ten_mark`, `mcq`, `numerical_solution`, `step_by_step_derivations`, `flashcards`.

## Materials Library (`/materials`)
- `GET /materials` — Search & filter saved materials (`search`, `courseId`, `subjectId`, `moduleId`, `topicId`, `toolType`).
- `GET /materials/:id` — Fetch full markdown & citations.
- `GET /materials/:id/pdf` — Download formatted PDF export.
- `PATCH /materials/:id` — Rename, edit `contentMarkdown`, or move material across courses/subjects/modules/topics.
- `DELETE /materials/:id` — Delete material.

## Quizzes (`/quizzes`)
- `GET /quizzes` | `POST /quizzes/generate` | `GET /quizzes/:id` | `DELETE /quizzes/:id`
- `POST /quizzes/:id/attempts` — Submit answers, receive grading, explanations, and weak topics.
- `GET /quizzes/:id/attempts` | `GET /quizzes/attempts/history`

## Flashcards (`/flashcards`)
- `GET /flashcards` | `POST /flashcards` | `POST /flashcards/generate`
- `PATCH /flashcards/:id/review` — Mark `easy` or `difficult` and schedule next review.
- `DELETE /flashcards/:id`

## Study Planner (`/planner`)
- `GET /planner/plans` | `POST /planner/plans` | `DELETE /planner/plans/:id`
- `GET /planner/tasks` | `POST /planner/tasks` | `PATCH /planner/tasks/:taskId` | `DELETE /planner/tasks/:taskId`

## Progress Analytics (`/progress`)
- `GET /progress` — Course/subject mastery, quiz trend, weak topics, and daily study activity metrics.
