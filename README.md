# OpenCourts Demo

[![Tests](https://github.com/opencourtsfyi/opencourts-demo/actions/workflows/tests.yml/badge.svg)](https://github.com/opencourtsfyi/opencourts-demo/actions/workflows/tests.yml)

A fullstack demonstration of opencourts.

## Requirements
- **[uv](https://docs.astral.sh/uv/getting-started/installation/)** — Python version and dependency management for `etl/` and `backend/` (each has its own `.python-version`, `pyproject.toml` and `uv.lock`). Run `cd etl && uv sync --locked` or `cd backend && uv sync --locked` to create the local `.venv` using the locked dependencies.
- **[fnm](https://github.com/Schniz/fnm#installation)** — Node.js version management ([`frontend/.node-version`](frontend/.node-version)). Run `cd frontend && fnm use` to install & use the correct Node.js version. Then to install dependencies using the lockfile, run `npm ci`.

## Local demo

**Frontend only (standalone):** from [`frontend/`](frontend/README.md) run `npm run dev` (`http://localhost:5173`). The app loads the bundled sample data, so no backend is needed.

**Frontend + API:**

1. Start the Flask API from [`backend/`](backend/README.md) (`uv run python src/app.py` — `http://127.0.0.1:5000/api/gold/`).
2. In another terminal, run `npm run dev:api` from `frontend/` (`http://localhost:5173`).

In `dev:api` mode Vite proxies same-origin `/api` requests to Flask (set `API_PROXY_TARGET` if Flask runs elsewhere). No authentication is required.

**End to end (ETL → API → frontend):** run the ETL pipeline ([`etl/`](etl/README.md)), then start the API with `uv run python src/app.py --etl` so it serves the freshly produced Gold data, and use `npm run dev:api` as above.

## Project Structure
- [`etl/`](etl/README.md): Local-only data pipeline transforming annual court reports into clean data.
- [`backend/`](backend/README.md): Python Flask web API for browsing and downloading data.
- [`frontend/`](frontend/README.md): TypeScript single-page application for data visualization.
- [`docs/`](docs/powerbi-setup.md): Short setup guides (for example Power BI Desktop).

## Tutorials
- [Power BI Desktop setup (≈5 minutes)](docs/powerbi-setup.md) — load Gold caseload CSV locally or via the Power Query Web connector.

## Living Domain Documentation (Optional)
This repository uses [OpenSpec](https://openspec.dev) on an opt-in basis to capture long-lived business rules, domain invariants, and architectural trade-offs in `openspec/specs/`. You do not need OpenSpec to contribute code.

If you choose to use it with an AI coding assistant:
1. Install the [OpenSpec CLI](https://openspec.dev/docs/installation)
2. Keep active proposals and archived changes local in `openspec/changes/` (gitignored), and commit only finalized specs under `openspec/specs/`.

