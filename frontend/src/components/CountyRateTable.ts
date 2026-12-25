import {
  COMPLETENESS_CONFIG,
  CompletenessTier,
  type CompletenessTierType,
  DATE_SELECTION_CONSTRAINTS,
  getClearanceStatus,
} from "../constants/clearanceThresholds";
import { t } from "../i18n";
import {
  computeCountySummaryMetrics,
  type CountyClearanceSummary,
  type DateRangeFilter,
} from "../services/clearanceData";
import { formatClearanceRate, formatDateRange } from "../utils/formatters";

const TABLE_COL_SPAN = 4;

function getCompletenessText(completenessTier: CompletenessTierType): string {
  switch (completenessTier) {
    case CompletenessTier.COMPLETE:
      return t("completenessComplete");
    case CompletenessTier.PARTIAL:
      return t("completenessPartial");
    case CompletenessTier.INSUFFICIENT:
      return t("completenessInsufficient");
  }
}

export function renderCountyRateTable(
  summaries: readonly CountyClearanceSummary[],
  dateRange?: DateRangeFilter,
  loading = false,
  selectedCounty?: string | null,
  onSelectCounty?: (county: string | null) => void,
): HTMLTableElement {
  const table = document.createElement("table");
  table.className = "clearance-table";

  const caption = document.createElement("caption");
  caption.className = "table-date-range-caption";
  if (loading) {
    caption.textContent = t("loadingData");
  } else if (dateRange) {
    caption.textContent = `${t("pageTitle")} (${formatDateRange(dateRange.start, dateRange.end)})`;
  } else {
    caption.textContent = t("pageTitle");
  }
  table.appendChild(caption);

  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");

  const countyHeader = document.createElement("th");
  countyHeader.scope = "col";
  countyHeader.textContent = t("tableHeaderCounty");

  const rateHeader = document.createElement("th");
  rateHeader.scope = "col";
  rateHeader.textContent = t("tableHeaderRate");

  const completenessHeader = document.createElement("th");
  completenessHeader.scope = "col";
  completenessHeader.textContent = t("tableHeaderCompleteness");

  const periodsHeader = document.createElement("th");
  periodsHeader.scope = "col";
  periodsHeader.textContent = t("tableHeaderReportedPeriods");

  headerRow.append(countyHeader, rateHeader, completenessHeader, periodsHeader);
  thead.appendChild(headerRow);

  const tbody = document.createElement("tbody");
  if (summaries.length === DATE_SELECTION_CONSTRAINTS.EMPTY_COUNT) {
    if (!loading) {
      const emptyRow = document.createElement("tr");
      emptyRow.className = "empty-table-row";
      const emptyCell = document.createElement("td");
      emptyCell.colSpan = TABLE_COL_SPAN;
      emptyCell.className = "empty-table-cell";
      emptyCell.textContent = t("noRecordsFound");
      emptyRow.appendChild(emptyCell);
      tbody.appendChild(emptyRow);
    }
  } else {
    for (const item of summaries) {
      const row = document.createElement("tr");
      const metrics = computeCountySummaryMetrics(item);
      const statusClass = getClearanceStatus(
        metrics.clearanceRate,
        metrics.isSufficientData,
      );
      const isSelected = Boolean(
        selectedCounty &&
        item.county.toLowerCase() === selectedCounty.toLowerCase(),
      );
      row.className = `county-row ${statusClass}${isSelected ? " is-selected" : ""}`;
      row.setAttribute("data-county", item.county);
      row.tabIndex = 0;
      row.setAttribute("aria-selected", isSelected ? "true" : "false");

      const triggerSelect = () => {
        const willSelect = !row.classList.contains("is-selected");
        const nextSelected = willSelect ? item.county : null;
        onSelectCounty?.(nextSelected);
        row.dispatchEvent(
          new CustomEvent("countySelected", {
            bubbles: true,
            detail: { county: nextSelected },
          }),
        );
      };

      row.addEventListener("click", () => {
        triggerSelect();
      });

      row.addEventListener("keydown", (event: KeyboardEvent) => {
        if (event.key === "Escape") {
          onSelectCounty?.(null);
          row.dispatchEvent(
            new CustomEvent("countySelected", {
              bubbles: true,
              detail: { county: null },
            }),
          );
          return;
        }
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          triggerSelect();
        }
      });

      const countyCell = document.createElement("th");
      countyCell.scope = "row";
      countyCell.className = "county-name-cell";
      countyCell.textContent = item.county;

      const rateCell = document.createElement("td");
      rateCell.className = `county-rate-cell ${statusClass}`;
      rateCell.dataset.label = t("tableHeaderRate");
      rateCell.textContent = metrics.isSufficientData
        ? formatClearanceRate(metrics.clearanceRate)
        : t("insufficientDataLabel");

      const completenessCell = document.createElement("td");
      completenessCell.className = "county-completeness-cell";
      completenessCell.dataset.label = t("tableHeaderCompleteness");
      completenessCell.textContent = getCompletenessText(
        metrics.completenessTier,
      );

      const periodsCell = document.createElement("td");
      periodsCell.className = "county-periods-cell";
      periodsCell.dataset.label = t("tableHeaderReportedPeriods");
      if (metrics.totalPeriods > DATE_SELECTION_CONSTRAINTS.EMPTY_COUNT) {
        const pct = Math.round(
          metrics.completenessRatio * COMPLETENESS_CONFIG.PERCENT_MULTIPLIER,
        );
        periodsCell.textContent = `${metrics.reportedPeriods}/${metrics.totalPeriods} (${pct}%)`;
      } else {
        periodsCell.textContent = t("noDataLabel");
      }

      row.append(countyCell, rateCell, completenessCell, periodsCell);
      tbody.appendChild(row);
    }
  }

  table.append(thead, tbody);
  return table;
}
