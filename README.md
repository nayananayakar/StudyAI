# StudyAI — AI-Powered Personalized Academic Learning & Exam Preparation Platform

StudyAI is a full-stack academic learning and exam preparation platform built for college students. It unifies instant document ingestion (PDF, DOCX, and OCR image notes), structured course and syllabus management, Retrieval-Augmented Generation (RAG) with Google Gemini, interactive quizzes, 3D active-recall flashcards, and daily/weekly exam study planning in an authenticated workspace backed by MySQL.

---

## 1. Project Overview

Students often work across fragmented PDFs, Word documents, photographed board notes, and university syllabi. StudyAI brings these materials into a clean, lavender-themed workspace with **7 core navigation sections**:

- **Workspace**: `Dashboard`, `My Courses`, `AI Study Studio`, `My Library`, `Study Planner`
- **Account**: `My Profile`, `Settings`

---

## 2. Implemented Features

- **Authentication, Profile & Settings**: Registration, login, logout, student profile (`fullName`, `email`, `institution`/college, `branch`, `semester`, `academicLevel`, `targetExam`, `dailyStudyGoalHours`), application preferences (`preferences_json`), password management, `bcryptjs` hashing, JWT authentication, Helmet CSP headers, rate limiting, and strict per-user `user_id` isolation.
- **Dashboard & Instant Upload**: Prominent **Quick Upload** and drag-and-drop ingestion directly on the Dashboard without requiring course creation first. Immediately after upload, students can select an AI action, generate content, and assign both the document and generated material to a **Course → Subject → Module → Topic** or keep it in the **General Library**. Also includes **Continue Learning**, **Study Progress**, **Recent Study Materials**, **Upcoming Study Planner Tasks**, and **My Courses** overview.
- **Document Processing & OCR**:
  - Per-format size validation: **PDF up to 100 MB**, **DOCX up to 25 MB**, **JPG/JPEG/PNG up to 15 MB**.
  - Text extraction via `pdf-parse` (PDF), `mammoth` (DOCX), and `sharp` preprocessing + `tesseract.js` OCR (images + embedded JPEG fallback on scanned PDFs up to 8 pages).
  - Magic-byte signature verification, batched chunk storage (`document_chunks` with `FULLTEXT` index), and authorized inline preview/download.
- **My Courses (`Courses → Subjects → Syllabus → Modules → Topics`)**:
  - Create, edit, and delete courses and subjects.
  - Upload or paste a university syllabus, extract modules/topics via Gemini AI (or heuristic fallback), **review and edit** extracted modules/topics before saving, and manage status, priority, and estimated hours.
  - Upload and view study materials scoped to individual subjects, modules, or topics.
- **AI Study Studio (4 Categories, 13 Gemini Modes + Interactive Runners)**:
  - **Understand**: Short Summary, Detailed Summary, Document Analysis.
  - **Prepare**: Revision Notes, Important Topics, Important Questions, 2-Mark Answers, 5-Mark Answers, 10-Mark Answers, Numerical Solutions, Step-by-Step Derivations.
  - **Practice**: MCQ Generator, Interactive Quizzes (live timer & instant grading), Quiz Results & Explanations, Weak Topic Identification.
  - **Memorize**: Flashcard Generator, 3D Flashcard Review (`Easy` / `Difficult` spaced ratings), Revision Practice.
  - Source grounding uses token-budgeted chunk retrieval (`ragService.js`) with explicit `[Document, p. X]` citations rather than sending entire large documents in one prompt.
- **My Library**: Centralized library for uploaded PDFs/documents, generated AI materials, AI study history, saved flashcards, and the General Library (unassigned). Supports preview, **in-place Markdown content editing**, renaming, moving across Course/Subject/Module/Topic, formatted PDF export (`pdfkit`), original file download, search/filtering, and deletion.
- **Study Planner**: Exam preparation goals, auto-generated timetables, **Daily Schedule** and **7-Day Weekly Timetable** views, manual task creation, revision reminders, and task completion tracking.
- **Progress Analytics**: Course/subject completion tracking, quiz score trends, study activity charts (`Chart.js`), and weak-topic revision links.

