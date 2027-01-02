"""Local Tesseract adapter. Call only inside a resource-isolated worker."""

import asyncio
import shutil

from app.core.exceptions import AppError


async def extract_text(
    image: bytes,
    languages: list[str],
    *,
    timeout_seconds: float = 30,
    executable: str = "tesseract",
) -> str:
    if not languages or any(lang not in {"eng", "hin", "mar"} for lang in languages):
        raise AppError(422, "OCR_LANGUAGE_UNAVAILABLE", "OCR language is unavailable.")
    command = shutil.which(executable)
    if not command:
        raise AppError(503, "OCR_PROVIDER_UNAVAILABLE", "OCR provider is unavailable.")
    if not image or len(image) > 10_485_760:
        raise AppError(413, "DOCUMENT_TOO_LARGE", "Document exceeds size limit.")
    proc = None
    writer = None
    try:
        proc = await asyncio.create_subprocess_exec(
            command,
            "stdin",
            "stdout",
            "-l",
            "+".join(languages),
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL,
        )
        assert proc.stdin is not None and proc.stdout is not None

        async def write_input() -> None:
            assert proc is not None and proc.stdin is not None
            proc.stdin.write(image)
            await proc.stdin.drain()
            proc.stdin.close()

        writer = asyncio.create_task(write_input())
        async with asyncio.timeout(timeout_seconds):
            chunks = bytearray()
            while chunk := await proc.stdout.read(8192):
                chunks.extend(chunk)
                if len(chunks) > 100_000:
                    raise AppError(
                        413, "DOCUMENT_RESOURCE_LIMIT_EXCEEDED", "OCR output exceeds limits."
                    )
            output = bytes(chunks)
            await writer
            await proc.wait()
        if proc.returncode != 0:
            raise AppError(422, "OCR_EXTRACTION_FAILED", "OCR could not process the document.")
        text = output.decode("utf-8", errors="strict")
        if not text.strip():
            raise AppError(422, "OCR_NO_TEXT_DETECTED", "No readable text was detected.")
        return text
    except TimeoutError:
        raise AppError(504, "DOCUMENT_PROCESSING_TIMEOUT", "OCR timed out.") from None
    except (OSError, UnicodeError):
        raise AppError(
            422, "OCR_EXTRACTION_FAILED", "OCR could not process the document."
        ) from None
    finally:
        if writer:
            if not writer.done():
                writer.cancel()
            await asyncio.gather(writer, return_exceptions=True)
        if proc and proc.returncode is None:
            proc.kill()
            await proc.wait()
