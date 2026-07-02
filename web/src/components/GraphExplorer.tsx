import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ForceGraph2D from "react-force-graph-2d";
import { Share2, Play, RotateCcw, Info } from "lucide-react";
import { callTool } from "../api";
import { toRows, labelColor, edgeColor, cleanLabel } from "../lib/data";
import { Spinner, Badge } from "./ui";

const PRESETS: { label: string; q: string }[] = [
  {
    label: "Call graph",
    q: "MATCH (a)-[r:CALLS]->(b) RETURN a.name AS source, labels(a) AS source_label, b.name AS target, labels(b) AS target_label, type(r) AS type LIMIT 300",
  },
  {
    label: "Imports",
    q: "MATCH (a)-[r:IMPORTS]->(b) RETURN a.name AS source, labels(a) AS source_label, b.name AS target, labels(b) AS target_label, type(r) AS type LIMIT 300",
  },
  {
    label: "HTTP calls",
    q: "MATCH (a)-[r:HTTP_CALLS]->(b) RETURN a.name AS source, b.name AS target, type(r) AS type LIMIT 200",
  },
  {
    label: "Method → Class",
    q: "MATCH (a)-[r:DEFINES_METHOD]->(b) RETURN a.name AS source, labels(a) AS source_label, b.name AS target, labels(b) AS target_label, type(r) AS type LIMIT 250",
  },
];

function pickField(row: any, names: string[]) {
  for (const n of names) if (row[n] != null) return row[n];
  return undefined;
}

function buildGraph(rows: any[]) {
  const nodes = new Map<string, any>();
  const links: any[] = [];
  const addNode = (id: string, label?: string) => {
    if (!id) return;
    const existing = nodes.get(id);
    if (existing) {
      if (label && !existing.label) existing.label = label;
      existing.deg = (existing.deg || 0) + 1;
    } else {
      nodes.set(id, { id, label, deg: 1 });
    }
  };

  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    let source = pickField(row, ["source", "src", "a", "from", "caller"]);
    let target = pickField(row, ["target", "dst", "b", "to", "callee"]);
    // Fallback: first two string values.
    if (source == null || target == null) {
      const strings = Object.values(row).filter((v) => typeof v === "string") as string[];
      source = source ?? strings[0];
      target = target ?? strings[1];
    }
    const sLabel = cleanLabel(pickField(row, ["source_label", "slabel", "a_label"]));
    const tLabel = cleanLabel(pickField(row, ["target_label", "tlabel", "b_label"]));
    const type = pickField(row, ["type", "etype", "rel", "relationship"]);
    if (source == null || target == null) continue;
    addNode(String(source), sLabel);
    addNode(String(target), tLabel);
    links.push({ source: String(source), target: String(target), type: type ? String(type) : undefined });
  }
  return { nodes: [...nodes.values()], links };
}

