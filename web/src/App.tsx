import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Boxes,
  Share2,
  Search,
  GitFork,
  ShieldCheck,
  GitCompareArrows,
  ScrollText,
  Plus,
  Sparkles,
  ChevronDown,
  Circle,
  Trash2,
  PanelRightClose,
  PanelRightOpen,
  Orbit,
} from "lucide-react";
import { getHealth, listProjects, deleteProject, Project } from "./api";
import Intake from "./components/Intake";
import Overview from "./components/Overview";
import GraphExplorer from "./components/GraphExplorer";
import SearchPanel from "./components/SearchPanel";
import TracePanel from "./components/TracePanel";
import QualityPanel from "./components/QualityPanel";
import ChangesPanel from "./components/ChangesPanel";
import AdrPanel from "./components/AdrPanel";
import Copilot from "./components/Copilot";

type Tab = "overview" | "graph" | "search" | "trace" | "quality" | "changes" | "adr";

const NAV: { id: Tab; label: string; icon: any }[] = [
  { id: "overview", label: "Overview", icon: Boxes },
  { id: "graph", label: "Graph", icon: Share2 },
  { id: "search", label: "Search", icon: Search },
  { id: "trace", label: "Trace", icon: GitFork },
  { id: "quality", label: "Quality", icon: ShieldCheck },
  { id: "changes", label: "Changes", icon: GitCompareArrows },
  { id: "adr", label: "ADRs", icon: ScrollText },
];

