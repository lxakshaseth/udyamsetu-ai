"""Short-lived worker for untrusted document parsing; never logs document contents."""

import base64
import json
import os
import sys

from app.core.exceptions import AppError


def main() -> None:
    if os.name == "posix":
        import importlib

        resource = importlib.import_module("resource")
        resource.setrlimit(resource.RLIMIT_CPU, (30, 30))
        resource.setrlimit(resource.RLIMIT_AS, (1_500_000_000, 1_500_000_000))
    output: dict[str, object]
    try:
        payload = json.loads(sys.stdin.buffer.read(14_100_000))
        data = base64.b64decode(payload["data"], validate=True)
        if not data or len(data) > 10_485_760:
            raise ValueError("invalid size")
        operation = payload["operation"]
        result: object
        if operation == "pdf_text":
            from app.services.document.pdf_reader import read_pdf

            pages = read_pdf(data)
            result = [{"page_number": page.page_number, "text": page.text} for page in pages]
        elif operation == "pdf_render":
            from app.services.document.pdf_renderer import render_page

            result = base64.b64encode(render_page(data, int(payload["page_index"]))).decode("ascii")
        elif operation == "image_validate":
            from app.services.document.document_validator import validate_image

            info = validate_image(data, payload["mime"])
            result = {"width": info.width, "height": info.height, "format": info.format}
        else:
            raise ValueError("invalid operation")
        output = {"ok": True, "result": result}
    except AppError as exc:
        output = {"ok": False, "status": exc.status, "code": exc.code}
    except Exception:
        output = {"ok": False, "status": 422, "code": "DOCUMENT_CORRUPTED"}
    sys.stdout.write(json.dumps(output, ensure_ascii=True, separators=(",", ":")))


if __name__ == "__main__":
    main()
