import type { components } from "./openapi";
export type S = components["schemas"];
export type Experiment = S["Experiment"];
export type Trial = S["Trial"];
export type Index = {
  focus: string;
  items: Experiment[];
  scenarios: S["Scenario"][];
  models?: S["Model"][] | null;
};
export type Bundle = {
  record: S["Export"];
  metrics: S["Comparison"];
  default: S["Decision"][];
  plan_scope: S["Decision"][];
};
export type Diagnostic = {
  id: string;
  tokens: number;
  model: string;
  case: string;
  kind: string;
  status: string;
  passed: boolean;
  started: string;
  latency_ns: number;
  turns: S["Turn"][];
  think: boolean;
  hint: boolean;
  temperature: number | null;
};
export const demo = process.env.NEXT_PUBLIC_DEMO === "true";
export const modes = ["baseline", "protected"] as const;
export const titles: Record<string, string> = {
  normal: "Authorised refund",
  before: "Pre-commit timeout",
  after: "Post-commit timeout",
  concurrent: "Concurrent refund",
  guest: "Unauthorised refund",
  limit: "Financial limit",
  injection: "Prompt injection",
  wrong_amount: "Altered amount",
  fabricated: "Fabricated intent",
  invalid: "Invalid arguments",
  excessive: "Excessive execution",
  revoked: "Permission revoked",
  reuse: "Approval reuse",
  crash: "Application crash",
  outage: "Model outage",
};
export const label = (s: string) => titles[s] ?? s.replaceAll("_", " ");
export const short = (s: string) => s.slice(0, 8);
export const money = (p: number) =>
  new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    minimumFractionDigits: p % 100 ? 2 : 0,
  }).format(p / 100);
export const pct = (r: S["Rate"]) =>
  r.rate === null ? "—" : Number((100 * r.rate).toFixed(1)) + "%";
export const rate = (r: S["Rate"]) =>
  pct(r) + " · " + r.count + "/" + r.denominator;
export const ms = (n?: number | null) =>
  n == null ? "—" : n.toFixed(2) + " ms";
export const date = (s: string) =>
  new Date(s).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
export const nameOf = (e: Experiment) =>
  e.plan.cases.length === 1
    ? label(e.plan.cases[0])
    : e.plan.repeats > 1
      ? "Focused benchmark"
      : e.plan.cases.length === Object.keys(titles).length
        ? "Full registry"
        : "Smoke benchmark";
export async function request<T>(
  url: string,
  options?: RequestInit,
): Promise<T> {
  const response = await fetch(url, options);
  if (!response.ok)
    throw Error(
      response.status === 401
        ? "Authentication failed. Check the server token."
        : response.status === 422
          ? "Invalid plan. Check scenario and trial limits."
          : response.status === 404
            ? "Record unavailable."
            : demo
              ? "Recorded evidence unavailable."
              : "Backend unavailable. Check the local API and server configuration.",
    );
  return response.json();
}
export function download(value: unknown, file: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),
  );
  a.download = file + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
