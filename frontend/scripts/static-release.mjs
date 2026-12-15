// Finish only the static export. No API server or deployment credentials involved.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const read = (file) => readFileSync(file, "utf8");
const packages = JSON.parse(read("package-lock.json")).packages;
const notices = new Map();
const projectTerms = [
  "RiskForge AI | Original project code | Apache-2.0",
  "Third-party components retain their respective terms below.",
  read("../LICENSE").trimEnd(),
  "---",
  "",
].join("\n\n");
notices.set(read("SHADCN-LICENSE.txt").trim(), [
  "shadcn/ui component patterns",
]);
for (const [dir, info] of Object.entries(packages)) {
  if (!dir || info.dev || info.optional) continue;
  // React's client-only and server-only marker packages use React's MIT terms.
  const root = [
    "node_modules/server-only",
    "node_modules/client-only",
  ].includes(dir)
    ? "node_modules/react"
    : dir;
  const files = readdirSync(root).filter((f) =>
    /^(licen[cs]e|notice)(\.|$)/i.test(f),
  );
  if (!files.length) throw Error("Missing third-party terms for " + dir);
  for (const file of files) {
    const terms = read(join(root, file)).trim();
    const names = notices.get(terms) ?? [];
    names.push(dir.split("node_modules/").at(-1) + " " + info.version);
    notices.set(terms, names);
  }
}
writeFileSync(
  "out/THIRD-PARTY-NOTICES.txt",
  projectTerms +
    [...notices]
      .map(([terms, names]) => names.join(", ") + "\n\n" + terms)
      .join("\n\n---\n\n") +
    "\n",
);

const hashes = new Set();
for (const html of readdirSync("out").filter((f) => f.endsWith(".html"))) {
  for (const [, body] of read(join("out", html)).matchAll(
    /<script\b[^>]*>([\s\S]*?)<\/script>/g,
  )) {
    if (body)
      hashes.add(
        "'sha256-" + createHash("sha256").update(body).digest("base64") + "'",
      );
  }
}
const policy = [
  "default-src 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "connect-src 'self'",
  "form-action 'none'",
  "img-src 'self' data: blob:",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self' " + [...hashes].join(" "),
].join("; ");
if (policy.length > 1900)
  throw Error("Check Pages header length before upload");
writeFileSync(
  "out/_headers",
  [
    "/*",
    "  Content-Security-Policy: " + policy,
    "  X-Content-Type-Options: nosniff",
    "  X-Frame-Options: DENY",
    "  Referrer-Policy: no-referrer",
    "  Permissions-Policy: camera=(), microphone=(), geolocation=()",
    "",
  ].join("\n"),
);
