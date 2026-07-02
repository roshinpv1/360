import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  GitBranch,
  Github,
  Zap,
  Gauge,
  Layers,
  Save,
  Play,
  Terminal,
  CheckCircle2,
  XCircle,
  Loader2,
} from "lucide-react";
import { startIndex, streamIndex, IndexEvent } from "../api";

const MODES = [
  { id: "fast", label: "Fast", desc: "Filtered files · no similarity", icon: Zap, color: "text-amber-300" },
  { id: "moderate", label: "Moderate", desc: "Filtered + semantic edges", icon: Gauge, color: "text-cyan-300" },
  { id: "full", label: "Full", desc: "All files · similarity + semantic", icon: Layers, color: "text-accent" },
];

const levelColor: Record<string, string> = {
  git: "text-cyan-300",
  index: "text-accent",
  error: "text-rose-300",
  info: "text-white/60",
};

export default function Intake({ onIndexed }: { onIndexed: (project: string) => void }) {
  const [url, setUrl] = useState("");
  const [branch, setBranch] = useState("");
  const [mode, setMode] = useState("full");
  const [persistence, setPersistence] = useState(false);
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState<string>("");
  const [logs, setLogs] = useState<{ msg: string; level: string }[]>([]);
  const [error, setError] = useState("");
  const [doneProject, setDoneProject] = useState<string | null>(null);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [logs]);

  const submit = async () => {
    if (!url.trim() || running) return;
    setRunning(true);
    setError("");
    setLogs([]);
    setDoneProject(null);
    setStatus("cloning");
    try {
      const { jobId } = await startIndex({ url: url.trim(), branch: branch.trim(), mode, persistence });
      streamIndex(jobId, (e: IndexEvent) => {
        if (e.type === "log") setLogs((l) => [...l, { msg: e.message, level: e.level }]);
        if (e.type === "status") {
          setStatus(e.status);
          if (e.status === "done" && e.result?.project) {
            setDoneProject(e.result.project);
            setRunning(false);
          }
          if (e.status === "error") {
            setError(e.error || "Indexing failed");
            setRunning(false);
          }
        }
      });
    } catch (err: any) {
      setError(err.message || "Failed to start");
      setRunning(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-6 py-10">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center mb-10"
      >
        <div className="inline-flex items-center gap-2 text-xs font-medium text-white/50 mb-4 glass rounded-full px-3 py-1.5">
          <span className="w-2 h-2 rounded-full bg-accent-emerald animate-pulse" />
          Knowledge-graph code intelligence
        </div>
        <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight bg-gradient-to-r from-white via-white to-white/60 bg-clip-text text-transparent">
          Codebase 360
        </h1>
        <p className="mt-3 text-white/50 max-w-xl mx-auto">
          Point it at any Git repository. It checks out the branch, builds a structural knowledge graph,
          and lets you explore, trace, and chat with your code in real time.
        </p>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05 }}
        className="card p-6 md:p-8"
      >
        <div className="grid md:grid-cols-[1fr_200px] gap-4">
          <div>
            <label className="text-xs font-medium text-white/50 flex items-center gap-1.5 mb-1.5">
              <Github className="w-3.5 h-3.5" /> Repository URL
            </label>
            <input
              className="input font-mono"
              placeholder="https://github.com/org/repo.git"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submit()}
              disabled={running}
            />
          </div>
          <div>
            <label className="text-xs font-medium text-white/50 flex items-center gap-1.5 mb-1.5">
              <GitBranch className="w-3.5 h-3.5" /> Branch
            </label>
            <input
              className="input font-mono"
              placeholder="main"
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submit()}
              disabled={running}
            />
          </div>
        </div>

        <div className="mt-5">
          <label className="text-xs font-medium text-white/50 mb-2 block">Index depth</label>
          <div className="grid grid-cols-3 gap-3">
            {MODES.map((m) => {
              const Icon = m.icon;
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => !running && setMode(m.id)}
                  className={`text-left rounded-xl p-3.5 border transition-all ${
                    active
                      ? "border-accent/60 bg-accent/10 shadow-glow"
                      : "border-white/10 bg-black/20 hover:border-white/20"
                  }`}
                >
                  <Icon className={`w-4 h-4 mb-1.5 ${m.color}`} />
                  <div className="text-sm font-semibold text-white">{m.label}</div>
                  <div className="text-[11px] text-white/40">{m.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between">
          <button
            onClick={() => !running && setPersistence((p) => !p)}
            className={`chip ${persistence ? "bg-accent/20 text-accent" : "bg-white/10 text-white/50"}`}
          >
            <Save className="w-3.5 h-3.5" />
            Persist artifact {persistence ? "on" : "off"}
          </button>
          <button className="btn-primary" onClick={submit} disabled={running || !url.trim()}>
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {running ? "Working…" : "Checkout & Index"}
          </button>
        </div>
      </motion.div>

      {(running || logs.length > 0 || error) && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="card mt-6 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3 border-b border-white/10">
            <div className="flex items-center gap-2 text-sm font-medium text-white/80">
              <Terminal className="w-4 h-4 text-accent-cyan" />
              Pipeline
            </div>
            <StatusPill status={status} error={!!error} />
          </div>
          <div ref={logRef} className="max-h-72 overflow-auto px-5 py-3 font-mono text-[12px] leading-relaxed">
            {logs.map((l, i) => (
              <div key={i} className={levelColor[l.level] || "text-white/60"}>
                <span className="text-white/25 mr-2 select-none">›</span>
                {l.msg}
              </div>
            ))}
            {running && (
              <div className="text-accent flex items-center gap-2 mt-1">
                <Loader2 className="w-3 h-3 animate-spin" /> streaming…
              </div>
            )}
          </div>
          {error && (
            <div className="px-5 pb-4">
              <div className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">
                {error}
              </div>
            </div>
          )}
          {doneProject && (
            <div className="px-5 pb-5">
              <button className="btn-primary w-full" onClick={() => onIndexed(doneProject)}>
                <CheckCircle2 className="w-4 h-4" /> Open “{doneProject}” dashboard
              </button>
            </div>
          )}
        </motion.div>
      )}
    </div>
  );
}

function StatusPill({ status, error }: { status: string; error: boolean }) {
  if (error)
    return (
      <span className="chip bg-rose-400/15 text-rose-300">
        <XCircle className="w-3.5 h-3.5" /> error
      </span>
    );
  const map: Record<string, { c: string; label: string }> = {
    cloning: { c: "bg-cyan-400/15 text-cyan-300", label: "cloning" },
    indexing: { c: "bg-accent/20 text-accent", label: "indexing" },
    done: { c: "bg-emerald-400/15 text-emerald-300", label: "done" },
  };
  const s = map[status] || { c: "bg-white/10 text-white/50", label: status || "idle" };
  return (
    <span className={`chip ${s.c}`}>
      {status !== "done" && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
      {status === "done" && <CheckCircle2 className="w-3.5 h-3.5" />}
      {s.label}
    </span>
  );
}
