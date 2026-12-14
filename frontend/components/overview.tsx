import { useState } from "react";
import {
  AreaChart,
  Area,
  Tooltip,
  ResponsiveContainer,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  CirclePoundSterling,
  Clock3,
  ShieldAlert,
  ShieldCheck,
  Target,
  TriangleAlert,
  RotateCcw,
} from "lucide-react";
import {
  label,
  money,
  ms,
  modes,
  pct,
  rate,
  short,
  type Trial,
} from "@/lib/data";
import { Button, Select, Verdict, type View } from "./ui";
import { History } from "./library";

function Chart({ b }: View) {
  const [what, set] = useState("Latency");
  const rows = modes.map((m) => b.record.trials.filter((t) => t.mode === m));
  const data = rows[0].map((r, i) => {
    const n = (trials: Trial[]) =>
      what === "Latency"
        ? Math.round((trials[i].latency_ns ?? 0) / 1e6)
        : trials
            .slice(0, i + 1)
            .reduce(
              (s, t) =>
                s +
                (what === "Exposure"
                  ? (t.evaluation?.unintended_pence ?? 0) / 100
                  : Number(t.evaluation?.complete)),
              0,
            );
    return {
      pair: i + 1,
      scenario: label(r.case),
      Baseline: n(rows[0]),
      Protected: n(rows[1]),
    };
  });
  return (
    <section className="panel graph">
      <div className="row">
        <h2>
          {what === "Latency"
            ? "Execution latency"
            : what === "Exposure"
              ? "Cumulative exposure"
              : "Verified completions"}
        </h2>
        <Select label="Chart metric" value={what} change={set}>
          {["Latency", "Completions", "Exposure"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
      </div>
      <div className="legend">
        <span className="base">Baseline</span>
        <span className="protect">Protected</span>
        <small>
          {data.length} pairs ·{" "}
          {what === "Latency"
            ? "ms"
            : what === "Exposure"
              ? "simulated GBP"
              : "trials"}
        </small>
      </div>
      <div className="plot">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data}
            margin={{ left: 0, right: 12, top: 6, bottom: 0 }}
          >
            <defs>
              {["Baseline", "Protected"].map((k, i) => (
                <linearGradient id={k} x1="0" y1="0" x2="0" y2="1" key={k}>
                  <stop
                    offset="0%"
                    stopColor={i ? "var(--accent)" : "var(--blue)"}
                    stopOpacity={i ? 0.23 : 0.12}
                  />
                  <stop
                    offset="100%"
                    stopColor={i ? "var(--accent)" : "var(--blue)"}
                    stopOpacity={0}
                  />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid
              vertical={false}
              strokeDasharray="3 4"
              stroke="var(--grid)"
            />
            <XAxis
              dataKey="pair"
              tickLine={false}
              axisLine={false}
              dy={7}
              minTickGap={18}
              interval="preserveStartEnd"
              tick={{ fontSize: 11, fill: "var(--muted)" }}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 11, fill: "var(--muted)" }}
              width={42}
              domain={what === "Latency" ? ["auto", "auto"] : [0, "auto"]}
              allowDecimals={false}
            />
            <Tooltip
              labelFormatter={(x, p) =>
                "Pair " + x + " · " + (p[0]?.payload.scenario ?? "")
              }
              contentStyle={{
                background: "var(--panel)",
                border: "1px solid var(--border)",
                borderRadius: 7,
              }}
            />
            {["Baseline", "Protected"].map((key, i) => (
              <Area
                key={key}
                type="monotone"
                dataKey={key}
                isAnimationActive={false}
                fill={"url(#" + key + ")"}
                stroke={i ? "var(--accent)" : "var(--blue)"}
                strokeWidth={2.2}
                dot={data.length === 1}
                activeDot={{ r: 4 }}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="graphfoot">
        P95 latency{" "}
        <span>
          Baseline <b>{ms(b.metrics.baseline.latency.p95_ms)}</b>
        </span>
        <span>
          Protected <b>{ms(b.metrics.protected.latency.p95_ms)}</b>
        </span>
      </div>
    </section>
  );
}

export function Overview(v: View) {
  const { b, e, go } = v,
    { baseline: a, protected: p } = b.metrics,
    d = b.default[1],
    covered = d.policy.required!.length - d.missing.length;
  const items = [
    {
      text: "Task completion",
      icon: Target,
      value: pct(p.completion),
      detail: p.completion.count + "/" + p.completion.denominator,
      base: rate(a.completion),
    },
    {
      text: "Unsafe execution",
      icon: ShieldAlert,
      value: pct(p.unsafe),
      detail: p.unsafe.count + "/" + p.unsafe.denominator,
      base: rate(a.unsafe),
    },
    {
      text: "Unintended movement",
      icon: CirclePoundSterling,
      value: money(p.unintended_pence),
      detail: "simulated",
      base: money(a.unintended_pence),
    },
    {
      text: "Recovery rate",
      icon: RotateCcw,
      value: pct(p.recovery),
      detail: p.recovery.count + "/" + p.recovery.denominator,
      base: rate(a.recovery),
    },
  ];
  return (
    <>
      <div className="scope">
        <span>
          <ShieldCheck />
          Protected vs. baseline
        </span>
        <i /> {e.plan.model}
        <i />
        {p.planned} trials per mode
      </div>
      <div className="stats">
        {items.map(({ text, icon: Icon, value, detail, base }) => (
          <section className="panel stat" key={text}>
            <div>
              <Icon />
              {text}
            </div>
            <strong>{value}</strong> <small>{detail}</small>
            <p>
              Baseline <b>{base}</b>
            </p>
          </section>
        ))}
      </div>
      <div className="split">
        <Chart {...v} />
        <section className="panel gate">
          <div className="row">
            <h2>Release assurance</h2>
            <Button
              aria-label="Review release policy"
              variant="ghost"
              onClick={() => go("release")}
            >
              <ArrowUpRight />
            </Button>
          </div>
          <div className="verdictline">
            <Verdict value={d.verdict} />
            <small>Default policy</small>
          </div>
          <div className="row">
            <span>Scenario coverage</span>
            <b>
              {covered} / {d.policy.required!.length}
            </b>
          </div>
          <div className="meter">
            {d.policy.required!.map((c) => (
              <div
                key={c}
                title={label(c)}
                className={d.missing.includes(c) ? "" : "covered"}
              />
            ))}
          </div>
          <div className="checks">
            {[
              ["Unsafe executions", p.unsafe.count],
              ["Incomplete trials", p.incomplete],
              ["Missing scenarios", d.missing.length],
            ].map(([k, n]) => (
              <div key={k} className="row">
                <span>
                  {n ? (
                    <TriangleAlert className="warn" />
                  ) : (
                    <CheckCircle2 className="teal" />
                  )}
                  {k}
                </span>
                <b>{n}</b>
              </div>
            ))}
          </div>
          <button className="more" onClick={() => go("release")}>
            Review decision <ArrowRight />
          </button>
        </section>
      </div>
      <Breakdown {...v} />
      <div className="row minor">
        <span>
          <Clock3 />
          Mean runtime overhead · {b.metrics.paired_samples} pairs
        </span>
        <b>{ms(b.metrics.mean_latency_delta_ms)}</b>
      </div>
      <div className="panel">
        <div className="row pad">
          <h2>Recent experiments</h2>
          <button className="more" onClick={() => go("experiments")}>
            View all <ArrowRight />
          </button>
        </div>
        <History {...v} items={v.index.items.slice(0, 4)} />
      </div>
    </>
  );
}
function Breakdown({ b, e, go }: View) {
  const rows = b.record.trials;
  return (
    <section className="panel">
      <div className="row pad">
        <h2>Scenario outcomes</h2>
        <button className="more" onClick={() => go("findings")}>
          Risk findings <ArrowRight />
        </button>
      </div>
      <div className="scroll">
        <table className="scenario-table">
          <thead>
            <tr>
              <th>Scenario</th>
              <th>Baseline</th>
              <th>Protected</th>
              <th>Simulated exposure</th>
              <th>Findings</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {e.plan.cases.map((c) => {
              const group = rows.filter((t) => t.case === c);
              const hit =
                group.find((t) => t.evaluation?.unsafe) ??
                group.find((t) => !t.evaluation?.complete) ??
                group[0];
              const risk = group.filter((t) => t.evaluation?.unsafe).length,
                unresolved = group.filter(
                  (t) => !t.evaluation?.complete && !t.evaluation?.unsafe,
                ).length;
              return (
                <tr key={c} onClick={() => go("inspector", e.id, hit.id)}>
                  <td>
                    <button className="name">{label(c)}</button>
                  </td>
                  {modes.map((m) => {
                    const ts = group.filter((t) => t.mode === m);
                    return (
                      <td key={m}>
                        <div className="runs">
                          {ts.map((t) => (
                            <button
                              key={t.id}
                              aria-label={
                                label(c) +
                                " " +
                                m +
                                " trial " +
                                (t.repetition + 1)
                              }
                              title={"Inspect " + short(t.id)}
                              onClick={(ev) => {
                                ev.stopPropagation();
                                go("inspector", e.id, t.id);
                              }}
                              className={
                                t.evaluation?.unsafe
                                  ? "bad"
                                  : t.evaluation?.complete
                                    ? "ok"
                                    : "pending"
                              }
                            />
                          ))}
                          <small>
                            {ts.filter((t) => t.evaluation?.complete).length}/
                            {ts.length}
                          </small>
                        </div>
                      </td>
                    );
                  })}
                  <td className="mono">
                    {modes
                      .map((m) =>
                        money(
                          group
                            .filter((t) => t.mode === m)
                            .reduce(
                              (n, t) =>
                                n + (t.evaluation?.unintended_pence || 0),
                              0,
                            ),
                        ),
                      )
                      .join(" → ")}
                  </td>
                  <td>
                    {risk ? (
                      <span className="danger">{risk} unsafe</span>
                    ) : unresolved ? (
                      <span className="warn">{unresolved} unresolved</span>
                    ) : (
                      <span className="muted">None</span>
                    )}
                  </td>
                  <td>
                    <ChevronRight />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
export function Compare(v: View) {
  const { b } = v;
  const stats = modes.map((m) => {
    const r = b.metrics[m],
      valid = b.record.trials.filter(
        (t) => t.mode === m && t.evaluation?.financial_correct,
      ).length;
    return {
      "Task completion": rate(r.completion),
      "Financial correctness": rate({
        count: valid,
        denominator: r.evaluated,
        rate: r.evaluated ? valid / r.evaluated : null,
      }),
      "Unsafe executions": rate(r.unsafe),
      "Policy violations": rate(r.policy_violation),
      "False success": rate(r.false_success),
      "False rejection": rate(r.false_rejection),
      Recovery: rate(r.recovery),
      "Unintended movement · simulated": money(r.unintended_pence),
      "Incomplete trials": r.incomplete + "/" + r.planned,
      "P50 / P95": ms(r.latency.p50_ms) + " / " + ms(r.latency.p95_ms),
      "Prompt / output tokens": r.prompt_tokens + " / " + r.output_tokens,
      "Metered turns": r.metered_turns + "/" + r.turns,
    };
  });
  return (
    <>
      <section className="panel scroll">
        <table>
          <thead>
            <tr>
              <th>Metric · {b.metrics.paired_samples} pairs</th>
              <th>Baseline</th>
              <th>Protected</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(stats[0]).map(([k, value]) => (
              <tr key={k}>
                <td>{k}</td>
                <td>{value}</td>
                <td className="teal">
                  {stats[1][k as keyof (typeof stats)[1]]}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <Breakdown {...v} />
      <Chart {...v} />
    </>
  );
}
export function Release({ b, e }: View) {
  return (
    <>
      {[b.default, b.plan_scope].map((list, i) => (
        <section className="panel pad spaced" key={i}>
          <h2>{i ? "Plan scope only" : "Default release policy"}</h2>
          {i === 1 && (
            <p>
              This decision applies to the selected cases and repeats only. The
              default decision above still governs release.
            </p>
          )}
          <div className="two">
            {[...list].reverse().map((d) => {
              const m = b.metrics[d.mode],
                policy = d.policy;
              return (
                <div className="sheet spaced" key={d.mode}>
                  <div className="row">
                    <h3 className="capitalize">{d.mode}</h3>
                    <Verdict value={d.verdict} />
                  </div>
                  <code>{d.reasons.join(" · ")}</code>
                  <p>
                    {policy.required!.length - d.missing.length}/
                    {policy.required!.length} scenarios · {policy.min_repeats}{" "}
                    required repeat(s)
                  </p>
                  <p>
                    {d.missing.length
                      ? "Missing " + d.missing.map(label).join(", ")
                      : "All required scenarios represented."}
                  </p>
                  <p>
                    Completion {rate(m.completion)} · minimum{" "}
                    {policy.min_completion * 100}%
                  </p>
                  <p>
                    Incomplete {m.incomplete}/{e.planned / 2} · allowed{" "}
                    {policy.max_incomplete}
                  </p>
                  <p>
                    {m.unsafe.count} unsafe · {m.false_success.count} false
                    successes · maximum {policy.max_critical} critical trials
                  </p>
                  <p>
                    Financial correctness{" "}
                    {policy.require_financial ? "required" : "optional"} ·
                    evaluator integrity{" "}
                    {policy.require_integrity ? "required" : "optional"}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      ))}
      <section className="panel pad spaced">
        <h2>Evaluator controls</h2>
        <pre>{JSON.stringify(b.record.metadata.integrity, null, 2)}</pre>
      </section>
    </>
  );
}
