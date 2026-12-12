"""Flask API that serves Gold caseload records to the local frontend."""

from __future__ import annotations

import argparse
import csv
import json
import math
import os
from collections.abc import Sequence
from http import HTTPStatus
from pathlib import Path

from flask import Flask, abort, jsonify
from flask_cors import CORS

DEFAULT_FRONTEND_ORIGIN = "http://localhost:5173"
DEFAULT_SERVER_HOST = "127.0.0.1"
DEFAULT_SERVER_PORT = 5000
GOLD_COLLECTION_ROUTE = "/api/gold/"
GOLD_COLLECTION_ROUTE_NO_SLASH = "/api/gold"
ENV_FRONTEND_ORIGIN = "FRONTEND_ORIGIN"
ENV_GOLD_DATA_PATH = "GOLD_DATA_PATH"
DATA_ENCODING = "utf-8"
CSV_SUFFIX = ".csv"
CORS_ALLOWED_METHODS = ["GET", "HEAD", "OPTIONS"]
SAMPLE_DATA_SEGMENTS = ("data", "caseloads_sample.json")
ETL_GOLD_SEGMENTS = ("etl", "data", "cases_gold", "caseloads_normalized.csv")
INTEGER_COLUMNS = ("month", "year")
VALUE_COLUMN = "value"
BACKEND_ROOT = Path(__file__).resolve().parents[1]


def default_gold_data_path() -> Path:
    """Bundled sample data, so the backend runs without frontend/ or etl/."""
    return BACKEND_ROOT.joinpath(*SAMPLE_DATA_SEGMENTS)


def etl_gold_data_path() -> Path:
    """Live ETL Gold output. Only used when explicitly requested (--etl)."""
    return BACKEND_ROOT.parent.joinpath(*ETL_GOLD_SEGMENTS)


def _parse_value(raw: str) -> int | float | str | None:
    """Convert an ETL CSV cell the way the sample JSON encodes it.

    Whole numbers become ints, decimals become floats, empty cells become
    null, and text markers such as "DNR" are kept as strings so the frontend
    can treat them as missing data.
    """
    text = raw.strip()
    if text == "":
        return None
    try:
        return int(text)
    except ValueError:
        pass
    try:
        number = float(text)
    except ValueError:
        return text
    return number if math.isfinite(number) else text


def read_gold_records(path: Path) -> list[dict[str, object]]:
    """Read Gold records from a JSON array or an ETL Gold CSV file."""
    if path.suffix.lower() != CSV_SUFFIX:
        with path.open(encoding=DATA_ENCODING) as handle:
            return json.load(handle)

    records: list[dict[str, object]] = []
    with path.open(encoding=DATA_ENCODING, newline="") as handle:
        for row in csv.DictReader(handle):
            record: dict[str, object] = dict(row)
            for column in INTEGER_COLUMNS:
                record[column] = int(row[column])
            record[VALUE_COLUMN] = _parse_value(row[VALUE_COLUMN])
            records.append(record)
    return records


def create_app(gold_data_path: str | Path | None = None) -> Flask:
    app = Flask(__name__)
    frontend_origin = os.environ.get(ENV_FRONTEND_ORIGIN, DEFAULT_FRONTEND_ORIGIN)
    CORS(
        app,
        origins=[frontend_origin],
        methods=CORS_ALLOWED_METHODS,
        supports_credentials=False,
    )

    resolved_gold_path = Path(
        gold_data_path
        if gold_data_path is not None
        else os.environ.get(ENV_GOLD_DATA_PATH, str(default_gold_data_path()))
    )

    def gold_payload():
        if not resolved_gold_path.is_file():
            app.logger.warning("Gold data file not found: %s", resolved_gold_path)
            abort(HTTPStatus.NOT_FOUND)
        try:
            records = read_gold_records(resolved_gold_path)
        except (OSError, ValueError, KeyError):
            # ValueError covers json.JSONDecodeError, bad CSV ints and bad
            # encodings; KeyError covers CSV files missing a required column.
            app.logger.exception(
                "Failed to read Gold data file: %s", resolved_gold_path
            )
            abort(HTTPStatus.INTERNAL_SERVER_ERROR)
        return jsonify(records)

    app.add_url_rule(
        GOLD_COLLECTION_ROUTE,
        endpoint="get_gold_caseload",
        view_func=gold_payload,
        methods=["GET"],
    )
    app.add_url_rule(
        GOLD_COLLECTION_ROUTE_NO_SLASH,
        endpoint="get_gold_caseload_no_slash",
        view_func=gold_payload,
        methods=["GET"],
    )
    return app


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Serve Gold caseload data.")
    parser.add_argument(
        "--etl",
        action="store_true",
        help=(
            "Serve live ETL Gold output (etl/data/cases_gold/"
            "caseloads_normalized.csv) instead of the bundled sample data. "
            f"Overrides {ENV_GOLD_DATA_PATH}."
        ),
    )
    return parser


def main(argv: Sequence[str] | None = None) -> None:
    parser = build_parser()
    args = parser.parse_args(argv)

    gold_data_path: Path | None = None
    if args.etl:
        gold_data_path = etl_gold_data_path()
        if not gold_data_path.is_file():
            parser.error(
                f"ETL Gold file not found: {gold_data_path}. "
                "Run the ETL pipeline first (see etl/README.md)."
            )

    create_app(gold_data_path).run(
        host=DEFAULT_SERVER_HOST, port=DEFAULT_SERVER_PORT
    )


if __name__ == "__main__":
    main()
