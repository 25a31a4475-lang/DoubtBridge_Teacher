from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.ai_service import (
    analyze_and_answer_doubt,
    build_similarity_key,
    generate_followup_or_action,
    heuristic_classify_subject,
    is_gemini_configured,
)
from app.config import settings
from app.database import get_db, now_ist
from app.models import (
    Answer,
    Conversation,
    ConversationMessage,
    Doubt,
    SavedAnswer,
    StudentFeedback,
    Subject,
    UploadedFile,
    User,
)
from app.notifications import create_notification, notify_all_teachers
from app.schemas import (
    AIActionRequest,
    BookmarkRequest,
    DoubtTextCreate,
    EscalateDoubtRequest,
    FeedbackCreate,
    FollowUpRequest,
)
from app.security import get_current_user, require_student
from app.session_service import (
    PENDING_STATUSES,
    check_and_notify_high_volume,
    find_similar_doubts,
)
from app.storage import save_validated_image

router = APIRouter(prefix="/api/doubts", tags=["Doubts"])


def _derive_title(text: str, topic: Optional[str] = None) -> str:
    clean = " ".join((text or "").strip().split())
    if not clean:
        return f"{topic} Doubt" if topic else "Uploaded Image Doubt"
    if len(clean) <= 85:
        return clean
    return clean[:82].rstrip() + "..."


def _resolve_subject(db: Session, subject_id: Optional[int], ai_subject_name: Optional[str], text: str) -> Optional[Subject]:
    if subject_id:
        subj = db.query(Subject).filter(Subject.id == subject_id).first()
        if subj:
            return subj
    if ai_subject_name:
        subj = db.query(Subject).filter(Subject.name.ilike(ai_subject_name.strip())).first()
        if subj:
            return subj
    guess, _ = heuristic_classify_subject(text)
    if guess:
        subj = db.query(Subject).filter(Subject.name.ilike(guess)).first()
        if subj:
            return subj
    return None


def _serialize_file(f: UploadedFile) -> dict:
    return {
        "id": f.id,
        "purpose": f.purpose,
        "original_filename": f.original_filename,
        "stored_filename": f.stored_filename,
        "mime_type": f.mime_type,
        "file_size_bytes": f.file_size_bytes,
        "url": f"/api/uploads/{f.stored_filename}",
        "created_at": f.created_at.isoformat(),
    }


def _serialize_answer(a: Answer) -> dict:
    return {
        "id": a.id,
        "doubt_id": a.doubt_id,
        "author_type": a.author_type,
        "teacher_id": a.teacher_id,
        "teacher_name": a.teacher.full_name if a.teacher else None,
        "content": a.content,
        "step_by_step": a.step_by_step,
        "example_text": a.example_text,
        "telugu_explanation": a.telugu_explanation,
        "practice_questions": a.practice_questions,
        "ai_model": a.ai_model,
        "ai_confidence_score": float(a.ai_confidence_score) if a.ai_confidence_score is not None else None,
        "is_primary": a.is_primary,
        "is_session_solution": a.is_session_solution,
        "attachments": [_serialize_file(f) for f in a.attachments],
        "created_at": a.created_at.isoformat(),
    }


