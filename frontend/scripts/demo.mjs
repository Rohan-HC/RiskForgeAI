import { execFileSync } from "node:child_process";
process.env.RISKFORGE_MODE = "demo";
execFileSync(
  process.execPath,
  ["node_modules/next/dist/bin/next", "build", "--webpack"],
  { stdio: "inherit" },
);
await import("./static-release.mjs");
