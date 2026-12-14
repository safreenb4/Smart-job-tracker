from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import asc, desc, or_
from sqlalchemy.orm import Session
from ..auth_utils import get_current_user
from ..database import get_db
from ..models import Application, User
from ..schemas import ApplicationCreate, ApplicationResponse, ApplicationStatus, ApplicationUpdate
from ..seed import seed_sample_applications

router = APIRouter(prefix="/api/applications", tags=["Applications"])

ALLOWED_SORT_COLUMNS = {
    "application_date": Application.application_date,
    "interview_date": Application.interview_date,
    "company_name": Application.company_name,
    "created_at": Application.created_at,
    "updated_at": Application.updated_at,
}


@router.post("", response_model=ApplicationResponse, status_code=status.HTTP_201_CREATED)
def create_application(
    payload: ApplicationCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = Application(
        user_id=current_user.id,
        company_name=payload.company_name,
        job_title=payload.job_title,
        description=payload.description,
        location=payload.location,
        employment_type=payload.employment_type.value,
        salary_range=payload.salary_range,
        job_url=payload.job_url,
        application_source=payload.application_source,
        application_date=payload.application_date,
        interview_date=payload.interview_date,
        status=payload.status.value,
        notes=payload.notes,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


@router.get("", response_model=List[ApplicationResponse])
def list_applications(
    search: Optional[str] = Query(default=None, max_length=120),
    status_filter: Optional[ApplicationStatus] = Query(default=None, alias="status"),
    sort_by: str = Query(default="application_date"),
    sort_order: str = Query(default="desc"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Application).filter(Application.user_id == current_user.id)

    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Application.company_name.ilike(term),
                Application.job_title.ilike(term),
                Application.location.ilike(term),
                Application.application_source.ilike(term),
                Application.notes.ilike(term),
            )
        )

    if status_filter is not None:
        query = query.filter(Application.status == status_filter.value)

    sort_column = ALLOWED_SORT_COLUMNS.get(sort_by, Application.application_date)
    order_fn = asc if sort_order.lower() == "asc" else desc
    query = query.order_by(order_fn(sort_column), desc(Application.id))

    return query.all()


@router.post("/seed-demo", status_code=status.HTTP_201_CREATED)
def restore_demo_data(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inserted = seed_sample_applications(db, user_id=current_user.id, force=True)
    return {"message": f"Loaded {inserted} sample job applications.", "count": inserted}


@router.get("/{application_id}", response_model=ApplicationResponse)
def get_application(
    application_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = (
        db.query(Application)
        .filter(Application.id == application_id, Application.user_id == current_user.id)
        .first()
    )
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Application with id {application_id} was not found.",
        )
    return record


@router.put("/{application_id}", response_model=ApplicationResponse)
def update_application(
    application_id: int,
    payload: ApplicationUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = (
        db.query(Application)
        .filter(Application.id == application_id, Application.user_id == current_user.id)
        .first()
    )
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Application with id {application_id} was not found.",
        )

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if isinstance(value, (ApplicationStatus,)) or hasattr(value, "value"):
            value = value.value
        setattr(record, field, value)

    db.commit()
    db.refresh(record)
    return record


@router.delete("/{application_id}", status_code=status.HTTP_200_OK)
def delete_application(
    application_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = (
        db.query(Application)
        .filter(Application.id == application_id, Application.user_id == current_user.id)
        .first()
    )
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Application with id {application_id} was not found.",
        )
    db.delete(record)
    db.commit()
    return {"message": "Application deleted successfully.", "id": application_id}
