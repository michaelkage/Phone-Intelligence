# GitHub Pages control center

The static dashboard lives in `dashboard/` and is deployed by `.github/workflows/pages.yml`.

Expected URL:

`https://michaelkage.github.io/Phone-Intelligence/`

## Current capabilities

- Mobile-first control-center layout.
- API and database health check through public `GET /health`.
- Private dashboard sign-in using a password configured on the API host.
- Dashboard session token is held in page memory only; it is not written to local storage. Refreshing the page signs out.
- Generate a random, single-use device pairing code that expires after five minutes.
- API base URL is stored in this browser's local storage.
- No device bearer token, enrollment secret, dashboard password, or Neon connection string is embedded in the site.

## Connect it to the API

1. Deploy the API on Render.
2. Configure `DATABASE_URL`, `ENROLLMENT_SECRET`, and a different long random `DASHBOARD_PASSWORD` as private Render environment variables.
3. Set `CORS_ORIGINS` to the exact Pages origin: `https://michaelkage.github.io` (origin only; no repository path).
4. Apply `db/schema.sql` and `db/migrations/002_dashboard_pairing.sql` to the `phone_intelligence` database.
5. Open the Pages dashboard, enter the deployed API base URL, and check the connection.
6. Sign in and generate a pairing code when ready to pair a device.

## Security boundary and current limits

GitHub Pages is a public static host. Never put secrets in dashboard source, GitHub Actions build variables exposed to the browser, or local storage. Dashboard sessions expire after 12 hours and are revocable by signing out. Pairing codes expire after five minutes and can be claimed once.

The current dashboard can issue pairing codes, but it does not yet show the live device fleet, event history, or remote configuration controls. The device-side MacroDroid pairing flow and sync client still need to be connected to the new endpoints.
