"""Run document parsing with an enforceable wall-clock timeout."""

import asyncio
import base64
import json
import sys
from typing import Any

from app.core.exceptions import AppError


async def run_worker(
    operation: str, data: bytes, *, timeout_seconds: float = 30, page_index: int = 0, mime: str = ""
) -> Any:
    if not data or len(data) > 10_485_760:
        raise AppError(413, "DOCUMENT_TOO_LARGE", "Document exceeds size limit.")
    encoded = json.dumps(
        {
            "operation": operation,
            "data": base64.b64encode(data).decode("ascii"),
            "page_index": page_index,
            "mime": mime,
        }
    ).encode("ascii")
    proc = await asyncio.create_subprocess_exec(
        sys.executable,
        "-m",
        "app.services.document.worker",
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.DEVNULL,
    )
    assert proc.stdin is not None and proc.stdout is not None

    async def send() -> None:
        assert proc.stdin is not None
        proc.stdin.write(encoded)
        await proc.stdin.drain()
        proc.stdin.close()

    sender = asyncio.create_task(send())
    try:
        async with asyncio.timeout(timeout_seconds):
            chunks = bytearray()
            while chunk := await proc.stdout.read(65536):
                chunks.extend(chunk)
                if len(chunks) > 14_100_000:
                    raise AppError(
                        413, "DOCUMENT_RESOURCE_LIMIT_EXCEEDED", "Document exceeds limits."
                    )
            await sender
            await proc.wait()
        if proc.returncode != 0:
            raise ValueError("worker failed")
        parsed = json.loads(chunks)
        if not parsed.get("ok"):
            raise AppError(
                int(parsed.get("status", 422)),
                str(parsed.get("code", "DOCUMENT_CORRUPTED")),
                "Document processing failed.",
            )
        return parsed["result"]
    except TimeoutError:
        raise AppError(
            504, "DOCUMENT_PROCESSING_TIMEOUT", "Document processing timed out."
        ) from None
    except (ValueError, KeyError, OSError):
        raise AppError(422, "DOCUMENT_CORRUPTED", "Document could not be processed.") from None
    finally:
        if not sender.done():
            sender.cancel()
        await asyncio.gather(sender, return_exceptions=True)
        if proc.returncode is None:
            proc.kill()
            await proc.wait()
