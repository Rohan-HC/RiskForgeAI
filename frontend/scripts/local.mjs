import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const env = {
  ...process.env,
  RISKFORGE_MODE: "local",
  RISKFORGE_TOKEN: randomBytes(32).toString("hex"),
  NEXT_TELEMETRY_DISABLED: "1",
};
const python = resolve(
  process.platform === "win32"
    ? "../.venv/Scripts/python.exe"
    : "../.venv/bin/python",
);
const backend = spawn(
  python,
  [
    "-m",
    "uvicorn",
    "riskforge.api:app",
    "--host",
    "127.0.0.1",
    "--port",
    "8001",
  ],
  { cwd: "..", stdio: "inherit", env },
);
let web;
const stop = () => {
  web?.kill();
  backend.kill();
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
backend.on("exit", (code) => {
  web?.kill();
  process.exitCode = code ?? 1;
});
for (let attempt = 0; attempt < 80 && backend.exitCode === null; attempt++) {
  await wait(250);
  try {
    const ready = await fetch("http://127.0.0.1:8001/openapi.json", {
      signal: AbortSignal.timeout(1000),
    });
    if (ready.ok && backend.exitCode === null) {
      web = spawn(
        process.execPath,
        [
          "node_modules/next/dist/bin/next",
          "dev",
          "--webpack",
          "-H",
          "127.0.0.1",
          "-p",
          "3000",
        ],
        { env, stdio: "inherit" },
      );
      web.on("exit", () => backend.kill());
      break;
    }
  } catch {}
}
if (!web) {
  stop();
  throw Error(
    "API startup failed. Check the virtual environment and port 8001.",
  );
}
