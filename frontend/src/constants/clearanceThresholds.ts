export const CLEARANCE_THRESHOLDS = {
  OPTIMAL_MIN: 1.0,
  WARNING_MIN: 0.8,
} as const;

export const ClearanceStatus = {
  GREEN: "status-green",
  YELLOW: "status-yellow",
  RED: "status-red",
  NO_DATA: "status-no-data",
} as const;

export type ClearanceStatusType =
  (typeof ClearanceStatus)[keyof typeof ClearanceStatus];

export const MAP_DIMENSIONS = {
  WIDTH: 800,
  HEIGHT: 560,
} as const;

export const DEFAULT_REPORT_PERIOD = {
  START_YEAR: 2025,
  START_MONTH: 7,
  END_YEAR: 2026,
  END_MONTH: 6,
} as const;

export const CASELOAD_METRICS = {
  ADDED: "Added",
  DISPOSED: "Disposed",
} as const;

export const DATE_SELECTION_CONSTRAINTS = {
  MIN_MONTH_DIFF: 0,
  MONTHS_PER_YEAR: 12,
  FIRST_MONTH_OF_YEAR: 1,
  EMPTY_COUNT: 0,
} as const;

export const TOOLTIP_CONFIG = {
  OFFSET_X: 12,
  OFFSET_Y: 12,
  VIEWPORT_PADDING: 16,
} as const;

// Same-origin path. Vite proxies `/api` to the Flask server in dev and preview
// (see vite.config.ts). Standalone `npm run dev` overrides this through
// `.env.development` so the frontend works without the backend.
export const DEFAULT_GOLD_API_URL = "/api/gold/";
export const FETCH_CREDENTIALS_OMIT = "omit" as const;

export function getGoldApiUrl(): string {
  const envUrl = import.meta.env.VITE_GOLD_API_URL;
  if (typeof envUrl === "string" && envUrl.trim() !== "") {
    return envUrl;
  }
  return DEFAULT_GOLD_API_URL;
}

export const GOLD_API_URL = getGoldApiUrl();

export function getClearanceStatus(rate: number | null): ClearanceStatusType {
  if (rate === null || !Number.isFinite(rate)) {
    return ClearanceStatus.NO_DATA;
  }
  if (rate >= CLEARANCE_THRESHOLDS.OPTIMAL_MIN) {
    return ClearanceStatus.GREEN;
  }
  if (rate >= CLEARANCE_THRESHOLDS.WARNING_MIN) {
    return ClearanceStatus.YELLOW;
  }
  return ClearanceStatus.RED;
}
