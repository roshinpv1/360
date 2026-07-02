import React, { useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Sparkles, Send, Wrench, ChevronDown, Bot, User, Cpu, Trash2, CircleDot } from "lucide-react";
import { openChat, ChatEvent } from "../api";
import { Spinner } from "./ui";

type ToolEvt = { id: string; name: string; args?: any; status: "running" | "done" | "error"; result?: any; error?: string };
type Msg = { role: "user" | "assistant"; content: string; tools?: ToolEvt[] };

const SUGGESTIONS = [
  "Give me a high-level tour of this codebase's architecture.",
  "What are the main entry points and how does a request flow through?",
  "Where is authentication handled and who calls it?",
  "Find the riskiest hot-path functions and explain why.",
];

export default function Copilot({ project, seed, onSeedConsumed }: { project: string; seed?: string; onSeedConsumed?: () => void }) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [model, setModel] = useState("");
  const [error, setError] = useState("");
  const chatRef = useRef<ReturnType<typeof openChat> | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const currentRef = useRef<Msg | null>(null);

  useEffect(() => {
    const chat = openChat(handleEvent);
    chatRef.current = chat;
    return () => chat.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (seed) {
      setInput(seed);
      onSeedConsumed?.();
      setTimeout(() => send(seed), 50);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed]);

  const update = (fn: (m: Msg) => void) => {
    setMessages((prev) => {
      const next = [...prev];
      const last = next[next.length - 1];
      if (last && last.role === "assistant") {
        const clone = { ...last, tools: last.tools ? [...last.tools] : [] };
        fn(clone);
        next[next.length - 1] = clone;
        currentRef.current = clone;
      }
      return next;
    });
  };

  const handleEvent = (e: ChatEvent) => {
    switch (e.type) {
      case "model":
        setModel(e.model);
        break;
      case "token":
        update((m) => (m.content += e.text));
        break;
      case "tool_call":
        update((m) => m.tools!.push({ id: e.id, name: e.name, args: e.args, status: "running" }));
        break;
      case "tool_result":
        update((m) => {
          const t = m.tools!.find((x) => x.id === e.id);
          if (t) {
            t.status = "done";
            t.result = e.result;
          }
        });
        break;
      case "tool_error":
        update((m) => {
          const t = m.tools!.find((x) => x.id === e.id);
          if (t) {
            t.status = "error";
            t.error = e.error;
          }
        });
        break;
      case "done":
        setBusy(false);
        break;
      case "error":
        setError(e.error);
        update((m) => (m.content += `\n\n> ⚠️ ${e.error}`));
        setBusy(false);
        break;
    }
  };

  const send = async (text?: string) => {
    const q = (text ?? input).trim();
    if (!q || busy) return;
    setError("");
    setInput("");
    const history = [...messages.map((m) => ({ role: m.role, content: m.content })), { role: "user", content: q }];
    setMessages((prev) => [...prev, { role: "user", content: q }, { role: "assistant", content: "", tools: [] }]);
    setBusy(true);
    const chat = chatRef.current!;
    await chat.ready;
    chat.send(project, history);
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
        <div className="flex items-center gap-2">
          <div className="relative">
            <Sparkles className="w-5 h-5 text-accent" />
          </div>
          <div>
            <div className="text-sm font-semibold text-white">Copilot</div>
            <div className="text-[10.5px] text-white/40 flex items-center gap-1">
              <Cpu className="w-3 h-3" /> {model || "LM Studio"} · graph-aware
            </div>
          </div>
        </div>
        <button className="btn-ghost !px-2 !py-1.5" title="Clear" onClick={() => setMessages([])}>
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-auto px-4 py-4 space-y-4">
        {messages.length === 0 && (
          <div className="pt-6">
            <div className="text-center text-white/40 text-sm mb-4">
              Ask anything about <span className="text-white/70 font-medium">{project}</span>. I query the knowledge
              graph live to ground every answer.
            </div>
            <div className="grid gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => send(s)}
                  className="text-left glass rounded-xl px-3.5 py-2.5 text-[13px] text-white/70 hover:text-white hover:border-accent/40 transition"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <MessageBubble key={i} msg={m} busy={busy && i === messages.length - 1} />
        ))}
      </div>

      <div className="p-3 border-t border-white/10">
        {error && <div className="text-rose-300 text-[12px] mb-2 px-1">{error}</div>}
        <div className="flex items-end gap-2">
          <textarea
            className="input resize-none !h-[46px] py-3"
            placeholder={`Ask about ${project}…`}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
          />
          <button className="btn-primary !px-3.5 h-[46px]" onClick={() => send()} disabled={busy || !input.trim()}>
            {busy ? <Spinner className="w-4 h-4" /> : <Send className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}

function MessageBubble({ msg, busy }: { msg: Msg; busy: boolean }) {
  if (msg.role === "user") {
    return (
      <div className="flex gap-2.5 justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-accent/20 border border-accent/30 px-3.5 py-2.5 text-[13.5px] text-white/90">
          {msg.content}
        </div>
        <div className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
          <User className="w-4 h-4 text-white/60" />
        </div>
      </div>
    );
  }
  return (
    <div className="flex gap-2.5">
      <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-accent to-indigo-500 flex items-center justify-center shrink-0">
        <Bot className="w-4 h-4 text-white" />
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        {msg.tools && msg.tools.length > 0 && (
          <div className="space-y-1.5">
            {msg.tools.map((t) => (
              <ToolChip key={t.id} tool={t} />
            ))}
          </div>
        )}
        {msg.content ? (
          <div className="prose-chat glass rounded-2xl rounded-tl-sm px-3.5 py-2.5">
            <Markdown remarkPlugins={[remarkGfm]}>{msg.content}</Markdown>
          </div>
        ) : busy && (!msg.tools || msg.tools.every((t) => t.status !== "running")) ? (
          <div className="flex items-center gap-2 text-white/40 text-[13px] px-1">
            <span className="flex gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-white/40 animate-bounce" style={{ animationDelay: "0ms" }} />
              <span className="w-1.5 h-1.5 rounded-full bg-white/40 animate-bounce" style={{ animationDelay: "150ms" }} />
              <span className="w-1.5 h-1.5 rounded-full bg-white/40 animate-bounce" style={{ animationDelay: "300ms" }} />
            </span>
            thinking
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ToolChip({ tool }: { tool: ToolEvt }) {
  const [open, setOpen] = useState(false);
  const color =
    tool.status === "error" ? "text-rose-300" : tool.status === "done" ? "text-emerald-300" : "text-accent-cyan";
  return (
    <div className="glass rounded-xl overflow-hidden border-white/10">
      <button className="w-full flex items-center gap-2 px-3 py-2 text-[12px]" onClick={() => setOpen((o) => !o)}>
        {tool.status === "running" ? (
          <CircleDot className={`w-3.5 h-3.5 ${color} animate-pulse`} />
        ) : (
          <Wrench className={`w-3.5 h-3.5 ${color}`} />
        )}
        <span className="font-mono text-white/80">{tool.name}</span>
        {tool.args && (
          <span className="font-mono text-white/35 truncate flex-1 text-left">
            {compactArgs(tool.args)}
          </span>
        )}
        <ChevronDown className={`w-3.5 h-3.5 text-white/40 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="px-3 pb-2 space-y-2">
          <pre className="text-[11px] font-mono text-white/50 bg-black/30 rounded-lg p-2 overflow-auto max-h-40">
            {JSON.stringify(tool.args, null, 2)}
          </pre>
          {(tool.result != null || tool.error) && (
            <pre className="text-[11px] font-mono text-white/60 bg-black/30 rounded-lg p-2 overflow-auto max-h-52">
              {tool.error || (typeof tool.result === "string" ? tool.result : JSON.stringify(tool.result, null, 2))}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}

function compactArgs(args: any) {
  try {
    const { project, ...rest } = args || {};
    const s = JSON.stringify(rest);
    return s.length > 60 ? s.slice(0, 60) + "…" : s;
  } catch {
    return "";
  }
}
