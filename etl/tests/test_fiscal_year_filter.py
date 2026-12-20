"""Offline tests for limiting Silver and Gold to the selected fiscal years (issue #50)."""

import json
import logging
from unittest.mock import MagicMock, patch

import pandas as pd
import pyarrow.parquet as pq
import pytest

import orchestrator
from downloader import BRONZE_FILENAME_TEMPLATE
from fiscal_year_filter import filter_by_fiscal_year
from normalize import SCHEMA, SilverToGoldNormalizer
from pdf_extraction import BronzeToSilverExtractor

ROWS = [
    ["South Carolina Court Administration\nEstate Monthly Caseload Report\nPeriod", None, None],
    ["", "", "July"],
    ["Abbeville", None, None],
    [None, "Added", "1"],
]


def pdf_name(fiscal_year):
    return BRONZE_FILENAME_TEMPLATE.format(year=fiscal_year - 1, next_year=fiscal_year)


def csv_name(fiscal_year):
    return pdf_name(fiscal_year).replace(".pdf", ".csv")


def write_pdf(directory, fiscal_year):
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / pdf_name(fiscal_year)
    path.write_bytes(f"%PDF fake {fiscal_year}".encode())
    return path


def write_silver(directory, fiscal_year):
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / csv_name(fiscal_year)
    pd.DataFrame({"raw_row": [json.dumps(row) for row in ROWS]}).to_csv(path, index=False)
    return path


def gold_files(gold_dir):
    """Returns the source files present in the Gold CSV and in the Gold Parquet."""
    csv_files = set(pd.read_csv(gold_dir / "caseloads_normalized.csv")["file"])
    parquet_files = set(pq.read_table(gold_dir / "caseloads_normalized.parquet")["file"].to_pylist())
    return csv_files, parquet_files


@pytest.fixture
def pdf_open():
    page = MagicMock()
    page.extract_table.return_value = ROWS
    with patch("pdf_extraction.pdfplumber.open") as open_mock:
        open_mock.return_value.__enter__.return_value.pages = [page]
        yield open_mock


class TestFilterByFiscalYear:
    def test_none_keeps_every_file(self, tmp_path):
        files = [tmp_path / pdf_name(2023), tmp_path / "other.pdf"]
        assert filter_by_fiscal_year(files, None) == files

    @pytest.mark.parametrize("empty", [set(), [], ()])
    def test_empty_collection_matches_nothing(self, tmp_path, caplog, empty):
        with caplog.at_level(logging.INFO):
            assert filter_by_fiscal_year([tmp_path / pdf_name(2023)], empty) == []
        assert [r.levelname for r in caplog.records] == ["INFO", "WARNING"]

    def test_second_year_is_the_fiscal_year(self, tmp_path, caplog):
        fy2022, fy2023 = tmp_path / pdf_name(2022), tmp_path / pdf_name(2023)
        with caplog.at_level(logging.INFO):
            assert filter_by_fiscal_year([fy2022, fy2023], {2022}) == [fy2022]
        assert [(r.levelname, fy2023.name in r.message) for r in caplog.records] == [("INFO", True)]

    @pytest.mark.parametrize("name", ["notes.pdf", "other_2022_to_2023.pdf", "copy_" + pdf_name(2023)])
    def test_unparseable_name_is_skipped_with_warning(self, tmp_path, caplog, name):
        with caplog.at_level(logging.INFO):
            assert filter_by_fiscal_year([tmp_path / name, tmp_path / pdf_name(2023)], {2023}) == [
                tmp_path / pdf_name(2023)
            ]
        assert [(r.levelname, name in r.message) for r in caplog.records] == [("WARNING", True)]


