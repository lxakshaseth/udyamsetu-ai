# Text to speech: partial implementation

`POST /internal/tts` remains disabled. The current response schema contains metadata but does not define a way to deliver usable audio, and its request has no backend-authorized external-processing policy. The backend has no working TTS client. Do not enable real user audio until a shared delivery and privacy contract is agreed and verified.

An isolated `AzureSpeech` adapter implements asynchronous Azure Speech REST synthesis to mono 24 kHz, 16-bit PCM WAV using configured standard neural voices. It is not connected to the HTTP endpoint. It requires both service-level remote-processing permission and an explicit backend authorization argument before making a request. The adapter escapes text as SSML, disables redirects and environment proxies, limits response bytes, validates WAV structure and rejects exactly silent audio. It does not change financial text or claim to verify spoken values. Regional voice availability and pronunciation are not verified by matching a voice ID; operators must verify their configured voices and licensing.

All TTS flags default to false. The optional settings are `TTS_AZURE_ENABLED`, `TTS_REMOTE_PROCESSING_ENABLED`, `AZURE_SPEECH_REGION`, `AZURE_SPEECH_KEY`, and `TTS_AZURE_VOICE_EN`, `TTS_AZURE_VOICE_HI`, `TTS_AZURE_VOICE_MR`. At least one explicitly configured voice is required when the adapter is enabled; no voice model is bundled or downloaded. Locale mappings are en-IN, hi-IN and mr-IN, but actual availability requires provider configuration. The adapter uses existing HTTPX; no additional dependency was installed.

The adapter has only mocked HTTP tests using synthetic non-silent WAV fixtures. No provider credentials, actual audio synthesis, real voice model, or speech-quality evaluation was used. Local fallback, provider selection, safe handling of identifiers, financial and date pronunciation, audio delivery, metrics, health details, playback and AI-07/09 orchestration remain unfinished. Exact-silence rejection is not a speech-quality test. The output is bounded at 5 MiB, which can limit duration below 180 seconds for PCM.

References: [Azure Speech REST API](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/rest-text-to-speech) and [Azure voice and language support](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support).

PowerShell from `ai-service`:

```powershell
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m ruff check .
.\.venv\Scripts\python.exe -m mypy app
```