def serialize_doubt_summary(d: Doubt, db: Session, user_id: Optional[int] = None) -> dict:
    primary_ans = next((a for a in d.answers if a.author_type == "teacher"), None) or (
        next((a for a in d.answers if a.is_primary), d.answers[0] if d.answers else None)
    )
    is_saved = False
    if user_id:
        is_saved = (
            db.query(SavedAnswer.id)
            .filter(SavedAnswer.student_id == user_id, SavedAnswer.doubt_id == d.id)
            .first()
            is not None
        )
    image_file = next((f for f in d.files if f.purpose == "doubt_image"), None)
    return {
        "id": d.id,
        "student_id": d.student_id,
        "student_name": d.student.full_name if d.student else "Student",
        "subject_id": d.subject_id,
        "subject_name": d.subject.name if d.subject else (d.ai_classified_subject or "General"),
        "subject_color": d.subject.color_hex if d.subject else "#2563EB",
        "topic": d.topic or d.ai_classified_topic or "General",
        "title": d.title,
        "question_text": d.question_text,
        "extracted_ocr_text": d.extracted_ocr_text,
        "input_type": d.input_type,
        "voice_language": d.voice_language,
        "status": d.status,
        "ai_confidence": d.ai_confidence,
        "ai_classified_subject": d.ai_classified_subject,
        "ai_classified_topic": d.ai_classified_topic,
        "escalated_to_teacher": d.escalated_to_teacher,
        "is_faq": d.is_faq,
        "view_count": d.view_count,
        "answer_count": len(d.answers),
        "answered_by": primary_ans.author_type if primary_ans else None,
        "answer_preview": primary_ans.content[:300] if primary_ans else None,
        "image_url": f"/api/uploads/{image_file.stored_filename}" if image_file else None,
        "is_saved": is_saved,
        "created_at": d.created_at.isoformat(),
        "updated_at": d.updated_at.isoformat(),
        "resolved_at": d.resolved_at.isoformat() if d.resolved_at else None,
    }


def serialize_doubt_detail(d: Doubt, db: Session, viewer: User) -> dict:
    data = serialize_doubt_summary(d, db, user_id=viewer.id)
    data["escalation_reason"] = d.escalation_reason
    data["files"] = [_serialize_file(f) for f in d.files]
    data["answers"] = [_serialize_answer(a) for a in d.answers]

    conv_messages = []
    if d.conversation:
        for m in d.conversation.messages:
            conv_messages.append({
                "id": m.id,
                "sender_role": m.sender_role,
                "sender_name": (
                    m.sender.full_name
                    if m.sender
                    else ("Doubt Bridge AI" if m.sender_role == "ai" else "System")
                ),
                "action_type": m.action_type,
                "content": m.content,
                "language": m.language,
                "created_at": m.created_at.isoformat(),
            })
    data["conversation_id"] = d.conversation.id if d.conversation else None
    data["messages"] = conv_messages

    feedbacks = (
        db.query(StudentFeedback)
        .filter(StudentFeedback.doubt_id == d.id)
        .order_by(StudentFeedback.created_at.desc())
        .all()
    )
    data["feedback"] = [
        {
            "id": fb.id,
            "student_id": fb.student_id,
            "answer_id": fb.answer_id,
            "rating": fb.rating,
            "is_helpful": fb.is_helpful,
            "comment": fb.comment,
            "created_at": fb.created_at.isoformat(),
        }
        for fb in feedbacks
    ]

    query_text = f"{d.topic or ''} {d.title} {d.question_text} {d.extracted_ocr_text or ''}"
    data["similar_doubts"] = find_similar_doubts(db, query_text, subject_id=d.subject_id, exclude_id=d.id, limit=5)
    data["ai_configured"] = is_gemini_configured()
    return data


