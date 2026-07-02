import { EventEmitter } from "node:events";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { cloneOrUpdate } from "./repo.js";
import { mcp } from "./mcp.js";

/**
 * In-memory registry of indexing jobs. Each job streams structured events
 * that the frontend consumes over Server-Sent Events.
 */
class JobRegistry {
  constructor() {
    this.jobs = new Map();
  }

  get(id) {
    return this.jobs.get(id);
  }

  create() {
    const id = randomUUID();
    const job = {
      id,
      status: "pending", // pending | cloning | indexing | done | error
      events: [],
      result: null,
      error: null,
      emitter: new EventEmitter(),
      startedAt: Date.now(),
    };
    this.jobs.set(id, job);
    return job;
  }

  emit(job, type, payload = {}) {
    const event = { type, ...payload, at: Date.now() };
    job.events.push(event);
    if (job.events.length > 2000) job.events.shift();
    job.emitter.emit("event", event);
  }

  /** Kick off clone + index. Runs async; progress via job.emitter. */
  async start(job, { url, branch, mode = "full", persistence = false }) {
    const log = (message, level = "info") => this.emit(job, "log", { message, level });
    try {
      job.status = "cloning";
      this.emit(job, "status", { status: "cloning" });
      log(`Starting checkout of ${url}${branch ? ` @ ${branch}` : ""}`);

      const repo = await cloneOrUpdate({
        url,
        branch,
        onLine: (line) => log(line, "git"),
      });

      job.status = "indexing";
      this.emit(job, "status", { status: "indexing", repo });
      log(`Indexing ${repo.name} in "${mode}" mode …`, "index");

      // Sanity-check: make sure the repo path actually landed on disk.
      if (!fs.existsSync(path.join(repo.repoPath, ".git"))) {
        throw new Error(`Repository path not found after clone: ${repo.repoPath}`);
      }

      // index_repository is a single blocking call; poll status in parallel.
      let polling = true;
      const poll = (async () => {
        while (polling) {
          await new Promise((r) => setTimeout(r, 2500));
          if (!polling) break;
          try {
            const { data } = await mcp.call("index_status", { project: repo.name });
            if (data) this.emit(job, "progress", { progress: data });
          } catch {
            /* status not available yet — normal during early indexing */
          }
        }
      })();

      let indexResult;
      try {
        const args = { repo_path: repo.repoPath, mode, persistence };
        const { data, text } = await mcp.call("index_repository", args);
        indexResult = data || { raw: text };
      } catch (mcpErr) {
        // Surface a clear error instead of a raw JSON parse message.
        const raw = mcpErr?.message || String(mcpErr);
        const friendly = raw.includes("Unexpected end of JSON")
          ? "MCP binary disconnected during indexing — the binary may have run out of memory or crashed. Try a smaller repo or the 'fast' mode."
          : raw.includes("connect")
          ? `MCP binary failed to start. Check that it exists at the configured path. (${raw})`
          : raw;
        throw new Error(friendly);
      } finally {
        polling = false;
        await poll.catch(() => {});
      }

      // Resolve the canonical project id from the server.
      let project = repo.name;
      try {
        const { data } = await mcp.call("list_projects", {});
        const list = Array.isArray(data) ? data : data?.projects || [];
        const match =
          list.find((p) => (p.root_path || p.path || "") === repo.repoPath) ||
          list.find((p) => (p.root_path || p.path || "").includes(repo.repoPath)) ||
          list.find((p) => (p.name || p.project || p.id) === repo.name);
        if (match) project = match.name || match.project || match.id || repo.name;
      } catch {
        /* fall back to derived name */
      }

      job.result = { repo, project, mode, index: indexResult };
      job.status = "done";
      this.emit(job, "status", { status: "done", result: job.result });
      log(`Indexing complete for project "${project}".`, "index");
    } catch (err) {
      job.status = "error";
      job.error = err.message || String(err);
      this.emit(job, "status", { status: "error", error: job.error });
      this.emit(job, "log", { message: `Error: ${job.error}`, level: "error" });
    }
  }
}

export const jobs = new JobRegistry();
