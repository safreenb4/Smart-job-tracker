"""Initialize the JobTrack SQLite database schema (users, sessions, applications)."""

from pathlib import Path
import sqlite3

DB_PATH = Path(__file__).resolve().parent / "jobtrack.db"


def init_sqlite_schema() -> None:
    conn = sqlite3.connect(DB_PATH)
    try:
        conn.executescript(
            """
            PRAGMA foreign_keys = ON;

            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email VARCHAR(160) NOT NULL UNIQUE,
                password_hash VARCHAR(255),
                auth_provider VARCHAR(32) NOT NULL DEFAULT 'email',
                google_sub VARCHAR(128) UNIQUE,
                google_email VARCHAR(160),
                google_connected_at DATETIME,
                full_name VARCHAR(160) NOT NULL,
                avatar_url TEXT NOT NULL DEFAULT '',
                phone VARCHAR(48) NOT NULL DEFAULT '',
                location VARCHAR(160) NOT NULL DEFAULT '',
                headline VARCHAR(200) NOT NULL DEFAULT '',
                linkedin_url VARCHAR(512) NOT NULL DEFAULT '',
                portfolio_url VARCHAR(512) NOT NULL DEFAULT '',
                weekly_goal INTEGER NOT NULL DEFAULT 8,
                default_employment_type VARCHAR(64) NOT NULL DEFAULT 'Full-time',
                default_source VARCHAR(80) NOT NULL DEFAULT 'LinkedIn',
                currency_symbol VARCHAR(8) NOT NULL DEFAULT '$',
                reminder_days_before INTEGER NOT NULL DEFAULT 2,
                compact_table INTEGER NOT NULL DEFAULT 0,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS sessions (
                token_hash VARCHAR(64) PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                expires_at DATETIME NOT NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS applications (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                company_name VARCHAR(160) NOT NULL,
                job_title VARCHAR(160) NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                location VARCHAR(160) NOT NULL DEFAULT '',
                employment_type VARCHAR(64) NOT NULL DEFAULT 'Full-time',
                salary_range VARCHAR(120) NOT NULL DEFAULT '',
                job_url VARCHAR(512) NOT NULL DEFAULT '',
                application_source VARCHAR(80) NOT NULL DEFAULT 'LinkedIn',
                application_date VARCHAR(20) NOT NULL,
                interview_date VARCHAR(20),
                status VARCHAR(48) NOT NULL DEFAULT 'Applied',
                notes TEXT NOT NULL DEFAULT '',
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE INDEX IF NOT EXISTS idx_applications_user ON applications(user_id);
            CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(status);
            CREATE INDEX IF NOT EXISTS idx_applications_app_date ON applications(application_date);
            CREATE INDEX IF NOT EXISTS idx_applications_iv_date ON applications(interview_date);
            CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
            """
        )
        conn.commit()
    finally:
        conn.close()


if __name__ == "__main__":
    try:
        from backend.database import init_db

        init_db()
        print(f"SQLAlchemy database initialized at {DB_PATH}.")
    except ImportError:
        init_sqlite_schema()
        print(f"SQLite schema initialized at {DB_PATH}.")
