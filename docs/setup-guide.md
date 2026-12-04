# StudyAI Setup Guide

## Prerequisites
- **Node.js** v20+ (tested on Node v25.6.1)
- **MySQL Server** 8.0+
- **Google Gemini API Key** from Google AI Studio

## 1. Install Dependencies
```bash
npm run install:all
```
Or inside `backend/`:
```bash
cd backend
npm install
```

## 2. Configure Environment Variables
Copy `backend/.env.example` to `backend/.env` and fill in your credentials:
```env
PORT=5000
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=studyai_db
JWT_SECRET=your_long_random_secret_at_least_32_chars
GEMINI_API_KEY=your_google_gemini_api_key
```

## 3. Initialize MySQL Database
Run the migration runner to create `studyai_db` and all tables automatically:
```bash
npm run migrate
```
Alternatively, execute `backend/database/schema.sql` directly in MySQL Workbench or `mysql` CLI.

## 4. Start the Application
```bash
npm run dev
```
Open `http://localhost:5000` in your browser.

## 5. Run Automated Tests
```bash
npm test
```
