"""Bounded signed-object retrieval with public-address pinning and verified TLS."""

import asyncio
import ipaddress
import socket
from urllib.parse import urlsplit

import httpx

from app.core.config import Settings
from app.core.exceptions import AppError
from app.services.request_validation import validate_reference


async def resolve_public(host: str) -> list[str]:
    try:
        addresses = await asyncio.get_running_loop().getaddrinfo(host, 443, type=socket.SOCK_STREAM)
        ips = sorted({entry[4][0] for entry in addresses})
        if not ips or any(not ipaddress.ip_address(ip).is_global for ip in ips):
            raise ValueError("non-public address")
        return ips
    except (OSError, ValueError):
        raise AppError(422, "AUDIO_REFERENCE_INVALID", "Audio reference is unavailable.") from None


async def download_audio(
    reference: str, settings: Settings, client: httpx.AsyncClient, max_bytes: int
) -> bytes:
    validate_reference(reference, settings)
    if reference.startswith("ref:"):
        raise AppError(422, "AUDIO_REFERENCE_INVALID", "Audio reference is unavailable.")
    parts = urlsplit(reference)
    host = parts.hostname
    if not host or not parts.query:
        raise AppError(422, "AUDIO_REFERENCE_INVALID", "Audio reference is unavailable.")
    ips = await resolve_public(host)
    address = ips[0]
    authority = f"[{address}]" if ":" in address else address
    pinned_url = f"https://{authority}{parts.path}?{parts.query}"
    try:
        async with client.stream(
            "GET",
            pinned_url,
            headers={"Host": host, "Accept-Encoding": "identity"},
            extensions={"sni_hostname": host},
            follow_redirects=False,
        ) as response:
            if (
                response.status_code != 200
                or response.headers.get("content-encoding", "identity") != "identity"
            ):
                raise AppError(502, "AUDIO_DOWNLOAD_FAILED", "Audio retrieval failed.")
            content_length = response.headers.get("content-length")
            if content_length:
                try:
                    size = int(content_length)
                except ValueError:
                    raise AppError(
                        502, "AUDIO_DOWNLOAD_FAILED", "Audio retrieval failed."
                    ) from None
                if size < 0 or size > max_bytes:
                    raise AppError(413, "AUDIO_TOO_LARGE", "Audio exceeds size limit.")
            data = bytearray()
            async for chunk in response.aiter_bytes():
                if len(data) + len(chunk) > max_bytes:
                    raise AppError(413, "AUDIO_TOO_LARGE", "Audio exceeds size limit.")
                data.extend(chunk)
            if not data:
                raise AppError(422, "AUDIO_CORRUPTED", "Audio is empty.")
            return bytes(data)
    except AppError:
        raise
    except httpx.TimeoutException:
        raise AppError(
            504, "AUDIO_DOWNLOAD_FAILED", "Audio retrieval timed out.", retryable=True
        ) from None
    except httpx.HTTPError:
        raise AppError(
            502, "AUDIO_DOWNLOAD_FAILED", "Audio retrieval failed.", retryable=True
        ) from None
