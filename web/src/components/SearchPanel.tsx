import React, { useState } from "react";
import { Search, Code2, Sparkles, Regex, FileCode, GitFork, MessageSquare, X } from "lucide-react";
import { callTool } from "../api";
import { firstArray, pick, labelColor, shortName } from "../lib/data";
import { Card, Badge, Spinner, JsonView, Empty } from "./ui";

type Mode = "smart" | "pattern" | "semantic" | "code";

const MODES: { id: Mode; label: string; icon: any; hint: string }[] = [
  { id: "smart", label: "Smart", icon: Sparkles, hint: "Natural language BM25 search" },
  { id: "semantic", label: "Semantic", icon: Search, hint: "Vector search — comma separated keywords" },
  { id: "pattern", label: "Pattern", icon: Regex, hint: "Regex on symbol names, e.g. .*Handler.*" },
  { id: "code", label: "Code", icon: Code2, hint: "Graph-augmented text search" },
];

export default function SearchPanel({
  project,
  onTrace,
  onAsk,
}: {
  project: string;
  onTrace: (name: string) => void;
  onAsk: (q: string) => void;
}) {
  const [mode, setMode] = useState<Mode>("smart");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<any[]>([]);
  const [semantic, setSemantic] = useState<any[]>([]);
  const [meta, setMeta] = useState<string>("");
  const [raw, setRaw] = useState<any>(null);
  const [snippet, setSnippet] = useState<{ qn: string; data: any } | null>(null);
  const [err, setErr] = useState("");

  const run = async () => {
    if (!q.trim() || loading) return;
    setLoading(true);
    setErr("");
    setSemantic([]);
    let res;
    if (mode === "code") {
      res = await callTool("search_code", { project, pattern: q.trim(), mode: "compact", limit: 25 });
    } else if (mode === "semantic") {
      const kws = q.split(",").map((s) => s.trim()).filter(Boolean);
      res = await callTool("search_graph", { project, semantic_query: kws, limit: 40 });
    } else if (mode === "pattern") {
      res = await callTool("search_graph", { project, name_pattern: q.trim(), limit: 60 });
    } else {
      res = await callTool("search_graph", { project, query: q.trim(), limit: 60 });
    }
    if (!res.ok) setErr(res.error || "Search failed");
    setRaw(res.data);
    setResults(firstArray(res.data));
    if (res.data?.semantic_results) setSemantic(firstArray({ results: res.data.semantic_results }));
    const total = pick(res.data, ["total", "total_results", "total_grep_matches"]);
    const hasMore = pick(res.data, ["has_more"]);
    setMeta(total != null ? `${total} match${total === 1 ? "" : "es"}${hasMore ? " · truncated" : ""}` : "");
    setLoading(false);
  };

  const openSnippet = async (r: any) => {
    const qn = pick(r, ["qualified_name", "qn", "name"]);
    if (!qn) return;
    setSnippet({ qn, data: null });
    const res = await callTool("get_code_snippet", { project, qualified_name: qn });
    setSnippet({ qn, data: res.ok ? res.data ?? res.text : { error: res.error } });
  };

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-semibold flex items-center gap-2">
        <Search className="w-5 h-5 text-accent" /> Code Search
      </h2>

      <div className="card p-4">
        <div className="flex flex-wrap gap-2 mb-3">
          {MODES.map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                onClick={() => setMode(m.id)}
                className={`chip ${mode === m.id ? "bg-accent/20 text-accent" : "bg-white/5 text-white/50 hover:text-white"}`}
              >
                <Icon className="w-3.5 h-3.5" /> {m.label}
              </button>
            );
          })}
        </div>
        <div className="flex gap-2">
          <input
            className="input"
            placeholder={MODES.find((m) => m.id === mode)!.hint}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && run()}
          />
          <button className="btn-primary" onClick={run} disabled={loading}>
            {loading ? <Spinner className="w-4 h-4" /> : <Search className="w-4 h-4" />}
            Search
          </button>
        </div>
        {meta && <div className="text-[11px] text-white/40 mt-2">{meta}</div>}
      </div>

      {err && <div className="text-rose-300 text-sm">{err}</div>}

      <div className="grid lg:grid-cols-[1fr_minmax(0,520px)] gap-5 items-start">
        <div className="space-y-2">
          {results.length === 0 && semantic.length === 0 && !loading && (
            <Card>
              <Empty>Search the knowledge graph to see symbols, definitions and matches.</Empty>
            </Card>
          )}
          {results.map((r, i) => (
            <ResultRow key={i} r={r} onOpen={() => openSnippet(r)} onTrace={onTrace} onAsk={onAsk} />
          ))}
          {semantic.length > 0 && (
            <>
              <div className="text-[11px] uppercase tracking-wider text-white/40 pt-3 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-accent-cyan" /> Semantic matches
              </div>
              {semantic.map((r, i) => (
                <ResultRow key={`s${i}`} r={r} onOpen={() => openSnippet(r)} onTrace={onTrace} onAsk={onAsk} />
              ))}
            </>
          )}
        </div>

        <div className="lg:sticky lg:top-4">
          {snippet ? (
            <Card
              title={<span className="font-mono text-xs truncate">{shortName(snippet.qn)}</span>}
              icon={<FileCode className="w-4 h-4 text-accent-cyan" />}
              action={
                <button className="btn-ghost !px-2 !py-1" onClick={() => setSnippet(null)}>
                  <X className="w-4 h-4" />
                </button>
              }
            >
              {snippet.data == null ? (
                <div className="flex items-center gap-2 text-white/40 text-sm py-6">
                  <Spinner className="w-4 h-4" /> Loading source…
                </div>
              ) : (
                <SnippetView data={snippet.data} />
              )}
            </Card>
          ) : raw ? (
            <Card title="Raw response" action={<button className="btn-ghost !px-2 !py-1" onClick={() => setRaw(null)}><X className="w-4 h-4" /></button>}>
              <JsonView data={raw} />
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function ResultRow({
  r,
  onOpen,
  onTrace,
  onAsk,
}: {
  r: any;
  onOpen: () => void;
  onTrace: (n: string) => void;
  onAsk: (q: string) => void;
}) {
  const label = pick(r, ["label", "type", "kind"], "");
  const name = shortName(pick(r, ["qualified_name"]), pick(r, ["name"]));
  const qn = pick(r, ["qualified_name", "qn"]);
  const file = pick(r, ["file_path", "file", "path"]);
  const degree = pick(r, ["degree", "score", "rank"]);
  const sig = pick(r, ["signature", "snippet", "preview"]);
  return (
    <div className="card p-3.5 hover:border-white/20 transition group">
      <div className="flex items-start gap-3">
        <span
          className="mt-1.5 w-2.5 h-2.5 rounded-full shrink-0"
          style={{ background: labelColor(label) }}
          title={label}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <button onClick={onOpen} className="font-mono text-sm text-white hover:text-accent-cyan truncate">
              {name}
            </button>
            {label && <Badge color="slate">{String(label)}</Badge>}
            {degree != null && <span className="text-[10.5px] text-white/30">deg {String(degree)}</span>}
          </div>
          {file && <div className="text-[11px] text-white/35 font-mono truncate">{String(file)}</div>}
          {sig && <div className="text-[11.5px] text-white/50 font-mono truncate mt-0.5">{String(sig)}</div>}
        </div>
        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition">
          <button className="btn-ghost !px-2 !py-1" title="Trace" onClick={() => onTrace(pick(r, ["name"], name))}>
            <GitFork className="w-3.5 h-3.5" />
          </button>
          <button
            className="btn-ghost !px-2 !py-1"
            title="Ask copilot"
            onClick={() => onAsk(`Explain ${qn || name} and how it fits into the codebase.`)}
          >
            <MessageSquare className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

function SnippetView({ data }: { data: any }) {
  const code =
    typeof data === "string"
      ? data
      : pick(data, ["code", "source", "snippet", "content"], "");
  const file = pick(data, ["file_path", "file", "path"]);
  if (!code) return <JsonView data={data} />;
  return (
    <div>
      {file && <div className="text-[11px] text-white/40 font-mono mb-2 truncate">{String(file)}</div>}
      <pre className="text-[12px] font-mono leading-relaxed text-white/85 bg-black/50 rounded-xl p-3 overflow-auto max-h-[520px] border border-white/10">
        {String(code)}
      </pre>
    </div>
  );
}
