from pathlib import Path
from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel

from app.api.deps import get_current_user
from app.core.rate_limit import enforce_rate_limit
from app.models import User, UserRole
from app.services.media_optimizer import optimize_image_lossless
from app.services.storage_service import LOCAL_MEDIA_DIR, StorageService

router = APIRouter(tags=["media"])

ALLOWED_FOLDERS = {"bespoke", "sarees", "banners"}
ADMIN_ONLY_FOLDERS = {"sarees", "banners"}
ADMIN_ROLES = {UserRole.DESIGNER, UserRole.OPS_ADMIN, UserRole.SUPER_ADMIN}
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".mp4", ".mov", ".webm"}
ALLOWED_CONTENT_TYPES = {
    "image/jpeg",
    "image/png",
    "image/webp",
    "video/mp4",
    "video/quicktime",
    "video/webm",
}
MAX_UPLOAD_BYTES = 15 * 1024 * 1024  # 15 MB


def _matches_magic_bytes(data: bytes, ext: str) -> bool:
    """Verify file signature matches declared extension to block disguised payloads."""
    if len(data) < 12:
        return False
    if ext in {".jpg", ".jpeg"}:
        return data[:3] == b"\xff\xd8\xff"
    if ext == ".png":
        return data[:8] == b"\x89PNG\r\n\x1a\n"
    if ext == ".webp":
        return data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    if ext in {".mp4", ".mov"}:
        return data[4:8] == b"ftyp"
    if ext == ".webm":
        return data[:4] == b"\x1a\x45\xdf\xa3"
    return False


def _validate_upload_request(user: User, folder: str, filename: str, content_type: str | None = None) -> str:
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
    safe_name = Path(filename).name
    ext = Path(safe_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file type: {ext or 'none'}",
        )
    if content_type and content_type.split(";")[0].strip().lower() not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported MIME type: {content_type}",
        )
    return clean_folder


class PresignRequest(BaseModel):
    filename: str
    content_type: str = "image/jpeg"
    folder: str = "bespoke"


@router.post("/media/presign")
async def presign_media_upload(
    payload: PresignRequest,
    request: Request,
    user: User = Depends(get_current_user),
):
    await enforce_rate_limit("media_presign", limit=30, window_seconds=300, request=request)
    clean_folder = _validate_upload_request(user, payload.folder, payload.filename, payload.content_type)
    storage = StorageService()
    return storage.create_presigned_upload(
        filename=Path(payload.filename).name,
        content_type=payload.content_type,
        folder=clean_folder,
    )


@router.post("/media/upload")
async def upload_media_local(
    request: Request,
    file: UploadFile = File(...),
    folder: str = Form(default="bespoke"),
    user: User = Depends(get_current_user),
):
    await enforce_rate_limit("media_upload", limit=20, window_seconds=300, request=request)
    filename = Path(file.filename or "upload.jpg").name
    clean_folder = _validate_upload_request(user, folder, filename, file.content_type)

    data = await file.read()
    if not data:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Empty file")
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="File exceeds 15 MB limit",
        )

    ext = Path(filename).suffix.lower()
    if not _matches_magic_bytes(data, ext):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File contents do not match the declared file type",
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