---

## 3. Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | HTML5, Modular CSS3 (Lavender design system), Vanilla ES Modules, Chart.js (CDN) |
| **Backend** | Node.js, Express `^4.21.2`, Zod `^3.24.1`, Multer `^2.5.0`, Helmet `^8.0.0`, CORS, `express-rate-limit` |
| **Database** | MySQL 8.0+ (`mysql2/promise` prepared statements & transactions, 18 `InnoDB` tables) |
| **AI & RAG** | Google Gemini API (`@google/genai`), custom token-budgeted RAG with page citations |
| **Document & PDF** | `pdf-parse`, `mammoth`, `sharp`, `tesseract.js` (OCR), `pdfkit` (PDF export) |
| **Auth & Security** | JSON Web Tokens (`jsonwebtoken`), `bcryptjs`, server-side `.env` configuration (`dotenv`) |

---

## 4. Project Folder Structure

```text
studyAI/
├── frontend/
│   ├── assets/icons/logo.svg
│   ├── css/
│   │   ├── base/          # reset.css, typography.css, variables.css (Lavender palette)
│   │   ├── components/    # buttons, cards, forms, modals, navbar, sidebar, toast
│   │   ├── layouts/       # app-shell.css, auth-layout.css
│   │   ├── pages/         # Page-specific stylesheets
│   │   └── main.css
│   ├── js/
│   │   ├── api/           # Modular REST clients + upload progress
│   │   ├── components/    # Sidebar (7 nav items), modal, toast, uploader, markdownRenderer
│   │   ├── config/        # Constants, upload limits, AI tool registry
│   │   ├── pages/         # Page controllers (dashboard, courses, aiTools, library, planner, profile, settings, etc.)
│   │   └── utils/         # DOM, formatting, icons, storage, validators
│   ├── pages/             # HTML application pages
│   └── index.html
├── backend/
│   ├── database/
│   │   ├── migrations/    # Sequential SQL migrations (001, 002, 003)
│   │   ├── migrate.js     # Idempotent migration runner
│   │   └── schema.sql     # Complete MySQL schema
│   ├── src/
│   │   ├── config/        # env.js, database.js, gemini.js
│   │   ├── controllers/   # Express route handlers
│   │   ├── middleware/    # auth, upload (100/25/15 MB), validate, rateLimit, error
│   │   ├── models/        # Prepared-statement MySQL models
│   │   ├── routes/        # REST route definitions (/api/*)
│   │   ├── services/      # Business logic, RAG, document OCR & Gemini services
│   │   ├── utils/         # ApiError, asyncHandler, fileUtils, textUtils, logger
│   │   ├── validators/    # Zod request schemas
│   │   ├── app.js         # Express app configuration & CSP headers
│   │   └── server.js      # HTTP server entrypoint
│   ├── storage/           # Private local uploads & temp dir (contents git-ignored)
│   ├── tests/             # Unit & integration tests (node --test)
│   ├── .env.example
│   └── package.json
├── docs/                  # Architecture, DB design, API docs, setup guide
├── .gitignore
├── .gitattributes
├── LICENSE
├── package.json
└── README.md
```

---

## 5. Installation & Setup

