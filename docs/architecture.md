# StudyAI System Architecture

## Overview

StudyAI follows a clean, layered client-server architecture separating presentation (`frontend/`), REST API & business orchestration (`backend/src/`), relational persistence (`MySQL`), file storage (`backend/storage/uploads/`), and AI inference (`Google Gemini API`).

## Request & Data Flow

```text
Browser (HTML5 / CSS3 / ES Modules + Chart.js)
   │  HTTPS / REST + JWT Bearer Auth
   ▼
Express.js API Layer (Helmet, CORS, Rate Limiters, Zod Validation)
   │
   ├── Auth & Profile Service (bcryptjs + JWT)
   ├── Document Processor (Multer -> Magic-Byte Check -> PDF/DOCX/Sharp+Tesseract OCR -> Chunks)
   ├── RAG Grounding Service (Token-budgeted chunk retrieval + Page citations)
   ├── Gemini AI Services (Summarization, Notes, 2/5/10-Mark, MCQs, Flashcards, Numericals, Syllabus)
   ├── Academic Workflow Services (Courses, Library + PDFKit Export, Quizzes, Flashcards, Study Planner, Progress)
   │
   ▼
MySQL 8.0 (mysql2 prepared statements + transactions)
```

## Security & Isolation Design

- Every protected route enforces JWT verification (`authMiddleware.js`).
- All database models filter explicitly by `user_id = req.user.id` (`findByIdForUser`, `listByUser`, etc.) so students can never view, edit, or delete another user's courses, documents, materials, or attempts.
- Uploaded files are stored outside public static directories using randomized UUID filenames under user-scoped directories (`storage/uploads/user_<id>/`), validated by extension, MIME type, size limit, and file magic bytes.
- AI keys (`GEMINI_API_KEY`) and database credentials reside strictly in `backend/.env` and are never exposed to frontend assets.
