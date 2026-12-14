# JobTrack – Smart Job Application Tracker

JobTrack is a full-stack SaaS job application tracking platform with Light & Dark themes, Google OAuth 2.0 / OpenID Connect sign-in, email/password authentication, per-user SQLite data isolation, profile management, and real-time recruitment analytics.

## Features

- **Light Mode & Dark Mode**: Persistent theme toggle in the sidebar, Auth screen, and Settings with smooth transitions across all pages, modals, tables, and Recharts visualizations.
- **Google OAuth 2.0 & Email/Password Auth**: Real Google OpenID Connect authentication with PKCE + backend ID token verification, duplicate-email account linking, scrypt password hashing, and database-backed `HttpOnly` sessions.
- **Profile & Account Management**: Top-bar Profile Dropdown (My Profile, Edit Profile, Account Settings, Theme Settings, Logout), profile picture upload/URL support, password management, Google account connection details, and confirmed account deletion.
- **Full Job Application Lifecycle**: Dashboard KPIs, searchable/filterable/sortable Applications table, validated Add/Edit forms, Interview Tracker, Analytics, and CSV export — strictly scoped per authenticated user.

## Project Structure

```text
.
├── backend/                     # Python FastAPI + SQLAlchemy + SQLite REST API
│   ├── main.py                  # FastAPI entry point, CORS, lifespan DB init
│   ├── database.py              # SQLAlchemy engine, SessionLocal, SQLite connection
│   ├── models.py                # ORM models (User, UserSession, Application)
│   ├── schemas.py               # Pydantic v2 validation & response schemas
│   ├── auth_utils.py            # scrypt password hashing, sessions, PKCE/state helpers
│   ├── seed.py                  # Per-user sample dataset seeder
│   ├── init_db.py               # Standalone SQLite schema initialization
│   ├── requirements.txt         # Python dependencies
│   └── routers/
│       ├── auth.py              # Registration, Login, Google OAuth, Profile, Account Settings
│       ├── applications.py      # User-scoped CRUD endpoints (/api/applications)
│       ├── dashboard.py         # User-scoped Stats, Analytics & Interviews
│       └── settings.py          # User-scoped application preferences
├── server/
│   └── oauthHelpers.ts          # Shared server OAuth state, PKCE, scrypt & CSRF helpers
├── src/                         # React + TypeScript + Tailwind CSS + Recharts Frontend
│   ├── api/                     # Credentialed REST API client
│   ├── context/                 # Persistent Light/Dark ThemeProvider
│   ├── components/              # SidebarLayout, ProfileDropdown, GoogleAuthButton, UserAvatar, Drawers, Modals
│   ├── pages/                   # Auth, Dashboard, Applications, Form, Interviews, Analytics, Profile, AccountSettings, Settings
│   └── types/                   # Shared TypeScript models & safe URL helpers
├── server.ts                    # Express + Vite runtime sharing backend/jobtrack.db
└── README.md
```

## Google OAuth 2.0 Configuration

1. Open [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials) and create an **OAuth 2.0 Client ID** (Web application).
2. Add your Authorized Redirect URI(s):
   - Local development: `http://localhost:3000/auth/callback` (or `http://localhost:8000/auth/callback` when running FastAPI directly)
   - Deployed / preview URL: `<APP_URL>/auth/callback`
3. Set the following environment variables (in `.env` locally or **Settings > Secrets** in AI Studio):
   ```env
   GOOGLE_CLIENT_ID="your-google-client-id.apps.googleusercontent.com"
   GOOGLE_CLIENT_SECRET="your-google-client-secret"
   ```

## REST API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/auth/config` | Check Google OAuth availability & callback URI |
| `POST` | `/api/auth/register` | Create a new email/password account |
| `POST` | `/api/auth/login` | Sign in with email and password |
| `POST` | `/api/auth/logout` | End the active session |
| `GET` | `/api/auth/me` | Fetch authenticated user profile |
| `GET` | `/api/auth/google/url` | Generate Google OAuth 2.0 + PKCE authorization URL |
| `GET` | `/auth/callback` | Verify Google OAuth code & ID token and establish session |
| `PUT` | `/api/profile` | Update full name, avatar, phone, location, headline, LinkedIn, portfolio |
| `PUT` | `/api/account/password` | Change or create account password |
| `DELETE` | `/api/account` | Permanently delete account and user's applications |
| `POST/GET/PUT/DELETE` | `/api/applications` | User-scoped job application CRUD |
| `GET` | `/api/dashboard/stats` | User-scoped KPI summary, charts, recent apps & upcoming interviews |
| `GET` | `/api/analytics` | User-scoped conversion rates & monthly trends |
| `GET` | `/api/interviews` | User-scoped upcoming & completed interviews |
| `GET/PUT` | `/api/settings` | User-scoped application preferences |

## Running Locally

### Option 1: Single-Command Full-Stack Preview (Shared SQLite)
```bash
npm install
npm run dev
```

### Option 2: Python FastAPI Backend + React Frontend
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
python3 -m backend.init_db
uvicorn backend.main:app --reload --port 8000
```
Then run the frontend:
```bash
npm install
VITE_API_BASE_URL=http://localhost:8000 npx vite --port 5173
```
