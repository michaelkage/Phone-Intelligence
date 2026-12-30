# Phone Intelligence

A device-first automation platform built around independent MacroDroid automations and a shared intelligence layer.

## What it does

Phone Intelligence coordinates three independent capabilities:

- **Notification Intelligence** — prioritise useful notifications while keeping sensitive content on-device by default.
- **Smart Network Manager** — detect connectivity failures, attempt bounded recovery, and report network health.
- **Phone Health Monitor** — monitor battery, temperature, storage and device health signals with low overhead.

Each automation remains useful when the API or internet is unavailable. The shared backend provides sync, configuration and history; it does not replace MacroDroid as the on-device execution engine.

## Architecture

- Android + MacroDroid: device-side triggers and actions.
- Fastify + TypeScript: authenticated API on Render.
- Neon Postgres: tenants, devices, credentials, events and remote configuration.
- GitHub Pages: static, mobile-first control center.
- GitHub Actions: API verification and Pages deployment.

See [architecture](docs/architecture.md), [device sync contract](docs/device-sync.md), [GitHub Pages setup](docs/github-pages.md) and [database schema](db/schema.sql).

## Privacy and security

- Raw notification content stays on-device unless a future feature explicitly opts in.
- Device credentials are sent only to the API; store only a cryptographic hash server-side.
- Never put Neon credentials or API secrets in the dashboard, MacroDroid exports, or Git.
- Use per-device revocable credentials and validate every device-scoped request.
- Queue events locally and retry with idempotency keys when connectivity returns.

## Project status

- Neon schema provisioned.
- Fastify API foundation implemented; latest CI verification passed.
- Shared device sync contract documented.
- GitHub Pages control-center v0.1 committed; deployment requires Pages to be enabled for GitHub Actions.
- MacroDroid modules are being built independently, starting with Smart Network Manager.