class TestSilver:
    def test_out_of_range_pdf_is_skipped_even_with_existing_csv(self, tmp_path, pdf_open):
        bronze, silver = tmp_path / "bronze", tmp_path / "silver"
        selected_pdf, other_pdf = write_pdf(bronze, 2023), write_pdf(bronze, 2024)
        other_csv = write_silver(silver, 2024)
        before = other_pdf.read_bytes(), other_csv.read_bytes()

        outputs = BronzeToSilverExtractor(
            bronze, silver, tmp_path / "provenance", fiscal_years={2023}
        ).extract_all()

        assert outputs == [silver / csv_name(2023)]
        pdf_open.assert_called_once_with(selected_pdf)
        assert (other_pdf.read_bytes(), other_csv.read_bytes()) == before

    def test_empty_selection_extracts_nothing(self, tmp_path, pdf_open):
        write_pdf(tmp_path / "bronze", 2023)
        extractor = BronzeToSilverExtractor(
            tmp_path / "bronze", tmp_path / "silver", tmp_path / "provenance", fiscal_years=set()
        )
        assert extractor.extract_all() == []
        pdf_open.assert_not_called()


class TestGold:
    def test_subset_rerun_drops_orphan_silver_csv(self, tmp_path):
        silver, gold, provenance = tmp_path / "silver", tmp_path / "gold", tmp_path / "provenance"
        write_silver(silver, 2023)
        orphan = write_silver(silver, 2024)
        orphan_before = orphan.read_bytes()
        SilverToGoldNormalizer().normalize(silver, gold, provenance)
        both = {csv_name(2023), csv_name(2024)}
        assert gold_files(gold) == (both, both)

        SilverToGoldNormalizer().normalize(silver, gold, provenance, fiscal_years={2023})

        assert gold_files(gold) == ({csv_name(2023)}, {csv_name(2023)})
        last_record = json.loads((provenance / "provenance_log.jsonl").read_text().splitlines()[-1])
        assert last_record["derived_from"] == [csv_name(2023)]
        assert orphan.read_bytes() == orphan_before

    def test_zero_matches_writes_header_only_gold(self, tmp_path):
        silver, gold, provenance = tmp_path / "silver", tmp_path / "gold", tmp_path / "provenance"
        write_silver(silver, 2024)
        SilverToGoldNormalizer().normalize(silver, gold, provenance)

        df = SilverToGoldNormalizer().normalize(silver, gold, provenance, fiscal_years=set())

        assert df.empty
        assert (gold / "caseloads_normalized.csv").read_text().strip() == ",".join(SCHEMA)
        assert gold_files(gold) == (set(), set())


class TestRunPipeline:
    @pytest.fixture
    def data_dir(self, tmp_path, monkeypatch, pdf_open):
        """Points run_pipeline at tmp_path, where run_pipeline derives its base directory."""
        monkeypatch.setattr(orchestrator, "__file__", str(tmp_path / "src" / "orchestrator.py"))
        monkeypatch.setattr(orchestrator, "setup_logging", MagicMock())
        return tmp_path / "data"

    def test_only_requested_years_reach_gold(self, data_dir):
        bronze, silver, gold = (data_dir / name for name in ("pdfs_bronze", "cases_silver", "cases_gold"))
        leftovers = [write_pdf(bronze, 2024), write_silver(silver, 2024), write_silver(silver, 2019)]
        before = [path.read_bytes() for path in leftovers]

        def fake_download(output_dir, provenance_dir, *, start_year, end_year, overwrite_existing):
            for fiscal_year in range(start_year, end_year + 1):
                write_pdf(output_dir, fiscal_year)

        with patch("orchestrator.download_pdfs", side_effect=fake_download) as download:
            orchestrator.run_pipeline(start_year=2022, end_year=2023)

        download.assert_called_once()
        assert {p.name for p in silver.glob("*.csv")} == {csv_name(y) for y in (2019, 2022, 2023, 2024)}
        selected = {csv_name(2022), csv_name(2023)}
        assert gold_files(gold) == (selected, selected)
        assert [path.read_bytes() for path in leftovers] == before

    @pytest.mark.parametrize(
        "start_year, end_year, expected",
        [(2000, 2009, {2008, 2009}), (2023, 2020, {2023}), (2022, 2023, {2022, 2023})],
    )
    def test_config_uses_downloader_bounds(self, tmp_path, start_year, end_year, expected):
        config = orchestrator.PipelineConfig.from_base_dir(tmp_path, start_year=start_year, end_year=end_year)
        assert config.fiscal_years == expected
