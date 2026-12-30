# Phone Intelligence API

Fastify + TypeScript API for device enrollment, event ingestion and configuration sync.

## Local development

1. Copy `.env.example` to `.env` and fill in a Neon connection string and a long random enrollment secret.
2. Install dependencies with `npm install`.
3. Run `npm run dev`.

The API expects the schema in `../db/schema.sql` to be applied first.

## Routes

- `GET /health` — API and database health.
- `POST /v1/devices/enroll` — operator-protected device enrollment. Requires `x-enrollment-key`; returns the device token once.
- `POST /v1/events/batch` — authenticated, idempotent event ingestion (up to 100 events).
- `GET /v1/device/config` — authenticated device configuration.

Device routes require `Authorization: Bearer <device-token>`.

## Security notes

- Do not expose the enrollment secret in MacroDroid or browser code. Enrollment is an operator/bootstrap workflow for now.
- Store the returned device token in a protected device-side variable. It cannot be recovered from the database.
- Only a SHA-256 hash of the device token is stored.
- Raw notification text and OTP values are not part of the event contract.
- Configure `DATABASE_URL` and `ENROLLMENT_SECRET` as Render environment variables.
