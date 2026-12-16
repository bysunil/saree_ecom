from pathlib import Path
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel

from app.api.deps import get_current_user
from app.models import User, UserRole
from app.services.media_optimizer import optimize_image_lossless
from app.services.storage_service import LOCAL_MEDIA_DIR, StorageService

router = APIRouter(tags=["media"])

ALLOWED_FOLDERS = {"bespoke", "sarees", "banners"}
ADMIN_ONLY_FOLDERS = {"sarees", "banners"}
ADMIN_ROLES = {UserRole.DESIGNER, UserRole.OPS_ADMIN, UserRole.SUPER_ADMIN}
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".mp4", ".mov", ".webm"}
MAX_UPLOAD_BYTES = 15 * 1024 * 1024  # 15 MB


def _validate_upload_request(user: User, folder: str, filename: str) -> str:
    clean_folder = folder.strip().lower()
    if clean_folder not in ALLOWED_FOLDERS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid upload folder",
        )
    if clean_folder in ADMIN_ONLY_FOLDERS and user.role not in ADMIN_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only atelier staff can upload catalog or banner media",
        )
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file type: {ext or 'none'}",
        )
    return clean_folder


class PresignRequest(BaseModel):
    filename: str
    content_type: str = "image/jpeg"
    folder: str = "bespoke"


@router.post("/media/presign")
async def presign_media_upload(
    payload: PresignRequest,
    user: User = Depends(get_current_user),
):
    clean_folder = _validate_upload_request(user, payload.folder, payload.filename)
    storage = StorageService()
    return storage.create_presigned_upload(
        filename=payload.filename,
        content_type=payload.content_type,
        folder=clean_folder,
    )


@router.post("/media/upload")
async def upload_media_local(
    file: UploadFile = File(...),
    folder: str = Form(default="bespoke"),
    user: User = Depends(get_current_user),
):
    filename = file.filename or "upload.jpg"
    clean_folder = _validate_upload_request(user, folder, filename)

    data = await file.read()
    if not data:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Empty file")
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="File exceeds 15 MB limit",
        )

    optimized_data, optimized_filename = optimize_image_lossless(data, filename)
    storage = StorageService()
    public_url = storage.save_local_file(
        optimized_filename, optimized_data, folder=clean_folder
    )
    return {
        "public_url": public_url,
        "original_bytes": len(data),
        "stored_bytes": len(optimized_data),
    }


@router.get("/media/files/{folder}/{filename}")
async def serve_local_media(folder: str, filename: str):
    if folder not in ALLOWED_FOLDERS:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Media not found")
    file_path = (LOCAL_MEDIA_DIR / folder / Path(filename).name).resolve()
    base_dir = LOCAL_MEDIA_DIR.resolve()
    if not file_path.is_relative_to(base_dir) or not file_path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Media not found")
    return FileResponse(
        str(file_path),
        headers={
            "Cache-Control": "public, max-age=31536000, immutable",
            "X-Content-Type-Options": "nosniff",
        },
    )
