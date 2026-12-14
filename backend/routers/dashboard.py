from collections import defaultdict
from datetime import date
from typing import Dict, List, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy import desc
from sqlalchemy.orm import Session
from ..auth_utils import get_current_user
from ..database import get_db
from ..models import Application, User
from ..schemas import (
    AnalyticsResponse,
    ApplicationStatus,
    BreakdownMetric,
    DashboardStatsResponse,
    InterviewItem,
    InterviewsResponse,
    MonthlyActivityPoint,
    StatusCount,
)

router = APIRouter(prefix="/api", tags=["Dashboard & Analytics"])

INTERVIEW_STAGES = {
    ApplicationStatus.INTERVIEW_SCHEDULED.value,
    ApplicationStatus.TECHNICAL_ROUND.value,
    ApplicationStatus.HR_ROUND.value,
}

PROGRESSED_TO_INTERVIEW = INTERVIEW_STAGES | {ApplicationStatus.OFFERED.value}

ORDERED_STATUSES = [status_item.value for status_item in ApplicationStatus]


def _month_label(ym: str) -> str:
    try:
        year_str, month_str = ym.split("-")
        dt = date(int(year_str), int(month_str), 1)
        return dt.strftime("%b %Y")
    except Exception:
        return ym


def _derive_interview_type(status_value: str) -> str:
    if status_value == ApplicationStatus.TECHNICAL_ROUND.value:
        return "Technical Round"
    if status_value == ApplicationStatus.HR_ROUND.value:
        return "HR Round"
    if status_value == ApplicationStatus.OFFERED.value:
        return "Final Offer Review"
    if status_value == ApplicationStatus.REJECTED.value:
        return "Completed Interview"
    return "Initial / Recruiter Screen"


def _build_interview_items(records: List[Application]) -> List[InterviewItem]:
    today = date.today()
    items: List[InterviewItem] = []

    for app in records:
        if not app.interview_date:
            continue
        try:
            iv_date = date.fromisoformat(app.interview_date)
        except ValueError:
            continue

        days_until = (iv_date - today).days
        is_completed = days_until < 0 or app.status in (
            ApplicationStatus.OFFERED.value,
            ApplicationStatus.REJECTED.value,
        )
        items.append(
            InterviewItem(
                id=app.id,
                company_name=app.company_name,
                job_title=app.job_title,
                location=app.location,
                salary_range=app.salary_range,
                job_url=app.job_url,
                interview_date=app.interview_date,
                interview_type=_derive_interview_type(app.status),
                interview_notes=app.notes,
                interview_status="Completed" if is_completed else "Upcoming",
                application_status=app.status,
                days_until=days_until,
            )
        )

    return items


def _build_monthly_series(records: List[Application]) -> List[MonthlyActivityPoint]:
    buckets: Dict[str, Dict[str, int]] = defaultdict(
        lambda: {"applications": 0, "interviews": 0, "offers": 0}
    )

    for app in records:
        ym = (app.application_date or "")[:7]
        if len(ym) != 7:
            continue
        buckets[ym]["applications"] += 1
        if app.status in PROGRESSED_TO_INTERVIEW or app.interview_date:
            buckets[ym]["interviews"] += 1
        if app.status == ApplicationStatus.OFFERED.value:
            buckets[ym]["offers"] += 1

    sorted_months = sorted(buckets.keys())[-8:]
    return [
        MonthlyActivityPoint(
            month=ym,
            label=_month_label(ym),
            applications=buckets[ym]["applications"],
            interviews=buckets[ym]["interviews"],
            offers=buckets[ym]["offers"],
        )
        for ym in sorted_months
    ]


def _build_status_distribution(records: List[Application]) -> List[StatusCount]:
    total = len(records)
    counts: Dict[str, int] = {s: 0 for s in ORDERED_STATUSES}
    for app in records:
        counts[app.status] = counts.get(app.status, 0) + 1

    return [
        StatusCount(
            status=s,
            count=counts[s],
            percentage=round((counts[s] / total) * 100, 1) if total > 0 else 0.0,
        )
        for s in ORDERED_STATUSES
    ]


