// Defensive helpers for rendering MCP tool output whose exact JSON shape
// can vary. We locate arrays/rows generically and fall back to raw views.

export function firstArray(data: any): any[] {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== "object") return [];
  const preferred = ["results", "rows", "data", "items", "nodes", "matches", "records", "paths"];
  for (const k of preferred) {
    if (Array.isArray(data[k])) return data[k];
  }
  for (const v of Object.values(data)) {
    if (Array.isArray(v)) return v as any[];
  }
  return [];
}

/**
 * Normalize any tool output into an array of plain row objects.
 * Handles the columnar { columns, rows } shape returned by query_graph
 * (rows are positional arrays) as well as arrays-of-objects.
 */
export function toRows(data: any): any[] {
  if (!data) return [];
  if (Array.isArray(data.columns) && Array.isArray(data.rows)) {
    return data.rows.map((row: any) => {
      if (!Array.isArray(row)) return row;
      const obj: Record<string, any> = {};
      data.columns.forEach((c: string, i: number) => (obj[c] = row[i]));
      return obj;
    });
  }
  const arr = firstArray(data);
  return arr.map((r) => (Array.isArray(r) ? { value: r.join(" ") } : r));
}

/** Some Cypher functions return labels as a JSON-encoded list string. */
export function cleanLabel(v: any): string | undefined {
  if (v == null) return undefined;
  if (Array.isArray(v)) return v[0];
  if (typeof v === "string") {
    const s = v.trim();
    if (s.startsWith("[")) {
      try {
        const parsed = JSON.parse(s);
        return Array.isArray(parsed) ? parsed[0] : String(parsed);
      } catch {
        return s;
      }
    }
    return s;
  }
  return String(v);
}

export function pick<T = any>(obj: any, keys: string[], fallback?: T): T {
  if (!obj || typeof obj !== "object") return fallback as T;
  for (const k of keys) {
    if (obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return fallback as T;
}

const LABEL_COLORS: Record<string, string> = {
  Function: "#7c5cff",
  Method: "#22d3ee",
  Class: "#34d399",
  Interface: "#34d399",
  Route: "#fbbf24",
  Variable: "#94a3b8",
  File: "#64748b",
  Folder: "#475569",
  Module: "#a78bfa",
  Package: "#f472b6",
};

export function labelColor(label?: string): string {
  return (label && LABEL_COLORS[label]) || "#8b93a7";
}

export function edgeColor(type?: string): string {
  const map: Record<string, string> = {
    CALLS: "rgba(124,92,255,0.5)",
    HTTP_CALLS: "rgba(251,191,36,0.6)",
    ASYNC_CALLS: "rgba(34,211,238,0.55)",
    IMPORTS: "rgba(52,211,153,0.4)",
    IMPLEMENTS: "rgba(52,211,153,0.5)",
    DATA_FLOWS: "rgba(251,113,133,0.5)",
  };
  return map[type || ""] || "rgba(255,255,255,0.18)";
}

export function shortName(qn?: string, name?: string): string {
  if (name) return name;
  if (!qn) return "?";
  const parts = qn.split(/[.#/]/);
  return parts[parts.length - 1] || qn;
}
