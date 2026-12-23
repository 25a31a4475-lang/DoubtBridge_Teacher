from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    JSON,
    Numeric,
    String,
    Text,
    Time,
    UniqueConstraint,
)
from sqlalchemy.dialects.mysql import INTEGER as MYSQL_INT, LONGTEXT, TINYINT
from sqlalchemy.orm import relationship

from app.database import Base, now_ist


def UInt():
    return Integer().with_variant(MYSQL_INT(unsigned=True), "mysql")


class User(Base):
    __tablename__ = "users"

    id = Column(UInt(), primary_key=True, autoincrement=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(191), nullable=False, unique=True, index=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(Enum("student", "teacher", name="user_role"), nullable=False, index=True)
    phone = Column(String(30), nullable=True)
    avatar_url = Column(String(500), nullable=True)
    preferred_language = Column(Enum("en", "te", name="lang_enum"), nullable=False, default="en")
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime, nullable=False, default=now_ist)
    updated_at = Column(DateTime, nullable=False, default=now_ist, onupdate=now_ist)

    student_profile = relationship("StudentProfile", back_populates="user", uselist=False, cascade="all, delete-orphan")
    teacher_profile = relationship("TeacherProfile", back_populates="user", uselist=False, cascade="all, delete-orphan")


class StudentProfile(Base):
    __tablename__ = "student_profiles"

    id = Column(UInt(), primary_key=True, autoincrement=True)
    user_id = Column(UInt(), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True)
    roll_number = Column(String(60), nullable=True)
    grade_level = Column(String(60), nullable=True, default="Undergraduate")
    institution = Column(String(160), nullable=True)
    stream = Column(String(80), nullable=True)
    bio = Column(Text, nullable=True)
    created_at = Column(DateTime, nullable=False, default=now_ist)
    updated_at = Column(DateTime, nullable=False, default=now_ist, onupdate=now_ist)

    user = relationship("User", back_populates="student_profile")


class TeacherProfile(Base):
    __tablename__ = "teacher_profiles"

    id = Column(UInt(), primary_key=True, autoincrement=True)
    user_id = Column(UInt(), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True)
    employee_id = Column(String(60), nullable=True)
    department = Column(String(120), nullable=True)
    specialization = Column(String(160), nullable=True)
    qualification = Column(String(160), nullable=True)
    years_experience = Column(UInt(), nullable=True, default=0)
    alert_threshold_default = Column(UInt(), nullable=False, default=10)
    bio = Column(Text, nullable=True)
    created_at = Column(DateTime, nullable=False, default=now_ist)
    updated_at = Column(DateTime, nullable=False, default=now_ist, onupdate=now_ist)

    user = relationship("User", back_populates="teacher_profile")


class Subject(Base):
    __tablename__ = "subjects"

    id = Column(UInt(), primary_key=True, autoincrement=True)
    name = Column(String(100), nullable=False, unique=True)
    slug = Column(String(100), nullable=False, unique=True)
    description = Column(String(500), nullable=True)
    color_hex = Column(String(16), nullable=False, default="#2563EB")
    icon_name = Column(String(50), nullable=False, default="BookOpen")
    default_topics_json = Column(JSON, nullable=True)
    pending_alert_threshold = Column(UInt(), nullable=False, default=10)
    created_at = Column(DateTime, nullable=False, default=now_ist)
    updated_at = Column(DateTime, nullable=False, default=now_ist, onupdate=now_ist)


