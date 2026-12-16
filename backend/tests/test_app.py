from __future__ import annotations

import json
import logging
from http import HTTPStatus
from pathlib import Path

import pytest

import app as app_module
from app import (
    create_app,
    default_gold_data_path,
    etl_gold_data_path,
    main,
    read_gold_records,
)

BACKEND_ROOT = Path(__file__).resolve().parents[1]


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


def test_gold_endpoint_returns_not_found_when_file_missing(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
):
    missing_path = tmp_path / "missing.json"
    app = create_app(gold_data_path=missing_path)
    app.config.update(TESTING=True)

    with caplog.at_level(logging.WARNING):
        response = app.test_client().get("/api/gold/")

    assert response.status_code == HTTPStatus.NOT_FOUND
    assert str(missing_path) in caplog.text
    assert str(missing_path) not in response.get_data(as_text=True)


def test_gold_endpoint_returns_server_error_when_json_invalid(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
):
    path = tmp_path / "invalid.json"
    path.write_text("{not json", encoding="utf-8")
    app = create_app(gold_data_path=path)
    app.config.update(TESTING=True)

    with caplog.at_level(logging.ERROR):
        response = app.test_client().get("/api/gold/")

    assert response.status_code == HTTPStatus.INTERNAL_SERVER_ERROR
    assert str(path) in caplog.text
    assert "JSONDecodeError" in caplog.text
    assert str(path) not in response.get_data(as_text=True)


def test_default_gold_data_path_is_bundled_inside_backend():
    default_path = default_gold_data_path()

    assert default_path.is_file()
    assert BACKEND_ROOT in default_path.parents


def test_gold_endpoint_serves_bundled_sample_by_default(monkeypatch):
    monkeypatch.delenv("GOLD_DATA_PATH", raising=False)
    app = create_app()
    app.config.update(TESTING=True)

    response = app.test_client().get("/api/gold/")

    assert response.status_code == HTTPStatus.OK
    assert len(response.get_json()) > 0


ETL_HEADER = "file,category,month,year,county,metric,value\n"


def write_etl_csv(path: Path, rows: list[str]) -> Path:
    path.write_text(ETL_HEADER + "\n".join(rows) + "\n", encoding="utf-8")
    return path


def test_read_gold_records_converts_etl_csv_to_sample_json_shape(tmp_path: Path):
    csv_path = write_etl_csv(
        tmp_path / "caseloads_normalized.csv",
        [
            "bronze.csv,Estate,7,2025,Aiken,Added,1234",
            "bronze.csv,Estate,8,2025,Aiken,Disposed,12.5",
            "bronze.csv,Estate,9,2025,Barnwell,Added,DNR",
            "bronze.csv,Estate,10,2025,Barnwell,Added,",
        ],
    )

    records = read_gold_records(csv_path)

    assert records == [
        {
            "file": "bronze.csv",
            "category": "Estate",
            "month": 7,
            "year": 2025,
            "county": "Aiken",
            "metric": "Added",
            "value": 1234,
        },
        {
            "file": "bronze.csv",
            "category": "Estate",
            "month": 8,
            "year": 2025,
            "county": "Aiken",
            "metric": "Disposed",
            "value": 12.5,
        },
        {
            "file": "bronze.csv",
            "category": "Estate",
            "month": 9,
            "year": 2025,
            "county": "Barnwell",
            "metric": "Added",
            "value": "DNR",
        },
        {
            "file": "bronze.csv",
            "category": "Estate",
            "month": 10,
            "year": 2025,
            "county": "Barnwell",
            "metric": "Added",
            "value": None,
        },
    ]


def test_gold_endpoint_serves_etl_csv_as_json(tmp_path: Path):
    csv_path = write_etl_csv(
        tmp_path / "caseloads_normalized.csv",
        ["bronze.csv,Estate,7,2025,Aiken,Added,10"],
    )
    app = create_app(gold_data_path=csv_path)
    app.config.update(TESTING=True)

    response = app.test_client().get("/api/gold/")

    assert response.status_code == HTTPStatus.OK
    assert response.get_json()[0]["value"] == 10
    assert response.get_json()[0]["month"] == 7


def test_gold_endpoint_returns_server_error_when_csv_is_malformed(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
):
    csv_path = write_etl_csv(
        tmp_path / "caseloads_normalized.csv",
        ["bronze.csv,Estate,not-a-month,2025,Aiken,Added,10"],
    )
    app = create_app(gold_data_path=csv_path)
    app.config.update(TESTING=True)

    with caplog.at_level(logging.ERROR):
        response = app.test_client().get("/api/gold/")

    assert response.status_code == HTTPStatus.INTERNAL_SERVER_ERROR
    assert str(csv_path) in caplog.text


def test_gold_endpoint_returns_server_error_when_csv_missing_columns(
    tmp_path: Path,
):
    csv_path = tmp_path / "caseloads_normalized.csv"
    csv_path.write_text("county,value\nAiken,10\n", encoding="utf-8")
    app = create_app(gold_data_path=csv_path)
    app.config.update(TESTING=True)

    response = app.test_client().get("/api/gold/")

    assert response.status_code == HTTPStatus.INTERNAL_SERVER_ERROR


def test_etl_gold_data_path_points_at_sibling_etl_output():
    path = etl_gold_data_path()

    assert path.parts[-4:] == ("etl", "data", "cases_gold", "caseloads_normalized.csv")
    assert path.parents[3] == BACKEND_ROOT.parent


def test_main_without_flag_serves_bundled_sample(monkeypatch):
    captured: dict[str, object] = {}

    class StubApp:
        def run(self, **kwargs: object) -> None:
            captured["run"] = kwargs

    def fake_create_app(gold_data_path: Path | None = None) -> StubApp:
        captured["gold_data_path"] = gold_data_path
        return StubApp()

    monkeypatch.setattr(app_module, "create_app", fake_create_app)

    main([])

    assert captured["gold_data_path"] is None
    assert "run" in captured


def test_main_etl_flag_serves_etl_output(tmp_path: Path, monkeypatch):
    csv_path = write_etl_csv(
        tmp_path / "caseloads_normalized.csv",
        ["bronze.csv,Estate,7,2025,Aiken,Added,10"],
    )
    captured: dict[str, object] = {}

    class StubApp:
        def run(self, **kwargs: object) -> None:
            captured["ran"] = True

    def fake_create_app(gold_data_path: Path | None = None) -> StubApp:
        captured["gold_data_path"] = gold_data_path
        return StubApp()

    monkeypatch.setattr(app_module, "etl_gold_data_path", lambda: csv_path)
    monkeypatch.setattr(app_module, "create_app", fake_create_app)

    main(["--etl"])

    assert captured["gold_data_path"] == csv_path
    assert captured["ran"] is True


def test_main_etl_flag_exits_with_guidance_when_etl_output_missing(
    tmp_path: Path, monkeypatch, capsys: pytest.CaptureFixture[str]
):
    missing = tmp_path / "caseloads_normalized.csv"
    monkeypatch.setattr(app_module, "etl_gold_data_path", lambda: missing)

    with pytest.raises(SystemExit) as exit_info:
        main(["--etl"])

    assert exit_info.value.code == 2
    error_output = capsys.readouterr().err
    assert str(missing) in error_output
    assert "etl/README.md" in error_output
