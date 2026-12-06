"""Flask API that serves Gold caseload records to the local frontend."""

from __future__ import annotations

import json
import os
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
JSON_ENCODING = "utf-8"
CORS_ALLOWED_METHODS = ["GET", "HEAD", "OPTIONS"]
SAMPLE_DATA_SEGMENTS = ("frontend", "public", "data", "caseloads_sample.json")


def default_gold_data_path() -> Path:
    backend_root = Path(__file__).resolve().parents[1]
    repo_root = backend_root.parent
    return repo_root.joinpath(*SAMPLE_DATA_SEGMENTS)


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
            abort(HTTPStatus.NOT_FOUND)
        try:
            with resolved_gold_path.open(encoding=JSON_ENCODING) as handle:
                records = json.load(handle)
        except (OSError, json.JSONDecodeError):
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


if __name__ == "__main__":
    create_app().run(host=DEFAULT_SERVER_HOST, port=DEFAULT_SERVER_PORT)
