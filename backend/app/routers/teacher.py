from datetime import timedelta
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.database import get_db, now_ist
from app.models import (
    Answer,
    Conversation,
    ConversationMessage,
    Doubt,
    DoubtSession,
    SessionAttendance,
    SessionRegistration,
    StudentFeedback,
    Subject,
    UploadedFile,
    User,
)
from app.notifications import create_notification
from app.routers.doubts import serialize_doubt_detail, serialize_doubt_summary
from app.schemas import DoubtStatusUpdateRequest, ThresholdUpdateRequest
from app.security import require_teacher
from app.session_service import (
    PENDING_STATUSES,
    cluster_similar_doubts,
    compute_effective_session_status,
    get_doubt_volume_summary,
    sync_session_statuses_and_reminders,
)
from app.storage import save_validated_material

router = APIRouter(prefix="/api/teacher", tags=["Teacher"])


@router.get("/dashboard")
def get_teacher_dashboard(
    current_user: User = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    sync_session_statuses_and_reminders(db)
    volume = get_doubt_volume_summary(db)

    answered_count = (
        db.query(func.count(Doubt.id))
        .filter(Doubt.status.in_(["ai_answered", "teacher_answered", "resolved"]))
        .scalar() or 0
    )
    teacher_answered_count = (
        db.query(func.count(Doubt.id))
        .filter(Doubt.status == "teacher_answered")
        .scalar() or 0
    )
    resolved_count = db.query(func.count(Doubt.id)).filter(Doubt.status == "resolved").scalar() or 0
    escalated_count = (
        db.query(func.count(Doubt.id))
        .filter(Doubt.escalated_to_teacher == True, Doubt.status != "resolved")
        .scalar() or 0
    )
    total_students = db.query(func.count(User.id)).filter(User.role == "student").scalar() or 0
    active_students = db.query(func.count(func.distinct(Doubt.student_id))).scalar() or 0
    total_registrations = (
        db.query(func.count(SessionRegistration.id))
        .filter(SessionRegistration.status == "registered")
        .scalar() or 0
    )
    avg_rating = db.query(func.avg(StudentFeedback.rating)).scalar()

    upcoming_rows = (
        db.query(DoubtSession)
        .filter(DoubtSession.status.notin_(["cancelled", "completed"]))
        .order_by(DoubtSession.session_date.asc(), DoubtSession.start_time.asc())
        .limit(6)
        .all()
    )
    upcoming_sessions = []
    for s in upcoming_rows:
        reg_count = (
            db.query(func.count(SessionRegistration.id))
            .filter(SessionRegistration.session_id == s.id, SessionRegistration.status == "registered")
            .scalar() or 0
        )
        upcoming_sessions.append({
            "id": s.id,
            "title": s.title,
            "subject_id": s.subject_id,
            "subject_name": s.subject.name if s.subject else "",
            "session_date": s.session_date.isoformat(),
            "start_time": s.start_time.strftime("%H:%M"),
            "end_time": s.end_time.strftime("%H:%M"),
            "meeting_mode": s.meeting_mode,
            "status": compute_effective_session_status(s),
            "registered_count": reg_count,
            "topics": [t.topic_name for t in s.topics],
        })

    recent_rows = db.query(Doubt).order_by(Doubt.created_at.desc()).limit(10).all()
    recent_doubts = [serialize_doubt_summary(d, db) for d in recent_rows]

    return {
        "stats": {
            "total_doubts": volume["total_doubts"],
            "pending_doubts": volume["total_pending"],
            "unanswered_doubts": volume["total_unanswered"],
            "answered_doubts": answered_count,
            "teacher_answered_doubts": teacher_answered_count,
            "resolved_doubts": resolved_count,
            "escalated_doubts": escalated_count,
            "total_students": total_students,
            "active_students": active_students,
            "total_session_registrations": total_registrations,
            "average_rating": round(float(avg_rating), 2) if avg_rating else None,
        },
        "alerts": volume["alerts"],
        "subject_stats": volume["subject_stats"],
        "upcoming_sessions": upcoming_sessions,
        "recent_doubts": recent_doubts,
    }


@router.get("/analytics")
def get_teacher_analytics(
    subject_id: Optional[int] = Query(None),
    current_user: User = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    volume = get_doubt_volume_summary(db)

    # Status distribution
    status_rows = db.query(Doubt.status, func.count(Doubt.id)).group_by(Doubt.status).all()
    status_distribution = [{"status": st, "count": c} for st, c in status_rows]

    # Input type distribution
    input_rows = db.query(Doubt.input_type, func.count(Doubt.id)).group_by(Doubt.input_type).all()
    input_distribution = [{"input_type": it, "count": c} for it, c in input_rows]

    # Daily trend (last 14 days)
    today = now_ist().date()
    daily_trend = []
    for offset in range(13, -1, -1):
        day = today - timedelta(days=offset)
        day_start = now_ist().replace(year=day.year, month=day.month, day=day.day, hour=0, minute=0, second=0, microsecond=0)
        day_end = day_start + timedelta(days=1)
        count = (
            db.query(func.count(Doubt.id))
            .filter(Doubt.created_at >= day_start, Doubt.created_at < day_end)
            .scalar() or 0
        )
        daily_trend.append({"date": day.strftime("%d %b"), "doubts": count})

    # Similar doubt clusters for pending / requested subject
    dq = db.query(Doubt).filter(Doubt.status.in_(PENDING_STATUSES))
    if subject_id:
        dq = dq.filter(Doubt.subject_id == subject_id)
    pending_doubts = dq.order_by(Doubt.created_at.desc()).limit(150).all()
    clusters = cluster_similar_doubts(pending_doubts)

    # Topic frequency overall
    topic_q = db.query(Doubt.topic, func.count(Doubt.id)).filter(Doubt.topic.isnot(None))
    if subject_id:
        topic_q = topic_q.filter(Doubt.subject_id == subject_id)
    top_topics_rows = topic_q.group_by(Doubt.topic).order_by(func.count(Doubt.id).desc()).limit(12).all()
    top_topics = [{"topic": t, "count": c} for t, c in top_topics_rows]

    # Attendance summary
    present_cnt = db.query(func.count(SessionAttendance.id)).filter(SessionAttendance.attendance_status == "present").scalar() or 0
    absent_cnt = db.query(func.count(SessionAttendance.id)).filter(SessionAttendance.attendance_status == "absent").scalar() or 0

    return {
        "alerts": volume["alerts"],
        "subject_stats": volume["subject_stats"],
        "status_distribution": status_distribution,
        "input_distribution": input_distribution,
        "daily_trend": daily_trend,
        "top_topics": top_topics,
        "similar_clusters": clusters[:12],
        "attendance_summary": {"present": present_cnt, "absent": absent_cnt},
    }


@router.put("/subjects/{subject_id}/threshold")
def update_subject_threshold(
    subject_id: int,
    payload: ThresholdUpdateRequest,
    current_user: User = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    subj = db.query(Subject).filter(Subject.id == subject_id).first()
    if not subj:
        raise HTTPException(status_code=404, detail="Subject not found.")
    subj.pending_alert_threshold = payload.pending_alert_threshold
    db.commit()
    return {
        "ok": True,
        "subject_id": subj.id,
        "subject_name": subj.name,
        "pending_alert_threshold": subj.pending_alert_threshold,
    }


@router.get("/doubts")
def list_student_doubts(
    subject_id: Optional[int] = Query(None),
    topic: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    input_type: Optional[str] = Query(None),
    escalated_only: bool = Query(False),
    search: Optional[str] = Query(None),
    current_user: User = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    q = db.query(Doubt)
    if subject_id:
        q = q.filter(Doubt.subject_id == subject_id)
    if topic:
        q = q.filter(Doubt.topic.ilike(f"%{topic.strip()}%"))
    if status_filter and status_filter != "all":
        if status_filter == "pending_group":
            q = q.filter(Doubt.status.in_(PENDING_STATUSES))
        else:
            q = q.filter(Doubt.status == status_filter)
    if input_type and input_type != "all":
        q = q.filter(Doubt.input_type == input_type)
    if escalated_only:
        q = q.filter(Doubt.escalated_to_teacher == True)
    if search:
        like = f"%{search.strip()}%"
        q = q.filter(
            or_(
                Doubt.title.ilike(like),
                Doubt.question_text.ilike(like),
                Doubt.topic.ilike(like),
                Doubt.extracted_ocr_text.ilike(like),
            )
        )
    rows = q.order_by(Doubt.escalated_to_teacher.desc(), Doubt.created_at.desc()).limit(150).all()
    return [serialize_doubt_summary(d, db) for d in rows]


@router.post("/doubts/{doubt_id}/answer")
async def answer_student_doubt(
    doubt_id: int,
    content: str = Form(...),
    step_by_step: str = Form(""),
    example_text: str = Form(""),
    telugu_explanation: str = Form(""),
    mark_resolved: bool = Form(False),
    attachments: List[UploadFile] = File(default=[]),
    current_user: User = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    doubt = db.query(Doubt).filter(Doubt.id == doubt_id).first()
    if not doubt:
        raise HTTPException(status_code=404, detail="Doubt not found.")
    if not content.strip():
        raise HTTPException(status_code=400, detail="Answer content cannot be empty.")

    # Demote previous primary flags so teacher's verified answer is highlighted
    db.query(Answer).filter(Answer.doubt_id == doubt.id).update({"is_primary": False})

    ans = Answer(
        doubt_id=doubt.id,
        author_type="teacher",
        teacher_id=current_user.id,
        content=content.strip(),
        step_by_step=step_by_step.strip() or None,
        example_text=example_text.strip() or None,
        telugu_explanation=telugu_explanation.strip() or None,
        is_primary=True,
    )
    db.add(ans)
    db.flush()

    for up in attachments:
        if up and up.filename:
            orig, stored, mime, size = await save_validated_material(up)
            db.add(
                UploadedFile(
                    uploaded_by=current_user.id,
                    doubt_id=doubt.id,
                    answer_id=ans.id,
                    purpose="teacher_attachment",
                    original_filename=orig,
                    stored_filename=stored,
                    mime_type=mime,
                    file_size_bytes=size,
                )
            )

    conv = doubt.conversation
    if not conv:
        conv = Conversation(doubt_id=doubt.id, student_id=doubt.student_id, title=doubt.title)
        db.add(conv)
        db.flush()

    msg_body = f"**Teacher Verified Answer ({current_user.full_name}):**\n\n{content.strip()}"
    if step_by_step.strip():
        msg_body += f"\n\n### Step-by-Step Solution\n{step_by_step.strip()}"
    if example_text.strip():
        msg_body += f"\n\n### Example\n{example_text.strip()}"
    if telugu_explanation.strip():
        msg_body += f"\n\n### తెలుగు వివరణ\n{telugu_explanation.strip()}"

    db.add(
        ConversationMessage(
            conversation_id=conv.id,
            sender_role="teacher",
            sender_user_id=current_user.id,
            action_type="teacher_answer",
            content=msg_body,
            language="en",
        )
    )
    conv.last_message_at = now_ist()

    if mark_resolved:
        doubt.status = "resolved"
        doubt.resolved_at = now_ist()
    else:
        doubt.status = "teacher_answered"

    create_notification(
        db,
        user_id=doubt.student_id,
        notification_type="teacher_answer",
        title=f"Your doubt was answered by {current_user.full_name}",
        message=f"A verified teacher solution has been posted for \"{doubt.title}\".",
        related_entity_type="doubt",
        related_entity_id=doubt.id,
        send_email=True,
    )

    db.commit()
    db.refresh(doubt)
    return serialize_doubt_detail(doubt, db, current_user)


@router.patch("/doubts/{doubt_id}/status")
def update_doubt_status(
    doubt_id: int,
    payload: DoubtStatusUpdateRequest,
    current_user: User = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    doubt = db.query(Doubt).filter(Doubt.id == doubt_id).first()
    if not doubt:
        raise HTTPException(status_code=404, detail="Doubt not found.")
    doubt.status = payload.status
    if payload.status == "resolved":
        doubt.resolved_at = now_ist()
    elif doubt.resolved_at and payload.status != "resolved":
        doubt.resolved_at = None
    db.commit()
    return {"ok": True, "id": doubt.id, "status": doubt.status}


@router.patch("/doubts/{doubt_id}/faq")
def toggle_faq(
    doubt_id: int,
    current_user: User = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    doubt = db.query(Doubt).filter(Doubt.id == doubt_id).first()
    if not doubt:
        raise HTTPException(status_code=404, detail="Doubt not found.")
    doubt.is_faq = not doubt.is_faq
    db.commit()
    return {"ok": True, "id": doubt.id, "is_faq": doubt.is_faq}


@router.get("/students")
def list_students(
    current_user: User = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    students = db.query(User).filter(User.role == "student", User.is_active == True).order_by(User.full_name.asc()).all()
    return [
        {
            "id": s.id,
            "full_name": s.full_name,
            "email": s.email,
            "grade_level": s.student_profile.grade_level if s.student_profile else None,
            "roll_number": s.student_profile.roll_number if s.student_profile else None,
        }
        for s in students
    ]
