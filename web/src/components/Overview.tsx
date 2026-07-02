import React, { useEffect, useState } from "react";
import {
  Boxes,
  Network,
  Component,
  Blocks,
  RefreshCw,
  Server,
  Share2,
} from "lucide-react";
import { callTool } from "../api";
import { firstArray, pick } from "../lib/data";
import { Card, Stat, Badge, Spinner, JsonView, Empty } from "./ui";

export default function Overview({ project }: { project: string }) {
  const [arch, setArch] = useState<any>(null);
  const [schema, setSchema] = useState<any>(null);
  const [status, setStatus] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [raw, setRaw] = useState(false);
  const [err, setErr] = useState("");

  const load = async () => {
    setLoading(true);
    setErr("");
    const [a, s, st] = await Promise.all([
      callTool("get_architecture", { project }),
      callTool("get_graph_schema", { project }),
      callTool("index_status", { project }),
    ]);
    if (!a.ok && !s.ok) setErr(a.error || s.error || "Failed to load architecture");
    setArch(a.data);
    setSchema(s.data);
    setStatus(st.data);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, [project]);

  if (loading)
    return (
      <div className="flex items-center justify-center py-24 text-white/40 gap-2">
        <Spinner className="w-5 h-5" /> Building overview…
      </div>
    );

  const clusters = firstArray(pick(arch, ["clusters"], []));
  const packages = firstArray(pick(arch, ["packages"], []));
  const services = firstArray(pick(arch, ["services"], []));
  const nodeLabels = firstArray(pick(schema, ["node_labels", "labels", "nodes"], []));
  const edgeTypes = firstArray(pick(schema, ["edge_types", "relationships", "edges"], []));

  const totalNodes =
    pick(arch, ["total_nodes", "node_count", "nodes"]) ??
    pick(status, ["node_count", "nodes", "total_nodes"]) ??
    pick(schema, ["node_count", "total_nodes"]);
  const totalEdges =
    pick(arch, ["total_edges", "edge_count", "edges"]) ??
    pick(status, ["edge_count", "edges", "total_edges"]) ??
    pick(schema, ["edge_count", "total_edges"]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Boxes className="w-5 h-5 text-accent" /> Architecture Overview
        </h2>
        <div className="flex gap-2">
          <button className="btn-ghost" onClick={() => setRaw((r) => !r)}>
            {raw ? "Structured" : "Raw JSON"}
          </button>
          <button className="btn-ghost" onClick={load}>
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
        </div>
      </div>

      {err && <div className="text-rose-300 text-sm">{err}</div>}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Graph nodes" value={fmt(totalNodes)} accent="text-accent" />
        <Stat label="Graph edges" value={fmt(totalEdges)} accent="text-accent-cyan" />
        <Stat label="Modules / clusters" value={fmt(clusters.length || packages.length)} accent="text-accent-emerald" />
        <Stat label="Node labels" value={fmt(nodeLabels.length)} accent="text-accent-amber" />
      </div>

      {raw ? (
        <div className="grid lg:grid-cols-2 gap-6">
          <Card title="get_architecture" icon={<Network className="w-4 h-4 text-accent" />}>
            <JsonView data={arch} />
          </Card>
          <Card title="get_graph_schema" icon={<Blocks className="w-4 h-4 text-accent-cyan" />}>
            <JsonView data={schema} />
          </Card>
        </div>
      ) : (
        <>
          {clusters.length > 0 && (
            <Card title="Detected modules (Leiden communities)" icon={<Share2 className="w-4 h-4 text-accent-emerald" />}>
              <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
                {clusters.slice(0, 12).map((c: any, i: number) => (
                  <ClusterCard key={i} cluster={c} />
                ))}
              </div>
            </Card>
          )}

          <div className="grid lg:grid-cols-2 gap-6">
            {(packages.length > 0 || services.length > 0) && (
              <Card title="Packages & Services" icon={<Server className="w-4 h-4 text-accent" />}>
                {services.length > 0 && (
                  <div className="mb-3">
                    <div className="text-[11px] uppercase text-white/40 mb-2">Services</div>
                    <div className="flex flex-wrap gap-2">
                      {services.slice(0, 30).map((s: any, i: number) => (
                        <Badge key={i} color="amber">
                          {typeof s === "string" ? s : pick(s, ["name", "service", "id"], "?")}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
                <div className="text-[11px] uppercase text-white/40 mb-2">Packages</div>
                {packages.length ? (
                  <div className="flex flex-wrap gap-2 max-h-56 overflow-auto">
                    {packages.slice(0, 60).map((p: any, i: number) => (
                      <Badge key={i} color="violet">
                        {typeof p === "string" ? p : pick(p, ["name", "package", "path"], "?")}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <Empty>No package data</Empty>
                )}
              </Card>
            )}

            <Card title="Graph schema" icon={<Component className="w-4 h-4 text-accent-cyan" />}>
              <div className="text-[11px] uppercase text-white/40 mb-2">Node labels</div>
              <div className="flex flex-wrap gap-2 mb-4">
                {nodeLabels.length ? (
                  nodeLabels.map((n: any, i: number) => (
                    <Badge key={i} color="cyan">
                      {typeof n === "string" ? n : pick(n, ["label", "name"], "?")}
                      {typeof n === "object" && n.count != null && (
                        <span className="opacity-60"> · {n.count}</span>
                      )}
                    </Badge>
                  ))
                ) : (
                  <span className="text-white/30 text-sm">—</span>
                )}
              </div>
              <div className="text-[11px] uppercase text-white/40 mb-2">Edge types</div>
              <div className="flex flex-wrap gap-2">
                {edgeTypes.length ? (
                  edgeTypes.map((e: any, i: number) => (
                    <Badge key={i} color="emerald">
                      {typeof e === "string" ? e : pick(e, ["type", "name"], "?")}
                      {typeof e === "object" && e.count != null && (
                        <span className="opacity-60"> · {e.count}</span>
                      )}
                    </Badge>
                  ))
                ) : (
                  <span className="text-white/30 text-sm">—</span>
                )}
              </div>
            </Card>
          </div>

          {clusters.length === 0 && packages.length === 0 && (
            <Card title="Architecture data" icon={<Network className="w-4 h-4" />}>
              <JsonView data={arch} />
            </Card>
          )}
        </>
      )}
    </div>
  );
}

function ClusterCard({ cluster }: { cluster: any }) {
  const label = pick(cluster, ["label", "name", "id"], "cluster");
  const members = pick(cluster, ["member_count", "members", "size"], undefined);
  const cohesion = pick(cluster, ["cohesion", "cohesion_score", "score"], undefined);
  const top = firstArray(pick(cluster, ["top_nodes", "representatives", "nodes"], []));
  return (
    <div className="glass rounded-xl p-4">
      <div className="flex items-center justify-between">
        <div className="font-semibold text-sm text-white truncate">{String(label)}</div>
        {members != null && <Badge color="violet">{fmt(members)}</Badge>}
      </div>
      {cohesion != null && (
        <div className="mt-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-accent to-accent-cyan"
            style={{ width: `${Math.min(100, Number(cohesion) * (Number(cohesion) <= 1 ? 100 : 1))}%` }}
          />
        </div>
      )}
      {top.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {top.slice(0, 5).map((t: any, i: number) => (
            <span key={i} className="text-[10.5px] font-mono text-white/50 bg-white/5 rounded px-1.5 py-0.5">
              {typeof t === "string" ? t : pick(t, ["name", "qualified_name"], "?")}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function fmt(n: any) {
  if (n == null || Number.isNaN(Number(n))) return "—";
  return Number(n).toLocaleString();
}
