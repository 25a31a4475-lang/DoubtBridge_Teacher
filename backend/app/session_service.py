from collections import defaultdict
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Tuple

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.ai_service import compute_similarity, tokenize
from app.database import now_ist
from app.models import (
    Doubt,
    DoubtSession,
    SessionRegistration,
    Subject,
    User,
)
from app.notifications import notify_all_teachers, notify_students

# Doubts considered "pending" for teacher attention & high-volume alerts
PENDING_STATUSES = ("pending", "waiting_for_teacher", "waiting_for_session")


def session_datetimes(session: DoubtSession) -> Tuple[datetime, datetime]:
    start_dt = datetime.combine(session.session_date, session.start_time)
    end_dt = datetime.combine(session.session_date, session.end_time)
    return start_dt, end_dt


def compute_effective_session_status(session: DoubtSession, now: Optional[datetime] = None) -> str:
    """Real-time session status calculation in Asia/Kolkata without auto-resolving doubts."""
    if session.status == "cancelled":
        return "cancelled"
    if session.status == "completed":
        return "completed"

    current = now or now_ist()
    start_dt, end_dt = session_datetimes(session)

    if current >= end_dt:
        return "completed"
    if start_dt <= current < end_dt:
        return "live"
    if (start_dt - timedelta(minutes=30)) <= current < start_dt:
        return "starting_soon"
    if session.status == "scheduled":
        return "scheduled"
    return "registration_open"


def sync_session_statuses_and_reminders(db: Session) -> Dict[str, int]:
    """Update real-time session statuses and emit deduplicated 24h, 1h, and 10m reminders."""
    now = now_ist()
    sessions = (
        db.query(DoubtSession)
        .filter(DoubtSession.status.notin_(["cancelled"]))
        .all()
    )
    reminders_sent = 0
    statuses_updated = 0

    for sess in sessions:
        # Preserve explicit completed
        if sess.status == "completed":
            continue

        new_status = compute_effective_session_status(sess, now)
        if new_status != sess.status:
            sess.status = new_status
            statuses_updated += 1

        if new_status in ("completed", "cancelled"):
            continue

        start_dt, _ = session_datetimes(sess)
        remaining_minutes = (start_dt - now).total_seconds() / 60.0
        if remaining_minutes <= 0:
            continue

        # Fetch active registered students
        reg_rows = (
            db.query(SessionRegistration.student_id)
            .filter(
                SessionRegistration.session_id == sess.id,
                SessionRegistration.status == "registered",
            )
            .all()
        )
        student_ids = [r[0] for r in reg_rows]
        if not student_ids:
            continue

        time_label = f"{sess.session_date.strftime('%d %b %Y')} at {sess.start_time.strftime('%I:%M %p')}"
        location_info = sess.meeting_link or sess.classroom_location or "See session details"

        reminder_windows = [
            ("24h", 24 * 60, 60, f"Reminder (24h): {sess.title}",
             f"Your registered doubt session '{sess.title}' starts in less than 24 hours ({time_label} IST). Location/Link: {location_info}."),
            ("1h", 60, 10, f"Reminder (1h): {sess.title}",
             f"Your doubt session '{sess.title}' starts within 1 hour ({time_label} IST). Get your questions ready! Link/Room: {location_info}."),
            ("10m", 10, 0, f"Starting in 10 mins: {sess.title}",
             f"Hurry! '{sess.title}' is starting soon ({time_label} IST). Join here: {location_info}."),
        ]

        for key, upper, lower, title, msg in reminder_windows:
            if lower < remaining_minutes <= upper:
                sent = notify_students(
                    db,
                    student_ids=student_ids,
                    notification_type=f"session_reminder_{key}",
                    title=title,
                    message=msg,
                    related_entity_type="session",
                    related_entity_id=sess.id,
                    dedupe_prefix=f"reminder:{key}:session_{sess.id}",
                    send_email=True,
                )
                reminders_sent += sent

    if statuses_updated or reminders_sent:
        db.commit()

    return {"statuses_updated": statuses_updated, "reminders_sent": reminders_sent}


