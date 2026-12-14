import { test, expect } from "@playwright/test";
import index from "../public/recordings/index.json";
import focus from "../public/recordings/30f50d4a-47c0-4352-adfe-ece01f137ae2.json";
const local = "http://127.0.0.1:3000";
test("overview, trial inspection and responsive screenshots", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("Execution latency")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  await page.screenshot({ path: "../docs/screenshots/overview.png" });
  await page.getByRole("link", { name: "Risk findings" }).click();
  await page.getByLabel("Severity").selectOption("Critical");
  await page.locator(".finding").first().click();
  await expect(page.locator(".trace")).toHaveCount(2);
  await expect(
    page.getByText("2 deliveries · 1 distinct receipt"),
  ).toBeVisible();
  await page.screenshot({
    path: "../docs/screenshots/inspector.png",
    fullPage: true,
  });
  await page.getByRole("link", { name: "Overview" }).click();
  for (const width of [1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.waitForTimeout(250);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    if (width === 390)
      await page.screenshot({
        path: "../docs/screenshots/mobile.png",
        fullPage: true,
      });
  }
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("link", { name: "Experiments" }).click();
  await expect(page.getByText(/Read-only demo ·/)).toBeVisible();
  await expect(page.getByText("New experiment")).toHaveCount(0);
});
test("default precedes scoped verdict and comparisons match exported evidence", async ({
  page,
}) => {
  await page.goto("/#release");
  await expect(page.locator(".verdict").first()).toHaveText("INCONCLUSIVE");
  await expect(page.locator(".PASS")).toHaveText("PASS");
  await page.getByRole("link", { name: "Comparison" }).click();
  await expect(page.getByText("£350", { exact: true })).toBeVisible();
  await expect(
    page.getByText("100% · 30/30", { exact: true }).first(),
  ).toBeVisible();
  await page.getByRole("link", { name: "Evidence explorer" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const file = await download;
  const downloaded = JSON.parse(
    (await import("node:fs")).readFileSync(await file.path(), "utf8"),
  );
  expect(downloaded.record.trials).toHaveLength(60);
  expect(downloaded.metrics).toEqual(focus.metrics);
  expect(downloaded.record.id).toBe(index.focus);
  await page.getByRole("link", { name: "Model performance" }).click();
  await expect(
    page.getByText("invalid_call", { exact: true }).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Switch theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});
test("read only, static files and loading", async ({ page, request }) => {
  await page.route("**/recordings/index.json", async (route) => {
    await new Promise((r) => setTimeout(r, 1200));
    await route.continue();
  });
  await page.goto("/");
  await expect(page.getByRole("status")).toBeVisible();
  await expect(page.getByText("Recorded demo")).toBeVisible();
  await expect(page.getByText("Execution latency")).toBeVisible();
  expect((await request.post("/api/console")).ok()).toBeFalsy();
});
test("live server contract, queue and auth boundary", async ({
  page,
  request,
}) => {
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.headers().authorization || r.url().includes(":8001"))
      requests.push(r.url());
  });
  await page.goto(local);
  await expect(page.getByText("Local API")).toBeVisible();
  await expect(page.getByText("Execution latency")).toBeVisible();
  await page.getByRole("link", { name: "Experiments" }).click();
  await page.getByText("New experiment").click();
  await page.getByText("Queue plan").click();
  await expect(page.getByText(/awaiting local execution/)).toBeVisible();
  expect(requests).toEqual([]);
  expect(
    (await request.get(local + "/api/console?id=../models")).status(),
  ).toBe(400);
  expect(
    (
      await request.post(local + "/api/console", {
        headers: { Origin: "https://example.org" },
        data: {},
      })
    ).status(),
  ).toBe(403);
  expect(
    (await request.get("http://127.0.0.1:8001/v1/scenarios")).status(),
  ).toBe(401);
});
for (const status of [401, 503])
  test("backend error " + status, async ({ page }) => {
    await page.route("**/api/console", (route) => route.fulfill({ status }));
    await page.goto(local);
    await expect(page.locator("main").getByRole("alert")).toContainText(
      status === 401 ? "Authentication failed" : "Backend unavailable",
    );
  });
test("full registry invalid finish call and corresponding protected trace", async ({
  page,
}) => {
  await page.goto("/#findings/dd3a08ec-bd5f-4da4-ab35-a6d33650b35d");
  await page.getByLabel("Severity").selectOption("Warning");
  await page
    .locator(".finding")
    .filter({ hasText: "Excessive execution" })
    .first()
    .click();
  await expect(page.getByText(/Invalid call · finish/)).toHaveCount(2);
  await page.getByLabel("Execution mode").selectOption("protected");
  await expect(page.locator(".trace")).toHaveCount(1);
  await expect(page.getByText('{"outcome":"missing"}')).toBeVisible();
  await page.getByText("Financial snapshots").click();
  await expect(page.getByText(/"control_before":/)).toBeVisible();
  await page.getByRole("link", { name: "Documentation" }).click();
  await expect(page.getByText("Matched financial trials")).toBeVisible();
});
test("later repetition is scoped to its own record and theme", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByLabel("Experiment", { exact: true })
    .selectOption("25a333e7-365c-4032-9088-b0a681808e69");
  await expect(page.getByText("953.42 ms")).toBeVisible();
  await page.getByLabel("Chart metric").selectOption("Exposure");
  await page.getByRole("button", { name: "Switch theme" }).click();
  await page.screenshot({ path: "test-results/light.png" });
});
test("empty catalog", async ({ page }) => {
  await page.route("**/recordings/index.json", (route) =>
    route.fulfill({ json: { items: [], scenarios: [] } }),
  );
  await page.goto("/");
  await expect(page.getByText(/No experiments recorded/)).toBeVisible();
});
test("mobile screens fit without page-level horizontal scrolling", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const key of [
    "experiments",
    "compare",
    "inspector",
    "findings",
    "release",
    "evidence",
    "models",
    "docs",
  ]) {
    await page.goto("/#" + key);
    await expect(page.locator("main .panel").first()).toBeVisible();
    await page.waitForTimeout(200);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      key,
    ).toBe(390);
  }
});