def _process_doubt_with_ai(
    db: Session,
    doubt: Doubt,
    conv: Conversation,
    image_file: Optional[UploadedFile] = None,
    preferred_language: str = "en",
) -> dict:
    subj_hint = doubt.subject.name if doubt.subject else None
    img_path = (settings.upload_path / image_file.stored_filename) if image_file else None
    img_mime = image_file.mime_type if image_file else None

    ai_result = analyze_and_answer_doubt(
        question_text=doubt.question_text,
        subject_hint=subj_hint,
        topic_hint=doubt.topic,
        image_path=img_path,
        image_mime=img_mime,
        preferred_language=preferred_language,
    )

    if not ai_result.get("ok"):
        doubt.ai_confidence = "unavailable"
        doubt.status = "pending"
        err_msg = ai_result.get("error", "AI service is currently unavailable.")
        db.add(
            ConversationMessage(
                conversation_id=conv.id,
                sender_role="system",
                action_type="ai_unavailable",
                content=err_msg,
                language="en",
            )
        )
        # Ensure subject fallback classification
        if not doubt.subject_id:
            fallback_subj = _resolve_subject(db, None, None, doubt.question_text)
            if fallback_subj:
                doubt.subject_id = fallback_subj.id
                doubt.ai_classified_subject = fallback_subj.name
        doubt.similarity_group_key = build_similarity_key(
            doubt.subject.name if doubt.subject else doubt.ai_classified_subject,
            doubt.topic,
            doubt.question_text,
        )
        return {"ai_status": "unavailable", "ai_error": err_msg, "recommend_teacher": True}

    # Update OCR & classification
    extracted = ai_result.get("extracted_text") or ""
    if extracted:
        doubt.extracted_ocr_text = extracted
        if len((doubt.question_text or "").strip()) < 15:
            doubt.title = _derive_title(extracted, ai_result.get("topic"))

    ai_subj_name = ai_result.get("subject")
    ai_topic = ai_result.get("topic")
    if ai_subj_name:
        doubt.ai_classified_subject = ai_subj_name
        if not doubt.subject_id:
            resolved = _resolve_subject(db, None, ai_subj_name, f"{doubt.question_text} {extracted}")
            if resolved:
                doubt.subject_id = resolved.id
    if ai_topic:
        doubt.ai_classified_topic = ai_topic
        if not doubt.topic:
            doubt.topic = ai_topic[:160]

    doubt.ai_confidence = ai_result.get("confidence_level", "medium")
    doubt.similarity_group_key = build_similarity_key(
        doubt.subject.name if doubt.subject else doubt.ai_classified_subject,
        doubt.topic,
        f"{doubt.question_text} {extracted}",
    )

    answer_text = ai_result.get("answer") or ""
    step_by_step = ai_result.get("step_by_step") or ""
    example_text = ai_result.get("example") or ""
    telugu_text = ai_result.get("telugu_explanation") or ""
    recommend_teacher = bool(ai_result.get("recommend_teacher"))
    teacher_reason = ai_result.get("teacher_reason") or ""

    ans = Answer(
        doubt_id=doubt.id,
        author_type="ai",
        content=answer_text,
        step_by_step=step_by_step or None,
        example_text=example_text or None,
        telugu_explanation=telugu_text or None,
        ai_model=ai_result.get("model"),
        ai_confidence_score=ai_result.get("confidence_score"),
        is_primary=True,
    )
    db.add(ans)

    # Compose readable AI message for conversation history
    msg_parts = []
    if extracted:
        msg_parts.append(f"**Extracted Question (OCR):**\n> {extracted}\n")
    msg_parts.append(answer_text)
    if step_by_step:
        msg_parts.append(f"\n\n### Step-by-Step Explanation\n{step_by_step}")
    if example_text:
        msg_parts.append(f"\n\n### Example\n{example_text}")
    if preferred_language == "te" and telugu_text:
        msg_parts.append(f"\n\n### తెలుగు వివరణ (Telugu Explanation)\n{telugu_text}")
    if recommend_teacher:
        msg_parts.append(
            "\n\n> **Teacher Assistance Recommended:** "
            + (teacher_reason or "I am not fully confident about this solution. Please click **Ask Teacher** for a verified explanation.")
        )

    db.add(
        ConversationMessage(
            conversation_id=conv.id,
            sender_role="ai",
            action_type="initial_answer",
            content="\n".join(msg_parts),
            language="te" if preferred_language == "te" else "en",
        )
    )
    conv.last_message_at = now_ist()

    if recommend_teacher:
        doubt.status = "waiting_for_teacher"
        doubt.escalated_to_teacher = True
        doubt.escalation_reason = teacher_reason or "AI flagged low confidence and recommended teacher verification."
    else:
        doubt.status = "ai_answered"

    return {
        "ai_status": "answered",
        "ai_error": None,
        "recommend_teacher": recommend_teacher,
        "teacher_reason": teacher_reason,
    }


