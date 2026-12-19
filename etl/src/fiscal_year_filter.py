"""Selects pipeline files by the fiscal year encoded in their filename."""

import logging
import re
from collections.abc import Collection
from pathlib import Path
from typing import Final

logger = logging.getLogger(__name__)

# Mirrors downloader.BRONZE_FILENAME_TEMPLATE; Silver files keep the Bronze stem.
# The second year names the fiscal year (2022_to_2023 is FY2023).
FILE_STEM_PATTERN: Final[re.Pattern[str]] = re.compile(
    r"estate_monthly_caseload_\d{4}_to_(?P<fiscal_year>\d{4})_bronze"
)


def filter_by_fiscal_year(files: list[Path], fiscal_years: Collection[int] | None) -> list[Path]:
    """Returns the files whose fiscal year is in fiscal_years, leaving the rest on disk.

    None disables filtering; an empty collection matches no files.
    """
    if fiscal_years is None:
        return files

    selected: list[Path] = []
    for file_path in files:
        match = FILE_STEM_PATTERN.fullmatch(file_path.stem)
        if match is None:
            logger.warning(f"Skipping {file_path.name}: cannot determine fiscal year from filename")
        elif int(match["fiscal_year"]) not in fiscal_years:
            logger.info(f"Skipping {file_path.name}: outside the selected fiscal years")
        else:
            selected.append(file_path)

    if not selected:
        logger.warning("No files match the selected fiscal years")
    return selected
