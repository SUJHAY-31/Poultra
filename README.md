# Poultra
Poultra is a modern AI-powered poultry farm management platform built with React.js, enabling farmers to manage bird batches, egg production, feed inventory, health records, farm analytics, and daily operations through a responsive dashboard with an integrated AI chatbot for instant assistance and farm insights.

## Run locally

Use Node.js 22 or later. Copy .env.example to .env and configure the Supabase URL and publishable key for your project.

```sh
npm ci
npm run dev
```

See [app installation](APP_INSTALL.md) and [Alerts rules](ALERTS.md). Run the production build with npm run build. With Node.js 24, run the alert rules with node tests/alert-check.mts.
