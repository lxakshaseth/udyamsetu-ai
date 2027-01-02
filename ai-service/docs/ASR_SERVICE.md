# Speech recognition: experimental local path

`POST /internal/asr` is disabled by default. An experimental local-only path can be enabled with `ASR_ENABLED=true`, `ASR_LOCAL_PROCESSING_ENABLED=true`, `ASR_LOCAL_MODEL_DIRECTORY` pointing to a complete pre-existing CTranslate2 model, and `TRUSTED_FILE_HOSTS` containing the approved storage host. `INTERNAL_API_ENABLED` and the existing bearer secret are also required. Keep it disabled for real recordings until the remaining security and end-to-end checks below are complete.

The authenticated route checks metadata and deadlines, verifies the signed-reference syntax and host, resolves public DNS addresses, pins an address and validates TLS against the original host, refuses redirects, streams with a size bound, inspects media with FFprobe, and invokes a serialized local model. Opaque `ref:` identifiers cannot be resolved. Signed URL expiry is enforced by the storage server, not independently verified. Confidence is omitted when unavailable. Unknown language is rejected rather than guessed. The caller must use a supported language code.

The isolated Groq adapter exists but is not connected to the HTTP route: the existing backend ASR request lacks a per-request remote processing authorization policy. No audio is sent to Groq through this route. The local model is loaded lazily with `local_files_only`, and complete model assets must be supplied explicitly. The adapter uses a native worker thread. Cancellation waits for native inference, and therefore cannot enforce a hard deadline. Multiple service processes load separate model copies.

Install the optional runtime with `python -m pip install -e '.[asr-local]'`; `requirements-asr-local.lock` records the Windows environment used for testing and has not been verified on Linux. FFprobe must be installed separately and on PATH. FFmpeg and FFprobe were not available in the development environment. The FFprobe pipe requires duration metadata and may reject valid streaming files without it. Models and FFprobe were not installed automatically.

Remaining work: isolate media decoding and local inference in resource-limited workers; prevent any decoder network/file access; enforce hard inference deadlines; validate actual audio formats and silence; support safe preprocessing, fallback, metrics, full multilingual number handling, and an offline quality evaluation; integrate an explicit backend privacy policy for remote processing; review signed-object authorization, URL expiry, DNS and TLS handling, and production security. FFprobe output buffering and native decoding are not adequately resource-isolated. Do not treat schema-valid output as accurate speech recognition. No real transcription has been tested.

PowerShell checks from `ai-service`:

```powershell
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m ruff check .
.\.venv\Scripts\python.exe -m mypy app
```

References: [Groq speech-to-text](https://console.groq.com/docs/speech-to-text) and [faster-whisper](https://github.com/SYSTRAN/faster-whisper).
