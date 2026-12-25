import { geoMercator, geoPath } from "d3-geo";
import { select } from "d3-selection";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import {
  COMPLETENESS_CONFIG,
  getClearanceStatus,
  MAP_DIMENSIONS,
} from "../constants/clearanceThresholds";
import {
  computeCountySummaryMetrics,
  type CountyClearanceSummary,
  type CountySummaryMetrics,
  type DateRangeFilter,
} from "../services/clearanceData";
import { formatClearanceRate, formatDateRange } from "../utils/formatters";
import { t } from "../i18n";
import { MapTooltip } from "./MapTooltip";

export interface CountyProperties {
  name: string;
}

export type ScTopology = Topology<{
  counties: GeometryCollection<CountyProperties>;
}>;

const SVG_NS = "http://www.w3.org/2000/svg";
const PATTERN_SIZE = 8;
const MAP_TABINDEX = {
  STOP: "0",
  SKIP: "-1",
} as const;
const MAP_NAV_STEP = 1;
const MAP_NAV_NEXT_KEYS = new Set(["ArrowRight", "ArrowDown"]);
const MAP_NAV_PREV_KEYS = new Set(["ArrowLeft", "ArrowUp"]);

function countyPaths(svgElement: SVGSVGElement): SVGPathElement[] {
  return Array.from(
    svgElement.querySelectorAll<SVGPathElement>("path.county-path"),
  );
}

function setMapTabStop(
  paths: readonly SVGPathElement[],
  activePath: SVGPathElement,
): void {
  for (const path of paths) {
    path.setAttribute(
      "tabindex",
      path === activePath ? MAP_TABINDEX.STOP : MAP_TABINDEX.SKIP,
    );
  }
}

function focusAdjacentCounty(
  svgElement: SVGSVGElement,
  currentPath: SVGPathElement,
  step: number,
): void {
  const paths = countyPaths(svgElement);
  const currentIndex = paths.indexOf(currentPath);
  if (currentIndex < 0 || paths.length === 0) {
    return;
  }
  const nextIndex = (currentIndex + step + paths.length) % paths.length;
  const nextPath = paths[nextIndex];
  setMapTabStop(paths, nextPath);
  nextPath.focus();
}

function formatCompletenessText(metrics: CountySummaryMetrics): string {
  const percent = Math.round(
    metrics.completenessRatio * COMPLETENESS_CONFIG.PERCENT_MULTIPLIER,
  );
  return t("completenessSummary")
    .replace("{reported}", String(metrics.reportedPeriods))
    .replace("{total}", String(metrics.totalPeriods))
    .replace("{percent}", String(percent));
}

function getCountyRateText(summary?: CountyClearanceSummary): string {
  if (!summary) {
    return t("insufficientDataLabel");
  }
  const metrics = computeCountySummaryMetrics(summary);
  return metrics.isSufficientData
    ? formatClearanceRate(metrics.clearanceRate)
    : t("insufficientDataLabel");
}

function buildTooltipLabel(
  countyName: string,
  summary?: CountyClearanceSummary,
): string {
  return `${countyName}: ${getCountyRateText(summary)}`;
}

function buildRegionLabel(
  countyName: string,
  summary?: CountyClearanceSummary,
): string {
  if (!summary) {
    return `${countyName}: ${t("insufficientDataLabel")}`;
  }
  const metrics = computeCountySummaryMetrics(summary);
  return `${countyName}: ${getCountyRateText(summary)} (${formatCompletenessText(metrics)})`;
}

export interface ChoroplethMapElement extends SVGSVGElement {
  dismissTooltip: () => void;
}

