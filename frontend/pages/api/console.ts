import type { NextApiRequest, NextApiResponse } from "next";
import type { S, Experiment } from "../../lib/data";
import catalog from "../../public/recordings/index.json";

class Failure extends Error {
  constructor(public status: number) {
    super();
  }
}
function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .filter(
          ([k]) =>
            !/^(thinking|reasoning.*|content|prompt|tools|messages|password|secret|token|authorization|api_key)$/i.test(
              k,
            ),
        )
        .map(([k, v]) => [k, redact(v)]),
    );
  if (
    typeof value === "string" &&
    /<think|[a-z]:[\\/]|\/users\/|\/home\/|bearer |sk-/i.test(value)
  )
    return "[redacted]";
  return value;
}
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  res.setHeader("Cache-Control", "no-store");
  if (process.env.NEXT_PUBLIC_DEMO === "true")
    return void res.status(404).end();
  const host = req.headers.host ?? "";
  if (
    !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ||
    (req.headers.origin && req.headers.origin !== "http://" + host) ||
    req.headers["sec-fetch-site"] === "cross-site"
  )
    return void res.status(403).end();
  const token = process.env.RISKFORGE_TOKEN;
  if (!token) return void res.status(401).end();
  async function api<T>(route: string, body?: unknown): Promise<T> {
    const response = await fetch("http://127.0.0.1:8001/v1/" + route, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Failure(response.status);
    return response.json();
  }
  try {
    if (req.method === "POST") {
      if (
        req.headers.origin !== "http://" + host ||
        !req.headers["content-type"]?.startsWith("application/json")
      )
        throw new Failure(403);
      const { cases, model, tokens, repeats } = req.body ?? {};
      if (
        !Array.isArray(cases) ||
        !cases.every((x) => typeof x === "string") ||
        !Number.isInteger(tokens) ||
        !Number.isInteger(repeats)
      )
        throw new Failure(422);
      return res
        .status(201)
        .json(await api("experiments", { cases, model, tokens, repeats }));
    }
    if (req.method !== "GET") throw new Failure(405);
    const id = req.query.id;
    if (id === undefined) {
      const items: Experiment[] = [];
      for (let offset = 0; ; offset += 100) {
        const page = await api<{ items: Experiment[]; total: number }>(
          "experiments?limit=100&offset=" + offset,
        );
        items.push(...page.items.filter((r) => r.source !== "test"));
        if (!page.items.length || offset + 100 >= page.total) break;
      }
      const [scenarios, models] = await Promise.all([
        api("scenarios"),
        api("models").catch(() => null),
      ]);
      return res.json({ items, focus: catalog.focus, scenarios, models });
    }
    if (
      typeof id !== "string" ||
      !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)
    )
      throw new Failure(400);
    const base = "experiments/" + id + "/";
    const record = await api<S["Export"]>(base + "evidence");
    const plan = record.metadata.plan as S["Plan"];
    const decisions = (body?: unknown) =>
      Promise.all(
        ["baseline", "protected"].map((mode) =>
          api(base + "release?mode=" + mode, body),
        ),
      );
    const [metrics, defaults, scope] = await Promise.all([
      api(base + "metrics"),
      decisions(),
      decisions({ required: plan.cases, min_repeats: plan.repeats }),
    ]);
    return res.json({
      record: redact(record),
      metrics,
      default: defaults,
      plan_scope: scope,
    });
  } catch (error) {
    return void res.status(error instanceof Failure ? error.status : 503).end();
  }
}
