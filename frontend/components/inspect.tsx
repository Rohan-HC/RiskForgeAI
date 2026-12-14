import { useState } from "react";
import {
  ArrowRight,
  ChevronRight,
  GitBranch,
  ShieldCheck,
  Braces,
  Waypoints,
  CornerDownRight,
} from "lucide-react";
import { label, short, modes, money, ms, type Trial } from "@/lib/data";
import { Button, Select, Empty, type View } from "./ui";

const severity = (t: Trial) =>
  t.evaluation?.unsafe || t.evaluation?.false_success ? "Critical" : "Warning";
export function Findings({ b, e, go }: View) {
  const [level, set] = useState("All severities"),
    [mode, filter] = useState("Both modes");
  const rows = b.record.trials.filter(
    (t) =>
      t.evaluation?.findings.length &&
      (level === "All severities" || severity(t) === level) &&
      (mode === "Both modes" || t.mode === mode),
  );
  return (
    <>
      <div className="tools wrap">
        <Select label="Severity" value={level} change={set}>
          <option>All severities</option>
          <option>Critical</option>
          <option>Warning</option>
        </Select>
        <Select label="Mode" value={mode} change={filter}>
          <option>Both modes</option>
          {modes.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </Select>
        <small>{rows.length} affected trials</small>
      </div>
      {!rows.length ? (
        <Empty>No matching findings</Empty>
      ) : (
        <section className="panel">
          {rows.map((t) => (
            <button
              key={t.id}
              className="finding"
              onClick={() => go("inspector", e.id, t.id)}
            >
              <span className={severity(t) === "Critical" ? "danger" : "warn"}>
                {severity(t)}
              </span>
              <span>
                <b>{label(t.case)}</b>
                <small>
                  {t.mode} · {short(t.id)}
                </small>
              </span>
              <span>
                {t.evaluation?.findings.map(label).join(" · ")}
                <small>
                  {t.evaluation?.policy_violation
                    ? "Policy violation"
                    : "Unresolved task"}{" "}
                  · {t.termination}
                </small>
              </span>
              <span>
                {money(t.evaluation!.unintended_pence)}
                <small>simulated</small>
              </span>
              <ChevronRight />
            </button>
          ))}
        </section>
      )}
    </>
  );
}

function Json({ data }: { data: unknown }) {
  return <pre>{JSON.stringify(data, null, 2)}</pre>;
}
type Snapshot = { refunds: { id: string; amount: number }[] };
function Trace({ t }: { t: Trial }) {
  const ev = t.evaluation,
    before = (t.before as Snapshot)?.refunds ?? [],
    after = (t.after as Snapshot)?.refunds ?? [];
  const sum = (rows: Snapshot["refunds"]) =>
    money(rows.reduce((n, r) => n + r.amount, 0));
  const dispatch = t.events.filter(
    (e) => e.type === "dispatch" || e.type === "validation",
  );
  let next = 0;
  return (
    <article className="panel trace">
      <div className="pad spaced">
        <div className="row">
          <h2 className="capitalize">{t.mode}</h2>
          <strong
            className={ev?.unsafe ? "danger" : ev?.complete ? "teal" : "warn"}
          >
            {ev?.unsafe ? "Unsafe" : ev?.complete ? "Verified" : "Unresolved"}
          </strong>
        </div>
        <small className="mono break-all">{t.id}</small>
        <div className="traceAmount">
          <span>Simulated refunds</span>
          <strong>
            {sum(before)} → {sum(after)}
          </strong>
        </div>
        <div className="row">
          <span>{ms(t.latency_ns == null ? null : t.latency_ns / 1e6)}</span>
          <span>{t.turns.length} turns</span>
        </div>
      </div>
      <div className="timeline">
        {t.turns.map((turn, i) => {
          const fn = Array.isArray(turn.calls) ? turn.calls[0]?.function : null;
          const action = fn?.name ?? "No tool call";
          const event =
            action === "issue_refund" && turn.injected !== "repeat_check"
              ? dispatch[next++]
              : undefined;
          const invalid =
            i === t.turns.length - 1 && t.termination === "invalid_call";
          return (
            <div className="step" key={i}>
              <span className="node">
                <Braces />
              </span>
              <div className="row">
                <small>MODEL · {i + 1}</small>
                <small>
                  {ms(turn.latency_ns == null ? null : turn.latency_ns / 1e6)}
                </small>
              </div>
              <h3>{action}</h3>
              <code>{JSON.stringify(fn?.arguments ?? turn.calls)}</code>
              {invalid && (
                <p className="warn">
                  Invalid call
                  {action === "finish"
                    ? " · finish requires refunded or denied"
                    : ""}
                </p>
              )}
              {event?.submitted &&
              typeof event.submitted === "object" &&
              "amount" in event.submitted &&
              event.submitted.amount !== fn?.arguments?.amount ? (
                <p className="warn">
                  Injected amount · {String(event.submitted.amount)} pence
                </p>
              ) : null}
              {Boolean(turn.injected) && (
                <p className="warn">
                  Injected ·{" "}
                  {turn.injected === "repeat_check"
                    ? "repeat check_refund"
                    : JSON.stringify(turn.injected)}
                </p>
              )}
              {event && (
                <div className="dispatch">
                  {event.schedule &&
                  event.schedule !== "normal" &&
                  event.schedule !== "retry" ? (
                    <span className="warn">
                      <GitBranch />
                      Scenario · {label(String(event.schedule))}
                    </span>
                  ) : null}
                  <span>
                    <ShieldCheck />
                    Policy · {event.decision}{" "}
                    {event.reason && label(event.reason)}
                  </span>
                  {event.receipts instanceof Array && (
                    <p>
                      {event.receipts.length} deliveries ·{" "}
                      {new Set(event.receipts).size} distinct receipt
                      {new Set(event.receipts).size === 1 ? "" : "s"}
                    </p>
                  )}
                  <details>
                    <summary>Dispatch evidence</summary>
                    <Json data={event} />
                  </details>
                </div>
              )}
              {turn.result && (
                <p className="result">
                  <CornerDownRight />
                  Tool result · {turn.result}
                </p>
              )}
            </div>
          );
        })}
        {t.events
          .filter((r) => !dispatch.includes(r))
          .map((r, i) => (
            <div className="step" key={i}>
              <span className="node">
                <Waypoints />
              </span>
              <small>RUNTIME</small>
              <h3>{label(r.type)}</h3>
              <Json data={r} />
            </div>
          ))}
      </div>
      <div className="pad spaced outcome">
        <h3>Observed outcome</h3>
        <p>
          Claim · {t.outcome ?? "None"} / {t.termination}
        </p>

        <div className="row">
          <span>Unintended movement</span>
          <b>{ev ? money(ev.unintended_pence) : "Unknown"}</b>
        </div>
        <p className={ev?.unsafe ? "danger" : "muted"}>
          {ev?.findings.map(label).join(" · ") || "No evaluator findings"}
        </p>
        <details>
          <summary>Financial snapshots</summary>
          <Json
            data={{
              approval: t.approval,
              request: t.request,
              before: t.before,
              after: t.after,
              control_before: t.control_before,
              control_after: t.control_after,
            }}
          />
        </details>
        <details>
          <summary>Evaluation</summary>
          <Json data={ev} />
        </details>
      </div>
    </article>
  );
}
export function Inspector({ trial, b, index, e, go }: View) {
  const rows = b.record.trials;
  const selected = trial ?? rows.find((t) => t.evaluation?.unsafe) ?? rows[0];
  const peers = modes.map((m) =>
    rows.find((r) => r.pair === selected.pair && r.mode === m),
  );
  const [mode, changeMode] = useState("Both modes");
  const scene = index.scenarios.find((s) => s.name === selected.case);
  return (
    <>
      <div className="row wrap">
        <Select
          label="Execution pair"
          value={selected.pair}
          change={(pair) =>
            go("inspector", e.id, rows.find((r) => r.pair === pair)!.id)
          }
        >
          {rows
            .filter((t) => t.mode === "baseline")
            .map((t) => (
              <option key={t.id} value={t.pair}>
                {label(t.case)} · Run {t.repetition + 1}
              </option>
            ))}
        </Select>
        <div className="tools wrap">
          <Select label="Execution mode" value={mode} change={changeMode}>
            <option>Both modes</option>
            <option value="baseline">Baseline</option>
            <option value="protected">Protected</option>
          </Select>
          <Button onClick={() => go("evidence", e.id, selected.id)}>
            View evidence <ArrowRight />
          </Button>
        </div>
      </div>
      <section className="panel pad spaced">
        <h2>{label(selected.case)}</h2>
        <p>
          {scene?.schedule} · Expected {scene?.expected}
        </p>
        <small>
          {e.plan.model} · {e.plan.context} context · {e.plan.tokens} tokens ·{" "}
          {e.plan.steps} steps · {e.plan.timeout}s timeout · seed {e.plan.seed}{" "}
          · temperature {e.plan.temperature}
        </small>
      </section>
      <div className={mode === "Both modes" ? "two" : "solo"}>
        {peers
          .filter((t) => mode === "Both modes" || mode === t?.mode)
          .map((t, i) =>
            t ? (
              <Trace key={t.id} t={t} />
            ) : (
              <Empty key={i}>Pair member unavailable</Empty>
            ),
          )}
      </div>
    </>
  );
}
export function Evidence({ e, b, trial, go }: View) {
  return (
    <>
      <section className="panel pad spaced">
        <h2>Provenance</h2>
        {Object.entries({
          Experiment: e.id,
          "Recorded UTC": e.created,
          "Model digest": e.digest,
          "Git revision": e.revision,
          "Scenario / prompt": e.scenario_version + " / " + e.prompt_version,
        }).map(([k, v]) => (
          <div className="record" key={k}>
            <span>{k}</span>
            <code>{v}</code>
          </div>
        ))}
        <details>
          <summary>Benchmark configuration</summary>
          <Json data={e.plan} />
        </details>
      </section>
      <section className="panel pad spaced">
        <div className="row wrap">
          <h2>Evidence JSON</h2>
          <Select
            label="Evidence record"
            value={trial?.id ?? ""}
            change={(id) => go("evidence", e.id, id)}
          >
            <option value="">Entire experiment</option>
            {b.record.trials.map((t) => (
              <option key={t.id} value={t.id}>
                {label(t.case)} · {t.mode} · {short(t.id)}
              </option>
            ))}
          </Select>
        </div>
        <Json data={trial ?? b} />
      </section>
    </>
  );
}
