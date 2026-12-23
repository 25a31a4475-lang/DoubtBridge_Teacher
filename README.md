# DOUBT BRIDGE

> **"No Doubt Is Too Small. No Question Is Too Silly."**

**Doubt Bridge** is a complete full-stack educational web application combining **multimodal AI doubt clarification** (Text, Image/OCR Vision, and English & Telugu Voice) with a **Smart Doubt Session Scheduling System** that monitors rising pending doubts, alerts teachers, groups similar questions, and manages the entire live session lifecycle (registration, IST reminders, attendance, materials, and post-session solutions).

---

## Core Architecture

| Layer | Technology |
| --- | --- |
| **Frontend** | React 18, Vite 5, React Router 6, Recharts, KaTeX + React Markdown, Lucide Icons |
| **Backend** | Python 3.11+, FastAPI, SQLAlchemy 2, PyMySQL, Pydantic v2, bcrypt, python-jose (JWT) |
| **Database** | MySQL 8 / MariaDB (18 normalized InnoDB tables, `utf8mb4` for Telugu & math symbols) |
| **AI & Vision** | Google Gemini REST API (`gemini-2.5-flash` configurable via `.env`) |
| **Voice** | Web Speech Recognition API (`en-IN` & `te-IN`) + Web Speech Synthesis (Text-to-Speech) |
| **Timezone** | `Asia/Kolkata` (IST, UTC+05:30) consistently across FastAPI, MySQL, and reminders |

---

## Project Structure

```text
DoubtBridge/
├── database/
│   ├── schema.sql              # Complete MySQL DDL (all 18 required tables)
│   └── seed.sql                # Reference SQL seed for subjects
├── backend/
│   ├── app/
│   │   ├── main.py             # FastAPI app, CORS, lifespan reminder loop
│   │   ├── config.py           # Environment config & Asia/Kolkata timezone
│   │   ├── database.py         # MySQL SQLAlchemy engine & IST session hook
│   │   ├── models.py           # 18 ORM models matching schema.sql
│   │   ├── schemas.py          # Pydantic validation schemas
│   │   ├── security.py         # bcrypt hashing, JWT tokens, RBAC guards
│   │   ├── ai_service.py       # Gemini multimodal AI, OCR, Telugu, cosine similarity
│   │   ├── session_service.py  # IST session statuses, reminders, volume alerts, clustering
│   │   ├── notifications.py    # Deduplicated in-app + optional SMTP notifications
│   │   ├── storage.py          # Strict file upload validation (type, PIL/magic bytes, size)
│   │   └── routers/            # auth, subjects, doubts, teacher, sessions, notifications, uploads
│   ├── seed_db.py              # Idempotent DB table creator & rich demo seeder
│   ├── requirements.txt
│   ├── .env.example
│   └── .env
├── frontend/
│   ├── src/
│   │   ├── api/client.js       # JWT fetch wrapper
│   │   ├── context/            # AuthContext, ToastContext
│   │   ├── utils/              # IST date/time formatters, KaTeX Markdown renderer
│   │   ├── components/         # Layout, VoiceInput, ImageUploader, ConversationView, SessionCard, DoubtCard, Charts, NotificationBell
│   │   └── pages/
│   │       ├── LandingPage.jsx
│   │       ├── AuthPage.jsx
│   │       ├── NotificationsPage.jsx
│   │       ├── ProfilePage.jsx
│   │       ├── student/        # Home, AskDoubt, ExploreSubjects, AnsweredDoubts, MyDoubts, DoubtDetail, DoubtSessions
│   │       └── teacher/        # Dashboard, StudentDoubts, AnswerDoubtPage, DoubtAnalytics, ScheduleSession, ManageSessions
│   ├── package.json
│   └── vite.config.js
├── .env.example
├── start.ps1
└── README.md
```

---

## Database Schema (18 Required MySQL Tables)

1. `users`
2. `student_profiles`
3. `teacher_profiles`
4. `subjects`
5. `doubts`
6. `answers`
7. `conversations`
8. `conversation_messages`
9. `uploaded_files`
10. `notifications`
11. `doubt_sessions`
12. `session_topics`
13. `session_registrations`
14. `session_attendance`
15. `session_doubts`
16. `session_materials`
17. `student_feedback`
18. `saved_answers`

---

## Demo Accounts

