import re
from datetime import date, datetime
from enum import Enum
from typing import List, Optional
from urllib.parse import urlparse
from pydantic import BaseModel, ConfigDict, Field, field_validator


class ApplicationStatus(str, Enum):
    APPLIED = "Applied"
    UNDER_REVIEW = "Under Review"
    INTERVIEW_SCHEDULED = "Interview Scheduled"
    TECHNICAL_ROUND = "Technical Round"
    HR_ROUND = "HR Round"
    OFFERED = "Offered"
    REJECTED = "Rejected"


class EmploymentType(str, Enum):
    FULL_TIME = "Full-time"
    PART_TIME = "Part-time"
    CONTRACT = "Contract"
    INTERNSHIP = "Internship"
    FREELANCE = "Freelance"


EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
DATA_IMAGE_RE = re.compile(r"^data:image/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$")
LOCAL_AVATAR_RE = re.compile(r"^/api/uploads/avatars/[a-f0-9-]+\.(png|jpg|webp)$")


def _validate_iso_date(value: Optional[str], required: bool = False) -> Optional[str]:
    if value is None or value.strip() == "":
        if required:
            raise ValueError("Date is required (YYYY-MM-DD).")
        return None
    cleaned = value.strip()
    try:
        date.fromisoformat(cleaned)
    except ValueError as exc:
        raise ValueError("Date must be in YYYY-MM-DD format.") from exc
    return cleaned


def _validate_safe_url(value: Optional[str]) -> str:
    if value is None:
        return ""
    cleaned = value.strip()
    if not cleaned:
        return ""
    parsed = urlparse(cleaned)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ValueError("URL must start with http:// or https:// and include a valid domain.")
    return cleaned


def _validate_avatar_url(value: Optional[str]) -> str:
    if value is None:
        return ""
    cleaned = value.strip()
    if not cleaned:
        return ""
    if LOCAL_AVATAR_RE.match(cleaned):
        return cleaned
    if cleaned.startswith("data:image/"):
        if len(cleaned) > 2_200_000:
            raise ValueError("Profile image must be 1.5 MB or smaller.")
        if not DATA_IMAGE_RE.match(cleaned):
            raise ValueError("Profile image must be a valid PNG, JPEG, or WebP file.")
        return cleaned
    return _validate_safe_url(cleaned)


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=160)
    email: str = Field(..., min_length=3, max_length=160)
    password: str = Field(..., min_length=8, max_length=128)
    seed_sample_data: bool = Field(default=True)

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Full name must be at least 2 characters.")
        return cleaned

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not EMAIL_RE.match(cleaned):
            raise ValueError("Please enter a valid email address.")
        return cleaned


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=160)
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not EMAIL_RE.match(cleaned):
            raise ValueError("Please enter a valid email address.")
        return cleaned


class UserProfileResponse(BaseModel):
    id: int
    email: str
    full_name: str
    avatar_url: str
    phone: str
    location: str
    headline: str
    linkedin_url: str
    portfolio_url: str
    auth_provider: str
    has_password: bool
    google_connected: bool
    google_email: Optional[str]
    google_connected_at: Optional[datetime]
    created_at: datetime


class FirebaseGoogleAuthRequest(BaseModel):
    id_token: str = Field(..., min_length=20)
    seed_sample_data: bool = Field(default=False)


class AvatarUploadRequest(BaseModel):
    image_data: str = Field(..., min_length=20)


class ProfileUpdateRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=160)
    email: Optional[str] = Field(default=None, min_length=3, max_length=160)
    avatar_url: str = Field(default="")
    phone: str = Field(default="", max_length=48)
    location: str = Field(default="", max_length=160)
    headline: str = Field(default="", max_length=200)
    linkedin_url: str = Field(default="", max_length=512)
    portfolio_url: str = Field(default="", max_length=512)

    @field_validator("full_name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Full name must be at least 2 characters.")
        return cleaned

    @field_validator("email")
    @classmethod
    def validate_optional_email(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip().lower()
        if not EMAIL_RE.match(cleaned):
            raise ValueError("Please enter a valid email address.")
        return cleaned

    @field_validator("phone", "location", "headline")
    @classmethod
    def strip_text(cls, value: Optional[str]) -> str:
        return (value or "").strip()

    @field_validator("avatar_url")
    @classmethod
    def validate_avatar(cls, value: Optional[str]) -> str:
        return _validate_avatar_url(value)

    @field_validator("linkedin_url", "portfolio_url")
    @classmethod
    def validate_links(cls, value: Optional[str]) -> str:
        return _validate_safe_url(value)


class ChangePasswordRequest(BaseModel):
    current_password: Optional[str] = Field(default=None, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)


class DeleteAccountRequest(BaseModel):
    confirmation: str = Field(..., min_length=1)


class ApplicationBase(BaseModel):
    company_name: str = Field(..., min_length=1, max_length=160)
    job_title: str = Field(..., min_length=1, max_length=160)
    description: str = Field(default="", max_length=5000)
    location: str = Field(..., min_length=1, max_length=160)
    employment_type: EmploymentType = Field(default=EmploymentType.FULL_TIME)
    salary_range: str = Field(default="", max_length=120)
    job_url: str = Field(default="", max_length=512)
    application_source: str = Field(default="LinkedIn", max_length=80)
    application_date: str
    interview_date: Optional[str] = None
    status: ApplicationStatus = Field(default=ApplicationStatus.APPLIED)
    notes: str = Field(default="", max_length=5000)

    @field_validator("company_name", "job_title", "location", "application_source")
    @classmethod
    def strip_required_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned

    @field_validator("description", "salary_range", "notes")
    @classmethod
    def strip_optional_text(cls, value: Optional[str]) -> str:
        return (value or "").strip()

    @field_validator("job_url")
    @classmethod
    def validate_job_url(cls, value: Optional[str]) -> str:
        return _validate_safe_url(value)

    @field_validator("application_date")
    @classmethod
    def validate_application_date(cls, value: str) -> str:
        result = _validate_iso_date(value, required=True)
        assert result is not None
        return result

    @field_validator("interview_date")
    @classmethod
    def validate_interview_date(cls, value: Optional[str]) -> Optional[str]:
        return _validate_iso_date(value, required=False)


class ApplicationCreate(ApplicationBase):
    pass


class ApplicationUpdate(BaseModel):
    company_name: Optional[str] = Field(default=None, min_length=1, max_length=160)
    job_title: Optional[str] = Field(default=None, min_length=1, max_length=160)
    description: Optional[str] = Field(default=None, max_length=5000)
    location: Optional[str] = Field(default=None, min_length=1, max_length=160)
    employment_type: Optional[EmploymentType] = None
    salary_range: Optional[str] = Field(default=None, max_length=120)
    job_url: Optional[str] = Field(default=None, max_length=512)
    application_source: Optional[str] = Field(default=None, max_length=80)
    application_date: Optional[str] = None
    interview_date: Optional[str] = None
    status: Optional[ApplicationStatus] = None
    notes: Optional[str] = Field(default=None, max_length=5000)

    @field_validator("company_name", "job_title", "location", "application_source")
    @classmethod
    def strip_optional_non_empty(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned

    @field_validator("job_url")
    @classmethod
    def validate_job_url(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        return _validate_safe_url(value)

    @field_validator("application_date")
    @classmethod
    def validate_application_date(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        return _validate_iso_date(value, required=True)

    @field_validator("interview_date")
    @classmethod
    def validate_interview_date(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        return _validate_iso_date(value, required=False)


class ApplicationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    company_name: str
    job_title: str
    description: str
    location: str
    employment_type: str
    salary_range: str
    job_url: str
    application_source: str
    application_date: str
    interview_date: Optional[str]
    status: str
    notes: str
    created_at: datetime
    updated_at: datetime


class StatusCount(BaseModel):
    status: str
    count: int
    percentage: float


class MonthlyActivityPoint(BaseModel):
    month: str
    label: str
    applications: int
    interviews: int
    offers: int


class InterviewItem(BaseModel):
    id: int
    company_name: str
    job_title: str
    location: str
    salary_range: str
    job_url: str
    interview_date: str
    interview_type: str
    interview_notes: str
    interview_status: str
    application_status: str
    days_until: int


class DashboardStatsResponse(BaseModel):
    total_applications: int
    applied: int
    under_review: int
    interviews: int
    offers: int
    rejections: int
    active_pipeline: int
    response_rate: float
    interview_rate: float
    offer_rate: float
    status_distribution: List[StatusCount]
    monthly_activity: List[MonthlyActivityPoint]
    recent_applications: List[ApplicationResponse]
    upcoming_interviews: List[InterviewItem]


class BreakdownMetric(BaseModel):
    name: str
    total: int
    interviews: int
    offers: int
    conversion_rate: float


class AnalyticsResponse(BaseModel):
    total_applications: int
    interview_conversion_rate: float
    offer_conversion_rate: float
    active_opportunities: int
    avg_days_to_interview: Optional[float]
    monthly_trends: List[MonthlyActivityPoint]
    status_distribution: List[StatusCount]
    source_breakdown: List[BreakdownMetric]
    employment_type_breakdown: List[BreakdownMetric]


class InterviewsResponse(BaseModel):
    total: int
    upcoming_count: int
    completed_count: int
    interviews: List[InterviewItem]


class UserSettingsUpdate(BaseModel):
    full_name: str = Field(..., min_length=1, max_length=160)
    email: str = Field(..., min_length=3, max_length=160)
    target_role: str = Field(..., min_length=1, max_length=160)
    location: str = Field(..., min_length=1, max_length=160)
    weekly_goal: int = Field(..., ge=1, le=100)
    portfolio_url: str = Field(default="", max_length=512)
    default_employment_type: EmploymentType = Field(default=EmploymentType.FULL_TIME)
    default_source: str = Field(default="LinkedIn", max_length=80)
    currency_symbol: str = Field(default="$", min_length=1, max_length=8)
    reminder_days_before: int = Field(default=2, ge=0, le=30)
    compact_table: bool = Field(default=False)

    @field_validator("portfolio_url")
    @classmethod
    def validate_portfolio_url(cls, value: Optional[str]) -> str:
        return _validate_safe_url(value)


class UserSettingsResponse(BaseModel):
    full_name: str
    email: str
    target_role: str
    location: str
    weekly_goal: int
    portfolio_url: str
    default_employment_type: str
    default_source: str
    currency_symbol: str
    reminder_days_before: int
    compact_table: bool
