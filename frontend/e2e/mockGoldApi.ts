import type { Page, Route } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const configDir = path.dirname(fileURLToPath(import.meta.url));
const SAMPLE_GOLD_JSON = path.join(
  configDir,
  "..",
  "public",
  "data",
  "caseloads_sample.json",
);
// The app fetches `/api/gold/` (dev:api, preview) or the bundled sample file
// (standalone dev). Match on pathname only so mocks work for either origin.
const GOLD_DATA_PATHS = new Set(["/api/gold", "/data/caseloads_sample.json"]);
const HTTP_STATUS_OK = 200;
const JSON_CONTENT_TYPE = "application/json";

function isGoldApiRequest(url: URL): boolean {
  return GOLD_DATA_PATHS.has(url.pathname.replace(/\/+$/, ""));
}

export async function mockGoldApi(page: Page, body?: unknown): Promise<void> {
  await page.route(isGoldApiRequest, async (route: Route) => {
    if (body !== undefined) {
      await route.fulfill({
        status: HTTP_STATUS_OK,
        contentType: JSON_CONTENT_TYPE,
        body: JSON.stringify(body),
      });
      return;
    }
    await route.fulfill({
      status: HTTP_STATUS_OK,
      contentType: JSON_CONTENT_TYPE,
      path: SAMPLE_GOLD_JSON,
    });
  });
}

export async function mockGoldApiFailure(page: Page): Promise<void> {
  await page.route(isGoldApiRequest, async (route: Route) => {
    await route.abort("failed");
  });
}
