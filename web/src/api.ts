export type ToolResult = { ok: boolean; data: any; text?: string; error?: string };

export async function callTool(name: string, args: Record<string, any> = {}): Promise<ToolResult> {
  const res = await fetch("/api/tool", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, args }),
  });
  return res.json();
}

export async function getHealth() {
  const res = await fetch("/api/health");
  return res.json();
}

export type Project = { name: string; [k: string]: any };

export async function listProjects(): Promise<Project[]> {
  const res = await fetch("/api/projects");
  const json = await res.json();
  return json.projects || [];
}

export async function deleteProject(name: string) {
  const res = await fetch(`/api/projects/${encodeURIComponent(name)}`, { method: "DELETE" });
  return res.json();
}

export async function startIndex(body: {
  url: string;
  branch?: string;
  mode?: string;
  persistence?: boolean;
}): Promise<{ jobId: string }> {
  const res = await fetch("/api/index", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json();
}

export type IndexEvent =
  | { type: "log"; message: string; level: string; at: number }
  | { type: "status"; status: string; repo?: any; result?: any; error?: string; at: number }
  | { type: "progress"; progress: any; at: number }
  | { type: "end" };

export function streamIndex(jobId: string, onEvent: (e: IndexEvent) => void): () => void {
  const es = new EventSource(`/api/index/${jobId}/stream`);
  es.onmessage = (ev) => {
    try {
      const data = JSON.parse(ev.data);
      onEvent(data);
      if (data.type === "end") es.close();
    } catch {
      /* ignore */
    }
  };
  es.onerror = () => es.close();
  return () => es.close();
}

// ---- Chat over WebSocket ----------------------------------------------------
export type ChatEvent =
  | { type: "model"; model: string }
  | { type: "token"; text: string }
  | { type: "tool_call"; id: string; name: string; args: any }
  | { type: "tool_result"; id: string; name: string; result: any }
  | { type: "tool_error"; id: string; name: string; error: string }
  | { type: "done"; content: string; note?: string }
  | { type: "error"; error: string };

export function openChat(onEvent: (e: ChatEvent) => void) {
  const proto = location.protocol === "https:" ? "wss" : "ws";
  const ws = new WebSocket(`${proto}://${location.host}/ws/chat`);
  ws.onmessage = (ev) => {
    try {
      onEvent(JSON.parse(ev.data));
    } catch {
      /* ignore */
    }
  };
  return {
    ws,
    ready: new Promise<void>((resolve) => (ws.onopen = () => resolve())),
    send: (project: string, history: { role: string; content: string }[]) =>
      ws.send(JSON.stringify({ type: "chat", project, history })),
    close: () => ws.close(),
  };
}