def get_doubt_volume_summary(db: Session) -> Dict:
    """Compute subject-wise pending doubts, topic counts, and high-volume alerts."""
    subjects = db.query(Subject).order_by(Subject.name.asc()).all()
    alerts = []
    subject_stats = []

    total_doubts = db.query(func.count(Doubt.id)).scalar() or 0
    total_pending = db.query(func.count(Doubt.id)).filter(Doubt.status.in_(PENDING_STATUSES)).scalar() or 0
    total_unanswered = (
        db.query(func.count(Doubt.id))
        .filter(Doubt.status.in_(["pending", "waiting_for_teacher"]))
        .scalar() or 0
    )

    for subj in subjects:
        subj_total = db.query(func.count(Doubt.id)).filter(Doubt.subject_id == subj.id).scalar() or 0
        subj_pending = (
            db.query(func.count(Doubt.id))
            .filter(Doubt.subject_id == subj.id, Doubt.status.in_(PENDING_STATUSES))
            .scalar() or 0
        )
        subj_ai_answered = (
            db.query(func.count(Doubt.id))
            .filter(Doubt.subject_id == subj.id, Doubt.status == "ai_answered")
            .scalar() or 0
        )
        subj_teacher_answered = (
            db.query(func.count(Doubt.id))
            .filter(Doubt.subject_id == subj.id, Doubt.status == "teacher_answered")
            .scalar() or 0
        )
        subj_resolved = (
            db.query(func.count(Doubt.id))
            .filter(Doubt.subject_id == subj.id, Doubt.status == "resolved")
            .scalar() or 0
        )

        distinct_students_pending = (
            db.query(func.count(func.distinct(Doubt.student_id)))
            .filter(Doubt.subject_id == subj.id, Doubt.status.in_(PENDING_STATUSES))
            .scalar() or 0
        )

        topic_rows = (
            db.query(Doubt.topic, func.count(Doubt.id))
            .filter(Doubt.subject_id == subj.id, Doubt.status.in_(PENDING_STATUSES))
            .group_by(Doubt.topic)
            .order_by(func.count(Doubt.id).desc())
            .all()
        )
        top_topics = [{"topic": t or "General", "pending_count": c} for t, c in topic_rows]

        threshold = subj.pending_alert_threshold or 10
        exceeds = subj_pending >= threshold

        stat = {
            "subject_id": subj.id,
            "subject_name": subj.name,
            "slug": subj.slug,
            "color_hex": subj.color_hex,
            "total_doubts": subj_total,
            "pending_doubts": subj_pending,
            "ai_answered": subj_ai_answered,
            "teacher_answered": subj_teacher_answered,
            "resolved": subj_resolved,
            "students_waiting": distinct_students_pending,
            "threshold": threshold,
            "high_volume": exceeds,
            "top_topics": top_topics[:5],
        }
        subject_stats.append(stat)

        if exceeds:
            alert_msg = (
                f"High Doubt Volume Detected! {subj.name} has {subj_pending} pending doubts "
                f"(threshold: {threshold}). Consider organizing a live doubt-clearing session."
            )
            alerts.append({
                "subject_id": subj.id,
                "subject_name": subj.name,
                "pending_count": subj_pending,
                "threshold": threshold,
                "students_waiting": distinct_students_pending,
                "recommended_topics": [t["topic"] for t in top_topics[:4]],
                "message": alert_msg,
            })

    return {
        "total_doubts": total_doubts,
        "total_pending": total_pending,
        "total_unanswered": total_unanswered,
        "alerts": alerts,
        "subject_stats": subject_stats,
    }


