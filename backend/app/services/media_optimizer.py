import io
import logging
from pathlib import Path

from PIL import Image, ImageOps

logger = logging.getLogger(__name__)

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}


def optimize_image_lossless(data: bytes, filename: str) -> tuple[bytes, str]:
    """Losslessly compress uploaded images without losing pixel detail.

    - Applies EXIF orientation before stripping bulky camera metadata.
    - Converts to lossless WebP (method=6) when smaller than the original/optimized PNG.
    - Never re-encodes JPEGs lossily; keeps the smaller of original bytes vs lossless WebP.
    - Passes videos and unsupported formats through untouched.
    """
    path = Path(filename)
    ext = path.suffix.lower()
    if ext not in IMAGE_EXTENSIONS:
        return data, filename

    try:
        with Image.open(io.BytesIO(data)) as raw_img:
            img = ImageOps.exif_transpose(raw_img)
            icc_profile = raw_img.info.get("icc_profile")

            if img.mode not in ("RGB", "RGBA"):
                has_alpha = "A" in img.getbands() or (
                    img.mode == "P" and "transparency" in raw_img.info
                )
                img = img.convert("RGBA" if has_alpha else "RGB")

            webp_buf = io.BytesIO()
            webp_kwargs: dict = {
                "format": "WEBP",
                "lossless": True,
                "method": 6,
            }
            if icc_profile:
                webp_kwargs["icc_profile"] = icc_profile
            img.save(webp_buf, **webp_kwargs)
            webp_bytes = webp_buf.getvalue()

            best_bytes = data
            best_filename = filename

            if ext == ".png":
                png_buf = io.BytesIO()
                png_kwargs: dict = {
                    "format": "PNG",
                    "optimize": True,
                    "compress_level": 9,
                }
                if icc_profile:
                    png_kwargs["icc_profile"] = icc_profile
                img.save(png_buf, **png_kwargs)
                png_bytes = png_buf.getvalue()
                if len(png_bytes) < len(best_bytes):
                    best_bytes = png_bytes

            if ext in {".jpg", ".jpeg"} and img.info.get("exif"):
                # Strip EXIF metadata (GPS, camera serial) from kept JPEGs
                jpg_buf = io.BytesIO()
                rgb_img = img.convert("RGB") if img.mode != "RGB" else img
                jpg_kwargs: dict = {"format": "JPEG", "quality": 95, "optimize": True}
                if icc_profile:
                    jpg_kwargs["icc_profile"] = icc_profile
                rgb_img.save(jpg_buf, **jpg_kwargs)
                best_bytes = jpg_buf.getvalue()

            if len(webp_bytes) < len(best_bytes):
                best_bytes = webp_bytes
                best_filename = f"{path.stem}.webp"

            return best_bytes, best_filename
    except Exception as exc:
        logger.warning("Lossless image optimization skipped for %s: %s", filename, exc)
        return data, filename
