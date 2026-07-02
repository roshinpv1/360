import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { config } from "./config.js";

// Tools that mutate state or are long-running — routed to the index channel.
// Everything else uses the query channel so the UI stays responsive during indexing.
const INDEX_TOOLS = new Set(["index_repository", "index_status", "delete_project", "ingest_traces"]);

/**
 * A single lazily-connected MCP stdio client with auto-reconnect on transient errors.
 */
class McpConnection {
  constructor(label) {
    this.label = label;
    this.client = null;
    this.transport = null;
    this.connecting = null;
    this.dying = false;
    this.tools = [];
  }

  async connect() {
    if (this.client && !this.dying) return this.client;
    if (this.connecting) return this.connecting;

    this.connecting = (async () => {
      if (this.dying) await this._teardown();

      const transport = new StdioClientTransport({
        command: config.mcpCommand,
        args: config.mcpArgs,
        stderr: "inherit",
      });

      const client = new Client(
        { name: `codebase-360-${this.label}`, version: "1.0.0" },
        { capabilities: {} }
      );

      transport.onclose = () => {
        console.warn(`[mcp:${this.label}] transport closed — will reconnect on next call`);
        this.dying = true;
      };

      await client.connect(transport);

      // Only fetch tools once (they don't change at runtime).
      if (!this.tools.length) {
        const { tools } = await client.listTools();
        this.tools = tools || [];
      }

      this.client = client;
      this.transport = transport;
      this.dying = false;
      console.log(`[mcp:${this.label}] connected — ${this.tools.length} tools`);
      return client;
    })();

    try {
      return await this.connecting;
    } finally {
      this.connecting = null;
    }
  }

  async _teardown() {
    const t = this.transport;
    this.client = null;
    this.transport = null;
    this.dying = false;
    try { await t?.close?.(); } catch { /* ignore */ }
  }

  async call(name, args = {}, _retry = true) {
    if (this.dying) await this._teardown();

    let client;
    try {
      client = await this.connect();
    } catch (connErr) {
      throw new Error(`[mcp:${this.label}] connect failed: ${connErr.message}`);
    }

    let res;
    try {
      res = await client.callTool({ name, arguments: args });
    } catch (callErr) {
      const msg = callErr?.message || String(callErr);
      if (_retry && (msg.includes("Unexpected end of JSON") || msg.includes("EPIPE") || msg.includes("ERR_STREAM"))) {
        console.warn(`[mcp:${this.label}] transient error on "${name}" — reconnecting and retrying. (${msg})`);
        await this._teardown();
        return this.call(name, args, false);
      }
      throw new Error(`MCP tool "${name}" failed: ${msg}`);
    }

    const textParts = (res?.content || [])
      .filter((c) => c.type === "text")
      .map((c) => c.text);
    const text = textParts.join("\n");

    let data = null;
    if (text) {
      try { data = JSON.parse(text); } catch { data = null; }
    }

    if (res?.isError) {
      const err = new Error(text || `MCP tool "${name}" returned an error`);
      err.mcpError = true;
      throw err;
    }

    return { data, text, raw: res };
  }

  async close() {
    await this._teardown();
  }
}

/**
 * McpManager — two independent connections:
 *
 *   query channel  — all read-only graph tools (search, trace, architecture, …)
 *                    stays fully responsive even while indexing
 *
 *   index channel  — index_repository / index_status / delete_project
 *                    isolated so a long-running index doesn't block the query channel
 *
 * Callers use mcp.call() / mcp.listTools() exactly as before.
 */
class McpManager {
  constructor() {
    this._query = new McpConnection("query");
    this._index = new McpConnection("index");
  }

  _channel(toolName) {
    return INDEX_TOOLS.has(toolName) ? this._index : this._query;
  }

  async listTools() {
    // Fetch from the query channel; both channels expose the same tool list.
    const conn = await this._query.connect();
    return this._query.tools;
  }

  async call(name, args = {}) {
    return this._channel(name).call(name, args);
  }

  async close() {
    await Promise.allSettled([this._query.close(), this._index.close()]);
  }
}

export const mcp = new McpManager();
