import { spawn } from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { config } from "./config.js";

/** Run a command, streaming stdout/stderr lines to onLine. Resolves with exit code. */
function run(cmd, args, { cwd, onLine } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd });
    let buf = "";
    const handle = (chunk) => {
      buf += chunk.toString();
      let idx;
      while ((idx = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, idx).trimEnd();
        buf = buf.slice(idx + 1);
        if (line && onLine) onLine(line);
      }
    };
    child.stdout.on("data", handle);
    child.stderr.on("data", handle);
    child.on("error", reject);
    child.on("close", (code) => {
      if (buf.trim() && onLine) onLine(buf.trim());
      if (code === 0) resolve(0);
      else reject(new Error(`${cmd} ${args.join(" ")} exited with code ${code}`));
    });
  });
}

/** Derive a stable, filesystem-safe project name from a git URL. */
export function deriveName(url) {
  const cleaned = url
    .replace(/\.git$/i, "")
    .replace(/\/$/, "");
  const base = cleaned.split(/[/:]/).pop() || "repo";
  return base.replace(/[^a-zA-Z0-9._-]/g, "-");
}

export async function ensureReposDir() {
  await fsp.mkdir(config.reposDir, { recursive: true });
}

/**
 * Clone (or update) a repo at the given branch. Streams progress lines.
 * Returns { repoPath, name, branch, head }.
 */
export async function cloneOrUpdate({ url, branch, onLine }) {
  await ensureReposDir();
  const name = deriveName(url);
  const repoPath = path.join(config.reposDir, name);
  const emit = (l) => onLine?.(l);

  const exists = fs.existsSync(path.join(repoPath, ".git"));

  if (!exists) {
    emit(`Cloning ${url} …`);
    const args = ["clone", "--progress"];
    if (branch) args.push("--branch", branch);
    args.push(url, repoPath);
    await run("git", args, { onLine: emit });
  } else {
    emit(`Repository already present at ${repoPath} — fetching latest …`);
    await run("git", ["fetch", "--all", "--prune", "--progress"], { cwd: repoPath, onLine: emit });
    if (branch) {
      emit(`Checking out ${branch} …`);
      await run("git", ["checkout", branch], { cwd: repoPath, onLine: emit }).catch(async () => {
        await run("git", ["checkout", "-B", branch, `origin/${branch}`], { cwd: repoPath, onLine: emit });
      });
      await run("git", ["reset", "--hard", `origin/${branch}`], { cwd: repoPath, onLine: emit }).catch(() => {});
    }
    await run("git", ["pull", "--ff-only", "--progress"], { cwd: repoPath, onLine: emit }).catch(() => {
      emit("(pull skipped — non fast-forward or detached)");
    });
  }

  // Resolve HEAD + effective branch.
  let head = "";
  let effBranch = branch || "";
  await run("git", ["rev-parse", "--short", "HEAD"], { cwd: repoPath, onLine: (l) => (head = l) });
  if (!effBranch) {
    await run("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: repoPath, onLine: (l) => (effBranch = l) }).catch(() => {});
  }

  emit(`Ready: ${name}@${effBranch || "detached"} (${head})`);
  return { repoPath, name, branch: effBranch, head };
}
