import io
import uuid
from pathlib import Path
from typing import Tuple

from fastapi import HTTPException, UploadFile, status
from PIL import Image

from app.config import settings

ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_IMAGE_MIMES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}

ALLOWED_DOC_EXTENSIONS = ALLOWED_IMAGE_EXTENSIONS | {".pdf", ".txt", ".doc", ".docx", ".ppt", ".pptx"}
ALLOWED_DOC_MIMES = ALLOWED_IMAGE_MIMES | {
    "application/pdf",
    "text/plain",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
}


def _safe_ext(filename: str) -> str:
    return Path(filename or "").suffix.lower()


async def save_validated_image(upload: UploadFile) -> Tuple[str, str, str, int]:
    """Validate JPG/JPEG/PNG/WEBP image via extension, mime, size, and PIL verification."""
    orig_name = Path(upload.filename or "upload.png").name
    ext = _safe_ext(orig_name)
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid image format. Only JPG, JPEG, PNG, and WEBP files are allowed.",
        )

    mime = (upload.content_type or "").lower()
    if mime and mime not in ALLOWED_IMAGE_MIMES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid image MIME type. Only JPG, JPEG, PNG, and WEBP are allowed.",
        )

    data = await upload.read()
    if not data:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
    if len(data) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File size exceeds the {settings.max_upload_size_mb} MB limit.",
        )

    try:
        with Image.open(io.BytesIO(data)) as img:
            img.verify()
            fmt = (img.format or "").upper()
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is not a valid readable image.",
        )

    fmt_to_mime = {
        "JPEG": "image/jpeg",
        "JPG": "image/jpeg",
        "PNG": "image/png",
        "WEBP": "image/webp",
    }
    if fmt not in fmt_to_mime:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported image encoding. Please upload JPG, JPEG, PNG, or WEBP.",
        )

    stored_name = f"{uuid.uuid4().hex}{ext}"
    target = settings.upload_path / stored_name
    target.write_bytes(data)
    return orig_name, stored_name, fmt_to_mime[fmt], len(data)


async def save_validated_material(upload: UploadFile) -> Tuple[str, str, str, int]:
    """Validate supporting teacher attachments / session materials (images, PDF, docs)."""
    orig_name = Path(upload.filename or "material").name
    ext = _safe_ext(orig_name)
    if ext not in ALLOWED_DOC_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file type. Allowed: JPG, JPEG, PNG, WEBP, PDF, TXT, DOC, DOCX, PPT, PPTX.",
        )

    data = await upload.read()
    if not data:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
    if len(data) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File size exceeds the {settings.max_upload_size_mb} MB limit.",
        )

    # Verify magic bytes for PDF and images
    if ext == ".pdf" and not data.startswith(b"%PDF"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="File does not appear to be a valid PDF.")
    if ext in ALLOWED_IMAGE_EXTENSIONS:
        try:
            with Image.open(io.BytesIO(data)) as img:
                img.verify()
        except Exception:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid image file.")

    mime = upload.content_type or "application/octet-stream"
    if ext == ".pdf":
        mime = "application/pdf"
    elif ext in {".jpg", ".jpeg"}:
        mime = "image/jpeg"
    elif ext == ".png":
        mime = "image/png"
    elif ext == ".webp":
        mime = "image/webp"

    stored_name = f"{uuid.uuid4().hex}{ext}"
    target = settings.upload_path / stored_name
    target.write_bytes(data)
    return orig_name, stored_name, mime, len(data)
