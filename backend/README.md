# OpenCourts Backend

Python Flask web API for browsing Gold caseload data used by the local demo frontend. The backend is self-contained: it runs from a fresh checkout without `frontend/` or `etl/`.

## Setup

Requires [uv](https://docs.astral.sh/uv/getting-started/installation/). It reads `.python-version` (3.14) and installs the locked dependencies from `uv.lock`:

```bash
cd backend
uv sync --locked
```

## Run the API

From `backend/`:

```bash
uv run python src/app.py
```

The server listens on `http://127.0.0.1:5000` and serves Gold records at `GET /api/gold/`. No authentication is required. CORS is enabled for `http://localhost:5173` so a browser on the Vite origin can call the API directly. The frontend's `npm run dev:api` mode instead proxies `/api` to this server (see [`frontend/README.md`](../frontend/README.md)).

### Data modes

| Mode | Command | Data served |
|---|---|---|
| **Default (canned data)** | `uv run python src/app.py` | [`data/caseloads_sample.json`](data/caseloads_sample.json), bundled with the backend. Works on a fresh checkout without `frontend/` or `etl/`. |
| **Live ETL Gold data** | `uv run python src/app.py --etl` | `etl/data/cases_gold/caseloads_normalized.csv`, converted to JSON on each request. Run the ETL pipeline first (see [`etl/README.md`](../etl/README.md)). |
| **Custom file** | `GOLD_DATA_PATH=<path> uv run python src/app.py` | Any Gold-shaped `.json` array or ETL-style `.csv`. |

The ETL writes CSV and Parquet but no JSON, so for `.csv` files the backend does the conversion: `month` and `year` become integers, `value` becomes a number when it is numeric, empty cells become `null`, and text markers such as `DNR` are kept as strings. The result has the same shape as the sample JSON.

The file is read on each request, so re-running the ETL or editing the file shows up without restarting the server. Failures reading it (missing file, invalid JSON or CSV) return a bare 404/500 to the client and are logged server-side. `--etl` overrides `GOLD_DATA_PATH` and exits with a message if the ETL output does not exist yet.

### Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `FRONTEND_ORIGIN` | `http://localhost:5173` | Allowed CORS origin for local Vite. |
| `GOLD_DATA_PATH` | `backend/data/caseloads_sample.json` | File returned by `/api/gold/` (`.json` array or ETL `.csv`). Ignored when `--etl` is passed. |

## Tests

```bash
uv run pytest
uv run ruff check src tests
uv run ty check
```

Coverage (70% minimum, configured in `.coveragerc`):

```bash
uv run coverage run -m pytest
uv run coverage report -m
```
