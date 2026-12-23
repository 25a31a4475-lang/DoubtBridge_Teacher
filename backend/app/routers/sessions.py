from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db, now_ist
from app.models import (
    Answer,
    Conversation,
    ConversationMessage,
    Doubt,
    DoubtSession,
    SessionAttendance,
    SessionDoubt,
    SessionMaterial,
    SessionRegistration,
    SessionTopic,
    Subject,
    User,
)
from app.notifications import create_notification, notify_students
from app.schemas import (
    AttendanceBulkRequest,
    SessionCreateRequest,
    SessionDoubtLinkRequest,
    SessionDoubtSolutionRequest,
    SessionUpdateRequest,
)
from app.security import get_current_user, require_student, require_teacher
from app.session_service import (
    PENDING_STATUSES,
    cluster_similar_doubts,
    compute_effective_session_status,
    sync_session_statuses_and_reminders,
)
from app.storage import save_validated_material

router = APIRouter(prefix="/api/sessions", tags=["Doubt Sessions"])


def _serialize_session(s: DoubtSession, db: Session, viewer: User, include_details: bool = False) -> dict:
    eff_status = compute_effective_session_status(s)
    active_regs = [r for r in s.registrations if r.status == "registered"]
    my_reg = next((r for r in s.registrations if r.student_id == viewer.id), None)
    my_att = next((a for a in s.attendance if a.student_id == viewer.id), None)

    data = {
        "id": s.id,
        "title": s.title,
        "description": s.description,
        "subject_id": s.subject_id,
        "subject_name": s.subject.name if s.subject else "",
        "subject_color": s.subject.color_hex if s.subject else "#2563EB",
        "teacher_id": s.teacher_id,
        "teacher_name": s.teacher.full_name if s.teacher else "Faculty",
        "session_date": s.session_date.isoformat(),
        "start_time": s.start_time.strftime("%H:%M"),
        "end_time": s.end_time.strftime("%H:%M"),
        "meeting_mode": s.meeting_mode,
        "meeting_link": s.meeting_link,
        "classroom_location": s.classroom_location,
        "visibility": s.visibility,
        "status": eff_status,
        "raw_status": s.status,
        "max_students": s.max_students,
        "pending_doubts_snapshot": s.pending_doubts_snapshot,
        "session_notes": s.session_notes,
        "cancellation_reason": s.cancellation_reason,
        "topics": [t.topic_name for t in s.topics],
        "registered_count": len(active_regs),
        "linked_doubts_count": len(s.session_doubts),
        "materials_count": len(s.materials),
        "my_registration_status": my_reg.status if my_reg else None,
        "my_attendance": my_att.attendance_status if my_att else None,
        "created_at": s.created_at.isoformat(),
        "materials": [
            {
                "id": m.id,
                "title": m.title,
                "original_filename": m.original_filename,
                "mime_type": m.mime_type,
                "file_size_bytes": m.file_size_bytes,
                "url": f"/api/uploads/{m.stored_filename}",
                "created_at": m.created_at.isoformat(),
            }
            for m in s.materials
        ],
    }

    if include_details:
        att_map = {a.student_id: a for a in s.attendance}
        if viewer.role == "teacher":
            data["registrations"] = [
                {
                    "id": r.id,
                    "student_id": r.student_id,
                    "student_name": r.student.full_name if r.student else "Student",
                    "student_email": r.student.email if r.student else "",
                    "status": r.status,
                    "registered_at": r.registered_at.isoformat(),
                    "attendance_status": att_map[r.student_id].attendance_status if r.student_id in att_map else None,
                    "remarks": att_map[r.student_id].remarks if r.student_id in att_map else None,
                }
                for r in s.registrations
                if r.status != "cancelled"
            ]

        # Linked doubts & session solutions
        linked = []
        for sd in s.session_doubts:
            d = sd.doubt
            if not d:
                continue
            linked.append({
                "id": sd.id,
                "doubt_id": d.id,
                "title": d.title,
                "question_text": d.question_text,
                "topic": d.topic or "General",
                "status": d.status,
                "student_name": d.student.full_name if d.student else "Student",
                "cluster_label": sd.cluster_label,
                "selected_for_discussion": sd.selected_for_discussion,
                "discussed": sd.discussed,
                "teacher_solution": sd.teacher_solution,
                "updated_at": sd.updated_at.isoformat(),
            })
        data["session_doubts"] = linked

        # Pending doubts in same subject for teacher selection
        if viewer.role == "teacher":
            existing_ids = {sd.doubt_id for sd in s.session_doubts}
            other_pending = (
                db.query(Doubt)
                .filter(
                    Doubt.subject_id == s.subject_id,
                    Doubt.status.in_(PENDING_STATUSES),
                    Doubt.id.notin_(existing_ids) if existing_ids else True,
                )
                .order_by(Doubt.created_at.desc())
                .all()
            )
            data["available_pending_doubts"] = [
                {
                    "id": d.id,
                    "title": d.title,
                    "question_text": d.question_text[:240],
                    "topic": d.topic or "General",
                    "status": d.status,
                    "student_name": d.student.full_name if d.student else "Student",
                    "created_at": d.created_at.isoformat(),
                }
                for d in other_pending
            ]
            data["available_clusters"] = cluster_similar_doubts(other_pending)

    return data


