# AGENTS.md

## Project Overview
Backend service web api

## Tech Stack
- **Languages:** Python
- **Framework:** Flask
- **Testing:** pytest, ruff, ty

## Commands
- **Install (dev):** `python -m venv .venv` then activate and `pip install -r requirements-dev.txt`
- **Run:** `python src/app.py` (from `backend/`)
- **Test:** `pytest`
- **Lint:** `ruff check src tests`
- **Typecheck:** `ty check`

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
