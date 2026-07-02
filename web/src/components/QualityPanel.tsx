import React, { useEffect, useState } from "react";
import { ShieldCheck, Skull, Flame, GitFork, Repeat, Gauge, Play } from "lucide-react";
import { callTool } from "../api";
import { toRows } from "../lib/data";
import { Card, Spinner, JsonView, Empty, Badge } from "./ui";

type Check = {
  id: string;
  label: string;
  icon: any;
  color: string;
  desc: string;
  run: (project: string) => Promise<any>;
};

const CHECKS: Check[] = [
  {
    id: "dead",
    label: "Dead code",
    icon: Skull,
    color: "text-rose-300",
    desc: "Functions with no inbound/outbound edges, excluding entry points.",
    run: (project) => callTool("search_graph", { project, max_degree: 0, exclude_entry_points: true, limit: 100 }),
  },
  {
    id: "fanout",
    label: "High fan-out",
    icon: GitFork,
    color: "text-amber-300",
    desc: "Functions that call many others (≥10) — orchestration hotspots.",
    run: (project) => callTool("search_graph", { project, min_degree: 10, relationship: "CALLS", limit: 60 }),
  },
  {
    id: "complexity",
    label: "Complexity",
    icon: Gauge,
    color: "text-cyan-300",
    desc: "Cyclomatic & cognitive complexity leaders.",
    run: (project) =>
      callTool("query_graph", {
        project,
        query:
          "MATCH (f:Function) WHERE f.complexity >= 8 RETURN f.qualified_name AS symbol, f.complexity AS cyclomatic, f.cognitive AS cognitive, f.file_path AS file ORDER BY f.complexity DESC LIMIT 60",
      }),
  },
  {
    id: "hotpath",
    label: "Hot paths",
    icon: Flame,
    color: "text-orange-300",
    desc: "Nested-loop degree & hidden O(n²) linear scans in loops.",
    run: (project) =>
      callTool("query_graph", {
        project,
        query:
          "MATCH (f:Function) WHERE f.transitive_loop_depth >= 2 OR f.linear_scan_in_loop >= 1 RETURN f.qualified_name AS symbol, f.transitive_loop_depth AS loop_depth, f.linear_scan_in_loop AS scans_in_loop, f.alloc_in_loop AS allocs ORDER BY f.transitive_loop_depth DESC LIMIT 60",
      }),
  },
  {
    id: "recursion",
    label: "Recursion",
    icon: Repeat,
    color: "text-violet-300",
    desc: "Recursive functions, flagging unguarded recursion.",
    run: (project) =>
      callTool("query_graph", {
        project,
        query:
          "MATCH (f:Function) WHERE f.recursive = true RETURN f.qualified_name AS symbol, f.unguarded_recursion AS unguarded, f.recursion_in_loop AS in_loop, f.file_path AS file LIMIT 60",
      }),
  },
];

export default function QualityPanel({ project }: { project: string }) {
  const [active, setActive] = useState("dead");
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<any[]>([]);
  const [raw, setRaw] = useState<any>(null);
  const [err, setErr] = useState("");
  const [showRaw, setShowRaw] = useState(false);

  const check = CHECKS.find((c) => c.id === active)!;

  const run = async () => {
    setLoading(true);
    setErr("");
    const res = await check.run(project);
    if (!res.ok) setErr(res.error || "Query failed");
    setRaw(res.data);
    setRows(toRows(res.data));
    setLoading(false);
  };

  useEffect(() => {
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, project]);

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-semibold flex items-center gap-2">
        <ShieldCheck className="w-5 h-5 text-accent" /> Quality Lab
      </h2>

      <div className="flex flex-wrap gap-2">
        {CHECKS.map((c) => {
          const Icon = c.icon;
          return (
            <button
              key={c.id}
              onClick={() => setActive(c.id)}
              className={`glass rounded-xl px-3.5 py-2.5 flex items-center gap-2 text-sm transition ${
                active === c.id ? "border-accent/60 bg-accent/10 text-white" : "text-white/50 hover:text-white"
              }`}
            >
              <Icon className={`w-4 h-4 ${c.color}`} /> {c.label}
            </button>
          );
        })}
      </div>

      <Card
        title={
          <span className="flex items-center gap-2">
            <check.icon className={`w-4 h-4 ${check.color}`} /> {check.label}
            <span className="text-white/40 font-normal">· {rows.length} results</span>
          </span>
        }
        action={
          <div className="flex gap-2">
            <button className="btn-ghost" onClick={() => setShowRaw((s) => !s)}>
              {showRaw ? "Table" : "Raw"}
            </button>
            <button className="btn-ghost" onClick={run}>
              <Play className="w-4 h-4" /> Rerun
            </button>
          </div>
        }
      >
        <p className="text-[12px] text-white/40 mb-3">{check.desc}</p>
        {loading ? (
          <div className="flex items-center gap-2 text-white/40 py-8 justify-center">
            <Spinner className="w-5 h-5" /> Running analysis…
          </div>
        ) : err ? (
          <div className="text-rose-300 text-sm">{err}</div>
        ) : showRaw ? (
          <JsonView data={raw} />
        ) : rows.length === 0 ? (
          <Empty>No results — clean on this check. ✨</Empty>
        ) : (
          <DataTable rows={rows} />
        )}
      </Card>
    </div>
  );
}

function DataTable({ rows }: { rows: any[] }) {
  const objects = rows.map((r) => (typeof r === "string" ? { value: r } : r));
  const cols = Array.from(
    objects.reduce((set: Set<string>, r) => {
      Object.keys(r || {}).forEach((k) => set.add(k));
      return set;
    }, new Set<string>())
  ).slice(0, 8);

  return (
    <div className="overflow-auto max-h-[520px] rounded-xl border border-white/10">
      <table className="w-full text-[12px]">
        <thead className="sticky top-0 bg-ink-800/90 backdrop-blur">
          <tr>
            {cols.map((c) => (
              <th key={c} className="text-left font-medium text-white/50 px-3 py-2 whitespace-nowrap">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {objects.map((r, i) => (
            <tr key={i} className="border-t border-white/5 hover:bg-white/5">
              {cols.map((c) => (
                <td key={c} className="px-3 py-2 font-mono text-white/75 whitespace-nowrap max-w-[340px] truncate">
                  {renderCell(r[c])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function renderCell(v: any) {
  if (v == null) return <span className="text-white/20">—</span>;
  if (typeof v === "boolean")
    return <Badge color={v ? "rose" : "emerald"}>{String(v)}</Badge>;
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}
