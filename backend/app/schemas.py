from datetime import date, datetime, time
from typing import List, Literal, Optional

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator


# --- Auth ---
class StudentRegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)
    phone: Optional[str] = Field(None, max_length=30)
    preferred_language: Literal["en", "te"] = "en"
    roll_number: Optional[str] = Field(None, max_length=60)
    grade_level: Optional[str] = Field("Undergraduate", max_length=60)
    institution: Optional[str] = Field(None, max_length=160)
    stream: Optional[str] = Field(None, max_length=80)


class TeacherRegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)
    phone: Optional[str] = Field(None, max_length=30)
    preferred_language: Literal["en", "te"] = "en"
    employee_id: Optional[str] = Field(None, max_length=60)
    department: Optional[str] = Field(None, max_length=120)
    specialization: Optional[str] = Field(None, max_length=160)
    qualification: Optional[str] = Field(None, max_length=160)
    years_experience: Optional[int] = Field(0, ge=0, le=60)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1)
    expected_role: Optional[Literal["student", "teacher"]] = None


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=120)
    phone: Optional[str] = Field(None, max_length=30)
    preferred_language: Optional[Literal["en", "te"]] = None
    # Student fields
    roll_number: Optional[str] = Field(None, max_length=60)
    grade_level: Optional[str] = Field(None, max_length=60)
    institution: Optional[str] = Field(None, max_length=160)
    stream: Optional[str] = Field(None, max_length=80)
    # Teacher fields
    employee_id: Optional[str] = Field(None, max_length=60)
    department: Optional[str] = Field(None, max_length=120)
    specialization: Optional[str] = Field(None, max_length=160)
    qualification: Optional[str] = Field(None, max_length=160)
    years_experience: Optional[int] = Field(None, ge=0, le=60)
    alert_threshold_default: Optional[int] = Field(None, ge=1, le=500)
    bio: Optional[str] = Field(None, max_length=1000)


# --- Doubts ---
class DoubtTextCreate(BaseModel):
    subject_id: Optional[int] = None
    topic: Optional[str] = Field(None, max_length=160)
    title: Optional[str] = Field(None, max_length=255)
    question_text: str = Field(..., min_length=5, max_length=10000)
    input_type: Literal["text", "voice"] = "text"
    voice_language: Optional[Literal["en", "te"]] = None
    request_ai: bool = True


class FollowUpRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=5000)
    language: Literal["en", "te"] = "en"


class AIActionRequest(BaseModel):
    action: Literal[
        "explain_again",
        "explain_telugu",
        "give_example",
        "step_by_step",
        "practice_questions",
    ]


class EscalateDoubtRequest(BaseModel):
    reason: Optional[str] = Field(None, max_length=500)


class FeedbackCreate(BaseModel):
    answer_id: Optional[int] = None
    rating: int = Field(..., ge=1, le=5)
    is_helpful: bool = True
    comment: Optional[str] = Field(None, max_length=1000)


class BookmarkRequest(BaseModel):
    answer_id: Optional[int] = None
    note: Optional[str] = Field(None, max_length=500)


# --- Teacher ---
class ThresholdUpdateRequest(BaseModel):
    pending_alert_threshold: int = Field(..., ge=1, le=500)


class DoubtStatusUpdateRequest(BaseModel):
    status: Literal[
        "pending",
        "ai_answered",
        "waiting_for_teacher",
        "teacher_answered",
        "waiting_for_session",
        "resolved",
    ]


# --- Sessions ---
class SessionCreateRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=255)
    description: Optional[str] = Field(None, max_length=3000)
    subject_id: int
    topics: List[str] = Field(default_factory=list)
    session_date: date
    start_time: time
    end_time: time
    meeting_mode: Literal["online", "classroom", "hybrid"] = "online"
    meeting_link: Optional[str] = Field(None, max_length=500)
    classroom_location: Optional[str] = Field(None, max_length=255)
    visibility: Literal["all_students", "selected_students"] = "all_students"
    target_student_ids: List[int] = Field(default_factory=list)
    max_students: Optional[int] = Field(None, ge=1, le=2000)
    selected_doubt_ids: List[int] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_times(self):
        from app.database import now_ist

        if self.end_time <= self.start_time:
            raise ValueError("Session end time must be later than start time.")
        start_dt = datetime.combine(self.session_date, self.start_time)
        if start_dt < now_ist():
            raise ValueError("Cannot schedule a session in the past (Asia/Kolkata time).")
        if self.meeting_mode == "online" and not (self.meeting_link and self.meeting_link.strip()):
            raise ValueError("Please provide a meeting link for an online session.")
        if self.meeting_mode == "classroom" and not (self.classroom_location and self.classroom_location.strip()):
            raise ValueError("Please provide a classroom location for an in-person session.")
        if self.meeting_link and not (
            self.meeting_link.startswith("http://") or self.meeting_link.startswith("https://")
        ):
            raise ValueError("Meeting link must start with http:// or https://")
        return self


class SessionUpdateRequest(BaseModel):
    title: Optional[str] = Field(None, min_length=3, max_length=255)
    description: Optional[str] = Field(None, max_length=3000)
    topics: Optional[List[str]] = None
    session_date: Optional[date] = None
    start_time: Optional[time] = None
    end_time: Optional[time] = None
    meeting_mode: Optional[Literal["online", "classroom", "hybrid"]] = None
    meeting_link: Optional[str] = Field(None, max_length=500)
    classroom_location: Optional[str] = Field(None, max_length=255)
    max_students: Optional[int] = Field(None, ge=1, le=2000)
    session_notes: Optional[str] = Field(None, max_length=10000)
    status: Optional[Literal["scheduled", "registration_open", "completed", "cancelled"]] = None
    cancellation_reason: Optional[str] = Field(None, max_length=500)


class AttendanceItem(BaseModel):
    student_id: int
    attendance_status: Literal["present", "absent"]
    remarks: Optional[str] = Field(None, max_length=255)


class AttendanceBulkRequest(BaseModel):
    records: List[AttendanceItem]


class SessionDoubtLinkRequest(BaseModel):
    doubt_ids: List[int] = Field(..., min_length=1)


class SessionDoubtSolutionRequest(BaseModel):
    teacher_solution: str = Field(..., min_length=2, max_length=10000)
    discussed: bool = True
    mark_resolved: bool = False
