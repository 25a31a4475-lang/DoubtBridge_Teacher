import logging
import smtplib
from email.message import EmailMessage
from typing import Iterable, Optional

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.models import Notification, User

logger = logging.getLogger(__name__)


def _send_email_if_configured(to_email: str, subject: str, body: str) -> bool:
    if not settings.smtp_host or not settings.smtp_from:
        return False
    try:
        msg = EmailMessage()
        msg["Subject"] = f"[Doubt Bridge] {subject}"
        msg["From"] = settings.smtp_from
        msg["To"] = to_email
        msg.set_content(body)
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as server:
            if settings.smtp_use_tls:
                server.starttls()
            if settings.smtp_user and settings.smtp_password:
                server.login(settings.smtp_user, settings.smtp_password)
            server.send_message(msg)
        return True
    except Exception as exc:
        logger.warning("Optional SMTP email send failed for %s: %s", to_email, exc)
        return False


def create_notification(
    db: Session,
    user_id: int,
    notification_type: str,
    title: str,
    message: str,
    related_entity_type: Optional[str] = None,
    related_entity_id: Optional[int] = None,
    dedupe_key: Optional[str] = None,
    send_email: bool = False,
) -> Optional[Notification]:
    if dedupe_key:
        existing = db.query(Notification).filter(Notification.dedupe_key == dedupe_key).first()
        if existing:
            return None

    notif = Notification(
        user_id=user_id,
        notification_type=notification_type,
        title=title[:255],
        message=message,
        related_entity_type=related_entity_type,
        related_entity_id=related_entity_id,
        dedupe_key=dedupe_key,
        is_read=False,
    )
    try:
        with db.begin_nested():
            db.add(notif)
            db.flush()
    except IntegrityError:
        return None

    if send_email:
        user = db.query(User).filter(User.id == user_id).first()
        if user and user.email:
            _send_email_if_configured(user.email, title, message)
    return notif


def notify_all_teachers(
    db: Session,
    notification_type: str,
    title: str,
    message: str,
    related_entity_type: Optional[str] = None,
    related_entity_id: Optional[int] = None,
    dedupe_prefix: Optional[str] = None,
) -> int:
    teachers = db.query(User.id).filter(User.role == "teacher", User.is_active == True).all()
    count = 0
    for (teacher_id,) in teachers:
        dkey = f"{dedupe_prefix}:user_{teacher_id}" if dedupe_prefix else None
        if create_notification(
            db,
            user_id=teacher_id,
            notification_type=notification_type,
            title=title,
            message=message,
            related_entity_type=related_entity_type,
            related_entity_id=related_entity_id,
            dedupe_key=dkey,
        ):
            count += 1
    return count


def notify_students(
    db: Session,
    student_ids: Iterable[int],
    notification_type: str,
    title: str,
    message: str,
    related_entity_type: Optional[str] = None,
    related_entity_id: Optional[int] = None,
    dedupe_prefix: Optional[str] = None,
    send_email: bool = False,
) -> int:
    count = 0
    for sid in set(student_ids):
        dkey = f"{dedupe_prefix}:user_{sid}" if dedupe_prefix else None
        if create_notification(
            db,
            user_id=sid,
            notification_type=notification_type,
            title=title,
            message=message,
            related_entity_type=related_entity_type,
            related_entity_id=related_entity_id,
            dedupe_key=dkey,
            send_email=send_email,
        ):
            count += 1
    return count
