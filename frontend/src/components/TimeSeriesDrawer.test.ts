import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  buildTimelineSummaryText,
  renderTimeSeriesDrawer,
} from "./TimeSeriesDrawer";
import { CompletenessTier } from "../constants/clearanceThresholds";
import type { CountyClearanceSummary } from "../services/clearanceData";

describe("TimeSeriesDrawer component", () => {
  const partialSummary: CountyClearanceSummary = {
    county: "Allendale",
    added: 20,
    disposed: 18,
    clearanceRate: 0.9,
    reportedPeriods: 3,
    totalPeriods: 4,
    completenessRatio: 0.75,
    completenessTier: CompletenessTier.PARTIAL,
    isSufficientData: true,
    monthlySeries: [
      {
        year: 2025,
        month: 7,
        added: 10,
        disposed: 9,
        clearanceRate: 0.9,
        isReported: true,
        missingReason: null,
      },
      {
        year: 2025,
        month: 8,
        added: null,
        disposed: null,
        clearanceRate: null,
        isReported: false,
        missingReason: "DNR",
      },
      {
        year: 2025,
        month: 9,
        added: 5,
        disposed: 5,
        clearanceRate: 1.0,
        isReported: true,
        missingReason: null,
      },
      {
        year: 2025,
        month: 10,
        added: 5,
        disposed: 4,
        clearanceRate: 0.8,
        isReported: true,
        missingReason: null,
      },
    ],
  };

  it("breaks line segments across missing periods and marks missing points", () => {
    const drawer = renderTimeSeriesDrawer(partialSummary);

    const segments = drawer.querySelectorAll("path.chart-line-segment");
    expect(segments).toHaveLength(2);

    const reportedPoints = drawer.querySelectorAll(
      "circle.chart-point-reported",
    );
    expect(reportedPoints).toHaveLength(3);

    const missingMarkers = drawer.querySelectorAll("g.chart-point-missing");
    expect(missingMarkers).toHaveLength(1);
    expect(missingMarkers[0].getAttribute("aria-label")).toContain("DNR");
  });

  it("renders dynamic screen reader summary identifying missing periods", () => {
    const summaryText = buildTimelineSummaryText(partialSummary);
    expect(summaryText).toContain("3 of 4 periods reported");
    expect(summaryText).toContain("1 missing or non-numeric.");

    const drawer = renderTimeSeriesDrawer(partialSummary);
    const srEl = drawer.querySelector(".drawer-timeline-summary");
    expect(srEl?.getAttribute("aria-live")).toBe("polite");
    expect(srEl?.textContent).toBe(summaryText);
  });

  it("renders empty selection prompt without a close button when no county is selected", () => {
    const drawer = renderTimeSeriesDrawer(null);
    expect(drawer.querySelector(".drawer-close-btn")).toBeNull();
    expect(drawer.querySelector(".drawer-empty-msg")?.textContent).toBe(
      "Select a county from the map to display details here",
    );
  });

  it("announces complete reporting when no periods are missing and handles empty series", () => {
    const completeSummary: CountyClearanceSummary = {
      ...partialSummary,
      reportedPeriods: 1,
      totalPeriods: 1,
      completenessRatio: 1,
      completenessTier: CompletenessTier.COMPLETE,
      monthlySeries: [partialSummary.monthlySeries![0]],
    };
    expect(buildTimelineSummaryText(completeSummary)).toContain(
      "All 1 periods reported",
    );

    const emptySummary: CountyClearanceSummary = {
      county: "Pickens",
      added: 0,
      disposed: 0,
      clearanceRate: null,
      isSufficientData: false,
      monthlySeries: [],
    };
    const drawer = renderTimeSeriesDrawer(emptySummary);
    expect(drawer.querySelector(".drawer-empty-msg")).not.toBeNull();
  });

  describe("custom chart tooltips", () => {
    let container: HTMLElement;

    beforeEach(() => {
      container = document.createElement("div");
      document.body.appendChild(container);
    });

    afterEach(() => {
      container.remove();
      document.querySelectorAll(".map-tooltip").forEach((el) => el.remove());
    });

    it("replaces native SVG <title> tooltips with accessible attributes on chart points and missing markers", () => {
      const drawer = renderTimeSeriesDrawer(partialSummary);
      container.appendChild(drawer);

      const reportedPoint = drawer.querySelector<SVGCircleElement>(
        "circle.chart-point-reported",
      );
      const missingMarker = drawer.querySelector<SVGGElement>(
        "g.chart-point-missing",
      );

      expect(reportedPoint?.querySelector("title")).toBeNull();
      expect(missingMarker?.querySelector("title")).toBeNull();
      expect(reportedPoint?.getAttribute("tabindex")).toBe("0");
      expect(missingMarker?.getAttribute("tabindex")).toBe("0");
      expect(reportedPoint?.getAttribute("aria-label")).toBe("July 2025: 90%");
      expect(missingMarker?.getAttribute("aria-label")).toBe(
        "August 2025: DNR",
      );
    });

    it("shows and hides custom tooltip on mouseover and mouseout for reported and missing points", () => {
      const drawer = renderTimeSeriesDrawer(partialSummary);
      container.appendChild(drawer);

      const reportedPoint = drawer.querySelector<SVGCircleElement>(
        "circle.chart-point-reported",
      );
      const missingMarker = drawer.querySelector<SVGGElement>(
        "g.chart-point-missing",
      );

      reportedPoint?.dispatchEvent(
        new MouseEvent("mouseover", {
          bubbles: true,
          clientX: 120,
          clientY: 140,
        }),
      );
      const tooltip = document.querySelector<HTMLElement>(".map-tooltip");
      expect(tooltip).not.toBeNull();
      expect(tooltip?.getAttribute("aria-hidden")).toBe("false");
      expect(tooltip?.textContent).toBe("July 2025: 90%");

      reportedPoint?.dispatchEvent(
        new MouseEvent("mouseout", { bubbles: true }),
      );
      expect(tooltip?.getAttribute("aria-hidden")).toBe("true");

      missingMarker?.dispatchEvent(
        new MouseEvent("mouseover", {
          bubbles: true,
          clientX: 160,
          clientY: 180,
        }),
      );
      expect(tooltip?.getAttribute("aria-hidden")).toBe("false");
      expect(tooltip?.textContent).toBe("August 2025: DNR");

      missingMarker?.dispatchEvent(
        new MouseEvent("mouseout", { bubbles: true }),
      );
      expect(tooltip?.getAttribute("aria-hidden")).toBe("true");
    });

    it("shows custom tooltip on focus and hides on blur for keyboard navigation parity", () => {
      const drawer = renderTimeSeriesDrawer(partialSummary);
      container.appendChild(drawer);

      const reportedPoint = drawer.querySelector<SVGCircleElement>(
        "circle.chart-point-reported",
      );
      const missingMarker = drawer.querySelector<SVGGElement>(
        "g.chart-point-missing",
      );

      reportedPoint?.dispatchEvent(new FocusEvent("focus", { bubbles: true }));
      const tooltip = document.querySelector<HTMLElement>(".map-tooltip");
      expect(tooltip?.getAttribute("aria-hidden")).toBe("false");
      expect(tooltip?.textContent).toBe("July 2025: 90%");

      reportedPoint?.dispatchEvent(new FocusEvent("blur", { bubbles: true }));
      expect(tooltip?.getAttribute("aria-hidden")).toBe("true");

      missingMarker?.dispatchEvent(new FocusEvent("focus", { bubbles: true }));
      expect(tooltip?.getAttribute("aria-hidden")).toBe("false");
      expect(tooltip?.textContent).toBe("August 2025: DNR");

      missingMarker?.dispatchEvent(new FocusEvent("blur", { bubbles: true }));
      expect(tooltip?.getAttribute("aria-hidden")).toBe("true");
    });
  });
});
