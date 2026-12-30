# Device Sync Contract

This document is the implementation contract shared by all three MacroDroid automations and the Fastify API. Keep the macros independent; they share conventions, not execution dependencies.

## Identity and enrollment

- Generate one random installation UUID per app/device installation and persist it locally. Do not derive it from IMEI, phone number, Android ID, serial number, or other hardware identifiers.
- Enrollment is currently an operator/bootstrap operation at `POST /v1/devices/enroll`, protected by the operator-only `x-enrollment-key`. Never put this key in a MacroDroid macro, web dashboard, or shared template.
- The returned device bearer token is shown only once. Store it in a protected MacroDroid variable / secure device storage and never include it in event details, logs, notifications, or exported templates.
- If a token is lost, revoke and re-enroll through an authenticated operator workflow. Do not attempt to recover the raw token from Neon; only its hash is stored.
- A device token belongs to one device. The API derives tenant/device scope from that credential; clients must not submit tenant IDs as authority.

## Event envelope

Submit to `POST /v1/events/batch` with `Authorization: Bearer <device-token>`:

```json
{
  "events": [
    {
      "event_key": "a UUID generated once and retained until acknowledged",
      "source": "network_manager",
      "event_type": "internet_disconnected",
      "severity": "warning",
      "occurred_at": "2026-12-30T14:00:00.000Z",
      "details": {
        "connection": "wifi",
        "attempt": 1
      }
    }
  ]
}
```

Allowed sources:
- `notification_intelligence`
- `network_manager`
- `health_monitor`

Allowed severities: `info`, `warning`, `critical`.

Current API limits: 1–100 events per request, 256 KiB request body, and 60 batch requests per device per minute. Each event key must be a UUID and must remain unchanged across retries.

The response contains:
- `received`: number of submitted items.
- `accepted`: number newly inserted.
- `duplicates`: number already stored under the same device and event key.

A successful HTTP response acknowledges the entire submitted batch, including duplicates. Only then may the client remove those events from its local outbox. On timeout, network error, 429, or 5xx, retain the batch and retry later. A 4xx validation/authentication response is not a transient failure: stop rapid retries, surface a local diagnostic, and retain data for correction or re-enrollment.

## Local outbox and retry policy

Each macro writes compact events to its own durable local queue (or a shared queue only if MacroDroid can guarantee atomic access). The queue must survive process restarts and reboots.

- Maximum queue: 200 events or 256 KiB, whichever comes first.
- Preserve critical events first. If full, evict oldest low-severity informational events and increment a local dropped-event counter. Never silently discard critical events.
- Batch at most 25 events per request initially, despite the API allowing 100; this keeps phone memory and payloads small.
- Retry with exponential backoff plus jitter: 15 s, 30 s, 60 s, 2 min, 5 min, then cap at 15 min.
- Add ±20% random jitter and enforce a per-device sync lock to prevent simultaneous macro uploads.
- Reset retry delay after a successful batch.
- Run a sync attempt after network recovery and on a conservative periodic trigger. Do not generate keep-alive traffic.

## Configuration

Fetch `GET /v1/device/config` with the same bearer token. The response is `{ config, version, updated_at }`.

- Persist the last successfully applied integer `version`.
- Apply only a strictly newer version.
- Validate all keys and value ranges locally before applying.
- Missing, malformed, or older configuration must never disable local safety behavior.
- Remote configuration may tune thresholds, quiet hours, feature toggles and reporting preferences. It must not execute arbitrary shell commands or scripts.

## Privacy and data minimisation

- Raw notification text, OTPs, contact names, message previews, phone numbers, Wi-Fi passwords and precise location stay on-device by default.
- Event details contain only bounded operational metadata. Do not include shell output wholesale; parse it into known fields and truncate diagnostics.
- Never upload bearer tokens, enrollment keys, Neon connection strings, or other secrets.
- Use UTC ISO-8601 timestamps. If device time is suspect, include a simple clock-skew diagnostic rather than fabricating an event time.

## Macro independence

Every macro must:
1. Perform its local function without waiting for the API.
2. Queue telemetry without blocking the user-facing action.
3. Use its own trigger/action failure handling and bounded cooldowns.
4. Continue operating if another macro is disabled, deleted, or fails.
5. Treat the server as configuration/history, never as the source of truth for immediate safety actions.