export default function GraphExplorer({ project }: { project: string }) {
  const [query, setQuery] = useState(PRESETS[0].q);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<{ nodes: any[]; links: any[] }>({ nodes: [], links: [] });
  const [err, setErr] = useState("");
  const [selected, setSelected] = useState<any>(null);
  const [size, setSize] = useState({ w: 800, h: 560 });
  const wrapRef = useRef<HTMLDivElement>(null);
  const fgRef = useRef<any>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setSize({ w: el.clientWidth, h: Math.max(420, el.clientHeight) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const run = useCallback(async () => {
    setLoading(true);
    setErr("");
    setSelected(null);
    const res = await callTool("query_graph", { project, query });
    if (!res.ok) {
      setErr(res.error || "Query failed");
      setData({ nodes: [], links: [] });
    } else {
      const rows = toRows(res.data);
      const g = buildGraph(rows);
      if (g.nodes.length === 0) setErr("No relationships returned. Try another preset or adjust the query.");
      setData(g);
    }
    setLoading(false);
  }, [project, query]);

  useEffect(() => {
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project]);

  const maxDeg = useMemo(() => Math.max(1, ...data.nodes.map((n) => n.deg || 1)), [data]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Share2 className="w-5 h-5 text-accent" /> Graph Explorer
        </h2>
        <div className="flex items-center gap-3 text-[11px] text-white/40">
          <span>{data.nodes.length} nodes</span>
          <span>{data.links.length} edges</span>
        </div>
      </div>

      <div className="card p-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              onClick={() => setQuery(p.q)}
              className={`chip ${query === p.q ? "bg-accent/20 text-accent" : "bg-white/5 text-white/50 hover:text-white"}`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <textarea
          className="input font-mono !h-24 resize-none text-[12px]"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="flex items-center justify-between">
          <div className="text-[11px] text-white/30 flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5" /> Cypher must return <code className="text-accent-cyan">source</code> &{" "}
            <code className="text-accent-cyan">target</code> aliases.
          </div>
          <div className="flex gap-2">
            <button className="btn-ghost" onClick={() => fgRef.current?.zoomToFit(400, 60)}>
              <RotateCcw className="w-4 h-4" /> Fit
            </button>
            <button className="btn-primary" onClick={run} disabled={loading}>
              {loading ? <Spinner className="w-4 h-4" /> : <Play className="w-4 h-4" />} Run
            </button>
          </div>
        </div>
      </div>

      {err && <div className="text-amber-300 text-sm">{err}</div>}

      <div className="grid lg:grid-cols-[1fr_300px] gap-4">
        <div ref={wrapRef} className="card overflow-hidden h-[560px] relative">
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center bg-ink-950/40 z-10">
              <Spinner className="w-6 h-6 text-accent" />
            </div>
          )}
          <ForceGraph2D
            ref={fgRef}
            width={size.w}
            height={size.h}
            graphData={data}
            backgroundColor="rgba(0,0,0,0)"
            nodeRelSize={4}
            nodeVal={(n: any) => 1 + (n.deg || 1) * 1.5}
            linkColor={(l: any) => edgeColor(l.type)}
            linkDirectionalArrowLength={3}
            linkDirectionalArrowRelPos={1}
            linkWidth={0.6}
            cooldownTicks={120}
            onNodeClick={(n: any) => setSelected(n)}
            onEngineStop={() => fgRef.current?.zoomToFit(400, 60)}
            nodeCanvasObject={(node: any, ctx, scale) => {
              const r = 2 + (node.deg / maxDeg) * 6;
              ctx.beginPath();
              ctx.arc(node.x, node.y, r, 0, 2 * Math.PI);
              ctx.fillStyle = labelColor(node.label);
              ctx.fill();
              if (selected?.id === node.id) {
                ctx.strokeStyle = "#fff";
                ctx.lineWidth = 1.5 / scale;
                ctx.stroke();
              }
              if (scale > 1.4 || node.deg > maxDeg * 0.4) {
                ctx.font = `${10 / scale}px JetBrains Mono, monospace`;
                ctx.fillStyle = "rgba(255,255,255,0.75)";
                ctx.fillText(String(node.id).slice(0, 28), node.x + r + 2, node.y + 3 / scale);
              }
            }}
          />
        </div>

        <div className="space-y-3">
          <div className="card p-4">
            <div className="text-[11px] uppercase text-white/40 mb-2">Legend</div>
            <div className="flex flex-wrap gap-2">
              {["Function", "Method", "Class", "Route", "Module", "File"].map((l) => (
                <span key={l} className="flex items-center gap-1.5 text-[11px] text-white/60">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ background: labelColor(l) }} />
                  {l}
                </span>
              ))}
            </div>
          </div>
          <div className="card p-4 min-h-[180px]">
            <div className="text-[11px] uppercase text-white/40 mb-2">Selected node</div>
            {selected ? (
              <div>
                <div className="font-mono text-sm text-white break-words">{selected.id}</div>
                <div className="mt-2 flex gap-2">
                  {selected.label && <Badge color="violet">{selected.label}</Badge>}
                  <Badge color="cyan">degree {selected.deg}</Badge>
                </div>
              </div>
            ) : (
              <div className="text-white/30 text-sm">Click a node to inspect it.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
