from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from app.config import settings

router = APIRouter(prefix="/api/uploads", tags=["Uploads"])


@router.get("/{stored_filename}")
def serve_uploaded_file(stored_filename: str):
    # Prevent path traversal strictly
    safe_name = Path(stored_filename).name
    if safe_name != stored_filename or ".." in stored_filename:
        raise HTTPException(status_code=400, detail="Invalid filename.")
    target = settings.upload_path / safe_name
    if not target.exists() or not target.is_file():
        raise HTTPException(status_code=404, detail="File not found.")
    return FileResponse(path=str(target), filename=safe_name)