@router.get("/ai-status")
def get_ai_status():
    return {
        "configured": is_gemini_configured(),
        "model": settings.gemini_model,
        "provider": "Google Gemini",
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def submit_text_or_voice_doubt(
    payload: DoubtTextCreate,
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db),
):
    subject = _resolve_subject(db, payload.subject_id, None, payload.question_text)
    title = (payload.title or "").strip() or _derive_title(payload.question_text, payload.topic)
    lang = payload.voice_language or current_user.preferred_language or "en"

    doubt = Doubt(
        student_id=current_user.id,
        subject_id=subject.id if subject else None,
        topic=payload.topic.strip() if payload.topic else None,
        title=title[:255],
        question_text=payload.question_text.strip(),
        input_type=payload.input_type,
        voice_language=payload.voice_language if payload.input_type == "voice" else None,
        status="pending",
    )
    db.add(doubt)
    db.flush()

    conv = Conversation(
        doubt_id=doubt.id,
        student_id=current_user.id,
        title=doubt.title,
    )
    db.add(conv)
    db.flush()

    db.add(
        ConversationMessage(
            conversation_id=conv.id,
            sender_role="student",
            sender_user_id=current_user.id,
            action_type=f"submit_{payload.input_type}",
            content=doubt.question_text,
            language=lang,
        )
    )

    ai_meta = {"ai_status": "skipped", "ai_error": None, "recommend_teacher": False}
    if payload.request_ai:
        ai_meta = _process_doubt_with_ai(db, doubt, conv, preferred_language=lang)
    else:
        doubt.similarity_group_key = build_similarity_key(
            subject.name if subject else None,
            doubt.topic,
            doubt.question_text,
        )

    db.flush()

    # Notify teachers of new doubt & check similar repeated doubts + high volume
    subj_name = doubt.subject.name if doubt.subject else (doubt.ai_classified_subject or "General")
    notify_all_teachers(
        db,
        notification_type="new_doubt",
        title=f"New {subj_name} Doubt",
        message=f"{current_user.full_name} asked: \"{doubt.title}\"",
        related_entity_type="doubt",
        related_entity_id=doubt.id,
    )

    similar = find_similar_doubts(db, doubt.question_text, subject_id=doubt.subject_id, exclude_id=doubt.id, limit=5)
    if len(similar) >= 2:
        notify_all_teachers(
            db,
            notification_type="similar_doubt",
            title=f"Repeated Doubt Cluster in {subj_name}",
            message=f"Multiple students are asking questions similar to \"{doubt.title}\". Consider addressing it in a group session.",
            related_entity_type="doubt",
            related_entity_id=doubt.id,
            dedupe_prefix=f"similar:{doubt.similarity_group_key}:{now_ist().strftime('%Y-%m-%d')}",
        )

    volume_alert = None
    if doubt.status in PENDING_STATUSES:
        volume_alert = check_and_notify_high_volume(db, doubt.subject_id)

    db.commit()
    db.refresh(doubt)
    result = serialize_doubt_detail(doubt, db, current_user)
    result["ai_status"] = ai_meta["ai_status"]
    result["ai_error"] = ai_meta["ai_error"]
    result["recommend_teacher"] = ai_meta["recommend_teacher"]
    result["volume_alert"] = volume_alert
    return result


