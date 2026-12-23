from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Answer, Doubt, Subject, User
from app.security import get_optional_user
from app.session_service import PENDING_STATUSES

router = APIRouter(prefix="/api/subjects", tags=["Subjects"])


def serialize_subject(subj: Subject, db: Session) -> dict:
    total = db.query(func.count(Doubt.id)).filter(Doubt.subject_id == subj.id).scalar() or 0
    pending = (
        db.query(func.count(Doubt.id))
        .filter(Doubt.subject_id == subj.id, Doubt.status.in_(PENDING_STATUSES))
        .scalar() or 0
    )
    answered = (
        db.query(func.count(Doubt.id))
        .filter(Doubt.subject_id == subj.id, Doubt.status.in_(["ai_answered", "teacher_answered", "resolved"]))
        .scalar() or 0
    )
    return {
        "id": subj.id,
        "name": subj.name,
        "slug": subj.slug,
        "description": subj.description,
        "color_hex": subj.color_hex,
        "icon_name": subj.icon_name,
        "topics": subj.default_topics_json or [],
        "pending_alert_threshold": subj.pending_alert_threshold,
        "total_doubts": total,
        "pending_doubts": pending,
        "answered_doubts": answered,
    }


@router.get("")
def list_subjects(db: Session = Depends(get_db)):
    subjects = db.query(Subject).order_by(Subject.id.asc()).all()
    return [serialize_subject(s, db) for s in subjects]


@router.get("/{subject_ref}")
def get_subject_detail(
    subject_ref: str,
    topic: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    if subject_ref.isdigit():
        subj = db.query(Subject).filter(Subject.id == int(subject_ref)).first()
    else:
        subj = db.query(Subject).filter(Subject.slug == subject_ref.lower()).first()
    if not subj:
        raise HTTPException(status_code=404, detail="Subject not found.")

    # Gather topic counts
    topic_rows = (
        db.query(Doubt.topic, func.count(Doubt.id))
        .filter(Doubt.subject_id == subj.id, Doubt.topic.isnot(None))
        .group_by(Doubt.topic)
        .order_by(func.count(Doubt.id).desc())
        .all()
    )
    topic_counts = {t: c for t, c in topic_rows if t}
    all_topics = list(subj.default_topics_json or [])
    for t in topic_counts.keys():
        if t not in all_topics:
            all_topics.append(t)

    # Related doubts (answered + FAQs + recent)
    q = db.query(Doubt).filter(Doubt.subject_id == subj.id)
    if topic:
        q = q.filter(Doubt.topic == topic)
    if search:
        like = f"%{search.strip()}%"
        q = q.filter((Doubt.title.ilike(like)) | (Doubt.question_text.ilike(like)) | (Doubt.topic.ilike(like)))
    doubts = q.order_by(Doubt.is_faq.desc(), Doubt.created_at.desc()).limit(40).all()

    doubt_items = []
    for d in doubts:
        primary_ans = next((a for a in d.answers if a.is_primary), d.answers[0] if d.answers else None)
        doubt_items.append({
            "id": d.id,
            "title": d.title,
            "question_text": d.question_text[:300],
            "topic": d.topic,
            "input_type": d.input_type,
            "status": d.status,
            "is_faq": d.is_faq,
            "view_count": d.view_count,
            "student_name": d.student.full_name if d.student else "Student",
            "answered_by": primary_ans.author_type if primary_ans else None,
            "answer_preview": primary_ans.content[:260] if primary_ans else None,
            "created_at": d.created_at.isoformat(),
        })

    return {
        "subject": serialize_subject(subj, db),
        "topics": [{"name": t, "count": topic_counts.get(t, 0)} for t in all_topics],
        "doubts": doubt_items,
    }
