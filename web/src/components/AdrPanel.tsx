import React, { useEffect, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ScrollText, Save, RefreshCw, Pencil } from "lucide-react";
import { callTool } from "../api";
import { pick } from "../lib/data";
import { Card, Spinner, Empty } from "./ui";

export default function AdrPanel({ project }: { project: string }) {
  const [loading, setLoading] = useState(true);
  const [content, setContent] = useState("");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");

  const load = async () => {
    setLoading(true);
    setErr("");
    const res = await callTool("manage_adr", { project, mode: "get" });
    if (!res.ok) setErr(res.error || "Failed");
    const text =
      typeof res.data === "string"
        ? res.data
        : pick(res.data, ["content", "markdown", "adr", "text"], res.text || "");
    setContent(text || "");
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project]);

  const save = async () => {
    setSaving(true);
    setNote("");
    const res = await callTool("manage_adr", { project, mode: "update", content: draft });
    if (!res.ok) setErr(res.error || "Save failed");
    else {
      setContent(draft);
      setEditing(false);
      setNote("Saved.");
    }
    setSaving(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <ScrollText className="w-5 h-5 text-accent" /> Architecture Decisions
        </h2>
        <div className="flex gap-2">
          {!editing ? (
            <button
              className="btn-ghost"
              onClick={() => {
                setDraft(content);
                setEditing(true);
              }}
            >
              <Pencil className="w-4 h-4" /> Edit
            </button>
          ) : (
            <button className="btn-primary" onClick={save} disabled={saving}>
              {saving ? <Spinner className="w-4 h-4" /> : <Save className="w-4 h-4" />} Save
            </button>
          )}
          <button className="btn-ghost" onClick={load}>
            <RefreshCw className="w-4 h-4" /> Reload
          </button>
        </div>
      </div>

      {err && <div className="text-rose-300 text-sm">{err}</div>}
      {note && <div className="text-emerald-300 text-sm">{note}</div>}

      <Card>
        {loading ? (
          <div className="flex items-center gap-2 text-white/40 py-10 justify-center">
            <Spinner className="w-5 h-5" /> Loading ADRs…
          </div>
        ) : editing ? (
          <textarea
            className="input font-mono !h-[520px] resize-none text-[13px] leading-relaxed"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
        ) : content ? (
          <div className="prose-chat max-w-none">
            <Markdown remarkPlugins={[remarkGfm]}>{content}</Markdown>
          </div>
        ) : (
          <Empty>No ADRs yet. Click Edit to record your first architecture decision.</Empty>
        )}
      </Card>
    </div>
  );
}
