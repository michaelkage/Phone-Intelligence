# MacroDroid installation and pairing

Install the shared Phone Intelligence macros in this order:

1. **Secure Device Pairing** — creates the installation UUID, asks for the API URL and one-time dashboard code, then stores the returned device token in MacroDroid global variables.
2. **Sync Agent** — runs at startup, after active-network transport changes and every 10 minutes. It checks connectivity, polls remote configuration, and submits the pending event when the API is reachable.
3. **Phone Health Monitor** — creates local health warnings when battery falls to 15% or battery temperature reaches 45°C.

The pairing macro must be imported first because the Sync Agent and Health Monitor share its global variables. MacroDroid may ask to reconcile existing global variables during import; retain the existing values and do not replace a paired device token with a blank default.

## Pairing procedure

1. Deploy the API and configure its private environment variables in Render.
2. Open the GitHub Pages control center and sign in.
3. Generate a one-time pairing code.
4. On the phone, import and run **Phone Intelligence - Secure Device Pairing** from its Quick Settings tile.
5. Enter the deployed API base URL and paste the pairing code.
6. Confirm the pairing notification, then import/enable Sync Agent and Phone Health Monitor.

The code expires after five minutes and is single-use. Never share the device token or paste it into the dashboard, GitHub, or a public MacroDroid export.

## Current sync scope and limits

- Network sampling events use the `network_manager` source.
- Battery/temperature warnings use the `health_monitor` source.
- The server deduplicates retries using each event's UUID.
- Remote configuration is applied only when its integer version is newer than the last applied version.
- Only three boolean module switches are accepted. No remote shell/script/action execution is supported.
- The current MacroDroid client uses one persistent pending-event slot. It preserves an event for retry while offline, but additional events can be skipped while the slot is occupied. The planned 200-event/256 KiB queue is not yet implemented.
- The Sync Agent manages module macros by their exact MacroDroid names. Keep these names unchanged or update the Sync Agent actions if renaming them.
- Cloud sync is supplementary; local triggers and alerts continue to work without the API.

## Deployment requirements

The Render Blueprint needs these manually supplied environment variables on the API service:

- `DATABASE_URL` — Neon connection string for `phone_intelligence`, with SSL required.
- `DASHBOARD_PASSWORD` — a strong, unique dashboard password.
- `CORS_ORIGINS` — `https://michaelkage.github.io`.

Render generates `ENROLLMENT_SECRET` automatically. Do not put any of these values in the repository or the Pages dashboard source.