class Doubt(Base):
    __tablename__ = "doubts"
    __table_args__ = (
        Index("idx_doubts_student", "student_id"),
        Index("idx_doubts_subject", "subject_id"),
        Index("idx_doubts_status", "status"),
        Index("idx_doubts_topic", "topic"),
        Index("idx_doubts_created", "created_at"),
        Index("idx_doubts_similarity", "similarity_group_key"),
    )

    id = Column(UInt(), primary_key=True, autoincrement=True)
    student_id = Column(UInt(), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    subject_id = Column(UInt(), ForeignKey("subjects.id", ondelete="SET NULL"), nullable=True)
    topic = Column(String(160), nullable=True)
    title = Column(String(255), nullable=False)
    question_text = Column(Text().with_variant(LONGTEXT, "mysql"), nullable=False)
    extracted_ocr_text = Column(Text().with_variant(LONGTEXT, "mysql"), nullable=True)
    input_type = Column(Enum("text", "image", "voice", name="doubt_input_type"), nullable=False, default="text")
    voice_language = Column(Enum("en", "te", name="voice_lang_enum"), nullable=True)
    status = Column(
        Enum(
            "pending",
            "ai_answered",
            "waiting_for_teacher",
            "teacher_answered",
            "waiting_for_session",
            "resolved",
            name="doubt_status",
        ),
        nullable=False,
        default="pending",
    )
    ai_classified_subject = Column(String(100), nullable=True)
    ai_classified_topic = Column(String(160), nullable=True)
    ai_confidence = Column(Enum("high", "medium", "low", "unavailable", name="ai_confidence_enum"), nullable=True)
    escalated_to_teacher = Column(Boolean, nullable=False, default=False)
    escalation_reason = Column(String(500), nullable=True)
    similarity_group_key = Column(String(120), nullable=True)
    view_count = Column(UInt(), nullable=False, default=0)
    is_faq = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime, nullable=False, default=now_ist)
    updated_at = Column(DateTime, nullable=False, default=now_ist, onupdate=now_ist)
    resolved_at = Column(DateTime, nullable=True)

    student = relationship("User", foreign_keys=[student_id])
    subject = relationship("Subject", foreign_keys=[subject_id])
    answers = relationship("Answer", back_populates="doubt", cascade="all, delete-orphan", order_by="Answer.created_at.desc()")
    conversation = relationship("Conversation", back_populates="doubt", uselist=False, cascade="all, delete-orphan")
    files = relationship("UploadedFile", back_populates="doubt", cascade="all, delete-orphan")


