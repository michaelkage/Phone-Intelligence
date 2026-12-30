# Device Sync Contract

This document is the implementation contract shared by all three MacroDroid automations and the Fastify API. Keep the macros independent; they share conventions, not execution dependencies.

## Identity and enrollment

- Generate one random installation UUID per app/device installation and persist it locally. Do not derive it from IMEI, phone number, Android ID, serial number, or other hardware identifiers.
- Preferred pairing: the authenticated dashboard creates a one-time code via `POST /v1/dashboard/pairing-codes`. The code expires after five minutes and can be claimed once at `POST /v1/devices/pair` with the installation UUID and optional device metadata.
- The pairing response returns a device bearer token once. Store it in protected device-side storage; never put it in a dashboard, shared macro template, event details, logs, or notifications.
- Legacy operator enrollment at `POST /v1/devices/enroll` remains available for bootstrap and requires the operator-only `x-enrollment-key`. Never put this key in MacroDroid or browser code.
- Device tokens are stored as SHA-256 hashes. A device token belongs to one device. The API derives tenant/device scope from that credential; clients must not submit tenant IDs as authority.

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
      "details": { "connection": "wifi", "attempt": 1 }
    }
  ]
}
```

Allowed sources: `notification_intelligence`, `network_manager`, `health_monitor`.
Allowed severities: `info`, `warning`, `critical`.

Current API limits: 1–100 events per request, 256 KiB request body, and 60 batch requests per device per minute. Each event key must be a UUID and must remain unchanged across retries.

A successful response reports `received`, `accepted`, and `duplicates`. Only then may the client remove those events from its local outbox. On timeout, network error, 429, or 5xx, retain the batch and retry later. A 4xx validation/authentication response is not transient: stop rapid retries and surface a local diagnostic.

## Local outbox and retry policy

Each macro writes compact events to its own durable local queue (or a shared queue only if MacroDroid can guarantee atomic access). The queue must survive process restarts and reboots.

- Maximum queue: 200 events or 256 KiB, whichever comes first.
- Preserve critical events first. If full, evict oldest low-severity informational events and increment a local dropped-event counter. Never silently discard critical events.
- Batch at most 25 events per request initially.
- Retry with exponential backoff plus jitter: 15 s, 30 s, 60 s, 2 min, 5 min, then cap at 15 min.
- Add ±20% random jitter and enforce a per-device sync lock.
- Reset retry delay after a successful batch. Do not generate keep-alive traffic.

## Configuration

Fetch `GET /v1/device/config` with the device bearer token. Apply only strictly newer integer versions and validate all keys locally before applying. Remote configuration may tune thresholds, quiet hours, feature toggles and reporting preferences; it must never execute arbitrary shell commands or scripts.

## Privacy and macro independence

Raw notification text, OTPs, contact names, message previews, phone numbers, Wi-Fi passwords and precise location stay on-device by default. Upload only bounded operational metadata. Every macro must continue its local function when the API or another macro is unavailable; the server is for configuration/history, never immediate safety decisions.

## Dashboard control-plane API

All dashboard endpoints below require the short-lived dashboard bearer session. The API derives tenant scope from that session; a browser never submits a tenant ID as authority.

- `GET /v1/dashboard/devices` returns the signed-in tenant's device list, last-seen timestamps, current configuration version and latest activity timestamp by module source.
- `GET /v1/dashboard/events?limit=50` returns the tenant's newest events (limit 1–100).
- `PUT /v1/dashboard/devices/:deviceId/config` accepts `expected_version` and the complete `automations` boolean map. It rejects unknown keys and returns HTTP 409 when the version is stale. A successful write increments the integer version.
- `GET /v1/device/config` returns the device's current config and version. A client applies only a strictly newer version after validating every supported key and value locally.

Initial remote config shape:

```json
{
  "automations": {
    "notification_intelligence": false,
    "network_manager": true,
    "health_monitor": true
  }
}
```

Remote toggles are desired-state settings, not executable instructions. They cannot carry shell commands, scripts, arbitrary MacroDroid actions, notification text or secrets. A device should poll on a restrained schedule and after connectivity recovery, cache the last known-good version locally, and continue local operation if polling fails.

## Current MacroDroid sync implementation

The current importable Sync Agent runs on MacroDroid startup, active-network transport changes, and a 10-minute interval. It uses the installation-wide global variables established by the pairing macro:

- `pi_api_base`
- `pi_installation_id`
- `pi_device_token`
- `pi_pending_event`
- `pi_applied_config_version`

It checks internet reachability before cloud requests, polls `GET /v1/device/config`, and only applies a strictly newer integer configuration version. The only accepted remote controls are the three boolean module switches. The agent enables/disables the named local module macros; it does not execute remote commands or scripts.

Network and health macros produce event envelopes locally. The current MacroDroid prototype has a **single persistent pending-event slot**, not the planned 200-event/256 KiB multi-event outbox. It preserves an unsent event and reuses its UUID on retry, allowing server-side deduplication. A later event may be skipped while that slot is occupied. The full bounded multi-event queue, critical-event prioritisation and batch drain are still a follow-up hardening task; do not describe the prototype as having that complete queue yet.

The Phone Health Monitor currently emits a warning for battery reaching 15% or battery temperature reaching 45°C. These are local triggers and alerts; cloud sync is supplementary.
