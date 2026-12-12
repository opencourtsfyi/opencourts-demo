# OpenCourts Frontend

Frontend single-page application for visualizing South Carolina probate caseload data. Built with vanilla TypeScript and Vite.

## Tech Stack

- **Tooling & Dev Server:** [Vite](https://vite.dev/)
- **Language:** [TypeScript](https://www.typescriptlang.org/)
- **Testing:** [Vitest](https://vitest.dev/) with JSDOM and [Playwright](https://playwright.dev/) for browser end-to-end tests
- **Styling:** Vanilla CSS

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (version pinned in `.node-version` — run `fnm use` to switch automatically to correct version)
- [npm](https://www.npmjs.com/) (bundled with Node.js)

### Installation

From the repository root:

```bash
cd frontend
npm install
```

### Data source

The app fetches Gold caseload records from `/api/gold/` unless `VITE_GOLD_API_URL` says otherwise. No authentication headers are sent.

- **`npm run dev` (standalone):** `.env.development` points `VITE_GOLD_API_URL` at the bundled `/data/caseloads_sample.json`, so the frontend runs without the backend.
- **`npm run dev:api`:** uses the default `/api/gold/`. Vite proxies `/api` to the Flask server (default `http://127.0.0.1:5000`; override with the `API_PROXY_TARGET` environment variable). Start the backend first (see [`backend/README.md`](../backend/README.md)).
- **`npm run preview`:** also proxies `/api` the same way. A production build has no `.env.development`, so it expects `/api/gold/` to be served from the same origin.

If loading fails, the page shows a single error message in place of the map and table, and the cause is logged to the browser console.

## Available Scripts

Run these scripts from within the `frontend/` directory:

| Command | Description |
|---|---|
| `npm run dev` | Start the local Vite development server with HMR, using the bundled sample data. |
| `npm run dev:api` | Start the dev server against the Flask API (proxied through `/api`). |
| `npm test` | Run all unit and integration tests with Vitest. |
| `npm run test:unit` | Run unit tests (`src/**/*.test.ts`) with Vitest. |
| `npm run test:integration` | Run integration tests (`tests/integration/**/*.test.ts`) with Vitest. |
| `npm run test:e2e` | Run browser end-to-end tests (`e2e/**/*.spec.ts`) with Playwright. |
| `npm run typecheck` | Type-check the project without emitting output files (`tsc --noEmit`). |
| `npm run build` | Compile TypeScript and bundle production assets into `dist/`. |
| `npm run preview` | Locally preview the production build output from `dist/`. |
| `npm run format` | Runs prettier formatting on the source and tests |
| `npm run format:` | Runs formatting on the source and tests (HTML, CSS, TS) |
| `npm run format:check` | Checks formatting on the source and tests but does not modify (HTML, CSS, TS) |