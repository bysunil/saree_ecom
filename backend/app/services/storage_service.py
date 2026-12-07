import uuid
from pathlib import Path
from typing import Any

import boto3
from botocore.config import Config

from app.core.config import get_settings

LOCAL_MEDIA_DIR = Path("uploaded_media")


class StorageService:
    def __init__(self) -> None:
        settings = get_settings()
        self.account_id = settings.R2_ACCOUNT_ID
        self.access_key = settings.R2_ACCESS_KEY_ID
        self.secret_key = settings.R2_SECRET_ACCESS_KEY
        self.bucket = settings.R2_BUCKET_NAME
        self.public_base_url = settings.R2_PUBLIC_BASE_URL.rstrip("/")
        self.is_r2_configured = bool(self.account_id and self.access_key and self.secret_key)

    def create_presigned_upload(
        self, filename: str, content_type: str = "image/jpeg", folder: str = "sarees"
    ) -> dict[str, Any]:
        ext = Path(filename).suffix or ".jpg"
        object_key = f"{folder}/{uuid.uuid4().hex}{ext}"

        if not self.is_r2_configured:
            return {
                "mode": "local",
                "object_key": object_key,
                "upload_url": "/api/v1/media/upload",
                "public_url": f"/api/v1/media/files/{object_key}",
            }

        client = boto3.client(
            "s3",
            endpoint_url=f"https://{self.account_id}.r2.cloudflarestorage.com",
            aws_access_key_id=self.access_key,
            aws_secret_access_key=self.secret_key,
            config=Config(signature_version="s3v4"),
            region_name="auto",
        )
        presigned_url = client.generate_presigned_url(
            "put_object",
            Params={
                "Bucket": self.bucket,
                "Key": object_key,
                "ContentType": content_type,
            },
            ExpiresIn=600,
        )
        return {
            "mode": "r2",
            "object_key": object_key,
            "upload_url": presigned_url,
            "public_url": f"{self.public_base_url}/{object_key}",
        }

    def save_local_file(self, filename: str, data: bytes, folder: str = "sarees") -> str:
        ext = Path(filename).suffix or ".jpg"
        safe_name = f"{uuid.uuid4().hex}{ext}"
        target_dir = LOCAL_MEDIA_DIR / folder
        target_dir.mkdir(parents=True, exist_ok=True)
        (target_dir / safe_name).write_bytes(data)
        return f"/api/v1/media/files/{folder}/{safe_name}"
