from __future__ import annotations

import json
from http import HTTPStatus
from pathlib import Path

import pytest

from app import create_app


@pytest.fixture
def gold_records() -> list[dict[str, object]]:
    return [
        {
            "file": "test.csv",
            "category": "Estate",
            "month": 7,
            "year": 2025,
            "county": "Aiken",
            "metric": "Added",
            "value": 10,
        }
    ]


@pytest.fixture
def gold_file(tmp_path: Path, gold_records: list[dict[str, object]]) -> Path:
    path = tmp_path / "caseloads.json"
    path.write_text(json.dumps(gold_records), encoding="utf-8")
    return path


@pytest.fixture
def client(gold_file: Path):
    app = create_app(gold_data_path=gold_file)
    app.config.update(TESTING=True)
    return app.test_client()


def test_gold_endpoint_returns_records_without_auth(client, gold_records):
    response = client.get("/api/gold/")

    assert response.status_code == HTTPStatus.OK
    assert response.get_json() == gold_records
    assert "Authorization" not in response.request.headers


def test_gold_endpoint_accepts_path_without_trailing_slash(client, gold_records):
    response = client.get("/api/gold")

    assert response.status_code == HTTPStatus.OK
    assert response.get_json() == gold_records


def test_gold_endpoint_allows_cors_from_vite_origin(client):
    response = client.get(
        "/api/gold/",
        headers={"Origin": "http://localhost:5173"},
    )

    assert response.status_code == HTTPStatus.OK
    assert response.headers["Access-Control-Allow-Origin"] == "http://localhost:5173"


def test_gold_preflight_allows_get_from_vite_origin(client):
    response = client.options(
        "/api/gold/",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )

    assert response.status_code in {HTTPStatus.OK, HTTPStatus.NO_CONTENT}
    assert response.headers["Access-Control-Allow-Origin"] == "http://localhost:5173"
    allow_methods = response.headers.get("Access-Control-Allow-Methods", "")
    assert "GET" in allow_methods.upper()


def test_gold_endpoint_returns_not_found_when_file_missing(tmp_path: Path):
    app = create_app(gold_data_path=tmp_path / "missing.json")
    app.config.update(TESTING=True)

    response = app.test_client().get("/api/gold/")

    assert response.status_code == HTTPStatus.NOT_FOUND


def test_gold_endpoint_returns_server_error_when_json_invalid(tmp_path: Path):
    path = tmp_path / "invalid.json"
    path.write_text("{not json", encoding="utf-8")
    app = create_app(gold_data_path=path)
    app.config.update(TESTING=True)

    response = app.test_client().get("/api/gold/")

    assert response.status_code == HTTPStatus.INTERNAL_SERVER_ERROR
