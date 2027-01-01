# UdyamSetu AI Frontend

## Development

```bash
cd apps/frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

The frontend defaults to demo mode and uses synthetic `Sample Works` data. Live mode is a UI indicator for backend integration, not a successful authentication or processing claim.

## Backend

The backend runs at `http://localhost:4000`; it uses the `/v1` API prefix. Cookie credentials and request IDs are configured in `src/lib/api.ts`.

Do not enter real Aadhaar, PAN, identity or financial data.
