from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from ..auth_utils import get_current_user
from ..database import get_db
from ..models import User
from ..schemas import UserSettingsResponse, UserSettingsUpdate

router = APIRouter(prefix="/api/settings", tags=["Settings"])


def _serialize(user: User) -> UserSettingsResponse:
    return UserSettingsResponse(
        full_name=user.full_name,
        email=user.email,
        target_role=user.headline or "Full-Stack Software Engineer",
        location=user.location or "",
        weekly_goal=user.weekly_goal,
        portfolio_url=user.portfolio_url or "",
        default_employment_type=user.default_employment_type,
        default_source=user.default_source,
        currency_symbol=user.currency_symbol,
        reminder_days_before=user.reminder_days_before,
        compact_table=bool(user.compact_table),
    )


@router.get("", response_model=UserSettingsResponse)
def get_settings(current_user: User = Depends(get_current_user)):
    return _serialize(current_user)


@router.put("", response_model=UserSettingsResponse)
def update_settings(
    payload: UserSettingsUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    current_user.full_name = payload.full_name.strip()
    current_user.headline = payload.target_role.strip()
    current_user.location = payload.location.strip()
    current_user.weekly_goal = payload.weekly_goal
    current_user.portfolio_url = payload.portfolio_url
    current_user.default_employment_type = payload.default_employment_type.value
    current_user.default_source = payload.default_source.strip()
    current_user.currency_symbol = payload.currency_symbol.strip()
    current_user.reminder_days_before = payload.reminder_days_before
    current_user.compact_table = 1 if payload.compact_table else 0
    db.commit()
    db.refresh(current_user)
    return _serialize(current_user)
