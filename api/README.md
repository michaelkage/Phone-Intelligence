# Phone Intelligence API

Fastify + TypeScript API for device enrollment, dashboard access, event ingestion and configuration sync.

## Local development

1. Copy `.env.example` to `.env` and fill in a Neon connection string plus two different long random secrets.
2. Install dependencies with `npm install`.
3. Run `npm run dev`.

Apply `../db/schema.sql` and then the additive migrations in `../db/migrations/` before using dashboard pairing.

## Routes

- `GET /health` — API and database health.
- `POST /v1/dashboard/session` — exchange the private dashboard password for a 12-hour bearer session.
- `DELETE /v1/dashboard/session` — revoke the current dashboard session.
- `POST /v1/dashboard/pairing-codes` — issue a single-use device pairing code, valid for five minutes.
- `POST /v1/devices/pair` — claim a pairing code and receive a device token once.
- `POST /v1/devices/enroll` — legacy operator-protected bootstrap enrollment.
- `POST /v1/events/batch` — authenticated, idempotent event ingestion (up to 100 events).
- `GET /v1/device/config` — authenticated device configuration.

Dashboard routes require `Authorization: Bearer <dashboard-session>`; device routes require `Authorization: Bearer <device-token>`.

## Security notes

- Set `DASHBOARD_PASSWORD` and `ENROLLMENT_SECRET` as separate private Render environment variables. Neither belongs in MacroDroid, dashboard source, or GitHub.
- Dashboard sessions expire after 12 hours and are stored hashed in Neon. The static dashboard keeps the session token in memory only; refreshing the page signs the operator out.
- Pairing codes are random, single-use, expire after five minutes, and are stored hashed. A claimed code cannot be reused.
- Store the returned device token in protected device-side storage. It cannot be recovered from the database.
- Only a SHA-256 hash of each bearer token is stored.
- Raw notification text and OTP values are not part of the event contract.
- Configure `DATABASE_URL`, `ENROLLMENT_SECRET`, `DASHBOARD_PASSWORD`, and `CORS_ORIGINS` as Render environment variables.