class Answer(Base):
    __tablename__ = "answers"
    __table_args__ = (
        Index("idx_answers_doubt", "doubt_id"),
        Index("idx_answers_author", "author_type"),
        Index("idx_answers_teacher", "teacher_id"),
    )

    id = Column(UInt(), primary_key=True, autoincrement=True)
    doubt_id = Column(UInt(), ForeignKey("doubts.id", ondelete="CASCADE"), nullable=False)
    author_type = Column(Enum("ai", "teacher", name="answer_author_type"), nullable=False)
    teacher_id = Column(UInt(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    content = Column(Text().with_variant(LONGTEXT, "mysql"), nullable=False)
    step_by_step = Column(Text().with_variant(LONGTEXT, "mysql"), nullable=True)
    example_text = Column(Text().with_variant(LONGTEXT, "mysql"), nullable=True)
    telugu_explanation = Column(Text().with_variant(LONGTEXT, "mysql"), nullable=True)
    practice_questions = Column(Text().with_variant(LONGTEXT, "mysql"), nullable=True)
    ai_model = Column(String(100), nullable=True)
    ai_confidence_score = Column(Numeric(4, 2), nullable=True)
    is_primary = Column(Boolean, nullable=False, default=True)
    is_session_solution = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime, nullable=False, default=now_ist)
    updated_at = Column(DateTime, nullable=False, default=now_ist, onupdate=now_ist)

    doubt = relationship("Doubt", back_populates="answers")
    teacher = relationship("User", foreign_keys=[teacher_id])
    attachments = relationship("UploadedFile", back_populates="answer", cascade="all, delete-orphan")


class Conversation(Base):
    __tablename__ = "conversations"

    id = Column(UInt(), primary_key=True, autoincrement=True)
    doubt_id = Column(UInt(), ForeignKey("doubts.id", ondelete="CASCADE"), nullable=False, unique=True)
    student_id = Column(UInt(), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    last_message_at = Column(DateTime, nullable=False, default=now_ist)
    created_at = Column(DateTime, nullable=False, default=now_ist)

    doubt = relationship("Doubt", back_populates="conversation")
    messages = relationship("ConversationMessage", back_populates="conversation", cascade="all, delete-orphan", order_by="ConversationMessage.created_at.asc(), ConversationMessage.id.asc()")


class ConversationMessage(Base):
    __tablename__ = "conversation_messages"

    id = Column(UInt(), primary_key=True, autoincrement=True)
    conversation_id = Column(UInt(), ForeignKey("conversations.id", ondelete="CASCADE"), nullable=False, index=True)
    sender_role = Column(Enum("student", "ai", "teacher", "system", name="msg_sender_role"), nullable=False)
    sender_user_id = Column(UInt(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    action_type = Column(String(60), nullable=True)
    content = Column(Text().with_variant(LONGTEXT, "mysql"), nullable=False)
    language = Column(Enum("en", "te", name="msg_lang_enum"), nullable=False, default="en")
    created_at = Column(DateTime, nullable=False, default=now_ist, index=True)

    conversation = relationship("Conversation", back_populates="messages")
    sender = relationship("User", foreign_keys=[sender_user_id])


class UploadedFile(Base):
    __tablename__ = "uploaded_files"

    id = Column(UInt(), primary_key=True, autoincrement=True)
    uploaded_by = Column(UInt(), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    doubt_id = Column(UInt(), ForeignKey("doubts.id", ondelete="CASCADE"), nullable=True, index=True)
    answer_id = Column(UInt(), ForeignKey("answers.id", ondelete="CASCADE"), nullable=True, index=True)
    purpose = Column(Enum("doubt_image", "teacher_attachment", "avatar", name="upload_purpose"), nullable=False, default="doubt_image")
    original_filename = Column(String(255), nullable=False)
    stored_filename = Column(String(255), nullable=False, unique=True)
    mime_type = Column(String(120), nullable=False)
    file_size_bytes = Column(UInt(), nullable=False)
    created_at = Column(DateTime, nullable=False, default=now_ist)

    doubt = relationship("Doubt", back_populates="files")
    answer = relationship("Answer", back_populates="attachments")


class Notification(Base):
    __tablename__ = "notifications"
    __table_args__ = (
        Index("idx_notifications_user_read", "user_id", "is_read"),
        Index("idx_notifications_created", "created_at"),
    )

    id = Column(UInt(), primary_key=True, autoincrement=True)
    user_id = Column(UInt(), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    notification_type = Column(String(80), nullable=False)
    title = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)
    related_entity_type = Column(String(60), nullable=True)
    related_entity_id = Column(UInt(), nullable=True)
    dedupe_key = Column(String(191), nullable=True, unique=True)
    is_read = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime, nullable=False, default=now_ist)
    read_at = Column(DateTime, nullable=True)


class DoubtSession(Base):
    __tablename__ = "doubt_sessions"
    __table_args__ = (
        Index("idx_sessions_subject", "subject_id"),
        Index("idx_sessions_teacher", "teacher_id"),
        Index("idx_sessions_date", "session_date", "start_time"),
        Index("idx_sessions_status", "status"),
    )

    id = Column(UInt(), primary_key=True, autoincrement=True)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    subject_id = Column(UInt(), ForeignKey("subjects.id", ondelete="RESTRICT"), nullable=False)
    teacher_id = Column(UInt(), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    session_date = Column(Date, nullable=False)
    start_time = Column(Time, nullable=False)
    end_time = Column(Time, nullable=False)
    meeting_mode = Column(Enum("online", "classroom", "hybrid", name="meeting_mode_enum"), nullable=False, default="online")
    meeting_link = Column(String(500), nullable=True)
    classroom_location = Column(String(255), nullable=True)
    visibility = Column(Enum("all_students", "selected_students", name="session_visibility_enum"), nullable=False, default="all_students")
    status = Column(
        Enum(
            "scheduled",
            "registration_open",
            "starting_soon",
            "live",
            "completed",
            "cancelled",
            name="session_status_enum",
        ),
        nullable=False,
        default="registration_open",
    )
    max_students = Column(UInt(), nullable=True)
    pending_doubts_snapshot = Column(UInt(), nullable=False, default=0)
    session_notes = Column(Text().with_variant(LONGTEXT, "mysql"), nullable=True)
    cancellation_reason = Column(String(500), nullable=True)
    created_at = Column(DateTime, nullable=False, default=now_ist)
    updated_at = Column(DateTime, nullable=False, default=now_ist, onupdate=now_ist)

    subject = relationship("Subject", foreign_keys=[subject_id])
    teacher = relationship("User", foreign_keys=[teacher_id])
    topics = relationship("SessionTopic", back_populates="session", cascade="all, delete-orphan")
    registrations = relationship("SessionRegistration", back_populates="session", cascade="all, delete-orphan")
    attendance = relationship("SessionAttendance", back_populates="session", cascade="all, delete-orphan")
    session_doubts = relationship("SessionDoubt", back_populates="session", cascade="all, delete-orphan")
    materials = relationship("SessionMaterial", back_populates="session", cascade="all, delete-orphan")


class SessionTopic(Base):
    __tablename__ = "session_topics"
    __table_args__ = (UniqueConstraint("session_id", "topic_name", name="uq_session_topic"),)

    id = Column(UInt(), primary_key=True, autoincrement=True)
    session_id = Column(UInt(), ForeignKey("doubt_sessions.id", ondelete="CASCADE"), nullable=False)
    topic_name = Column(String(160), nullable=False)

    session = relationship("DoubtSession", back_populates="topics")


class SessionRegistration(Base):
    __tablename__ = "session_registrations"
    __table_args__ = (UniqueConstraint("session_id", "student_id", name="uq_session_student"),)

    id = Column(UInt(), primary_key=True, autoincrement=True)
    session_id = Column(UInt(), ForeignKey("doubt_sessions.id", ondelete="CASCADE"), nullable=False)
    student_id = Column(UInt(), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    status = Column(Enum("invited", "registered", "cancelled", name="reg_status_enum"), nullable=False, default="registered")
    registered_at = Column(DateTime, nullable=False, default=now_ist)
    updated_at = Column(DateTime, nullable=False, default=now_ist, onupdate=now_ist)

    session = relationship("DoubtSession", back_populates="registrations")
    student = relationship("User", foreign_keys=[student_id])


class SessionAttendance(Base):
    __tablename__ = "session_attendance"
    __table_args__ = (UniqueConstraint("session_id", "student_id", name="uq_attendance_session_student"),)

    id = Column(UInt(), primary_key=True, autoincrement=True)
    session_id = Column(UInt(), ForeignKey("doubt_sessions.id", ondelete="CASCADE"), nullable=False)
    student_id = Column(UInt(), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    attendance_status = Column(Enum("present", "absent", name="attendance_status_enum"), nullable=False)
    marked_by = Column(UInt(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    remarks = Column(String(255), nullable=True)
    marked_at = Column(DateTime, nullable=False, default=now_ist, onupdate=now_ist)

    session = relationship("DoubtSession", back_populates="attendance")
    student = relationship("User", foreign_keys=[student_id])


class SessionDoubt(Base):
    __tablename__ = "session_doubts"
    __table_args__ = (UniqueConstraint("session_id", "doubt_id", name="uq_session_doubt"),)

    id = Column(UInt(), primary_key=True, autoincrement=True)
    session_id = Column(UInt(), ForeignKey("doubt_sessions.id", ondelete="CASCADE"), nullable=False)
    doubt_id = Column(UInt(), ForeignKey("doubts.id", ondelete="CASCADE"), nullable=False)
    cluster_label = Column(String(160), nullable=True)
    selected_for_discussion = Column(Boolean, nullable=False, default=True)
    discussed = Column(Boolean, nullable=False, default=False)
    teacher_solution = Column(Text().with_variant(LONGTEXT, "mysql"), nullable=True)
    added_at = Column(DateTime, nullable=False, default=now_ist)
    updated_at = Column(DateTime, nullable=False, default=now_ist, onupdate=now_ist)

    session = relationship("DoubtSession", back_populates="session_doubts")
    doubt = relationship("Doubt", foreign_keys=[doubt_id])


class SessionMaterial(Base):
    __tablename__ = "session_materials"

    id = Column(UInt(), primary_key=True, autoincrement=True)
    session_id = Column(UInt(), ForeignKey("doubt_sessions.id", ondelete="CASCADE"), nullable=False)
    uploaded_by = Column(UInt(), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title = Column(String(255), nullable=False)
    original_filename = Column(String(255), nullable=False)
    stored_filename = Column(String(255), nullable=False, unique=True)
    mime_type = Column(String(120), nullable=False)
    file_size_bytes = Column(UInt(), nullable=False)
    created_at = Column(DateTime, nullable=False, default=now_ist)

    session = relationship("DoubtSession", back_populates="materials")


class StudentFeedback(Base):
    __tablename__ = "student_feedback"
    __table_args__ = (
        UniqueConstraint("student_id", "doubt_id", "answer_id", name="uq_feedback_student_doubt"),
        CheckConstraint("rating BETWEEN 1 AND 5", name="chk_feedback_rating"),
    )

    id = Column(UInt(), primary_key=True, autoincrement=True)
    student_id = Column(UInt(), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    doubt_id = Column(UInt(), ForeignKey("doubts.id", ondelete="CASCADE"), nullable=False)
    answer_id = Column(UInt(), ForeignKey("answers.id", ondelete="SET NULL"), nullable=True)
    rating = Column(Integer().with_variant(TINYINT(unsigned=True), "mysql"), nullable=False)
    is_helpful = Column(Boolean, nullable=False, default=True)
    comment = Column(Text, nullable=True)
    created_at = Column(DateTime, nullable=False, default=now_ist)


class SavedAnswer(Base):
    __tablename__ = "saved_answers"
    __table_args__ = (UniqueConstraint("student_id", "doubt_id", name="uq_saved_student_doubt"),)

    id = Column(UInt(), primary_key=True, autoincrement=True)
    student_id = Column(UInt(), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    doubt_id = Column(UInt(), ForeignKey("doubts.id", ondelete="CASCADE"), nullable=False)
    answer_id = Column(UInt(), ForeignKey("answers.id", ondelete="SET NULL"), nullable=True)
    note = Column(String(500), nullable=True)
    created_at = Column(DateTime, nullable=False, default=now_ist)
