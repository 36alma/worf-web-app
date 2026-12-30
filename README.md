# Worf Web App

The web frontend of Worf, a self-hosted collaboration platform. It talks to the [Worf API server](https://github.com/36alma/Worf-server), which you need to run alongside it.

## Features

- Dashboard and notifications
- Groups with members, roles and permissions
- Tasks, polls and posts
- Calendars and meeting minutes
- File storage with folders and sharing
- Administration of users, roles, groups, OAuth clients and storage
- MCP settings in the user profile
- Hungarian and English interface, installable as a PWA

## Tech stack

Next.js 16 (App Router), React 18, TypeScript, Tailwind CSS, Radix UI, next-intl, Zustand, FullCalendar, Tiptap, Serwist and Vitest.

## Getting started

You need Node.js 22, npm 11 and a running Worf server with `OAUTH_ENABLED` turned on.

```bash
npm ci
cp .env.local.example .env.local    # then fill it in
```

Register an OAuth client for the web app once. The server must have `OAUTH_DCR_ENABLED` turned on for this:

```bash
npm run register-oauth-client -- --redirect-uri http://localhost:3000/api/auth/oauth/callback
```

Copy the values it prints into `.env.local`, then start the app:

```bash
npm run dev
```

It runs on http://localhost:3000.

## Configuration

| Variable | Purpose |
|---|---|
| `WORF_API_URL` | Address of the Worf server |
| `WORF_OAUTH_CLIENT_ID`, `WORF_OAUTH_KID`, `WORF_OAUTH_PRIVATE_KEY` | The registered `private_key_jwt` OAuth client |
| `WORF_OAUTH_REDIRECT_URI` | OAuth callback address of this app |
| `WORF_CLIENT_ID`, `WORF_CLIENT_SECRET` | Client of the legacy password flow |
| `WORF_SCOPES` | Optional, comma-separated scopes for refreshing a legacy session |
| `WORF_DEVICE_TYPE` | Device type sent to the server (`web`) |
| `NEXT_PUBLIC_APP_URL` | Public address of this app |
| `NEXT_PUBLIC_DEFAULT_LOCALE` | `hu` or `en` |
| `NEXT_PUBLIC_API_PROXY_URL` | Path of the built-in API proxy (`/api/proxy`) |

Variables starting with `NEXT_PUBLIC_` are sent to the browser. Never put a secret in one.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm start` | Serves the production build |
| `npm test` | Runs the tests |
| `npm run test:coverage` | Runs the tests and fails if a script is not covered well enough |
| `npm run lint` | ESLint |
| `npm run typecheck` | Type check |
| `npm run check` | Lint, type check and tests with coverage, as in CI |

## Documentation

Most of it is in Hungarian.

- [Frontend architecture](FRONTEND.md)
- [Calendar module](docs/calendar.md)
- [API endpoints](api_endpoind.md), [file API](file-api.md), [permissions](permission.md) and [dashboard API](docs/dashboard-api.md)

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Report security issues privately, as described in [SECURITY.md](SECURITY.md).

## License

Copyright (C) 2025-2026 36alma and contributors

Worf Web App is free software: you can redistribute it and/or modify it under the terms of the GNU Lesser General Public License, version 3 only (`LGPL-3.0-only`), as published by the Free Software Foundation. It is distributed without any warranty. See [COPYING.LESSER](COPYING.LESSER) for the license and [COPYING](COPYING) for the GNU General Public License it builds on.

Third-party packages keep their own licenses.
