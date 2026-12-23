from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models import StudentProfile, TeacherProfile, User
from app.schemas import (
    LoginRequest,
    ProfileUpdateRequest,
    StudentRegisterRequest,
    TeacherRegisterRequest,
)
from app.security import create_access_token, get_current_user, hash_password, verify_password

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


def serialize_user(user: User) -> dict:
    data = {
        "id": user.id,
        "full_name": user.full_name,
        "email": user.email,
        "role": user.role,
        "phone": user.phone,
        "avatar_url": user.avatar_url,
        "preferred_language": user.preferred_language,
        "created_at": user.created_at.isoformat() if user.created_at else None,
    }
    if user.role == "student" and user.student_profile:
        sp = user.student_profile
        data["profile"] = {
            "roll_number": sp.roll_number,
            "grade_level": sp.grade_level,
            "institution": sp.institution,
            "stream": sp.stream,
            "bio": sp.bio,
        }
    elif user.role == "teacher" and user.teacher_profile:
        tp = user.teacher_profile
        data["profile"] = {
            "employee_id": tp.employee_id,
            "department": tp.department,
            "specialization": tp.specialization,
            "qualification": tp.qualification,
            "years_experience": tp.years_experience,
            "alert_threshold_default": tp.alert_threshold_default,
            "bio": tp.bio,
        }
    else:
        data["profile"] = {}
    return data


@router.post("/register/student", status_code=status.HTTP_201_CREATED)
def register_student(payload: StudentRegisterRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        )

    user = User(
        full_name=payload.full_name.strip(),
        email=email,
        password_hash=hash_password(payload.password),
        role="student",
        phone=payload.phone.strip() if payload.phone else None,
        preferred_language=payload.preferred_language,
    )
    db.add(user)
    db.flush()

    profile = StudentProfile(
        user_id=user.id,
        roll_number=payload.roll_number,
        grade_level=payload.grade_level,
        institution=payload.institution,
        stream=payload.stream,
    )
    db.add(profile)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.role, user.email)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": serialize_user(user),
    }


@router.post("/register/teacher", status_code=status.HTTP_201_CREATED)
def register_teacher(payload: TeacherRegisterRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        )

    user = User(
        full_name=payload.full_name.strip(),
        email=email,
        password_hash=hash_password(payload.password),
        role="teacher",
        phone=payload.phone.strip() if payload.phone else None,
        preferred_language=payload.preferred_language,
    )
    db.add(user)
    db.flush()

    profile = TeacherProfile(
        user_id=user.id,
        employee_id=payload.employee_id,
        department=payload.department,
        specialization=payload.specialization,
        qualification=payload.qualification,
        years_experience=payload.years_experience or 0,
        alert_threshold_default=settings.default_doubt_alert_threshold,
    )
    db.add(profile)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.role, user.email)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": serialize_user(user),
    }


@router.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email, User.is_active == True).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if payload.expected_role and user.role != payload.expected_role:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"This account is registered as a {user.role}. Please use the {user.role.capitalize()} Login portal.",
        )

    token = create_access_token(user.id, user.role, user.email)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": serialize_user(user),
    }


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user)):
    return serialize_user(current_user)


@router.put("/profile")
def update_profile(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        current_user.phone = payload.phone.strip() or None
    if payload.preferred_language is not None:
        current_user.preferred_language = payload.preferred_language

    if current_user.role == "student":
        sp = current_user.student_profile
        if not sp:
            sp = StudentProfile(user_id=current_user.id)
            db.add(sp)
        for field in ("roll_number", "grade_level", "institution", "stream", "bio"):
            val = getattr(payload, field)
            if val is not None:
                setattr(sp, field, val)
    elif current_user.role == "teacher":
        tp = current_user.teacher_profile
        if not tp:
            tp = TeacherProfile(user_id=current_user.id)
            db.add(tp)
        for field in (
            "employee_id",
            "department",
            "specialization",
            "qualification",
            "years_experience",
            "alert_threshold_default",
            "bio",
        ):
            val = getattr(payload, field)
            if val is not None:
                setattr(tp, field, val)

    db.commit()
    db.refresh(current_user)
    return serialize_user(current_user)