@router.get("/dashboard/stats", response_model=DashboardStatsResponse)
def get_dashboard_stats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    records = (
        db.query(Application)
        .filter(Application.user_id == current_user.id)
        .order_by(desc(Application.application_date), desc(Application.id))
        .all()
    )
    total = len(records)

    applied = sum(1 for r in records if r.status == ApplicationStatus.APPLIED.value)
    under_review = sum(1 for r in records if r.status == ApplicationStatus.UNDER_REVIEW.value)
    interviews = sum(1 for r in records if r.status in INTERVIEW_STAGES)
    offers = sum(1 for r in records if r.status == ApplicationStatus.OFFERED.value)
    rejections = sum(1 for r in records if r.status == ApplicationStatus.REJECTED.value)
    active_pipeline = total - rejections

    responded = sum(1 for r in records if r.status != ApplicationStatus.APPLIED.value)
    reached_interview = sum(
        1 for r in records if (r.status in PROGRESSED_TO_INTERVIEW or bool(r.interview_date))
    )

    response_rate = round((responded / total) * 100, 1) if total > 0 else 0.0
    interview_rate = round((reached_interview / total) * 100, 1) if total > 0 else 0.0
    offer_rate = round((offers / total) * 100, 1) if total > 0 else 0.0

    all_interviews = _build_interview_items(records)
    upcoming = sorted(
        [iv for iv in all_interviews if iv.interview_status == "Upcoming"],
        key=lambda item: item.interview_date,
    )[:6]

    return DashboardStatsResponse(
        total_applications=total,
        applied=applied,
        under_review=under_review,
        interviews=interviews,
        offers=offers,
        rejections=rejections,
        active_pipeline=active_pipeline,
        response_rate=response_rate,
        interview_rate=interview_rate,
        offer_rate=offer_rate,
        status_distribution=_build_status_distribution(records),
        monthly_activity=_build_monthly_series(records),
        recent_applications=records[:6],
        upcoming_interviews=upcoming,
    )


@router.get("/interviews", response_model=InterviewsResponse)
def get_interviews(
    filter_status: Optional[str] = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    records = (
        db.query(Application)
        .filter(
            Application.user_id == current_user.id,
            Application.interview_date.isnot(None),
        )
        .all()
    )
    items = _build_interview_items(records)

    upcoming_count = sum(1 for item in items if item.interview_status == "Upcoming")
    completed_count = sum(1 for item in items if item.interview_status == "Completed")

    if filter_status and filter_status.lower() in ("upcoming", "completed"):
        target = filter_status.capitalize()
        filtered = [item for item in items if item.interview_status == target]
    else:
        filtered = items

    filtered.sort(
        key=lambda item: (0 if item.interview_status == "Upcoming" else 1, item.interview_date)
    )

    return InterviewsResponse(
        total=len(items),
        upcoming_count=upcoming_count,
        completed_count=completed_count,
        interviews=filtered,
    )


@router.get("/analytics", response_model=AnalyticsResponse)
def get_analytics(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    records = db.query(Application).filter(Application.user_id == current_user.id).all()
    total = len(records)

    reached_interview = sum(
        1 for r in records if (r.status in PROGRESSED_TO_INTERVIEW or bool(r.interview_date))
    )
    offers = sum(1 for r in records if r.status == ApplicationStatus.OFFERED.value)
    active_opportunities = sum(
        1 for r in records if r.status != ApplicationStatus.REJECTED.value
    )

    day_diffs: List[int] = []
    for r in records:
        if r.application_date and r.interview_date:
            try:
                app_dt = date.fromisoformat(r.application_date)
                iv_dt = date.fromisoformat(r.interview_date)
                diff = (iv_dt - app_dt).days
                if diff >= 0:
                    day_diffs.append(diff)
            except ValueError:
                continue

    avg_days = round(sum(day_diffs) / len(day_diffs), 1) if day_diffs else None

    def aggregate_by(attr: str) -> List[BreakdownMetric]:
        groups: Dict[str, Dict[str, int]] = defaultdict(
            lambda: {"total": 0, "interviews": 0, "offers": 0}
        )
        for rec in records:
            key = getattr(rec, attr) or "Other"
            groups[key]["total"] += 1
            if rec.status in PROGRESSED_TO_INTERVIEW or rec.interview_date:
                groups[key]["interviews"] += 1
            if rec.status == ApplicationStatus.OFFERED.value:
                groups[key]["offers"] += 1

        output = [
            BreakdownMetric(
                name=name,
                total=vals["total"],
                interviews=vals["interviews"],
                offers=vals["offers"],
                conversion_rate=round((vals["interviews"] / vals["total"]) * 100, 1)
                if vals["total"] > 0
                else 0.0,
            )
            for name, vals in groups.items()
        ]
        output.sort(key=lambda item: item.total, reverse=True)
        return output

    return AnalyticsResponse(
        total_applications=total,
        interview_conversion_rate=round((reached_interview / total) * 100, 1) if total > 0 else 0.0,
        offer_conversion_rate=round((offers / total) * 100, 1) if total > 0 else 0.0,
        active_opportunities=active_opportunities,
        avg_days_to_interview=avg_days,
        monthly_trends=_build_monthly_series(records),
        status_distribution=_build_status_distribution(records),
        source_breakdown=aggregate_by("application_source"),
        employment_type_breakdown=aggregate_by("employment_type"),
    )
