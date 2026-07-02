# Codebase 360

An elegant control center for the **codebase-memory** MCP knowledge graph, with a
real-time, graph-grounded AI copilot powered by **LM Studio**.

Paste a Git URL → it checks out the branch, builds a structural knowledge graph, and
gives you architecture insight, an interactive graph explorer, semantic code search,
call/impact tracing, a code-quality lab, change-impact analysis, ADRs, and a chat
copilot that queries the graph live to ground every answer.

## Architecture

```
web/     Vite + React + Tailwind + framer-motion  (the UI)
server/  Node + Express + ws                        (glue layer)
           ├─ mcp.js   → spawns the codebase-memory MCP over stdio
           ├─ repo.js  → git clone / checkout / pull
           ├─ jobs.js  → clone + index orchestration (SSE progress)
           └─ llm.js   → LM Studio agentic tool-calling loop (WS streaming)
```

The server is the only thing that talks to the MCP binary (stdio JSON-RPC) and to
LM Studio (OpenAI-compatible API). The browser talks to the server over REST + SSE + WS.

## Prerequisites

- **Node 18+** (tested on Node 24)
- **git** on your PATH
- The **codebase-memory MCP** binary at `~/.local/bin/codebase-memory-mcp`
- **LM Studio** running with a model loaded and its local server on (default `http://localhost:1234`).
  Enable a tool-calling capable model for the copilot.

## Run

```bash
npm install          # installs both workspaces
npm run dev          # server on :8787, web on :5173
```

Open http://localhost:5173.

### Production

```bash
npm run build        # builds web/dist
npm start            # server serves the built UI on :8787
```

## Configuration (env vars for the server)

| Var                 | Default                               | Purpose                             |
| ------------------- | ------------------------------------- | ----------------------------------- |
| `PORT`              | `8787`                                | Server port                         |
| `MCP_COMMAND`       | `~/.local/bin/codebase-memory-mcp`    | Path to the MCP stdio binary        |
| `REPOS_DIR`         | `~/.codebase360/repos`                | Where repos are cloned              |
| `LMSTUDIO_URL`      | `http://localhost:1234/v1`            | LM Studio OpenAI-compatible base    |
| `LMSTUDIO_MODEL`    | *(auto-detect first loaded model)*    | Force a specific model id           |
| `LMSTUDIO_TEMPERATURE` | `0.2`                              | Copilot temperature                 |

## Features → MCP tools

| Panel        | Tools used                                             |
| ------------ | ------------------------------------------------------ |
| Intake       | `index_repository`, `index_status`, `list_projects`    |
| Overview     | `get_architecture`, `get_graph_schema`, `index_status` |
| Graph        | `query_graph`                                          |
| Search       | `search_graph`, `search_code`, `get_code_snippet`      |
| Trace        | `trace_path`                                           |
| Quality      | `search_graph`, `query_graph`                          |
| Changes      | `detect_changes`                                       |
| ADRs         | `manage_adr`                                           |
| Copilot      | agentic access to all read-only graph tools            |
```
