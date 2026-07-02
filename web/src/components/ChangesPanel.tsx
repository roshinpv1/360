import React, { useState } from "react";
import { GitCompareArrows, Play } from "lucide-react";
import { callTool } from "../api";
import { firstArray, pick, labelColor } from "../lib/data";
import { Card, Spinner, JsonView, Empty, Badge } from "./ui";

export default function ChangesPanel({ project }: { project: string }) {
  const [base, setBase] = useState("main");
  const [since, setSince] = useState("");
  const [depth, setDepth] = useState(2);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState("");
  const [showRaw, setShowRaw] = useState(false);

  const run = async () => {
    setLoading(true);
    setErr("");
    const args: any = { project, base_branch: base, depth };
    if (since.trim()) args.since = since.trim();
    const res = await callTool("detect_changes", args);
    if (!res.ok) setErr(res.error || "Failed");
    setData(res.data);
    setLoading(false);
  };

  const changed = firstArray(pick(data, ["changed_files", "files", "changes"], []));
  const impacted = firstArray(pick(data, ["impacted_symbols", "impacted", "affected_symbols", "affected", "impact"], []));

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-semibold flex items-center gap-2">
        <GitCompareArrows className="w-5 h-5 text-accent" /> Change Impact
      </h2>

      <div className="card p-4 grid md:grid-cols-[1fr_1fr_auto_auto] gap-3 items-end">
        <div>
          <label className="text-[11px] text-white/40 mb-1 block">Base branch</label>
          <input className="input font-mono" value={base} onChange={(e) => setBase(e.target.value)} />
        </div>
        <div>
          <label className="text-[11px] text-white/40 mb-1 block">Since (ref / date, optional)</label>
          <input className="input font-mono" placeholder="HEAD~5 · v1.0 · 2026-01-01" value={since} onChange={(e) => setSince(e.target.value)} />
        </div>
        <div>
          <label className="text-[11px] text-white/40 mb-1 block">Depth</label>
          <input
            type="number"
            min={1}
            max={6}
            className="input w-20"
            value={depth}
            onChange={(e) => setDepth(Number(e.target.value))}
          />
        </div>
        <button className="btn-primary" onClick={run} disabled={loading}>
          {loading ? <Spinner className="w-4 h-4" /> : <Play className="w-4 h-4" />} Analyze
        </button>
      </div>

      {err && <div className="text-rose-300 text-sm">{err}</div>}

      {data && (
        <div className="grid grid-cols-3 gap-3 text-center mb-1">
          {[
            { label: "Changed files", value: data?.changed_count ?? changed.length, color: "text-accent-cyan" },
            { label: "Impacted symbols", value: impacted.length, color: "text-accent-amber" },
            { label: "Graph depth", value: data?.depth ?? depth, color: "text-accent" },
          ].map((s) => (
            <div key={s.label} className="glass rounded-xl p-3">
              <div className="text-[11px] uppercase text-white/40">{s.label}</div>
              <div className={`text-2xl font-bold tabular-nums mt-1 ${s.color}`}>{s.value}</div>
            </div>
          ))}
        </div>
      )}

      {data && (
        <div className="grid lg:grid-cols-2 gap-5">
          <Card title={`Changed files (${data?.changed_count ?? changed.length})`} icon={<GitCompareArrows className="w-4 h-4 text-accent-cyan" />}>
            {changed.length ? (
              <div className="space-y-1 max-h-[420px] overflow-auto font-mono text-[12px]">
                {changed.map((f: any, i: number) => (
                  <div key={i} className="text-white/70 truncate border-b border-white/5 py-1">
                    {typeof f === "string" ? f : pick(f, ["file", "path", "file_path", "name"], JSON.stringify(f))}
                  </div>
                ))}
              </div>
            ) : (
              <Empty>No file changes detected.</Empty>
            )}
          </Card>

          <Card title={`Impacted symbols (${impacted.length})`} icon={<GitCompareArrows className="w-4 h-4 text-accent-amber" />}>
            {impacted.length ? (
              <div className="space-y-1.5 max-h-[420px] overflow-auto">
                {impacted.map((s: any, i: number) => {
                  const label = pick(s, ["label", "type"]);
                  return (
                    <div key={i} className="glass rounded-lg px-3 py-2 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ background: labelColor(label) }} />
                      <span className="font-mono text-[12px] text-white/80 truncate flex-1">
                        {typeof s === "string" ? s : pick(s, ["name", "qualified_name", "symbol", "file"], JSON.stringify(s))}
                      </span>
                      {label && <Badge color="slate">{String(label)}</Badge>}
                    </div>
                  );
                })}
              </div>
            ) : (
              <Empty>No downstream impact found.</Empty>
            )}
          </Card>
        </div>
      )}

      {data && (
        <Card
          title="Raw response"
          action={<button className="btn-ghost" onClick={() => setShowRaw((s) => !s)}>{showRaw ? "Hide" : "Show"}</button>}
        >
          {showRaw ? <JsonView data={data} /> : <p className="text-white/30 text-sm">Toggle to inspect the full detect_changes payload.</p>}
        </Card>
      )}

      {!data && !loading && (
        <Card>
          <Empty>Compare the working tree against a base branch to see what breaks.</Empty>
        </Card>
      )}
    </div>
  );
}
