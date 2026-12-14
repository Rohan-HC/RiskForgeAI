import { test, expect } from "@playwright/test";
import { readFileSync, existsSync } from "node:fs";
import { join, resolve, extname } from "node:path";
import manifest from "../public/recordings/index.json";

const root = resolve("out");
const origin = "https://riskforge.invalid";
const mime: Record<string, string> = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".txt": "text/plain",
  ".woff2": "font/woff2",
  ".html": "text/html",
};
const routes: Record<string, string> = {
  overview: "Execution latency",
  experiments: "Read-only demo ·",
  compare: "Financial correctness",
  inspector: "Observed outcome",
  findings: "Critical",
  release: "Default release policy",
  evidence: "Provenance",
  models: "Recorded models",
  docs: "Matched financial trials",
};
for (const width of [1440, 390])
  test("offline exported site at " + width, async ({ browser }) => {
    const ctx = await browser.newContext({
      viewport: { width, height: 900 },
      serviceWorkers: "block",
      offline: true,
    });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.name));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text().slice(0, 120));
    });
    const headers = Object.fromEntries(
      readFileSync(join(root, "_headers"), "utf8")
        .trim()
        .split("\n")
        .slice(1)
        .map((line) => {
          const split = line.indexOf(":");
          return [line.slice(0, split).trim(), line.slice(split + 1).trim()];
        }),
    );
    await ctx.route("**/*", (route) => {
      const req = route.request(),
        url = new URL(req.url());
      const file = resolve(
        root,
        "." + (url.pathname === "/" ? "/index.html" : url.pathname),
      );
      if (
        url.origin !== origin ||
        req.method() !== "GET" ||
        req.headers().authorization ||
        !file.startsWith(root + require("node:path").sep) ||
        !existsSync(file) ||
        !mime[extname(file)]
      ) {
        errors.push(req.method() + " " + url.pathname);
        return route.abort();
      }
      return route.fulfill({
        path: file,
        headers,
        contentType: mime[extname(file)],
      });
    });
    for (const [key, heading] of Object.entries(routes)) {
      const url = origin + "/#" + key + "/" + manifest.focus;
      await page.goto(url);
      await page.reload();
      await expect(
        page
          .locator("main")
          .getByText(heading, { exact: false })
          .filter({ visible: true })
          .first(),
      ).toBeVisible();
      await expect(page.getByText("Recorded demo")).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
    }
    for (const item of manifest.items) {
      await page.goto(origin + "/#evidence/" + item.id);
      await expect(page.locator(".record code").first()).toHaveText(item.id);
      const download = page.waitForEvent("download");
      await page.getByRole("button", { name: "Export", exact: true }).click();
      const file = await download;
      const bytes = readFileSync(await file.path(), "utf8");
      expect(JSON.parse(bytes)).toEqual(
        JSON.parse(
          readFileSync(join(root, "recordings", item.id + ".json"), "utf8"),
        ),
      );
    }
    expect(errors).toEqual([]);
    await ctx.close();
  });