@router.get("/candidates/{subject_id}")
def get_session_candidates(
    subject_id: int,
    current_user: User = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    subj = db.query(Subject).filter(Subject.id == subject_id).first()
    if not subj:
        raise HTTPException(status_code=404, detail="Subject not found.")
    pending = (
        db.query(Doubt)
        .filter(Doubt.subject_id == subject_id, Doubt.status.in_(PENDING_STATUSES))
        .order_by(Doubt.created_at.desc())
        .all()
    )
    clusters = cluster_similar_doubts(pending)
    return {
        "subject_id": subj.id,
        "subject_name": subj.name,
        "pending_count": len(pending),
        "threshold": subj.pending_alert_threshold,
        "suggested_topics": list(dict.fromkeys([d.topic for d in pending if d.topic] + (subj.default_topics_json or []))),
        "clusters": clusters,
        "pending_doubts": [
            {
                "id": d.id,
                "title": d.title,
                "question_text": d.question_text[:240],
                "topic": d.topic or "General",
                "status": d.status,
                "student_name": d.student.full_name if d.student else "Student",
                "created_at": d.created_at.isoformat(),
            }
            for d in pending
        ],
    }


@router.get("/my-attendance")
def get_my_attendance_history(
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(SessionAttendance)
        .filter(SessionAttendance.student_id == current_user.id)
        .order_by(SessionAttendance.marked_at.desc())
        .all()
    )
    result = []
    for a in rows:
        s = a.session
        result.append({
            "id": a.id,
            "session_id": a.session_id,
            "session_title": s.title if s else "Session",
            "subject_name": s.subject.name if (s and s.subject) else "",
            "session_date": s.session_date.isoformat() if s else None,
            "start_time": s.start_time.strftime("%H:%M") if s else None,
            "end_time": s.end_time.strftime("%H:%M") if s else None,
            "attendance_status": a.attendance_status,
            "remarks": a.remarks,
            "marked_at": a.marked_at.isoformat(),
        })
    return result


@router.get("")
def list_sessions(
    subject_id: Optional[int] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sync_session_statuses_and_reminders(db)
    q = db.query(DoubtSession)
    if subject_id:
        q = q.filter(DoubtSession.subject_id == subject_id)
    rows = q.order_by(DoubtSession.session_date.asc(), DoubtSession.start_time.asc()).all()

    items = []
    for s in rows:
        # Filter selected_students sessions for students not invited/registered
        if current_user.role == "student" and s.visibility == "selected_students":
            has_reg = any(r.student_id == current_user.id for r in s.registrations)
            if not has_reg:
                continue
        item = _serialize_session(s, db, current_user)
        if status_filter and status_filter != "all" and item["status"] != status_filter:
            continue
        items.append(item)
    return items


@router.get("/{session_id}")
def get_session_detail(
    session_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sync_session_statuses_and_reminders(db)
    s = db.query(DoubtSession).filter(DoubtSession.id == session_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Session not found.")
    if current_user.role == "student" and s.visibility == "selected_students":
        if not any(r.student_id == current_user.id for r in s.registrations):
            raise HTTPException(status_code=403, detail="You are not invited to this session.")
    return _serialize_session(s, db, current_user, include_details=True)


@router.post("", status_code=status.HTTP_201_CREATED)
def create_session(
    payload: SessionCreateRequest,
    current_user: User = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    subj = db.query(Subject).filter(Subject.id == payload.subject_id).first()
    if not subj:
        raise HTTPException(status_code=404, detail="Selected subject does not exist.")

    pending_count = (
        db.query(func.count(Doubt.id))
        .filter(Doubt.subject_id == subj.id, Doubt.status.in_(PENDING_STATUSES))
        .scalar() or 0
    )

    session = DoubtSession(
        title=payload.title.strip(),
        description=(payload.description or "").strip() or None,
        subject_id=subj.id,
        teacher_id=current_user.id,
        session_date=payload.session_date,
        start_time=payload.start_time,
        end_time=payload.end_time,
        meeting_mode=payload.meeting_mode,
        meeting_link=(payload.meeting_link or "").strip() or None,
        classroom_location=(payload.classroom_location or "").strip() or None,
        visibility=payload.visibility,
        status="registration_open",
        max_students=payload.max_students,
        pending_doubts_snapshot=pending_count,
    )
    db.add(session)
    db.flush()

    seen_topics = set()
    for t in payload.topics:
        clean_t = t.strip()
        if clean_t and clean_t.lower() not in seen_topics:
            seen_topics.add(clean_t.lower())
            db.add(SessionTopic(session_id=session.id, topic_name=clean_t[:160]))

    # Link selected pending doubts to this session
    if payload.selected_doubt_ids:
        doubts = db.query(Doubt).filter(Doubt.id.in_(payload.selected_doubt_ids)).all()
        for d in doubts:
            db.add(
                SessionDoubt(
                    session_id=session.id,
                    doubt_id=d.id,
                    cluster_label=d.topic or "General",
                    selected_for_discussion=True,
                )
            )
            if d.status in ("pending", "waiting_for_teacher"):
                d.status = "waiting_for_session"

    # Determine target students & notify them
    if payload.visibility == "selected_students" and payload.target_student_ids:
        target_ids = list(set(payload.target_student_ids))
        for sid in target_ids:
            db.add(SessionRegistration(session_id=session.id, student_id=sid, status="invited"))
    else:
        target_ids = [r[0] for r in db.query(User.id).filter(User.role == "student", User.is_active == True).all()]

    when_str = f"{session.session_date.strftime('%d %b %Y')} from {session.start_time.strftime('%I:%M %p')} to {session.end_time.strftime('%I:%M %p')} IST"
    notify_students(
        db,
        student_ids=target_ids,
        notification_type="session_scheduled",
        title=f"New Doubt Session: {session.title}",
        message=(
            f"{current_user.full_name} scheduled a {subj.name} live doubt-clearing session on {when_str}. "
            "Register now to reserve your seat!"
        ),
        related_entity_type="session",
        related_entity_id=session.id,
        send_email=True,
    )

    db.commit()
    db.refresh(session)
    return _serialize_session(session, db, current_user, include_details=True)


@router.put("/{session_id}")
def update_session(
    session_id: int,
    payload: SessionUpdateRequest,
    current_user: User = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    session = db.query(DoubtSession).filter(DoubtSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found.")

    rescheduled = False
    new_date = payload.session_date or session.session_date
    new_start = payload.start_time or session.start_time
    new_end = payload.end_time or session.end_time

    if new_end <= new_start:
        raise HTTPException(status_code=400, detail="End time must be later than start time.")

    if payload.session_date or payload.start_time or payload.end_time:
        if payload.status != "completed" and payload.status != "cancelled":
            start_dt = datetime.combine(new_date, new_start)
            if start_dt < now_ist() and (
                new_date != session.session_date or new_start != session.start_time
            ):
                raise HTTPException(status_code=400, detail="Cannot reschedule a session into the past.")
        rescheduled = (
            new_date != session.session_date
            or new_start != session.start_time
            or new_end != session.end_time
        )
        session.session_date = new_date
        session.start_time = new_start
        session.end_time = new_end

    if payload.title is not None:
        session.title = payload.title.strip()
    if payload.description is not None:
        session.description = payload.description.strip() or None
    if payload.meeting_mode is not None:
        session.meeting_mode = payload.meeting_mode
    if payload.meeting_link is not None:
        if payload.meeting_link and not (
            payload.meeting_link.startswith("http://") or payload.meeting_link.startswith("https://")
        ):
            raise HTTPException(status_code=400, detail="Meeting link must start with http:// or https://")
        session.meeting_link = payload.meeting_link.strip() or None
    if payload.classroom_location is not None:
        session.classroom_location = payload.classroom_location.strip() or None
    if payload.max_students is not None:
        session.max_students = payload.max_students
    if payload.session_notes is not None:
        session.session_notes = payload.session_notes
    if payload.cancellation_reason is not None:
        session.cancellation_reason = payload.cancellation_reason

    if payload.topics is not None:
        db.query(SessionTopic).filter(SessionTopic.session_id == session.id).delete()
        seen = set()
        for t in payload.topics:
            ct = t.strip()
            if ct and ct.lower() not in seen:
                seen.add(ct.lower())
                db.add(SessionTopic(session_id=session.id, topic_name=ct[:160]))

    cancelled_now = False
    if payload.status is not None:
        if payload.status == "cancelled" and session.status != "cancelled":
            cancelled_now = True
        # IMPORTANT: Marking completed does NOT auto-resolve any pending doubts!
        session.status = payload.status

    reg_student_ids = [
        r.student_id for r in session.registrations if r.status in ("registered", "invited")
    ]
    if cancelled_now and reg_student_ids:
        reason = session.cancellation_reason or "Schedule update by faculty."
        notify_students(
            db,
            student_ids=reg_student_ids,
            notification_type="session_cancelled",
            title=f"Session Cancelled: {session.title}",
            message=f"The doubt session '{session.title}' has been cancelled. Reason: {reason}",
            related_entity_type="session",
            related_entity_id=session.id,
            send_email=True,
        )
    elif rescheduled and reg_student_ids:
        when_str = f"{session.session_date.strftime('%d %b %Y')} from {session.start_time.strftime('%I:%M %p')} to {session.end_time.strftime('%I:%M %p')} IST"
        notify_students(
            db,
            student_ids=reg_student_ids,
            notification_type="session_rescheduled",
            title=f"Session Rescheduled: {session.title}",
            message=f"'{session.title}' has been rescheduled to {when_str}.",
            related_entity_type="session",
            related_entity_id=session.id,
            send_email=True,
        )

    db.commit()
    db.refresh(session)
    return _serialize_session(session, db, current_user, include_details=True)


@router.post("/{session_id}/register")
def register_for_session(
    session_id: int,
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db),
):
    session = db.query(DoubtSession).filter(DoubtSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found.")

    eff_status = compute_effective_session_status(session)
    if eff_status in ("cancelled", "completed"):
        raise HTTPException(status_code=400, detail=f"Cannot register because this session is {eff_status}.")

    existing = (
        db.query(SessionRegistration)
        .filter(
            SessionRegistration.session_id == session_id,
            SessionRegistration.student_id == current_user.id,
        )
        .first()
    )
    if existing and existing.status == "registered":
        raise HTTPException(status_code=409, detail="You are already registered for this session.")

    if session.visibility == "selected_students" and not existing:
        raise HTTPException(status_code=403, detail="This session is restricted to selected students.")

    if session.max_students:
        count = (
            db.query(func.count(SessionRegistration.id))
            .filter(SessionRegistration.session_id == session_id, SessionRegistration.status == "registered")
            .scalar() or 0
        )
        if count >= session.max_students:
            raise HTTPException(status_code=400, detail="This session has reached its maximum capacity.")

    if existing:
        existing.status = "registered"
        existing.registered_at = now_ist()
    else:
        db.add(
            SessionRegistration(
                session_id=session_id,
                student_id=current_user.id,
                status="registered",
            )
        )

    create_notification(
        db,
        user_id=session.teacher_id,
        notification_type="session_registration",
        title=f"New Registration: {session.title}",
        message=f"{current_user.full_name} registered for your doubt session '{session.title}'.",
        related_entity_type="session",
        related_entity_id=session.id,
    )

    db.commit()
    db.refresh(session)
    return _serialize_session(session, db, current_user)


@router.delete("/{session_id}/register")
def cancel_registration(
    session_id: int,
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db),
):
    reg = (
        db.query(SessionRegistration)
        .filter(
            SessionRegistration.session_id == session_id,
            SessionRegistration.student_id == current_user.id,
        )
        .first()
    )
    if not reg or reg.status != "registered":
        raise HTTPException(status_code=404, detail="You are not registered for this session.")
    reg.status = "cancelled"
    db.commit()
    return {"ok": True, "message": "Registration cancelled."}


@router.post("/{session_id}/attendance")
def mark_attendance(
    session_id: int,
    payload: AttendanceBulkRequest,
    current_user: User = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    session = db.query(DoubtSession).filter(DoubtSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found.")

    for item in payload.records:
        existing = (
            db.query(SessionAttendance)
            .filter(
                SessionAttendance.session_id == session_id,
                SessionAttendance.student_id == item.student_id,
            )
            .first()
        )
        if existing:
            existing.attendance_status = item.attendance_status
            existing.remarks = item.remarks
            existing.marked_by = current_user.id
            existing.marked_at = now_ist()
        else:
            db.add(
                SessionAttendance(
                    session_id=session_id,
                    student_id=item.student_id,
                    attendance_status=item.attendance_status,
                    marked_by=current_user.id,
                    remarks=item.remarks,
                )
            )
    db.commit()
    db.refresh(session)
    return _serialize_session(session, db, current_user, include_details=True)


@router.post("/{session_id}/materials")
async def upload_session_material(
    session_id: int,
    title: str = Form(...),
    file: UploadFile = File(...),
    current_user: User = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    session = db.query(DoubtSession).filter(DoubtSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found.")
    orig, stored, mime, size = await save_validated_material(file)

    material = SessionMaterial(
        session_id=session_id,
        uploaded_by=current_user.id,
        title=title.strip() or orig,
        original_filename=orig,
        stored_filename=stored,
        mime_type=mime,
        file_size_bytes=size,
    )
    db.add(material)

    reg_student_ids = [r.student_id for r in session.registrations if r.status == "registered"]
    if reg_student_ids:
        notify_students(
            db,
            student_ids=reg_student_ids,
            notification_type="session_material",
            title=f"New Material: {session.title}",
            message=f"{current_user.full_name} uploaded '{material.title}' for '{session.title}'.",
            related_entity_type="session",
            related_entity_id=session.id,
        )

    db.commit()
    db.refresh(session)
    return _serialize_session(session, db, current_user, include_details=True)


@router.post("/{session_id}/doubts")
def link_doubts_to_session(
    session_id: int,
    payload: SessionDoubtLinkRequest,
    current_user: User = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    session = db.query(DoubtSession).filter(DoubtSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found.")

    existing = {sd.doubt_id for sd in session.session_doubts}
    doubts = db.query(Doubt).filter(Doubt.id.in_(payload.doubt_ids)).all()
    for d in doubts:
        if d.id not in existing:
            db.add(
                SessionDoubt(
                    session_id=session.id,
                    doubt_id=d.id,
                    cluster_label=d.topic or "General",
                    selected_for_discussion=True,
                )
            )
            if d.status in ("pending", "waiting_for_teacher"):
                d.status = "waiting_for_session"
    db.commit()
    db.refresh(session)
    return _serialize_session(session, db, current_user, include_details=True)


@router.put("/{session_id}/doubts/{doubt_id}/solution")
def save_session_doubt_solution(
    session_id: int,
    doubt_id: int,
    payload: SessionDoubtSolutionRequest,
    current_user: User = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    sd = (
        db.query(SessionDoubt)
        .filter(SessionDoubt.session_id == session_id, SessionDoubt.doubt_id == doubt_id)
        .first()
    )
    if not sd:
        raise HTTPException(status_code=404, detail="Doubt is not linked to this session.")

    sd.teacher_solution = payload.teacher_solution.strip()
    sd.discussed = payload.discussed
    sd.updated_at = now_ist()

    doubt = sd.doubt
    if doubt:
        db.query(Answer).filter(Answer.doubt_id == doubt.id).update({"is_primary": False})
        db.add(
            Answer(
                doubt_id=doubt.id,
                author_type="teacher",
                teacher_id=current_user.id,
                content=payload.teacher_solution.strip(),
                is_primary=True,
                is_session_solution=True,
            )
        )
        if doubt.conversation:
            db.add(
                ConversationMessage(
                    conversation_id=doubt.conversation.id,
                    sender_role="teacher",
                    sender_user_id=current_user.id,
                    action_type="session_solution",
                    content=f"**Live Session Solution ({sd.session.title}):**\n\n{payload.teacher_solution.strip()}",
                    language="en",
                )
            )
            doubt.conversation.last_message_at = now_ist()

        if payload.mark_resolved:
            doubt.status = "resolved"
            doubt.resolved_at = now_ist()
        else:
            doubt.status = "teacher_answered"

        create_notification(
            db,
            user_id=doubt.student_id,
            notification_type="session_solution",
            title=f"Session Solution Posted: {doubt.title[:50]}",
            message=f"{current_user.full_name} published a solution from session '{sd.session.title}'.",
            related_entity_type="doubt",
            related_entity_id=doubt.id,
        )

    db.commit()
    session = db.query(DoubtSession).filter(DoubtSession.id == session_id).first()
    return _serialize_session(session, db, current_user, include_details=True)
