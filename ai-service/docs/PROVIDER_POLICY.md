# Provider policy

Recognized providers are `groq`, `gemini`, `openai`, and `ollama`. The configured `ALLOWED_LLM_PROVIDERS` intersects with a supplied per-operation policy; unauthorized primary providers or fallback permissions return 403. External and local fallback also require their respective service configuration flags. No provider is initialized or called. An absent policy does not authorize a provider, and the existing NestJS facts contract currently has no policy field.

AI-03 must establish backend-authorized operation-specific policy, sensitivity and consent, a complete provider capability matrix, timeouts and privacy review before dispatch. Model output or user text must never change provider permissions. Do not add silent fallback.
