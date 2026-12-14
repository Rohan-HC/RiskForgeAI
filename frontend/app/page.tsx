"use client";
import { useState, useEffect } from "react";
import {
  Activity,
  BookOpen,
  Boxes,
  ChevronRight,
  Database,
  Download,
  Eye,
  FlaskConical,
  FolderOpen,
  GitCompareArrows,
  LayoutGrid,
  Menu,
  Moon,
  PanelLeft,
  RefreshCw,
  ShieldCheck,
  Sun,
  TriangleAlert,
  Workflow,
  CalendarDays,
} from "lucide-react";
import {
  demo,
  request,
  download,
  short,
  date,
  nameOf,
  type Index,
  type Bundle,
} from "@/lib/data";
import { Button, Select, Modal, Empty } from "@/components/ui";
import { Overview, Compare, Release } from "@/components/overview";
import { Inspector, Findings, Evidence } from "@/components/inspect";
import { Experiments, Models, Docs, Create } from "@/components/library";

const pages = [
  ["overview", "Overview", LayoutGrid],
  ["experiments", "Experiments", FlaskConical],
  ["compare", "Comparison", GitCompareArrows],
  ["inspector", "Execution inspector", Workflow],
  ["findings", "Risk findings", TriangleAlert],
  ["release", "Release assurance", ShieldCheck],
  ["evidence", "Evidence explorer", FolderOpen],
  ["models", "Model performance", Boxes],
  ["docs", "Documentation", BookOpen],
] as const;
function Brand() {
  return (
    <div className="brand">
      <svg
        width="30"
        height="32"
        viewBox="0 0 32 32"
        fill="currentColor"
        aria-hidden
      >
        <path d="M2 7 16 0l14 7-14 7zM2 11l11 5.5v6L2 17zM2 21l11 5.5V32L2 26.5zM17 17l13-6.5V17l-13 6.5zM17 26l5-2.5 8 5-6 3z" />
      </svg>
      RiskForge <span>AI</span>
    </div>
  );
}
function route() {
  return location.hash.slice(1).split("/");
}
export default function Home() {
  const [[page, id, tid], setPage] = useState<string[]>(["overview"]);
  const [index, setIndex] = useState<Index>(),
    [b, setBundle] = useState<Bundle>(),
    [error, setError] = useState(""),
    [version, refresh] = useState(0);
  const [light, theme] = useState(false),
    [mini, collapse] = useState(false),
    [open, menu] = useState(false);
  useEffect(() => {
    const change = () => {
      const r = route();
      setPage(r[0] ? r : ["overview"]);
      menu(false);
      window.scrollTo(0, 0);
    };
    change();
    theme(localStorage.getItem("appearance") === "light");
    addEventListener("hashchange", change);
    return () => removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = light ? "light" : "dark";
  }, [light]);
  useEffect(() => {
    let ignore = false;
    setError("");
    request<Index>(demo ? "/recordings/index.json" : "/api/console")
      .then((data) => {
        if (!ignore) setIndex(data);
      })
      .catch((err) => {
        if (!ignore) setError(err.message);
      });
    return () => {
      ignore = true;
    };
  }, [version]);
  const items = index?.items ?? [];
  const e =
    items.find((x) => x.id === (id || index?.focus)) ??
    items.find((x) => x.status === "finished") ??
    items[0];
  const reload = () => refresh((v) => v + 1);
  useEffect(() => {
    if (!e) return;
    let ignore = false;
    setError("");
    request<Bundle>(
      demo ? "/recordings/" + e.id + ".json" : "/api/console?id=" + e.id,
    )
      .then((data) => {
        if (!ignore) setBundle(data);
      })
      .catch((err) => {
        if (!ignore) setError(err.message);
      });
    return () => {
      ignore = true;
    };
  }, [e?.id, version]);
  useEffect(() => {
    if (demo || e?.status !== "running") return;
    const t = setInterval(reload, 5000);
    return () => clearInterval(t);
  }, [e?.status]);
  const go = (p: string, uid = e?.id, t = "") => {
    location.hash = [p, uid, t].filter(Boolean).join("/");
    menu(false);
  };
  const title = pages.find(([key]) => key === page)?.[1] || "Overview";
  const usable = b && b.record.id === e?.id;
  const v =
    index && usable
      ? {
          index,
          e,
          b,
          go,
          reload,
          trial: b.record.trials.find((t) => t.id === tid),
        }
      : null;
  const link = (key: string) => "#" + key + (e ? "/" + e.id : "");
  const nav = (
    <nav aria-label="Console">
      {pages.map(([key, text, Icon], i) => (
        <div key={key}>
          {[0, 4, 7].includes(i) && (
            <div className="group">
              {i === 0 ? "Workspace" : i === 4 ? "Assurance" : "Resources"}
            </div>
          )}
          <a
            onClick={() => menu(false)}
            title={text}
            href={link(key)}
            aria-current={page === key ? "page" : undefined}
          >
            <Icon />
            <span>{text}</span>
          </a>
        </div>
      ))}
    </nav>
  );
  const records = items.filter((r) => r.source === "ollama");
  const noData = index && !items.length;
  return (
    <div className={"shell " + (mini ? "mini" : "")}>
      <a
        href="#content"
        className="skip"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("content")?.focus();
        }}
      >
        Skip navigation
      </a>
      <aside>
        <Brand />
        {nav}
        <div className="foot">
          <Database />
          <div>
            <b>{demo ? "Recorded data" : "Local workspace"}</b>
            <small>{demo ? "Read-only demo" : "PostgreSQL · local"}</small>
          </div>
        </div>
      </aside>
      <div className="work">
        <header>
          <div className="flex items-center gap-3">
            <Button
              className="desktop"
              variant="ghost"
              aria-label="Toggle sidebar"
              onClick={() => collapse(!mini)}
            >
              <PanelLeft />
            </Button>
            <Modal
              title="RiskForge AI"
              open={open}
              onOpenChange={menu}
              drawer
              trigger={
                <Button variant="ghost" className="mobile" aria-label="Menu">
                  <Menu />
                </Button>
              }
            >
              {nav}
            </Modal>
            <div className="mobileLogo">
              <Brand />
            </div>
            <span className="crumb">Console</span>
            <ChevronRight className="crumb" size={14} />
            <b className="desktop">{title}</b>
          </div>
          <div className="tools">
            <span className="mode">
              {demo ? <Eye /> : <Activity />}
              {demo ? "Recorded demo" : "Local API"}
            </span>
            {!demo && (
              <Button variant="ghost" aria-label="Refresh" onClick={reload}>
                <RefreshCw />
              </Button>
            )}
            <Button
              variant="ghost"
              aria-label="Switch theme"
              onClick={() => {
                theme(!light);
                localStorage.setItem("appearance", light ? "dark" : "light");
              }}
            >
              {light ? <Moon /> : <Sun />}
            </Button>
          </div>
        </header>
        <main id="content" tabIndex={-1}>
          <div className="heading row">
            <div>
              <h1>{page === "overview" ? "Assurance overview" : title}</h1>
              {index && (
                <p className="subtitle">
                  {page === "overview"
                    ? records.length +
                      " experiments · " +
                      records.reduce((n, r) => n + r.evaluated, 0) +
                      " recorded trials"
                    : page === "models"
                      ? "Recorded model diagnostics"
                      : page === "docs"
                        ? "Financial agent assurance"
                        : e
                          ? e.plan.model + " · " + e.planned + " planned trials"
                          : ""}
                  {e && page !== "models" && page !== "docs" && (
                    <span>
                      <CalendarDays />
                      {date(e.created)}
                    </span>
                  )}
                </p>
              )}
            </div>
            <div className="tools">
              {e && !["models", "docs", "experiments"].includes(page) && (
                <Select
                  icon={<FlaskConical />}
                  label="Experiment"
                  value={e.id}
                  change={(uid) => go(page, uid)}
                >
                  {items.map((x) => (
                    <option key={x.id} value={x.id}>
                      {nameOf(x)} · {short(x.id)}
                    </option>
                  ))}
                </Select>
              )}
              {page === "experiments" && index && !demo ? (
                <Create
                  index={index}
                  onCreate={(uid) => {
                    reload();
                    go("experiments", uid);
                  }}
                />
              ) : (
                v &&
                !["models", "docs"].includes(page) && (
                  <Button
                    variant="primary"
                    onClick={() => download(v.b, "riskforge-" + e.id)}
                  >
                    <Download />
                    Export
                  </Button>
                )
              )}
            </div>
          </div>
          {error ? (
            <Empty>
              <p role="alert">{error}</p>
              <Button onClick={reload}>Retry</Button>
            </Empty>
          ) : noData ? (
            <Empty>
              No experiments recorded.{" "}
              <Button onClick={() => go("experiments")}>Experiments</Button>
            </Empty>
          ) : !v ? (
            <div className="panel empty" role="status">
              Loading experiment evidence…
            </div>
          ) : page === "experiments" ? (
            <Experiments {...v} />
          ) : page === "models" ? (
            <Models {...v} />
          ) : page === "docs" ? (
            <Docs {...v} />
          ) : page === "evidence" ? (
            <Evidence {...v} />
          ) : e.status !== "finished" ? (
            <Empty>
              {e.status} · {e.evaluated}/{e.planned} evaluated.{" "}
              <Button onClick={() => go("experiments")}>View plan</Button>
            </Empty>
          ) : page === "compare" ? (
            <Compare {...v} />
          ) : page === "inspector" ? (
            <Inspector {...v} />
          ) : page === "findings" ? (
            <Findings {...v} />
          ) : page === "release" ? (
            <Release {...v} />
          ) : (
            <Overview {...v} />
          )}
        </main>
      </div>
    </div>
  );
}