@router.post("/image", status_code=status.HTTP_201_CREATED)
async def submit_image_doubt(
    image: UploadFile = File(...),
    question_text: str = Form(""),
    subject_id: Optional[str] = Form(None),
    topic: Optional[str] = Form(None),
    title: Optional[str] = Form(None),
    preferred_language: str = Form("en"),
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db),
):
    orig_name, stored_name, mime_type, file_size = await save_validated_image(image)
    sid = int(subject_id) if (subject_id and subject_id.isdigit()) else None
    clean_q = question_text.strip() or "Please read the question from the uploaded image and solve it step-by-step."
    lang = "te" if preferred_language == "te" else "en"

    subject = _resolve_subject(db, sid, None, clean_q)
    derived_title = (title or "").strip() or _derive_title(
        question_text.strip() or f"Image Question: {orig_name}",
        topic,
    )

    doubt = Doubt(
        student_id=current_user.id,
        subject_id=subject.id if subject else None,
        topic=topic.strip() if topic else None,
        title=derived_title[:255],
        question_text=clean_q,
        input_type="image",
        status="pending",
    )
    db.add(doubt)
    db.flush()

    upload_row = UploadedFile(
        uploaded_by=current_user.id,
        doubt_id=doubt.id,
        purpose="doubt_image",
        original_filename=orig_name,
        stored_filename=stored_name,
        mime_type=mime_type,
        file_size_bytes=file_size,
    )
    db.add(upload_row)
    db.flush()

    conv = Conversation(doubt_id=doubt.id, student_id=current_user.id, title=doubt.title)
    db.add(conv)
    db.flush()

    db.add(
        ConversationMessage(
            conversation_id=conv.id,
            sender_role="student",
            sender_user_id=current_user.id,
            action_type="submit_image",
            content=f"{clean_q}\n\n*(Attached image: {orig_name})*",
            language=lang,
        )
    )

    ai_meta = _process_doubt_with_ai(db, doubt, conv, image_file=upload_row, preferred_language=lang)
    db.flush()

    subj_name = doubt.subject.name if doubt.subject else (doubt.ai_classified_subject or "General")
    notify_all_teachers(
        db,
        notification_type="new_doubt",
        title=f"New Image Doubt ({subj_name})",
        message=f"{current_user.full_name} uploaded an image question: \"{doubt.title}\"",
        related_entity_type="doubt",
        related_entity_id=doubt.id,
    )
    volume_alert = None
    if doubt.status in PENDING_STATUSES:
        volume_alert = check_and_notify_high_volume(db, doubt.subject_id)

    db.commit()
    db.refresh(doubt)
    result = serialize_doubt_detail(doubt, db, current_user)
    result["ai_status"] = ai_meta["ai_status"]
    result["ai_error"] = ai_meta["ai_error"]
    result["recommend_teacher"] = ai_meta["recommend_teacher"]
    result["volume_alert"] = volume_alert
    return result


@router.get("/answered")
def list_answered_doubts(
    subject_id: Optional[int] = Query(None),
    topic: Optional[str] = Query(None),
    answered_by: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Doubt).filter(
        Doubt.status.in_(["ai_answered", "teacher_answered", "resolved"])
    )
    if subject_id:
        q = q.filter(Doubt.subject_id == subject_id)
    if topic:
        q = q.filter(Doubt.topic.ilike(f"%{topic.strip()}%"))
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
    rows = q.order_by(Doubt.updated_at.desc()).limit(limit).all()
    items = [serialize_doubt_summary(d, db, user_id=current_user.id) for d in rows]
    if answered_by in ("ai", "teacher"):
        items = [i for i in items if i["answered_by"] == answered_by]
    return items


@router.get("/faqs")
def list_faqs(
    subject_id: Optional[int] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Doubt).filter(Doubt.is_faq == True)
    if subject_id:
        q = q.filter(Doubt.subject_id == subject_id)
    rows = q.order_by(Doubt.view_count.desc(), Doubt.created_at.desc()).limit(25).all()
    return [serialize_doubt_summary(d, db, user_id=current_user.id) for d in rows]


