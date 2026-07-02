import express from "express";
import cors from "cors";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import { WebSocketServer } from "ws";

import { config } from "./config.js";
import { mcp } from "./mcp.js";
import { jobs } from "./jobs.js";
import { runAgent, llmHealth } from "./llm.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(cors());
app.use(express.json({ limit: "4mb" }));

// ---- Health -----------------------------------------------------------------
app.get("/api/health", async (_req, res) => {
  const out = { server: "ok" };
  try {
    const tools = await mcp.listTools();
    out.mcp = { ok: true, tools: tools.map((t) => t.name) };
  } catch (err) {
    out.mcp = { ok: false, error: err.message };
  }
  out.llm = await llmHealth();
  res.json(out);
});

// ---- Projects ---------------------------------------------------------------
app.get("/api/projects", async (_req, res) => {
  try {
    const { data, text } = await mcp.call("list_projects", {});
    res.json({ projects: normalizeProjects(data), raw: data ?? text });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete("/api/projects/:project", async (req, res) => {
  try {
    const { data, text } = await mcp.call("delete_project", { project: req.params.project });
    res.json({ ok: true, result: data ?? text });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function normalizeProjects(data) {
  const list = Array.isArray(data) ? data : data?.projects || [];
  return list.map((p) =>
    typeof p === "string"
      ? { name: p }
      : { name: p.name || p.project || p.id, ...p }
  );
}

// ---- Indexing (clone + index) ----------------------------------------------
app.post("/api/index", async (req, res) => {
  const { url, branch, mode, persistence } = req.body || {};
  if (!url) return res.status(400).json({ error: "url is required" });
  const job = jobs.create();
  jobs.start(job, { url, branch, mode, persistence });
  res.json({ jobId: job.id });
});

app.get("/api/index/:jobId", (req, res) => {
  const job = jobs.get(req.params.jobId);
  if (!job) return res.status(404).json({ error: "job not found" });
  res.json({ id: job.id, status: job.status, result: job.result, error: job.error, events: job.events });
});

app.get("/api/index/:jobId/stream", (req, res) => {
  const job = jobs.get(req.params.jobId);
  if (!job) return res.status(404).end();

  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.flushHeaders?.();

  const send = (evt) => res.write(`data: ${JSON.stringify(evt)}\n\n`);
  for (const evt of job.events) send(evt);
  if (job.status === "done" || job.status === "error") {
    send({ type: "end" });
    return res.end();
  }
  const onEvent = (evt) => {
    send(evt);
    if (evt.type === "status" && (evt.status === "done" || evt.status === "error")) {
      send({ type: "end" });
      res.end();
    }
  };
  job.emitter.on("event", onEvent);
  req.on("close", () => job.emitter.off("event", onEvent));
});

// ---- Generic MCP tool passthrough (dashboard panels) ------------------------
app.post("/api/tool", async (req, res) => {
  const { name, args } = req.body || {};
  if (!name) return res.status(400).json({ error: "name is required" });
  try {
    const { data, text } = await mcp.call(name, args || {});
    res.json({ ok: true, data: data ?? null, text });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ---- Static frontend (production build) -------------------------------------
const webDist = path.resolve(__dirname, "../../web/dist");
if (fs.existsSync(webDist)) {
  app.use(express.static(webDist));
  app.get(/^(?!\/api|\/ws).*/, (_req, res) => res.sendFile(path.join(webDist, "index.html")));
}

// ---- WebSocket chat ---------------------------------------------------------
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/ws/chat" });

wss.on("connection", (ws) => {
  ws.on("message", async (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    if (msg.type !== "chat") return;

    const { project, history } = msg;
    const send = (evt) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(evt));

    try {
      await runAgent({ project, history: history || [], onEvent: send });
    } catch (err) {
      send({ type: "error", error: err.message });
    }
  });
});

server.listen(config.port, () => {
  console.log(`\n  Codebase 360 server → http://localhost:${config.port}`);
  console.log(`  MCP binary          → ${config.mcpCommand}`);
  console.log(`  LM Studio           → ${config.llm.baseUrl}\n`);
});
