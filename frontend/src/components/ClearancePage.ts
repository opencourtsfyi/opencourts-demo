import {
  ClearanceStatus,
  DATE_SELECTION_CONSTRAINTS,
} from "../constants/clearanceThresholds";
import { t } from "../i18n";
import {
  createMissingCountySummary,
  getDefaultDateRange,
  type CountyClearanceSummary,
  type DateRangeFilter,
} from "../services/clearanceData";
import { formatDateRange } from "../utils/formatters";
import { renderChoroplethMap, type ScTopology } from "./ChoroplethMap";
import { renderCountyRateTable } from "./CountyRateTable";
import {
  renderDateRangeSelector,
  updateDateRangeSelector,
  type DateRangeSelectorElement,
} from "./DateRangeSelector";
import { renderTimeSeriesDrawer } from "./TimeSeriesDrawer";

export interface ClearancePageOptions {
  summaries: readonly CountyClearanceSummary[];
  dateRange?: DateRangeFilter;
  availableRange?: DateRangeFilter;
  disabled?: boolean;
  loading?: boolean;
  loadError?: boolean;
  topology?: ScTopology;
  onDateRangeChange?: (newRange: DateRangeFilter) => void;
  selectedCounty?: string | null;
  onSelectCounty?: (county: string | null) => void;
}

const DEFAULT_AVAILABLE_RANGE: DateRangeFilter = {
  start: { year: 2023, month: 7 },
  end: { year: 2026, month: 6 },
};

const PAGE_IDS = {
  COUNTY_MAP: "countyMap",
  COUNTY_TABLE_TOGGLE: "countyTableToggle",
} as const;

function createSkipLinks(): HTMLElement {
  const skipNav = document.createElement("nav");
  skipNav.className = "skip-links";
  skipNav.setAttribute("aria-label", t("skipLinksLabel"));

  const skipToMap = document.createElement("a");
  skipToMap.className = "skip-link";
  skipToMap.href = `#${PAGE_IDS.COUNTY_MAP}`;
  skipToMap.tabIndex = 0;
  skipToMap.textContent = t("skipToMap");

  const skipToTable = document.createElement("a");
  skipToTable.className = "skip-link";
  skipToTable.href = `#${PAGE_IDS.COUNTY_TABLE_TOGGLE}`;
  skipToTable.tabIndex = 0;
  skipToTable.textContent = t("skipToTable");

  skipNav.append(skipToMap, skipToTable);
  return skipNav;
}

function createLegend(): HTMLElement {
  const legendContainer = document.createElement("div");
  legendContainer.className = "clearance-legend";

  const prefix = document.createElement("span");
  prefix.className = "legend-label";
  prefix.textContent = t("legendLabel");
  legendContainer.appendChild(prefix);

  const list = document.createElement("ul");
  list.className = "legend-list";
  list.setAttribute("role", "list");

  const items = [
    { status: ClearanceStatus.TIER_1, text: t("legendTier1") },
    { status: ClearanceStatus.TIER_2, text: t("legendTier2") },
    { status: ClearanceStatus.TIER_3, text: t("legendTier3") },
    { status: ClearanceStatus.TIER_4, text: t("legendTier4") },
    {
      status: ClearanceStatus.INSUFFICIENT_DATA,
      text: t("legendInsufficientData"),
    },
  ];

  for (const item of items) {
    const li = document.createElement("li");
    li.className = "legend-item";
    li.setAttribute("role", "listitem");

    const swatch = document.createElement("span");
    swatch.className = `legend-swatch ${item.status}`;
    swatch.setAttribute("aria-hidden", "true");

    const label = document.createElement("span");
    label.textContent = item.text;

    li.append(swatch, label);
    list.appendChild(li);
  }

  legendContainer.appendChild(list);
  return legendContainer;
}

function createLoadingIndicator(): HTMLElement {
  const wrapper = document.createElement("div");
  wrapper.className = "data-loading";
  wrapper.setAttribute("role", "status");
  wrapper.setAttribute("aria-live", "polite");

  const spinner = document.createElement("span");
  spinner.className = "loading-spinner";
  spinner.setAttribute("aria-hidden", "true");

  const label = document.createElement("span");
  label.className = "loading-label";
  label.textContent = t("loadingData");

  wrapper.append(spinner, label);
  return wrapper;
}