@router.get("/mine")
def list_my_doubts(
    status_filter: Optional[str] = Query(None, alias="status"),
    subject_id: Optional[int] = Query(None),
    search: Optional[str] = Query(None),
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db),
):
    q = db.query(Doubt).filter(Doubt.student_id == current_user.id)
    if status_filter and status_filter != "all":
        if status_filter == "pending":
            q = q.filter(Doubt.status.in_(["pending", "waiting_for_teacher"]))
        else:
            q = q.filter(Doubt.status == status_filter)
    if subject_id:
        q = q.filter(Doubt.subject_id == subject_id)
    if search:
        like = f"%{search.strip()}%"
        q = q.filter(or_(Doubt.title.ilike(like), Doubt.question_text.ilike(like), Doubt.topic.ilike(like)))
    rows = q.order_by(Doubt.updated_at.desc()).all()
    return [serialize_doubt_summary(d, db, user_id=current_user.id) for d in rows]


@router.get("/saved")
def list_saved_answers(
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db),
):
    saved = (
        db.query(SavedAnswer)
        .filter(SavedAnswer.student_id == current_user.id)
        .order_by(SavedAnswer.created_at.desc())
        .all()
    )
    items = []
    for s in saved:
        d = db.query(Doubt).filter(Doubt.id == s.doubt_id).first()
        if d:
            item = serialize_doubt_summary(d, db, user_id=current_user.id)
            item["saved_note"] = s.note
            item["saved_at"] = s.created_at.isoformat()
            items.append(item)
    return items


