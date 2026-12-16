import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function getRelativeLuminance(hex: string): number {
  const channels = [1, 3, 5].map((offset) => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.03928
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

function parseCssVariables(block: string): Record<string, string> {
  const vars: Record<string, string> = {};
  const matches = block.matchAll(/(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g);
  for (const match of matches) {
    vars[match[1]] = match[2].toLowerCase();
  }
  return vars;
}

describe("style.css palette contrast", () => {
  const css = readFileSync(resolve(__dirname, "style.css"), "utf-8");
  const lightRootMatch = css.match(/:root\s*\{([^}]*)\}/);
  const darkRootMatch = css.match(
    /@media\s*\(prefers-color-scheme:\s*dark\)\s*\{\s*:root\s*\{([^}]*)\}/,
  );

  const lightTokens = parseCssVariables(lightRootMatch?.[1] ?? "");
  const darkTokens = {
    ...lightTokens,
    ...parseCssVariables(darkRootMatch?.[1] ?? ""),
  };

  it.each([
    ["light", lightTokens],
    ["dark", darkTokens],
  ])(
    "meets >= 3:1 border-to-fill contrast across all map tiers in %s mode",
    (_scheme, tokens) => {
      const border = tokens["--color-map-border"];
      expect(border).toMatch(/^#[0-9a-f]{6}$/);

      const fills = [
        "--color-tier-1",
        "--color-tier-2",
        "--color-tier-3",
        "--color-tier-4",
        "--color-insufficient-bg",
      ];

      for (const token of fills) {
        const fill = tokens[token];
        expect(fill).toMatch(/^#[0-9a-f]{6}$/);
        expect(
          getContrastRatio(fill, border),
          `${token} (${fill}) vs --color-map-border (${border})`,
        ).toBeGreaterThanOrEqual(3);
      }
    },
  );

  it("uses CSS variables in .insufficient-callout instead of hardcoded hex values", () => {
    const calloutMatch = css.match(/\.insufficient-callout\s*\{([^}]*)\}/);
    expect(calloutMatch).not.toBeNull();
    const calloutBlock = calloutMatch?.[1] ?? "";
    expect(calloutBlock).toContain("var(--color-callout-text)");
    expect(calloutBlock).toContain("var(--color-callout-outline)");
    expect(calloutBlock).not.toMatch(/#[0-9a-fA-F]{3,6}/);
  });

  it.each([
    ["light", lightTokens],
    ["dark", darkTokens],
  ])(
    "meets >= 4.5:1 callout contrast against outline, insufficient bg, and stripe in %s mode",
    (_scheme, tokens) => {
      const text = tokens["--color-callout-text"];
      const outline = tokens["--color-callout-outline"];
      const bg = tokens["--color-insufficient-bg"];
      const stripe = tokens["--color-insufficient-stripe"];
      const surface = tokens["--surface-bg"];

      expect(getContrastRatio(text, outline)).toBeGreaterThanOrEqual(4.5);

      for (const backdrop of [bg, stripe, surface]) {
        const bestContrast = Math.max(
          getContrastRatio(text, backdrop),
          getContrastRatio(outline, backdrop),
        );
        expect(bestContrast).toBeGreaterThanOrEqual(4.5);
      }
    },
  );
});
