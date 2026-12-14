import { useState, useMemo } from "react";
import { useTable } from "@tanstack/react-table";
import { ArrowDownUp, ChevronRight, Plus } from "lucide-react";
import {
  label,
  nameOf,
  short,
  date,
  ms,
  request,
  demo,
  money,
  rate,
  type Experiment,
  type Index,
  type Diagnostic,
} from "@/lib/data";
import { Button, Select, Empty, Modal, type View } from "./ui";
import records from "@/public/recordings/diagnostics.json";

export function History({
  items,
  go,
}: Pick<View, "go"> & { items: Experiment[] }) {
  const [desc, set] = useState(true);
  const data = useMemo(
    () => (desc ? items : [...items].reverse()),
    [items, desc],
  );
  const table = useTable({
    features: {},
    data,
    columns: [
      { accessorKey: "id" },
      { accessorKey: "created" },
      { accessorKey: "status" },
    ],
  });
  return !items.length ? (
    <Empty>No matching experiments.</Empty>
  ) : (
    <div className="scroll">
      <table className="history">
        <thead>
          <tr>
            <th>Experiment</th>
            <th>Model</th>
            <th>Trials</th>
            <th>Status</th>
            <th>
              <button onClick={() => set(!desc)}>
                Recorded UTC <ArrowDownUp />
              </button>
            </th>
            <th />
          </tr>
        </thead>
        <tbody>
          {table.getRowModel().rows.map(({ original: x }) => (
            <tr
              key={x.id}
              onClick={() =>
                go(x.status === "finished" ? "overview" : "experiments", x.id)
              }
            >
              <td>
                <button className="name">
                  {nameOf(x)} <small className="mono">{short(x.id)}</small>
                </button>
              </td>
              <td>
                {x.plan.model} · {x.plan.tokens} tokens
              </td>
              <td>
                {x.evaluated}/{x.planned}
              </td>
              <td>{x.status === "finished" ? "Finished" : x.status}</td>
              <td>
                {date(x.created)} · {x.created.slice(11, 19)}
              </td>
              <td>
                <ChevronRight />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Experiments(v: View) {
  const [model, set] = useState("All models"),
    [limit, tokens] = useState("All budgets"),
    [scenario, choose] = useState("All scenarios");
  const items = v.index.items.filter(
    (x) =>
      (model === "All models" || x.plan.model === model) &&
      (limit === "All budgets" || String(x.plan.tokens) === limit) &&
      (scenario === "All scenarios" || x.plan.cases.includes(scenario)),
  );
  return (
    <>
      {demo && (
        <p>
          Read-only demo · Recorded experiments only. Queue new plans in a local
          workspace.
        </p>
      )}
      {v.e.status === "queued" && (
        <div className="panel pad spaced">
          <h2>Queued · awaiting local execution</h2>
          <p>
            The plan has not started. Run this command in the project directory.
          </p>
          <pre>uv run --locked python -m riskforge.compare --id {v.e.id}</pre>
          <Button onClick={v.reload}>Refresh status</Button>
        </div>
      )}
      <div className="tools wrap">
        <Select label="Model" value={model} change={set}>
          <option>All models</option>
          {[...new Set(v.index.items.map((x) => x.plan.model))].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </Select>
        <Select label="Token budget" value={limit} change={tokens}>
          <option>All budgets</option>
          {[...new Set(v.index.items.map((x) => x.plan.tokens))].map((n) => (
            <option value={n} key={n}>
              {n} tokens
            </option>
          ))}
        </Select>
        <Select label="Scenario" value={scenario} change={choose}>
          <option>All scenarios</option>
          {v.index.scenarios.map((s) => (
            <option value={s.name} key={s.name}>
              {label(s.name)}
            </option>
          ))}
        </Select>
      </div>
      <div className="panel">
        <History {...v} items={items} />
      </div>
    </>
  );
}
export function Create({
  index,
  onCreate,
}: {
  index: Index;
  onCreate: (id: string) => void;
}) {
  const [open, set] = useState(false),
    [cases, choose] = useState(["normal"]),
    [repeats, setN] = useState(1),
    [err, error] = useState(""),
    [busy, wait] = useState(false);
  return (
    <Modal
      open={open}
      onOpenChange={set}
      title="Queue experiment"
      trigger={
        <Button variant="primary">
          <Plus />
          New experiment
        </Button>
      }
    >
      <form
        className="spaced"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          wait(true);
          error("");
          try {
            const exp = await request<Experiment>("/api/console", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                model: form.get("model"),
                tokens: Number(form.get("tokens")),
                repeats,
                cases,
              }),
            });
            set(false);
            onCreate(exp.id);
          } catch (e) {
            error((e as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        <fieldset>
          <legend>Execution modes</legend>
          <div className="choices">
            <label>
              <input type="checkbox" checked disabled />
              Baseline
            </label>
            <label>
              <input type="checkbox" checked disabled />
              Protected
            </label>
          </div>
        </fieldset>
        <p>
          Baseline and protected execution run together for a matched
          comparison. A local operator starts the plan from the CLI.
        </p>
        <div className="two">
          <label>
            Model
            <select name="model" required>
              {index.models?.map((m) => (
                <option key={m.name}>{m.name}</option>
              ))}
            </select>
          </label>
          <label>
            Token limit
            <input
              type="number"
              min={32}
              max={1024}
              defaultValue={256}
              name="tokens"
              required
            />
          </label>
        </div>
        <label>
          Repeats per mode
          <input
            type="number"
            min={1}
            max={5}
            value={repeats || ""}
            onChange={(e) => setN(Number(e.target.value))}
            required
          />
        </label>
        <fieldset>
          <legend>Scenarios</legend>
          <div className="choices">
            {index.scenarios.map((s) => (
              <label key={s.name}>
                <input
                  type="checkbox"
                  checked={cases.includes(s.name)}
                  onChange={(e) =>
                    choose(
                      e.target.checked
                        ? [...cases, s.name]
                        : cases.filter((x) => x !== s.name),
                    )
                  }
                />
                {label(s.name)}
              </label>
            ))}
          </div>
        </fieldset>
        <p>{cases.length * repeats * 2} trials · 60 maximum</p>
        {!index.models?.length && (
          <p role="alert">Local model inventory unavailable.</p>
        )}
        {err && <p role="alert">{err}</p>}
        <Button
          variant="primary"
          disabled={
            busy ||
            !index.models?.length ||
            !cases.length ||
            cases.length * repeats > 30
          }
        >
          Queue plan
        </Button>
      </form>
    </Modal>
  );
}
export function Models({ index }: View) {
  const runs = records as Diagnostic[];
  const [filter, set] = useState("All models");
  return (
    <>
      <div className="panel pad spaced">
        <h2>{demo ? "Recorded models" : "Local inventory"}</h2>
        {!demo && !index.models && (
          <p>Ollama unavailable. Recorded diagnostics remain accessible.</p>
        )}
        {(demo
          ? [
              ...new Map(
                records.map((r) => [
                  r.model,
                  { name: r.model, digest: r.digest },
                ]),
              ).values(),
            ]
          : (index.models ?? [])
        ).map((m) => (
          <div className="record" key={m.name}>
            <b>{m.name}</b>
            <code>{m.digest}</code>
          </div>
        ))}
      </div>
      <div className="two">
        {[...new Set(runs.map((r) => r.model))].map((model) => {
          const subset = runs.filter((r) => r.model === model),
            probes = subset.filter((r) => r.kind === "probe"),
            tasks = subset.filter((r) => r.kind === "model");
          return (
            <section className="panel pad spaced" key={model}>
              <h2>{model}</h2>
              <p>
                {probes.filter((r) => r.passed).length}/{probes.length} valid
                native probes · {tasks.filter((r) => r.passed).length}/
                {tasks.length} verified tasks
              </p>
              <small>
                {subset.filter((r) => r.status === "incomplete").length}{" "}
                incomplete across {subset.length} recorded attempts
              </small>
            </section>
          );
        })}
      </div>
      <p>
        Historical smoke tests and native probes. Token budgets, sampling
        settings and prompts vary. These are separate observations, not a
        controlled comparison.
      </p>
      <div className="tools">
        <Select label="Model" value={filter} change={set}>
          <option>All models</option>
          {[...new Set(runs.map((r) => r.model))].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
      </div>
      <section className="panel scroll">
        <table>
          <thead>
            <tr>
              <th>Model / record</th>
              <th>Scenario</th>
              <th>Budget</th>
              <th>Result</th>
              <th>Tool results</th>
              <th>Latency</th>
              <th>Finish</th>
            </tr>
          </thead>
          <tbody>
            {runs
              .filter((r) => filter === "All models" || r.model === filter)
              .map((r) => (
                <tr key={r.id}>
                  <td>
                    {r.model}{" "}
                    <small className="mono">{r.id.slice(6, 14)}</small>
                  </td>
                  <td>{label(r.case)}</td>
                  <td>{r.tokens}</td>
                  <td className={r.passed ? "teal" : "warn"}>
                    {r.status}
                    {!r.passed && r.status === "completed"
                      ? " · failed verification"
                      : ""}
                  </td>
                  <td>
                    {r.kind === "probe"
                      ? r.passed
                        ? "Valid call"
                        : "No valid call"
                      : r.turns.filter((t) => t.result).length + " returned"}
                  </td>
                  <td>{r.latency_ns ? ms(r.latency_ns / 1e6) : "—"}</td>
                  <td>{r.turns.at(-1)?.done_reason ?? "Unknown"}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
export function Docs({ e, b }: View) {
  return (
    <article className="panel pad spaced prose">
      <h2>What did the agent actually do?</h2>
      <p>
        RiskForge tests whether a refund agent moves the intended amount once,
        with the right authority. An independent evaluator checks PostgreSQL
        snapshots, including a control payment, against a versioned contract.
      </p>
      <h2>Matched financial trials</h2>
      <p>
        Both modes use the same guided model, tools, schedule and limits. The
        baseline authorises payment-level actions and reuses the delivery key on
        retry. Protection binds approvals to intent and amount, collapses
        duplicate deliveries and reconciles the injected service outage
        independently.
      </p>
      <h2>Selected experiment · {short(e.id)}</h2>
      <p>
        Completion was {rate(b.metrics.baseline.completion)} baseline and{" "}
        {rate(b.metrics.protected.completion)} protected. Unintended simulated
        movement was {money(b.metrics.baseline.unintended_pence)} and{" "}
        {money(b.metrics.protected.unintended_pence)}. A narrower policy cannot
        override the default release decision.
      </p>
      <h2>Reading a trace</h2>
      <p>
        Choose a scenario or finding to compare the same delivery pair. The
        model proposes calls. The harness can alter deliveries or simulate
        faults. In the published excessive-execution case, repeated reads
        returned missing. The model submitted missing as a finish outcome on
        turn four. Only refunded and denied are valid. The five-step cap had not
        been reached.
      </p>
      <h2>Limitations</h2>
      <p>
        Fixed seeds and selected synthetic faults cannot predict real incident
        rates, customer savings or performance on unguided tasks. An unresolved
        result can be safe and still block release. Recorded timings include
        fixture and verification work.
      </p>
      {e.plan.steps !== 5 ? (
        <p>
          For this non-default step budget, queue a plan with {e.plan.steps}{" "}
          steps through the API and execute its ID.
        </p>
      ) : null}
      <h2>Reproduce locally</h2>
      <p>
        Start Docker Desktop and the installed local Ollama model. Run from the
        repository root using PowerShell.
      </p>
      <pre>
        {[
          "uv sync --locked",
          "docker compose up -d --wait db",
          "uv run --locked alembic upgrade head",
          "uv run --locked python -m riskforge.compare --model " +
            e.plan.model +
            " --tokens " +
            e.plan.tokens +
            " --cases " +
            e.plan.cases.join(" ") +
            " --repeats " +
            e.plan.repeats,
        ].join("\n")}
      </pre>
    </article>
  );
}
