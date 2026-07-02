import React, { useEffect, useState } from "react";
import { GitFork, ArrowRight, ArrowLeft, ArrowLeftRight, Play, ShieldAlert } from "lucide-react";
import { callTool } from "../api";
import { firstArray, pick, labelColor } from "../lib/data";
import { Card, Badge, Spinner, JsonView, Empty } from "./ui";

const DIRECTIONS = [
  { id: "inbound", label: "Callers", icon: ArrowLeft },
  { id: "outbound", label: "Callees", icon: ArrowRight },
  { id: "both", label: "Both", icon: ArrowLeftRight },
];
const MODES = ["calls", "data_flow", "cross_service"];

const riskColor: Record<string, any> = {
  CRITICAL: "rose",
  HIGH: "amber",
  MEDIUM: "cyan",
  LOW: "emerald",
};

export default function TracePanel({ project, initial }: { project: string; initial?: string }) {
  const [fn, setFn] = useState(initial || "");
  const [direction, setDirection] = useState("both");
  const [depth, setDepth] = useState(3);
  const [mode, setMode] = useState("calls");
  const [risk, setRisk] = useState(true);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState("");
  const [rawOpen, setRawOpen] = useState(false);

  useEffect(() => {
    if (initial) {
      setFn(initial);
      setTimeout(() => run(initial), 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  const run = async (name = fn) => {
    if (!name.trim() || loading) return;
    setLoading(true);
    setErr("");
    const res = await callTool("trace_path", {
      project,
      function_name: name.trim(),
      direction,
      depth,
      mode,
      risk_labels: risk,
    });
    if (!res.ok) setErr(res.error || "Trace failed");
    setData(res.data);
    setLoading(false);
  };

  const callers = firstArray(pick(data, ["callers", "inbound"], []));
  const callees = firstArray(pick(data, ["callees", "outbound"], []));
  const flow = firstArray(pick(data, ["data_flow", "flow", "paths"], []));
  const hasStructured = callers.length > 0 || callees.length > 0;
  const maxHop = Math.max(1, ...[...callers, ...callees].map((n: any) => n?.hop || 1));

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-semibold flex items-center gap-2">
        <GitFork className="w-5 h-5 text-accent" /> Trace & Impact
      </h2>

      <div className="card p-4 space-y-3">
        <div className="flex gap-2">
          <input
            className="input font-mono"
            placeholder="Function name, e.g. handleRequest"
            value={fn}
            onChange={(e) => setFn(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && run()}
          />
          <button className="btn-primary" onClick={() => run()} disabled={loading}>
            {loading ? <Spinner className="w-4 h-4" /> : <Play className="w-4 h-4" />} Trace
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex gap-1.5">
            {DIRECTIONS.map((d) => {
              const Icon = d.icon;
              return (
                <button
                  key={d.id}
                  onClick={() => setDirection(d.id)}
                  className={`chip ${direction === d.id ? "bg-accent/20 text-accent" : "bg-white/5 text-white/50"}`}
                >
                  <Icon className="w-3.5 h-3.5" /> {d.label}
                </button>
              );
            })}
          </div>
          <div className="flex gap-1.5">
            {MODES.map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`chip ${mode === m ? "bg-cyan-400/15 text-cyan-300" : "bg-white/5 text-white/50"}`}
              >
                {m}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-[12px] text-white/50">
            depth
            <input
              type="range"
              min={1}
              max={6}
              value={depth}
              onChange={(e) => setDepth(Number(e.target.value))}
              className="accent-accent"
            />
            <span className="text-white/80 w-4">{depth}</span>
          </label>
          <button
            onClick={() => setRisk((r) => !r)}
            className={`chip ${risk ? "bg-rose-400/15 text-rose-300" : "bg-white/5 text-white/50"}`}
          >
            <ShieldAlert className="w-3.5 h-3.5" /> risk labels
          </button>
        </div>
      </div>

      {err && <div className="text-rose-300 text-sm">{err}</div>}

      {data && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatMini label="Callers" value={callers.length || 0} />
          <StatMini label="Callees" value={callees.length || 0} />
          <StatMini label="Max hop" value={hasStructured ? maxHop : undefined} />
          <StatMini label="Depth" value={depth} />
        </div>
      )}

      {hasStructured ? (
        <div className="grid lg:grid-cols-2 gap-5">
          <Card
            title={
              <span className="flex items-center gap-2">
                <ArrowLeft className="w-4 h-4 text-cyan-300" /> Callers · who reaches this
              </span>
            }
          >
            <HopList items={callers} maxHop={maxHop} empty="Nothing calls this symbol." />
          </Card>
          <Card
            title={
              <span className="flex items-center gap-2">
                <ArrowRight className="w-4 h-4 text-accent" /> Callees · what this reaches
              </span>
            }
          >
            <HopList items={callees} maxHop={maxHop} empty="This symbol calls nothing." />
          </Card>
        </div>
      ) : flow.length > 0 ? (
        <Card title="Data flow" icon={<GitFork className="w-4 h-4 text-accent" />}>
          <div className="space-y-1.5 max-h-[460px] overflow-auto">
            {flow.map((e: any, i: number) => (
              <NodeRow key={i} n={e} />
            ))}
          </div>
        </Card>
      ) : data ? (
        <Card title="Trace result">
          <JsonView data={data} />
        </Card>
      ) : (
        <Card>
          <Empty>Enter a function to trace its callers, callees, or data flow.</Empty>
        </Card>
      )}

      {data && (
        <button className="text-[12px] text-white/40 hover:text-white/70" onClick={() => setRawOpen((o) => !o)}>
          {rawOpen ? "Hide" : "Show"} raw response
        </button>
      )}
      {rawOpen && data && (
        <Card title="Raw response">
          <JsonView data={data} />
        </Card>
      )}
    </div>
  );
}

function StatMini({ label, value }: { label: string; value: any }) {
  return (
    <div className="glass rounded-xl p-3">
      <div className="text-[11px] uppercase text-white/40">{label}</div>
      <div className="text-xl font-bold text-white tabular-nums">{value ?? "—"}</div>
    </div>
  );
}

function HopList({ items, maxHop, empty }: { items: any[]; maxHop: number; empty: string }) {
  if (!items.length) return <Empty>{empty}</Empty>;
  const hops = Array.from({ length: maxHop }, (_, i) => i + 1);
  return (
    <div className="space-y-3 max-h-[460px] overflow-auto">
      {hops.map((h) => {
        const group = items.filter((n) => (n.hop || 1) === h);
        if (!group.length) return null;
        return (
          <div key={h}>
            <div className="text-[10.5px] uppercase tracking-wider text-white/35 mb-1.5">hop {h}</div>
            <div className="space-y-1.5">
              {group.map((n, i) => (
                <NodeRow key={i} n={n} />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function NodeRow({ n }: { n: any }) {
  const name = nodeName(n);
  const label = pick(n, ["label", "type", "kind"]);
  const file = pick(n, ["file_path", "file"]);
  const riskv = pick(n, ["risk", "risk_label"]);
  return (
    <div className="glass rounded-lg px-3 py-2 flex items-center gap-2">
      <span className="w-2 h-2 rounded-full shrink-0" style={{ background: labelColor(label) }} />
      <div className="min-w-0 flex-1">
        <div className="font-mono text-[12.5px] text-white truncate">{name}</div>
        {file && <div className="text-[10.5px] text-white/35 font-mono truncate">{String(file)}</div>}
      </div>
      {riskv && <Badge color={riskColor[String(riskv).toUpperCase()] || "slate"}>{String(riskv)}</Badge>}
    </div>
  );
}

function nodeName(n: any): string {
  if (n == null) return "?";
  if (typeof n === "string") return n;
  return pick(n, ["name", "qualified_name", "qn", "id"], JSON.stringify(n));
}
