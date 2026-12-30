# Architecture

## Product shape

Phone Intelligence is a multi-device, multi-user control plane for three independently operating Android automations. The phone remains the execution environment. The cloud stores configuration and event history, coordinates sync, and presents a dashboard.

## System boundaries

```text
MacroDroid: Notification Intelligence ─┐
MacroDroid: Smart Network Manager ────┼─> Device Sync Client ─> Fastify API ─> Neon
MacroDroid: Phone Health Monitor ──────┘                         │
                                                                └─> Web Control Room
```

The three macros share an event contract and API client conventions, not a single all-or-nothing macro. Failure in one macro must not disable the others.

## Components

### Android / MacroDroid
- Runs triggers and device actions locally.
- Keeps a small durable outbox of events when offline.
- Retries with exponential backoff and jitter.
- Uses a generated installation UUID; display name and model are editable metadata.
- Does not contain database credentials.

### API
- Fastify + TypeScript.
- Validates schemas at the boundary.
- Authenticates device-scoped requests using revocable device credentials.
- Hashes presented tokens before lookup; raw tokens are never persisted.
- Enforces payload limits, rate limits, event idempotency and per-tenant access.
- Exposes versioned routes under `/v1`.

### Database
Neon Postgres stores tenant ownership, device identity, hashed credentials, events, device configuration and alert acknowledgements. The initial schema is in `db/schema.sql`.

### Dashboard
A responsive React + TypeScript + Vite control room. It will show device presence, network status, health signals, event history, alert state and per-device automation settings. The browser talks only to the API; it never connects directly to Neon.

## Shared event contract

Every event has:
- `event_key`: stable unique key generated on-device for deduplication.
- `source`: one of `notification_intelligence`, `network_manager`, `health_monitor`.
- `event_type`: stable machine-readable event name.
- `severity`: `info`, `warning`, or `critical`.
- `occurred_at`: ISO-8601 timestamp from the device.
- `details`: bounded JSON metadata; no secrets and no raw notification text by default.

Example:

```json
{
  "event_key": "b3e2f8d4-6a4d-4a8f-a9e8-3b4c5d6e7f80",
  "source": "network_manager",
  "event_type": "internet_disconnected",
  "severity": "warning",
  "occurred_at": "2026-12-30T14:00:00.000Z",
  "details": { "connection": "wifi", "recovery_attempt": 1 }
}
```

## Reliability rules

1. All three automations work without cloud connectivity.
2. Uploads are idempotent using `(device_id, event_key)`.
3. Retry transient failures with capped exponential backoff and jitter.
4. Configuration is versioned; a device applies only newer valid versions.
5. Recovery actions have cooldowns and hard attempt limits to prevent loops.
6. Critical alerts are rate-limited and deduplicated.
7. Health polling is conservative to protect battery and older devices.

## Security and privacy

- Tenant isolation is enforced in API queries, not trusted to client-supplied tenant IDs.
- Device credentials are random, scoped to one device, revocable, and stored hashed.
- Dashboard sessions and device credentials are separate auth domains.
- Notification text, contact names, message previews and OTP contents stay local by default.
- Secrets are injected through Render environment variables and never committed.
- Apply request size limits, input validation, audit-relevant timestamps and safe logging.

## Deployment shape

- API: Render web service (Fastify).
- Dashboard: static hosting (GitHub Pages or Render Static Site).
- Database: Neon Postgres in `aws-eu-west-2`.
- CI: GitHub Actions for type checks, tests, build and deployment workflows.

Do not add artificial keep-alive traffic to defeat platform sleep. The API and device client must tolerate cold starts and reconnect cleanly.

## Initial implementation order

1. Foundation and schema (started).
2. Device enrollment and authenticated event ingestion.
3. Shared device sync contract and offline outbox implementation.
4. Smart Network Manager macro.
5. Phone Health Monitor macro.
6. Notification Intelligence macro.
7. Dashboard and device settings.
8. Observability, security hardening and release automation.
