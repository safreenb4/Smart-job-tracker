from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship
from .database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    email = Column(String(160), nullable=False, unique=True, index=True)
    password_hash = Column(String(255), nullable=True)
    auth_provider = Column(String(32), nullable=False, default="email")
    google_sub = Column(String(128), nullable=True, unique=True, index=True)
    google_email = Column(String(160), nullable=True)
    google_connected_at = Column(DateTime, nullable=True)

    full_name = Column(String(160), nullable=False)
    avatar_url = Column(Text, nullable=False, default="")
    phone = Column(String(48), nullable=False, default="")
    location = Column(String(160), nullable=False, default="")
    headline = Column(String(200), nullable=False, default="")
    linkedin_url = Column(String(512), nullable=False, default="")
    portfolio_url = Column(String(512), nullable=False, default="")

    weekly_goal = Column(Integer, nullable=False, default=8)
    default_employment_type = Column(String(64), nullable=False, default="Full-time")
    default_source = Column(String(80), nullable=False, default="LinkedIn")
    currency_symbol = Column(String(8), nullable=False, default="$")
    reminder_days_before = Column(Integer, nullable=False, default=2)
    compact_table = Column(Integer, nullable=False, default=0)

    created_at = Column(DateTime, nullable=False, default=utc_now)
    updated_at = Column(DateTime, nullable=False, default=utc_now, onupdate=utc_now)

    applications = relationship(
        "Application", back_populates="user", cascade="all, delete-orphan"
    )
    sessions = relationship(
        "UserSession", back_populates="user", cascade="all, delete-orphan"
    )


class UserSession(Base):
    __tablename__ = "sessions"

    token_hash = Column(String(64), primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    expires_at = Column(DateTime, nullable=False, index=True)
    created_at = Column(DateTime, nullable=False, default=utc_now)

    user = relationship("User", back_populates="sessions")


class Application(Base):
    __tablename__ = "applications"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    company_name = Column(String(160), nullable=False, index=True)
    job_title = Column(String(160), nullable=False, index=True)
    description = Column(Text, nullable=False, default="")
    location = Column(String(160), nullable=False, default="")
    employment_type = Column(String(64), nullable=False, default="Full-time")
    salary_range = Column(String(120), nullable=False, default="")
    job_url = Column(String(512), nullable=False, default="")
    application_source = Column(String(80), nullable=False, default="LinkedIn")
    application_date = Column(String(20), nullable=False, index=True)
    interview_date = Column(String(20), nullable=True, index=True)
    status = Column(String(48), nullable=False, default="Applied", index=True)
    notes = Column(Text, nullable=False, default="")
    created_at = Column(DateTime, nullable=False, default=utc_now)
    updated_at = Column(DateTime, nullable=False, default=utc_now, onupdate=utc_now)

    user = relationship("User", back_populates="applications")
