# AGENTS.md

## Project Overview
Backend service web api

## Tech Stack
- **Languages:** Python
- **Framework:** Flask
- **Testing:** pytest, ruff, ty

## Commands
- **Install (dev):** `uv sync --locked` (from `backend/`; Python version comes from `.python-version`)
- **Run:** `uv run python src/app.py` (bundled sample data)
- **Run against live ETL output:** `uv run python src/app.py --etl` (reads `etl/data/cases_gold/caseloads_normalized.csv`)
- **Test:** `uv run pytest`
- **Coverage:** `uv run coverage run -m pytest` then `uv run coverage report -m`
- **Lint:** `uv run ruff check src tests`
- **Typecheck:** `uv run ty check`

Lint and typecheck must exit non-zero on findings. The backend must stay runnable on its own: do not read from `frontend/` or `etl/` by default.

## Boundaries

**Always do:**
- Include unit tests for new functions
- Run lint before committing
- Use environment variables for configuration

**Ask first:**
- Adding new dependencies
- Modifying CI/CD pipelines
- Changes to authentication or authorization logic

**Never do:**
- Commit secrets, API keys, or connection strings
- Edit generated migration files
- Push directly to master branch