| Role | Name | Email | Password |
| --- | --- | --- | --- |
| **Student** | Aarav Sharma | `student@doubtbridge.edu` | `Student@123` |
| **Student** | Priya Reddy (Telugu) | `priya@doubtbridge.edu` | `Student@123` |
| **Student** | Rohan Verma | `rohan@doubtbridge.edu` | `Student@123` |
| **Student** | Ananya Nair | `ananya@doubtbridge.edu` | `Student@123` |
| **Teacher** | Dr. Kavitha Rao (Math) | `teacher@doubtbridge.edu` | `Teacher@123` |
| **Teacher** | Prof. Vikram Patel (Physics) | `physics@doubtbridge.edu` | `Teacher@123` |

---

## Setup & Installation Instructions

### 1. Start MySQL
Make sure MySQL (e.g., **XAMPP MySQL** or standalone MySQL Server) is running on `127.0.0.1:3306`.

### 2. Configure Environment Variables
Edit `backend/.env` (copied from `backend/.env.example`):

```env
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=doubt_bridge

APP_TIMEZONE=Asia/Kolkata

# Optional but recommended for live AI answers & OCR/Vision
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash
```

> **Note on Honest AI Behavior:** If `GEMINI_API_KEY` is not set (or the API call fails), Doubt Bridge **never** displays fake AI answers. Instead, it clearly notifies the student, saves the doubt as `pending`, and encourages escalating to a teacher.

Optional SMTP email reminders can be enabled by filling `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM`.

### 3. Install Backend Dependencies & Seed MySQL
```powershell
pip install -r backend/requirements.txt
# Optional: import pure SQL schema manually via MySQL Workbench / phpMyAdmin:
#   database/schema.sql
# Or let seed_db.py create the database, all 18 tables, and realistic demo data:
python backend/seed_db.py
```

### 4. Install Frontend Dependencies
```powershell
cd frontend
npm.cmd install
```

### 5. Run the Complete Application

**Option A — PowerShell launcher:**
```powershell
.\start.ps1
```

**Option B — Manual (two terminals):**
```powershell
# Terminal 1 (Backend)
cd backend
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000

# Terminal 2 (Frontend)
cd frontend
npm.cmd run dev
```

Open **http://localhost:5173** (API Swagger docs: **http://127.0.0.1:8000/docs**).

---

## Testing the Smart Doubt Session Scheduling Workflow

1. Log in to **Teacher Portal** (`teacher@doubtbridge.edu` / `Teacher@123`).
2. On the **Teacher Dashboard**, notice the automatic **High Doubt Volume Alert** for **Mathematics** (14 seeded pending doubts exceeding the configurable threshold of **10**).
3. Click **Doubt Analytics** to view subject charts, 14-day trend, **similar doubt clusters**, and edit/save any subject's alert threshold.
4. Click **Schedule Doubt Session**:
   - Select **Mathematics**, verify pending count and clustered doubts.
   - Choose topics (`Differentiation`, `Integration`, `Differential Equations`), future date, start/end time (`end > start` validated in IST), and online link or classroom.
   - Choose **All Students** or **Selected Students**, select queued doubts, and publish.
5. Log in to **Student Portal** (`student@doubtbridge.edu` / `Student@123`):
   - Check the **Notifications bell** for the new session announcement (and automatic **24h / 1h / 10m** reminders for the seeded upcoming session).
   - Open **Doubt Sessions** → register/cancel registration, view details, materials, and attendance history.
6. Back in **Teacher Portal → Manage Sessions**:
   - Open a session → edit/reschedule/cancel (students get notified), mark **Present/Absent** attendance, upload PDF/image materials, and publish **Session Doubt Solutions**.
   - Mark the session **Completed** — verify that linked/pending doubts are **NOT** automatically resolved unless explicitly marked resolved by the teacher.

---

## Security Features

- **Password hashing**: `bcrypt` with per-user salt (cost factor 12)
- **Role-based access control**: Student vs Teacher enforced by FastAPI dependencies and React protected routes
- **SQL injection protection**: SQLAlchemy parameterized ORM queries
- **Upload security**: Extension whitelist, MIME check, PIL/PDF magic-byte verification, 8 MB size cap, UUID filenames, path-traversal guard
- **Validation**: Duplicate session registration prevented (DB unique key + API 409), past-date session scheduling blocked, end time must be after start time, meeting link URL protocol checked
