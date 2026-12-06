# OpenCourts Backend

Python Flask web API for browsing Gold caseload data used by the local demo frontend.

## Setup

```bash
cd backend
python -m venv .venv
# Windows
.venv\Scripts\activate
# macOS/Linux
source .venv/bin/activate
pip install -r requirements-dev.txt
```

## Run the API

From `backend/` with the virtualenv active:

```bash
python src/app.py
```

The server listens on `http://127.0.0.1:5000` and serves Gold records at `GET /api/gold/`. No authentication is required. CORS is enabled for `http://localhost:5173` so the Vite frontend can call the API directly.

### Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `FRONTEND_ORIGIN` | `http://localhost:5173` | Allowed CORS origin for local Vite. |
| `GOLD_DATA_PATH` | `frontend/public/data/caseloads_sample.json` (repo-relative) | JSON file returned by `/api/gold/`. |

## Tests

```bash
pytest
ruff check src tests
ty check
```