@router.get("/{doubt_id}")
def get_doubt_detail(
    doubt_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doubt = db.query(Doubt).filter(Doubt.id == doubt_id).first()
    if not doubt:
        raise HTTPException(status_code=404, detail="Doubt not found.")

    # Increment view count cleanly
    doubt.view_count = (doubt.view_count or 0) + 1
    db.commit()
    db.refresh(doubt)
    return serialize_doubt_detail(doubt, db, current_user)


@router.post("/{doubt_id}/followup")
def send_followup(
    doubt_id: int,
    payload: FollowUpRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doubt = db.query(Doubt).filter(Doubt.id == doubt_id).first()
    if not doubt:
        raise HTTPException(status_code=404, detail="Doubt not found.")
    if current_user.role == "student" and doubt.student_id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only ask follow-up questions on your own doubts.")

    conv = doubt.conversation
    if not conv:
        conv = Conversation(doubt_id=doubt.id, student_id=doubt.student_id, title=doubt.title)
        db.add(conv)
        db.flush()

    history = [{"role": m.sender_role, "content": m.content} for m in conv.messages]
    image_file = next((f for f in doubt.files if f.purpose == "doubt_image"), None)

    db.add(
        ConversationMessage(
            conversation_id=conv.id,
            sender_role="teacher" if current_user.role == "teacher" else "student",
            sender_user_id=current_user.id,
            action_type="followup",
            content=payload.message.strip(),
            language=payload.language,
        )
    )
    conv.last_message_at = now_ist()

    if current_user.role == "teacher":
        # Notify student of teacher follow-up message
        create_notification(
            db,
            user_id=doubt.student_id,
            notification_type="teacher_answer",
            title=f"Teacher replied on: {doubt.title[:60]}",
            message=payload.message.strip()[:200],
            related_entity_type="doubt",
            related_entity_id=doubt.id,
        )
        db.commit()
        db.refresh(doubt)
        return {"ok": True, "ai_status": "not_requested", "doubt": serialize_doubt_detail(doubt, db, current_user)}

    # Student follow-up -> notify teachers + call AI
    notify_all_teachers(
        db,
        notification_type="student_followup",
        title=f"Student Follow-up: {doubt.title[:60]}",
        message=f"{current_user.full_name} asked a follow-up: \"{payload.message.strip()[:160]}\"",
        related_entity_type="doubt",
        related_entity_id=doubt.id,
    )

    ai_res = generate_followup_or_action(
        doubt_question=doubt.question_text,
        subject_name=doubt.subject.name if doubt.subject else doubt.ai_classified_subject,
        topic=doubt.topic or doubt.ai_classified_topic,
        ocr_text=doubt.extracted_ocr_text,
        history=history,
        action_type="followup",
        user_message=payload.message.strip(),
        image_path=(settings.upload_path / image_file.stored_filename) if image_file else None,
        image_mime=image_file.mime_type if image_file else None,
    )

    if not ai_res.get("ok"):
        db.add(
            ConversationMessage(
                conversation_id=conv.id,
                sender_role="system",
                action_type="ai_unavailable",
                content=ai_res.get("error", "AI follow-up unavailable."),
                language="en",
            )
        )
        db.commit()
        db.refresh(doubt)
        return {
            "ok": False,
            "ai_status": "unavailable",
            "ai_error": ai_res.get("error"),
            "doubt": serialize_doubt_detail(doubt, db, current_user),
        }

    db.add(
        ConversationMessage(
            conversation_id=conv.id,
            sender_role="ai",
            action_type="followup_reply",
            content=ai_res["content"],
            language=ai_res.get("language", "en"),
        )
    )
    conv.last_message_at = now_ist()
    db.commit()
    db.refresh(doubt)
    return {"ok": True, "ai_status": "answered", "doubt": serialize_doubt_detail(doubt, db, current_user)}


@router.post("/{doubt_id}/action")
def trigger_ai_action(
    doubt_id: int,
    payload: AIActionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doubt = db.query(Doubt).filter(Doubt.id == doubt_id).first()
    if not doubt:
        raise HTTPException(status_code=404, detail="Doubt not found.")
    conv = doubt.conversation
    if not conv:
        conv = Conversation(doubt_id=doubt.id, student_id=doubt.student_id, title=doubt.title)
        db.add(conv)
        db.flush()

    history = [{"role": m.sender_role, "content": m.content} for m in conv.messages]
    image_file = next((f for f in doubt.files if f.purpose == "doubt_image"), None)

    ai_res = generate_followup_or_action(
        doubt_question=doubt.question_text,
        subject_name=doubt.subject.name if doubt.subject else doubt.ai_classified_subject,
        topic=doubt.topic or doubt.ai_classified_topic,
        ocr_text=doubt.extracted_ocr_text,
        history=history,
        action_type=payload.action,
        image_path=(settings.upload_path / image_file.stored_filename) if image_file else None,
        image_mime=image_file.mime_type if image_file else None,
    )

    if not ai_res.get("ok"):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=ai_res.get("error", "AI service is currently unavailable. Please configure GEMINI_API_KEY or ask a teacher."),
        )

    labels = {
        "explain_again": "Explain Again (Simpler)",
        "explain_telugu": "Explain in Telugu (తెలుగు వివరణ)",
        "give_example": "Worked Example",
        "step_by_step": "Step-by-Step Solution",
        "practice_questions": "Practice Questions",
    }

    db.add(
        ConversationMessage(
            conversation_id=conv.id,
            sender_role="student",
            sender_user_id=current_user.id,
            action_type=payload.action,
            content=f"Requested: **{labels.get(payload.action, payload.action)}**",
            language="te" if payload.action == "explain_telugu" else "en",
        )
    )
    db.add(
        ConversationMessage(
            conversation_id=conv.id,
            sender_role="ai",
            action_type=payload.action,
            content=ai_res["content"],
            language=ai_res.get("language", "en"),
        )
    )
    conv.last_message_at = now_ist()

    # Persist into primary AI Answer fields for easy reuse
    primary_ai = next((a for a in doubt.answers if a.author_type == "ai"), None)
    if primary_ai:
        if payload.action == "explain_telugu":
            primary_ai.telugu_explanation = ai_res["content"]
        elif payload.action == "step_by_step":
            primary_ai.step_by_step = ai_res["content"]
        elif payload.action == "give_example":
            primary_ai.example_text = ai_res["content"]
        elif payload.action == "practice_questions":
            primary_ai.practice_questions = ai_res["content"]

    db.commit()
    db.refresh(doubt)
    return {"ok": True, "action": payload.action, "content": ai_res["content"], "doubt": serialize_doubt_detail(doubt, db, current_user)}


@router.post("/{doubt_id}/escalate")
def escalate_to_teacher(
    doubt_id: int,
    payload: EscalateDoubtRequest,
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db),
):
    doubt = db.query(Doubt).filter(Doubt.id == doubt_id, Doubt.student_id == current_user.id).first()
    if not doubt:
        raise HTTPException(status_code=404, detail="Doubt not found.")

    doubt.escalated_to_teacher = True
    doubt.escalation_reason = (payload.reason or "").strip() or "Student requested teacher explanation."
    if doubt.status != "resolved":
        doubt.status = "waiting_for_teacher"

    if doubt.conversation:
        db.add(
            ConversationMessage(
                conversation_id=doubt.conversation.id,
                sender_role="system",
                action_type="escalate",
                content=f"Escalated to Teacher. Reason: {doubt.escalation_reason}",
                language="en",
            )
        )

    subj_name = doubt.subject.name if doubt.subject else "General"
    notify_all_teachers(
        db,
        notification_type="teacher_escalation",
        title=f"Teacher Help Requested ({subj_name})",
        message=f"{current_user.full_name} asked for teacher help on: \"{doubt.title}\". Reason: {doubt.escalation_reason}",
        related_entity_type="doubt",
        related_entity_id=doubt.id,
    )
    volume_alert = check_and_notify_high_volume(db, doubt.subject_id)
    db.commit()
    db.refresh(doubt)
    result = serialize_doubt_detail(doubt, db, current_user)
    result["volume_alert"] = volume_alert
    return result


@router.post("/{doubt_id}/feedback")
def submit_feedback(
    doubt_id: int,
    payload: FeedbackCreate,
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db),
):
    doubt = db.query(Doubt).filter(Doubt.id == doubt_id).first()
    if not doubt:
        raise HTTPException(status_code=404, detail="Doubt not found.")

    existing = (
        db.query(StudentFeedback)
        .filter(
            StudentFeedback.student_id == current_user.id,
            StudentFeedback.doubt_id == doubt_id,
            StudentFeedback.answer_id == payload.answer_id,
        )
        .first()
    )
    if existing:
        existing.rating = payload.rating
        existing.is_helpful = payload.is_helpful
        existing.comment = payload.comment
    else:
        db.add(
            StudentFeedback(
                student_id=current_user.id,
                doubt_id=doubt_id,
                answer_id=payload.answer_id,
                rating=payload.rating,
                is_helpful=payload.is_helpful,
                comment=payload.comment,
            )
        )
    db.commit()
    return {"ok": True, "message": "Thank you for your feedback!"}


@router.post("/{doubt_id}/bookmark")
def save_bookmark(
    doubt_id: int,
    payload: BookmarkRequest,
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db),
):
    doubt = db.query(Doubt).filter(Doubt.id == doubt_id).first()
    if not doubt:
        raise HTTPException(status_code=404, detail="Doubt not found.")

    existing = (
        db.query(SavedAnswer)
        .filter(SavedAnswer.student_id == current_user.id, SavedAnswer.doubt_id == doubt_id)
        .first()
    )
    if existing:
        existing.note = payload.note
        existing.answer_id = payload.answer_id
    else:
        db.add(
            SavedAnswer(
                student_id=current_user.id,
                doubt_id=doubt_id,
                answer_id=payload.answer_id,
                note=payload.note,
            )
        )
    db.commit()
    return {"ok": True, "is_saved": True}


@router.delete("/{doubt_id}/bookmark")
def remove_bookmark(
    doubt_id: int,
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db),
):
    db.query(SavedAnswer).filter(
        SavedAnswer.student_id == current_user.id,
        SavedAnswer.doubt_id == doubt_id,
    ).delete(synchronize_session=False)
    db.commit()
    return {"ok": True, "is_saved": False}
