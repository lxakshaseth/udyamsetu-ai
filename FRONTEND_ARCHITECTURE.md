# Frontend Architecture

The frontend is a Next.js App Router application in `apps/frontend`.

- `src/app`: route pages and layouts.
- `src/components`: reusable application shell and future UI components.
- `src/features`: reserved for feature-domain modules as integrations expand.
- `src/lib/api.ts`: browser API client with credentials and request IDs.
- `src/providers`: TanStack Query and application mode/language state.
- `src/mocks/fixtures.ts`: deterministic fictional demo data.

Demo mode is the default. Live mode is an explicit interface state; it does not imply that backend authentication or external processing is available. Live API calls use the NestJS `/v1` prefix and cookie credentials. The frontend never writes database, Supabase private storage or AI provider credentials.
