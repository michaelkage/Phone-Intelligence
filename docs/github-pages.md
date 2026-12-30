# GitHub Pages control center

The static dashboard lives in `dashboard/` and is deployed by `.github/workflows/pages.yml`.

Expected URL after enabling GitHub Pages with **GitHub Actions** as the build/deploy source:

`https://michaelkage.github.io/Phone-Intelligence/`

## Current v0.1 capabilities

- Mobile-first control-center layout.
- API and database health check through the public `GET /health` endpoint.
- API base URL is stored in the current browser's local storage.
- No device bearer token, enrollment secret, or Neon connection string is embedded in the site.

## Connect it to the API

1. Deploy the API on Render and configure its database and enrollment secrets as Render environment variables.
2. Set the API's `CORS_ORIGINS` environment variable to the exact GitHub Pages origin: `https://michaelkage.github.io` (origin only; no repository path).
3. Open the Pages dashboard and enter the deployed API base URL.
4. Press **Check connection**. A healthy response should show API Online and Database Connected.

## Security boundary

GitHub Pages is a public static host. Never put secrets in dashboard source, GitHub Actions build variables exposed to the browser, or local storage. The first version is deliberately read-only. Device pairing, event history and remote controls require dashboard authentication and tenant-scoped API endpoints before they can be enabled safely.
