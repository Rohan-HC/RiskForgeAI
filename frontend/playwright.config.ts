import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  workers: 1,
  timeout: 60000,
  expect: { timeout: 20000 },
  use: {
    channel: process.env.PW_CHANNEL || "chrome",
    baseURL: "http://127.0.0.1:4173",
    viewport: { width: 1440, height: 960 },
    reducedMotion: "reduce",
  },
});