export default function App() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [health, setHealth] = useState<any>(null);
  const [showIntake, setShowIntake] = useState(true);
  const [copilotOpen, setCopilotOpen] = useState(true);
  const [seed, setSeed] = useState<string | undefined>();
  const [traceSeed, setTraceSeed] = useState<string | undefined>();

  const refresh = async () => {
    const [ps, h] = await Promise.all([listProjects().catch(() => []), getHealth().catch(() => null)]);
    setProjects(ps);
    setHealth(h);
    return ps;
  };

  useEffect(() => {
    refresh();
  }, []);

  const openProject = (name: string) => {
    setActive(name);
    setShowIntake(false);
    setTab("overview");
    refresh();
  };

  const onIndexed = (project: string) => openProject(project);

  const remove = async (name: string) => {
    await deleteProject(name);
    const ps = await refresh();
    if (active === name) {
      setActive(null);
      setShowIntake(true);
    }
  };

  const askCopilot = (q: string) => {
    setCopilotOpen(true);
    setSeed(q);
  };

  const traceFn = (name: string) => {
    setTab("trace");
    setTraceSeed(name);
  };

  return (
    <div className="h-full flex flex-col">
      <TopBar
        projects={projects}
        active={active}
        health={health}
        onSelect={openProject}
        onNew={() => {
          setShowIntake(true);
          setActive(null);
        }}
        onDelete={remove}
      />

      <div className="flex-1 flex overflow-hidden">
        {active && !showIntake && (
          <nav className="w-[76px] xl:w-52 shrink-0 border-r border-white/10 py-4 px-2 xl:px-3 flex flex-col gap-1">
            {NAV.map((n) => {
              const Icon = n.icon;
              return (
                <button
                  key={n.id}
                  onClick={() => setTab(n.id)}
                  className={`tab justify-center xl:justify-start ${tab === n.id ? "tab-active" : ""}`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="hidden xl:inline">{n.label}</span>
                </button>
              );
            })}
            <div className="mt-auto px-1">
              <button
                onClick={() => setCopilotOpen((o) => !o)}
                className="tab justify-center xl:justify-start w-full"
              >
                {copilotOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
                <span className="hidden xl:inline">{copilotOpen ? "Hide AI" : "Show AI"}</span>
              </button>
            </div>
          </nav>
        )}

        <main className="flex-1 overflow-auto">
          <AnimatePresence mode="wait">
            {showIntake || !active ? (
              <motion.div key="intake" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <Intake onIndexed={onIndexed} />
                {projects.length > 0 && (
                  <div className="max-w-5xl mx-auto px-6 pb-16">
                    <div className="text-xs uppercase tracking-wider text-white/40 mb-3">Indexed projects</div>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {projects.map((p) => (
                        <button
                          key={p.name}
                          onClick={() => openProject(p.name)}
                          className="card p-4 text-left hover:border-accent/40 transition group"
                        >
                          <div className="flex items-center gap-2">
                            <Orbit className="w-4 h-4 text-accent" />
                            <span className="font-semibold text-white truncate">{p.name}</span>
                          </div>
                          <div className="text-[11px] text-white/40 mt-1 font-mono truncate">
                            {p.path || p.language || "knowledge graph ready"}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </motion.div>
            ) : (
              <motion.div
                key={tab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="p-6 max-w-[1400px] mx-auto"
              >
                {tab === "overview" && <Overview project={active} />}
                {tab === "graph" && <GraphExplorer project={active} />}
                {tab === "search" && <SearchPanel project={active} onTrace={traceFn} onAsk={askCopilot} />}
                {tab === "trace" && <TracePanel project={active} initial={traceSeed} />}
                {tab === "quality" && <QualityPanel project={active} />}
                {tab === "changes" && <ChangesPanel project={active} />}
                {tab === "adr" && <AdrPanel project={active} />}
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        <AnimatePresence>
          {active && !showIntake && copilotOpen && (
            <motion.aside
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 420, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ type: "spring", stiffness: 260, damping: 30 }}
              className="shrink-0 border-l border-white/10 glass-strong overflow-hidden"
            >
              <div className="w-[420px] h-full">
                <Copilot project={active} seed={seed} onSeedConsumed={() => setSeed(undefined)} />
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function TopBar({
  projects,
  active,
  health,
  onSelect,
  onNew,
  onDelete,
}: {
  projects: Project[];
  active: string | null;
  health: any;
  onSelect: (n: string) => void;
  onNew: () => void;
  onDelete: (n: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const mcpOk = health?.mcp?.ok;
  const llmOk = health?.llm?.ok;

  return (
    <header className="h-14 shrink-0 border-b border-white/10 glass-strong flex items-center px-4 gap-4 z-20">
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-accent to-accent-cyan flex items-center justify-center shadow-glow">
          <Orbit className="w-5 h-5 text-white" />
        </div>
        <div className="font-extrabold tracking-tight text-[15px]">
          Codebase<span className="text-accent">360</span>
        </div>
      </div>

      {active && (
        <div className="relative">
          <button
            onClick={() => setOpen((o) => !o)}
            className="glass rounded-xl px-3 py-1.5 flex items-center gap-2 text-sm text-white/80 hover:text-white"
          >
            <Orbit className="w-3.5 h-3.5 text-accent" />
            <span className="font-medium max-w-[200px] truncate">{active}</span>
            <ChevronDown className="w-3.5 h-3.5 text-white/40" />
          </button>
          {open && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
              <div className="absolute top-full left-0 mt-2 w-72 card p-2 z-20 max-h-80 overflow-auto">
                {projects.map((p) => (
                  <div
                    key={p.name}
                    className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm cursor-pointer hover:bg-white/5 ${
                      p.name === active ? "bg-white/10" : ""
                    }`}
                    onClick={() => {
                      onSelect(p.name);
                      setOpen(false);
                    }}
                  >
                    <Orbit className="w-3.5 h-3.5 text-accent shrink-0" />
                    <span className="flex-1 truncate text-white/80">{p.name}</span>
                    <button
                      className="text-white/30 hover:text-rose-300"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(p.name);
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      <div className="ml-auto flex items-center gap-3">
        <HealthDot ok={mcpOk} label="MCP" />
        <HealthDot ok={llmOk} label="LM Studio" />
        <button className="btn-primary !py-1.5 !px-3" onClick={onNew}>
          <Plus className="w-4 h-4" /> New repo
        </button>
      </div>
    </header>
  );
}

function HealthDot({ ok, label }: { ok?: boolean; label: string }) {
  return (
    <div className="flex items-center gap-1.5 text-[11px] text-white/50" title={label}>
      <Circle
        className={`w-2.5 h-2.5 ${ok ? "fill-emerald-400 text-emerald-400" : "fill-rose-400 text-rose-400"}`}
      />
      <span className="hidden sm:inline">{label}</span>
    </div>
  );
}
