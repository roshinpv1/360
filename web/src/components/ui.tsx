import React from "react";
import { Loader2 } from "lucide-react";

export function Spinner({ className = "" }: { className?: string }) {
  return <Loader2 className={`animate-spin ${className}`} />;
}

export function Card({
  children,
  className = "",
  title,
  icon,
  action,
}: {
  children: React.ReactNode;
  className?: string;
  title?: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className={`card p-5 ${className}`}>
      {title && (
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-white/90">
            {icon}
            {title}
          </div>
          {action}
        </div>
      )}
      {children}
    </div>
  );
}

export function Stat({
  label,
  value,
  accent = "text-white",
  sub,
}: {
  label: string;
  value: React.ReactNode;
  accent?: string;
  sub?: string;
}) {
  return (
    <div className="glass rounded-xl p-4">
      <div className="text-[11px] uppercase tracking-wider text-white/40">{label}</div>
      <div className={`mt-1 text-2xl font-bold tabular-nums ${accent}`}>{value}</div>
      {sub && <div className="text-[11px] text-white/40 mt-0.5">{sub}</div>}
    </div>
  );
}

export function Badge({
  children,
  color = "slate",
}: {
  children: React.ReactNode;
  color?: "slate" | "violet" | "cyan" | "emerald" | "amber" | "rose";
}) {
  const map: Record<string, string> = {
    slate: "bg-white/10 text-white/70",
    violet: "bg-accent/20 text-accent",
    cyan: "bg-cyan-400/15 text-cyan-300",
    emerald: "bg-emerald-400/15 text-emerald-300",
    amber: "bg-amber-400/15 text-amber-300",
    rose: "bg-rose-400/15 text-rose-300",
  };
  return <span className={`chip ${map[color]}`}>{children}</span>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 text-center text-white/40 text-sm">
      {children}
    </div>
  );
}

export function JsonView({ data }: { data: any }) {
  return (
    <pre className="text-[11.5px] font-mono leading-relaxed text-white/70 bg-black/40 rounded-xl p-3 overflow-auto max-h-[420px] border border-white/10">
      {typeof data === "string" ? data : JSON.stringify(data, null, 2)}
    </pre>
  );
}

export function ErrorBox({ error }: { error: string }) {
  return (
    <div className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">
      {error}
    </div>
  );
}