export function renderChoroplethMap(
  summaries: readonly CountyClearanceSummary[],
  topology?: ScTopology,
  dateRange?: DateRangeFilter,
  selectedCounty?: string | null,
  onSelectCounty?: (county: string | null) => void,
  describedById?: string,
  labelledById?: string,
): ChoroplethMapElement {
  const summaryByCounty = new Map<string, CountyClearanceSummary>();
  for (const item of summaries) {
    summaryByCounty.set(item.county.toLowerCase(), item);
  }

  const titleText = dateRange
    ? `${t("mapTitle")} (${formatDateRange(dateRange.start, dateRange.end)})`
    : t("mapTitle");
  const descText = dateRange
    ? `${t("mapDesc")} (${formatDateRange(dateRange.start, dateRange.end)})`
    : t("mapDesc");

  const svgElement = document.createElementNS(
    SVG_NS,
    "svg",
  ) as ChoroplethMapElement;
  svgElement.dismissTooltip = () => {};
  const ariaLabelledBy = labelledById
    ? `${labelledById} mapTitle`
    : "mapTitle mapDesc";
  const svg = select(svgElement)
    .attr("class", "choropleth-svg")
    .attr("viewBox", `0 0 ${MAP_DIMENSIONS.WIDTH} ${MAP_DIMENSIONS.HEIGHT}`)
    .attr("role", "group")
    .attr("aria-labelledby", ariaLabelledBy)
    .on("mousedown", (event: MouseEvent) => {
      if (event.detail > 1) {
        event.preventDefault();
      }
    });

  if (describedById) {
    svg.attr("aria-describedby", `mapDesc ${describedById}`);
  }

  svg
    .append("desc")
    .attr("id", "mapDesc")
    .attr("class", "map-date-range-desc")
    .text(descText);

  const defs = svg.append("defs");
  defs.append("title").attr("id", "mapTitle").text(titleText);

  const insufficientPattern = defs
    .append("pattern")
    .attr("id", "pattern-insufficient-data")
    .attr("width", PATTERN_SIZE)
    .attr("height", PATTERN_SIZE)
    .attr("patternUnits", "userSpaceOnUse")
    .attr("patternTransform", "rotate(45)");
  insufficientPattern
    .append("rect")
    .attr("width", PATTERN_SIZE)
    .attr("height", PATTERN_SIZE)
    .attr("fill", "var(--color-insufficient-bg)");
  insufficientPattern
    .append("line")
    .attr("x1", 0)
    .attr("y1", 0)
    .attr("x2", 0)
    .attr("y2", PATTERN_SIZE)
    .attr("stroke", "var(--color-insufficient-stripe)")
    .attr("stroke-width", 2.5);

  const countyGroup = svg.append("g").attr("class", "counties-layer");

  if (!topology) {
    return svgElement;
  }

  const geojson = feature(
    topology,
    topology.objects.counties,
  ) as FeatureCollection<Geometry, CountyProperties>;

  const projection = geoMercator().fitSize(
    [MAP_DIMENSIONS.WIDTH, MAP_DIMENSIONS.HEIGHT],
    geojson,
  );
  const pathGenerator = geoPath(projection);
  const tooltip = new MapTooltip();
  let hoveredPath: SVGPathElement | null = null;
  let isPointerDown = false;
  svgElement.dismissTooltip = () => {
    tooltip.hide();
  };

  countyGroup
    .selectAll<SVGPathElement, Feature<Geometry, CountyProperties>>(
      "path.county-path",
    )
    .data(geojson.features)
    .join("path")
    .attr("class", (d) => {
      const countyName = d.properties?.name ?? "";
      const summary = summaryByCounty.get(countyName.toLowerCase());
      const metrics = summary ? computeCountySummaryMetrics(summary) : null;
      const statusClass = getClearanceStatus(
        metrics?.clearanceRate ?? null,
        metrics?.isSufficientData ?? false,
      );
      const isSelected = Boolean(
        selectedCounty &&
        countyName.toLowerCase() === selectedCounty.toLowerCase(),
      );
      return `county-path ${statusClass}${isSelected ? " is-selected" : ""}`;
    })
    .attr("data-county", (d) => d.properties?.name ?? "")
    .attr("tabindex", MAP_TABINDEX.SKIP)
    .attr("role", "button")
    .attr("aria-label", (d) => {
      const countyName = d.properties?.name ?? "";
      const summary = summaryByCounty.get(countyName.toLowerCase());
      return buildRegionLabel(countyName, summary);
    })
    .attr("aria-pressed", (d) => {
      const countyName = d.properties?.name ?? "";
      const isSelected = Boolean(
        selectedCounty &&
        countyName.toLowerCase() === selectedCounty.toLowerCase(),
      );
      return isSelected ? "true" : "false";
    })
    .attr("d", (d) => pathGenerator(d) ?? "")
    .on("mousedown", () => {
      isPointerDown = true;
    })
    .on("mouseup", () => {
      isPointerDown = false;
    })
    .on("mouseover", (event: MouseEvent, d) => {
      hoveredPath = event.currentTarget as SVGPathElement;
      const countyName = d.properties?.name ?? "";
      const summary = summaryByCounty.get(countyName.toLowerCase());
      tooltip.show(buildTooltipLabel(countyName, summary), {
        clientX: event.clientX,
        clientY: event.clientY,
      });
    })
    .on("mousemove", (event: MouseEvent) => {
      tooltip.move({
        clientX: event.clientX,
        clientY: event.clientY,
      });
    })
    .on("mouseout", () => {
      hoveredPath = null;
      isPointerDown = false;
      tooltip.hide();
    })
    .on("focus", (event: FocusEvent, d) => {
      const pathEl = event.currentTarget as SVGPathElement;
      setMapTabStop(countyPaths(svgElement), pathEl);
      if (isPointerDown || hoveredPath === pathEl) {
        return;
      }
      const countyName = d.properties?.name ?? "";
      const summary = summaryByCounty.get(countyName.toLowerCase());
      tooltip.showForElement(buildTooltipLabel(countyName, summary), pathEl);
    })
    .on("blur", () => {
      if (isPointerDown || hoveredPath !== null) {
        return;
      }
      tooltip.hide();
    })
    .on("click", (event, d) => {
      const countyName = d.properties?.name ?? "";
      const pathEl = event.currentTarget as SVGPathElement;
      const isSelected = pathEl.classList.contains("is-selected");
      const nextSelected = isSelected ? null : countyName;
      onSelectCounty?.(nextSelected);
      pathEl.dispatchEvent(
        new CustomEvent("countySelected", {
          bubbles: true,
          detail: { county: nextSelected },
        }),
      );
    })
    .on("keydown", (event: KeyboardEvent, d) => {
      const pathEl = event.currentTarget as SVGPathElement;
      if (event.key === "Escape") {
        tooltip.hide();
        return;
      }
      if (
        MAP_NAV_NEXT_KEYS.has(event.key) ||
        MAP_NAV_PREV_KEYS.has(event.key)
      ) {
        event.preventDefault();
        const step = MAP_NAV_NEXT_KEYS.has(event.key)
          ? MAP_NAV_STEP
          : -MAP_NAV_STEP;
        focusAdjacentCounty(svgElement, pathEl, step);
        return;
      }
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        const countyName = d.properties?.name ?? "";
        const isSelected = pathEl.classList.contains("is-selected");
        const nextSelected = isSelected ? null : countyName;
        onSelectCounty?.(nextSelected);
        pathEl.dispatchEvent(
          new CustomEvent("countySelected", {
            bubbles: true,
            detail: { county: nextSelected },
          }),
        );
      }
    });

  const renderedPaths = countyPaths(svgElement);
  const selectedPath = renderedPaths.find((path) =>
    path.classList.contains("is-selected"),
  );
  const initialTabStop = selectedPath ?? renderedPaths[0];
  if (initialTabStop) {
    setMapTabStop(renderedPaths, initialTabStop);
  }

  return svgElement;
}
