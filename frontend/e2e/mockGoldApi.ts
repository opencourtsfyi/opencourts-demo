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
const GOLD_API_HOST = "localhost";
const GOLD_API_PORT = "5000";
const GOLD_API_PATH = "/api/gold";
const HTTP_STATUS_OK = 200;
const JSON_CONTENT_TYPE = "application/json";

function isGoldApiRequest(url: URL): boolean {
  return (
    url.hostname === GOLD_API_HOST &&
    url.port === GOLD_API_PORT &&
    url.pathname.replace(/\/+$/, "") === GOLD_API_PATH
  );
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
