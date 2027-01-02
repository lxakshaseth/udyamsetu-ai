"""Conservative image validation for approved single-frame formats."""

import warnings
from dataclasses import dataclass
from io import BytesIO

from PIL import Image, UnidentifiedImageError

from app.core.exceptions import AppError


@dataclass(frozen=True)
class ImageInfo:
    width: int
    height: int
    format: str


def validate_image(
    data: bytes, mime: str, max_bytes: int = 10_485_760, max_pixels: int = 25_000_000
) -> ImageInfo:
    if not data:
        raise AppError(422, "DOCUMENT_EMPTY", "Document is empty.")
    if len(data) > max_bytes:
        raise AppError(413, "DOCUMENT_TOO_LARGE", "Document exceeds size limit.")
    expected = {"image/jpeg": "JPEG", "image/png": "PNG", "image/webp": "WEBP"}
    if mime not in expected:
        raise AppError(415, "DOCUMENT_FORMAT_UNSUPPORTED", "Unsupported document format.")
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(BytesIO(data)) as image:
                if image.format != expected[mime]:
                    raise AppError(415, "DOCUMENT_FORMAT_UNSUPPORTED", "Document format mismatch.")
                width, height = image.size
                if width <= 0 or height <= 0 or width * height > max_pixels:
                    raise AppError(
                        413, "DOCUMENT_RESOURCE_LIMIT_EXCEEDED", "Document exceeds limits."
                    )
                if getattr(image, "n_frames", 1) != 1:
                    raise AppError(415, "DOCUMENT_FORMAT_UNSUPPORTED", "Unsupported image format.")
                image.verify()
            with Image.open(BytesIO(data)) as image:
                image.load()
        return ImageInfo(width, height, expected[mime])
    except AppError:
        raise
    except (
        UnidentifiedImageError,
        OSError,
        ValueError,
        Image.DecompressionBombError,
        Image.DecompressionBombWarning,
    ):
        raise AppError(422, "DOCUMENT_CORRUPTED", "Document could not be read.") from None