def check_and_notify_high_volume(db: Session, subject_id: Optional[int]) -> Optional[str]:
    """Emit teacher alert notification when a subject reaches/exceeds its pending threshold."""
    if not subject_id:
        return None
    subj = db.query(Subject).filter(Subject.id == subject_id).first()
    if not subj:
        return None
    pending_count = (
        db.query(func.count(Doubt.id))
        .filter(Doubt.subject_id == subject_id, Doubt.status.in_(PENDING_STATUSES))
        .scalar() or 0
    )
    threshold = subj.pending_alert_threshold or 10
    if pending_count >= threshold:
        today_key = now_ist().strftime("%Y-%m-%d")
        # Dedupe per subject per day + threshold bucket so teachers aren't spammed every single doubt
        bucket = pending_count // max(1, (threshold // 2) or 1)
        msg = (
            f"High Doubt Volume Detected! {subj.name} has {pending_count} pending doubts "
            f"(threshold: {threshold}). Consider organizing a live doubt-clearing session."
        )
        notify_all_teachers(
            db,
            notification_type="high_doubt_volume",
            title=f"High Doubt Volume: {subj.name}",
            message=msg,
            related_entity_type="subject",
            related_entity_id=subj.id,
            dedupe_prefix=f"volume_alert:subj_{subj.id}:{today_key}:b{bucket}",
        )
        return msg
    return None


def cluster_similar_doubts(doubts: List[Doubt], threshold: float = 0.28) -> List[Dict]:
    """Group similar doubts together for teacher review & session resolution."""
    clusters: List[Dict] = []

    for d in doubts:
        d_text = f"{d.topic or ''} {d.title} {d.question_text} {d.extracted_ocr_text or ''}"
        placed = False
        for cluster in clusters:
            # Prefer same topic or strong textual similarity
            same_topic = (
                d.topic and cluster["topic"] and d.topic.strip().lower() == cluster["topic"].strip().lower()
            )
            sim = compute_similarity(d_text, cluster["representative_text"])
            if sim >= threshold or (same_topic and sim >= 0.14):
                cluster["doubts"].append(d)
                cluster["student_ids"].add(d.student_id)
                placed = True
                break
        if not placed:
            top_terms = tokenize(d.title or d.question_text)[:4]
            label = d.topic or (" ".join(w.capitalize() for w in top_terms) if top_terms else "General Doubt")
            clusters.append({
                "label": label,
                "topic": d.topic or "General",
                "representative_text": d_text,
                "doubts": [d],
                "student_ids": {d.student_id},
            })

    # Sort clusters largest first
    clusters.sort(key=lambda c: len(c["doubts"]), reverse=True)
    result = []
    for idx, c in enumerate(clusters, start=1):
        result.append({
            "cluster_id": idx,
            "label": c["label"],
            "topic": c["topic"],
            "doubt_count": len(c["doubts"]),
            "student_count": len(c["student_ids"]),
            "doubt_ids": [d.id for d in c["doubts"]],
            "doubts": [
                {
                    "id": d.id,
                    "title": d.title,
                    "question_text": d.question_text[:280],
                    "topic": d.topic,
                    "status": d.status,
                    "student_id": d.student_id,
                    "created_at": d.created_at.isoformat(),
                }
                for d in c["doubts"]
            ],
        })
    return result


def find_similar_doubts(db: Session, query_text: str, subject_id: Optional[int] = None, exclude_id: Optional[int] = None, limit: int = 5) -> List[Dict]:
    q = db.query(Doubt)
    if subject_id:
        q = q.filter(Doubt.subject_id == subject_id)
    if exclude_id:
        q = q.filter(Doubt.id != exclude_id)
    candidates = q.order_by(Doubt.created_at.desc()).limit(150).all()

    scored = []
    for cand in candidates:
        cand_text = f"{cand.topic or ''} {cand.title} {cand.question_text} {cand.extracted_ocr_text or ''}"
        sim = compute_similarity(query_text, cand_text)
        if sim >= 0.20:
            scored.append((sim, cand))
    scored.sort(key=lambda x: x[0], reverse=True)
    return [
        {
            "id": d.id,
            "title": d.title,
            "topic": d.topic,
            "status": d.status,
            "similarity": round(sim, 2),
            "subject_name": d.subject.name if d.subject else None,
            "created_at": d.created_at.isoformat(),
        }
        for sim, d in scored[:limit]
    ]
