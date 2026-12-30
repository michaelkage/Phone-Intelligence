# Phone Intelligence

A device-first automation platform built around independent MacroDroid automations and a shared intelligence layer.

## What it does

Phone Intelligence is designed to coordinate three independent capabilities:

- **Notification Intelligence** — prioritise and surface useful notifications while keeping sensitive content on-device by default.
- **Smart Network Manager** — detect connectivity failures, attempt bounded recovery, and report network health.
- **Phone Health Monitor** — monitor battery, temperature, storage and device health signals with low overhead.

Each automation must remain useful when the API or internet is unavailable. The shared backend provides sync, configuration, history and a web control room; it does not replace MacroDroid as the on-device execution engine.

## Architecture

- Android + MacroDroid: device-side triggers and actions.
- Fastify + TypeScript: authenticated API on Render.
- Neon Postgres: tenants, devices, credentials, events and remote configuration.
- React + TypeScript + Vite: responsive web dashboard.
- GitHub Actions: checks and deployment automation.

See [docs/architecture.md](docs/architecture.md) and [db/schema.sql](db/schema.sql).

## Privacy and security

- Raw notification content stays on-device unless a future feature explicitly opts in.
- Device credentials are sent only to the API; store only a cryptographic hash server-side.
- Never put Neon credentials or API secrets in the dashboard, MacroDroid exports, or Git.
- Use per-device revocable credentials and validate every device-scoped request.
- Queue events locally and retry with idempotency keys when connectivity returns.

## Project status

Foundation phase: Neon project and initial relational schema are provisioned. API, dashboard and MacroDroid integrations are next.
