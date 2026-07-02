import os from "node:os";
import path from "node:path";

const home = os.homedir();

export const config = {
  port: Number(process.env.PORT || 8787),

  // Path to the codebase-memory MCP stdio binary.
  mcpCommand: process.env.MCP_COMMAND || path.join(home, ".local/bin/codebase-memory-mcp"),
  mcpArgs: process.env.MCP_ARGS ? process.env.MCP_ARGS.split(" ") : [],

  // Where cloned repositories live.
  reposDir: process.env.REPOS_DIR || path.join(home, ".codebase360", "repos"),

  // LM Studio (OpenAI-compatible) endpoint.
  llm: {
    baseUrl: process.env.LMSTUDIO_URL || "http://localhost:1234/v1",
    apiKey: process.env.LMSTUDIO_API_KEY || "lm-studio",
    // Empty => auto-detect the first loaded model from /v1/models.
    model: process.env.LMSTUDIO_MODEL || "qwen/qwen3.5-9b",
    temperature: Number(process.env.LMSTUDIO_TEMPERATURE || 0.2),
    maxToolIterations: Number(process.env.LLM_MAX_ITERATIONS || 8),
  },
};