function createLoadErrorMessage(): HTMLParagraphElement {
  const errorEl = document.createElement("p");
  errorEl.className = "data-load-error error-banner";
  errorEl.setAttribute("role", "alert");
  errorEl.textContent = t("errorLoadingData");
  return errorEl;
}

export function renderClearancePage(
  container: HTMLElement,
  options: ClearancePageOptions,
): void {
  const {
    summaries,
    dateRange = getDefaultDateRange(),
    availableRange = DEFAULT_AVAILABLE_RANGE,
    topology,
    onDateRangeChange,
    selectedCounty: initialSelectedCounty = null,
    onSelectCounty,
  } = options;

  const isLoading = options.loading ?? false;
  const hasLoadError = options.loadError ?? false;
  let currentSelectedCounty: string | null = initialSelectedCounty;
  let lastTriggerElement: HTMLElement | SVGElement | null = null;

  const isDataEmpty =
    !isLoading &&
    !hasLoadError &&
    (options.disabled ??
      (summaries.length === DATE_SELECTION_CONSTRAINTS.EMPTY_COUNT &&
        !options.availableRange));
  const isSelectorDisabled = isLoading || isDataEmpty || hasLoadError;

  let main = container.querySelector<HTMLElement>(".clearance-page");
  if (!main) {
    main = document.createElement("main");
    main.className = "clearance-page";
    container.replaceChildren(main);
  }
  const mainElement = main;

  let skipNav = main.querySelector<HTMLElement>(".skip-links");
  if (!skipNav) {
    skipNav = createSkipLinks();
    main.insertBefore(skipNav, main.firstChild);
  }

  let header = main.querySelector<HTMLElement>(".clearance-header");
  if (!header) {
    header = document.createElement("header");
    header.className = "clearance-header";
    main.appendChild(header);
  }

  let heading = header.querySelector("h1");
  if (!heading) {
    heading = document.createElement("h1");
    heading.textContent = t("pageTitle");
    header.appendChild(heading);
  }

  let selectorContainer = header.querySelector<DateRangeSelectorElement>(
    ".date-range-selector",
  );
  if (!selectorContainer) {
    selectorContainer = renderDateRangeSelector({
      availableRange,
      selectedRange: dateRange,
      disabled: isSelectorDisabled,
      loading: isLoading,
      onDateRangeChange,
    });
    header.appendChild(selectorContainer);
  } else {
    updateDateRangeSelector(selectorContainer, {
      availableRange,
      selectedRange: dateRange,
      disabled: isSelectorDisabled,
      loading: isLoading,
      onDateRangeChange,
    });
  }

  let errorBanner =
    header.querySelector<HTMLParagraphElement>(".data-load-error");
  if (hasLoadError) {
    if (!errorBanner) {
      errorBanner = createLoadErrorMessage();
      header.appendChild(errorBanner);
    }
  } else if (errorBanner) {
    errorBanner.remove();
  }

  let emptyNotice =
    header.querySelector<HTMLParagraphElement>(".no-records-notice");
  if (isDataEmpty) {
    if (!emptyNotice) {
      emptyNotice = document.createElement("p");
      emptyNotice.className = "no-records-notice";
      emptyNotice.textContent = t("noRecordsFound");
      header.appendChild(emptyNotice);
    }
  } else if (emptyNotice) {
    emptyNotice.remove();
  }

  let workspace = main.querySelector<HTMLElement>(".workspace-layout");
  if (!workspace) {
    workspace = document.createElement("div");
    workspace.className = "workspace-layout";
    main.appendChild(workspace);
  }

  let mapSection = workspace.querySelector<HTMLElement>(".map-box");
  if (!mapSection) {
    mapSection = document.createElement("section");
    mapSection.className = "map-box";
    workspace.appendChild(mapSection);
  }
  mapSection.id = PAGE_IDS.COUNTY_MAP;
  mapSection.tabIndex = -1;

  let drawerSlot = workspace.querySelector<HTMLElement>(".drawer-slot");
  if (!drawerSlot) {
    drawerSlot = document.createElement("div");
    drawerSlot.className = "drawer-slot";
    workspace.appendChild(drawerSlot);
  }

  function updateDrawer(county: string | null, manageFocus = false): void {
    if (!drawerSlot || !workspace) return;
    drawerSlot.replaceChildren();

    const summary = county
      ? (summaries.find(
          (s) => s.county.toLowerCase() === county.toLowerCase(),
        ) ?? createMissingCountySummary(county, dateRange))
      : null;

    const drawerEl = renderTimeSeriesDrawer(summary);
    drawerSlot.appendChild(drawerEl);

    if (!county && manageFocus && lastTriggerElement) {
      lastTriggerElement.focus();
      lastTriggerElement = null;
    }
  }

  function syncSelection(county: string | null, manageFocus = false): void {
    if (county !== null && container.ownerDocument?.activeElement) {
      const active = container.ownerDocument.activeElement;
      if (
        (active instanceof HTMLElement || active instanceof SVGElement) &&
        !drawerSlot?.contains(active)
      ) {
        lastTriggerElement = active;
      }
    }
    currentSelectedCounty = county;

    const allPaths =
      mainElement.querySelectorAll<SVGPathElement>("path.county-path");
    for (const path of allPaths) {
      const name = path.getAttribute("data-county") ?? "";
      const isTarget =
        county !== null && name.toLowerCase() === county.toLowerCase();
      if (isTarget) {
        path.classList.add("is-selected");
        path.setAttribute("aria-pressed", "true");
      } else {
        path.classList.remove("is-selected");
        path.setAttribute("aria-pressed", "false");
      }
    }

    const allRows =
      mainElement.querySelectorAll<HTMLTableRowElement>("tr.county-row");
    for (const row of allRows) {
      const name =
        row.getAttribute("data-county") ??
        row.querySelector(".county-name-cell")?.textContent ??
        "";
      const isTarget =
        county !== null && name.toLowerCase() === county.toLowerCase();
      if (isTarget) {
        row.classList.add("is-selected");
        row.setAttribute("aria-selected", "true");
      } else {
        row.classList.remove("is-selected");
        row.setAttribute("aria-selected", "false");
      }
    }

    updateDrawer(county, manageFocus);
    onSelectCounty?.(county);
  }

  mapSection.replaceChildren();
  mapSection.setAttribute("aria-busy", isLoading ? "true" : "false");
  mapSection.classList.toggle("hidden", hasLoadError);
  drawerSlot.classList.toggle("hidden", hasLoadError);
  skipNav.classList.toggle("hidden", hasLoadError);

  const mapHeading = document.createElement("h2");
  mapHeading.id = "mapHeading";
  mapHeading.className = "map-heading";
  mapHeading.textContent = t("mapHeading");

  const mapDateRange = document.createElement("p");
  mapDateRange.className = "map-date-range";
  mapDateRange.textContent = isLoading
    ? t("loadingData")
    : formatDateRange(dateRange.start, dateRange.end);

  const map = renderChoroplethMap(
    summaries,
    topology,
    dateRange,
    currentSelectedCounty,
    (county) => syncSelection(county, true),
    "mapMethodology",
    "mapHeading",
  );
  const legend = createLegend();
  const mapCanvas = document.createElement("div");
  mapCanvas.className = "map-canvas";
  if (!hasLoadError) {
    if (isLoading) {
      mapCanvas.append(map, createLoadingIndicator());
    } else {
      mapCanvas.append(map);
    }
    mapSection.append(mapHeading, mapDateRange, mapCanvas, legend);
  }

  updateDrawer(currentSelectedCounty, false);

  let tableSection = main.querySelector<HTMLElement>(".table-section");
  const wasTableExpanded =
    tableSection
      ?.querySelector<HTMLButtonElement>(".table-toggle-btn")
      ?.getAttribute("aria-expanded") === "true";

  if (!tableSection) {
    tableSection = document.createElement("section");
    tableSection.className = "table-section";
    main.appendChild(tableSection);
  }
  tableSection.replaceChildren();
  tableSection.setAttribute("aria-busy", isLoading ? "true" : "false");
  tableSection.classList.toggle("hidden", hasLoadError);

  const toggleBtn = document.createElement("button");
  toggleBtn.type = "button";
  toggleBtn.id = PAGE_IDS.COUNTY_TABLE_TOGGLE;
  toggleBtn.className = "table-toggle-btn";
  toggleBtn.setAttribute("aria-controls", "countyTableWrapper");
  toggleBtn.setAttribute("aria-expanded", wasTableExpanded ? "true" : "false");
  toggleBtn.textContent = wasTableExpanded
    ? t("tableToggleHide")
    : t("tableToggleShow");

  const tableWrapper = document.createElement("div");
  tableWrapper.id = "countyTableWrapper";
  tableWrapper.className = "table-wrapper";
  tableWrapper.hidden = !wasTableExpanded;

  toggleBtn.addEventListener("click", () => {
    const nextExpanded = toggleBtn.getAttribute("aria-expanded") !== "true";
    toggleBtn.setAttribute("aria-expanded", nextExpanded ? "true" : "false");
    toggleBtn.textContent = nextExpanded
      ? t("tableToggleHide")
      : t("tableToggleShow");
    tableWrapper.hidden = !nextExpanded;
  });

  const table = renderCountyRateTable(
    summaries,
    dateRange,
    isLoading,
    currentSelectedCounty,
    (county) => syncSelection(county, true),
  );
  if (!hasLoadError) {
    if (isLoading) {
      table.classList.add("hidden");
      tableWrapper.append(createLoadingIndicator(), table);
    } else {
      tableWrapper.appendChild(table);
    }
    tableSection.append(toggleBtn, tableWrapper);
  }

  let methodologySection = main.querySelector<HTMLElement>(
    ".methodology-section",
  );
  if (!methodologySection) {
    methodologySection = document.createElement("section");
    methodologySection.className = "methodology-section";
    main.appendChild(methodologySection);
  }
  methodologySection.replaceChildren();
  methodologySection.classList.toggle("hidden", hasLoadError);
  const methodologyHeading = document.createElement("h2");
  methodologyHeading.textContent = t("methodologyHeading");
  const methodologyText = document.createElement("p");
  methodologyText.id = "mapMethodology";
  methodologyText.className = "methodology-text";
  methodologyText.textContent = t("methodologyText");
  if (!hasLoadError) {
    methodologySection.append(methodologyHeading, methodologyText);
  }

  const handleOutsideClick = (event: MouseEvent) => {
    const target = event.target as Node | null;
    if (!target) return;
    const isInsideMap = mapSection.contains(target);
    const isInsideTable = tableSection.contains(target);
    const isInsideDrawer = drawerSlot.contains(target);
    if (
      !isInsideMap &&
      !isInsideTable &&
      !isInsideDrawer &&
      currentSelectedCounty !== null
    ) {
      syncSelection(null, false);
    }
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      if (currentSelectedCounty !== null) {
        syncSelection(null, true);
      }
      // Dismiss tooltip last: restoring focus to the county path can trigger
      // the map's focus handler, which would otherwise show the tooltip again.
      map.dismissTooltip();
    }
  };

  const doc = container.ownerDocument;
  const containerWithListener = container as HTMLElement & {
    _outsideClickListener?: (e: MouseEvent) => void;
    _docClickListener?: (e: MouseEvent) => void;
    _keyDownListener?: (e: KeyboardEvent) => void;
    _docKeyDownListener?: (e: KeyboardEvent) => void;
  };
  if (containerWithListener._outsideClickListener) {
    container.removeEventListener(
      "click",
      containerWithListener._outsideClickListener,
    );
  }
  if (containerWithListener._docClickListener && doc) {
    doc.removeEventListener("click", containerWithListener._docClickListener);
  }
  if (containerWithListener._keyDownListener) {
    container.removeEventListener(
      "keydown",
      containerWithListener._keyDownListener,
    );
  }
  if (containerWithListener._docKeyDownListener && doc) {
    doc.removeEventListener(
      "keydown",
      containerWithListener._docKeyDownListener,
    );
  }

  containerWithListener._outsideClickListener = handleOutsideClick;
  container.addEventListener("click", handleOutsideClick);
  containerWithListener._keyDownListener = handleKeyDown;
  container.addEventListener("keydown", handleKeyDown);
  if (doc) {
    containerWithListener._docClickListener = handleOutsideClick;
    doc.addEventListener("click", handleOutsideClick);
    containerWithListener._docKeyDownListener = handleKeyDown;
    doc.addEventListener("keydown", handleKeyDown);
  }
}