### Prerequisites
- **Node.js** v20+ (tested on Node v25.6.1)
- **MySQL Server** 8.0+
- **Google Gemini API Key** from [Google AI Studio](https://aistudio.google.com/)

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Configure Environment Variables
Copy `backend/.env.example` to `backend/.env` and set your local values (never commit `backend/.env`):

```env
NODE_ENV=development
PORT=5000
CLIENT_ORIGIN=http://localhost:5000

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=studyai_db
DB_CONNECTION_LIMIT=10

GEMINI_API_KEY=paste_your_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash
GEMINI_MAX_OUTPUT_TOKENS=4096
GEMINI_DAILY_USER_LIMIT=50

JWT_SECRET=replace_with_a_long_random_secret
JWT_EXPIRES_IN=7d
BCRYPT_ROUNDS=12

MAX_FILE_SIZE_MB=100
MAX_PDF_SIZE_MB=100
MAX_DOCX_SIZE_MB=25
MAX_IMAGE_SIZE_MB=15
UPLOAD_DIR=storage/uploads
```

### 3. Configure MySQL & Run Migrations
Ensure MySQL 8.0+ is running and run:
```bash
npm run migrate
```
This creates the configured database (`DB_NAME`), initializes `schema_migrations`, and applies `001_initial_schema.sql`, `002_document_chunks_and_usage.sql`, and `003_profile_hierarchy_and_tools.sql`. Alternatively, import `backend/database/schema.sql` directly.

### 4. Start Backend & Frontend
Express serves both the REST API (`/api/*`) and the static frontend (`frontend/`) on `PORT` (default `5000`):
```bash
# Development mode
npm run dev

# Production mode
npm start
```
Open `http://localhost:5000` in your browser.

### 5. Run Automated Tests
```bash
npm test
```

---

## 6. API Endpoint Summary

All routes under `/api/*` except `/api/health`, `/api/auth/register`, and `/api/auth/login` require `Authorization: Bearer <jwt_token>`. See [docs/api-documentation.md](docs/api-documentation.md) for details.

- **Health**: `GET /api/health`
- **Auth & Profile**: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `PATCH /api/auth/profile`, `PATCH /api/auth/password`
- **Documents**: `GET /api/documents`, `POST /api/documents/upload`, `GET /api/documents/:id`, `GET /api/documents/:id/file` (`?download=1` for attachment download), `PATCH /api/documents/:id`, `DELETE /api/documents/:id`
- **Courses & Syllabi**: CRUD on `/api/courses`, `/api/courses/:id/subjects`, `/api/courses/subjects/:subjectId`, `/api/courses/:id/syllabus/extract` (supports `saveToCourse: false` preview/review), `/api/courses/:id/modules`, `/api/courses/:id/topics`
- **AI Studio**: `GET /api/ai/status`, `POST /api/ai/generate`
- **Materials Library**: `GET /api/materials`, `GET /api/materials/:id`, `GET /api/materials/:id/pdf`, `PATCH /api/materials/:id` (title, hierarchy, and `contentMarkdown`), `DELETE /api/materials/:id`
- **Quizzes**: `GET /api/quizzes`, `POST /api/quizzes/generate`, `GET /api/quizzes/:id`, `POST /api/quizzes/:id/attempts`, `GET /api/quizzes/:id/attempts`, `GET /api/quizzes/attempts/history`, `DELETE /api/quizzes/:id`
- **Flashcards**: `GET /api/flashcards`, `POST /api/flashcards`, `POST /api/flashcards/generate`, `PATCH /api/flashcards/:id/review`, `DELETE /api/flashcards/:id`
- **Study Planner**: `GET /api/planner/plans`, `POST /api/planner/plans`, `DELETE /api/planner/plans/:id`, `GET /api/planner/tasks`, `POST /api/planner/tasks`, `PATCH /api/planner/tasks/:taskId`, `DELETE /api/planner/tasks/:taskId`
- **Progress**: `GET /api/progress`

---

## 7. Known Limitations & Notes

- **Scanned PDF OCR**: Without an external native PDF rasterizer binary (such as Poppler `pdftoppm`), scanned PDF OCR inspects embedded JPEG image streams in the PDF (capped at the first 8 scans). Scanned PDFs encoded solely with non-JPEG formats fall back to a `low_confidence` warning recommending JPG/PNG uploads or a searchable PDF.
- **Large Uploads & Hosting**: Local uploads support up to 100 MB PDFs (`storage/uploads/`), while extracted plain text stored in MySQL `documents.extracted_text` is bounded by MySQL's `max_allowed_packet` (64 MB on standard MySQL 8.0 defaults). When deploying to cloud hosting, configure reverse-proxy request-size limits and persistent file/object storage.
- **Testing Scope**: Automated backend tests (`npm test`) cover unit logic and HTTP integration endpoints; real `.docx` uploads over HTTP and full 100 MB PDF uploads have not yet been benchmarked end-to-end. No linter or frontend bundler is configured.

---

## 8. License

Licensed under the [MIT License](LICENSE).
