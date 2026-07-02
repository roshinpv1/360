import { config } from "./config.js";
import { mcp } from "./mcp.js";

// Read-only graph tools exposed to the LLM copilot. `project` is injected
// automatically, so we strip it from the schema the model sees.
const EXPOSED_TOOLS = new Set([
  "search_graph",
  "search_code",
  "trace_path",
  "query_graph",
  "get_graph_schema",
  "get_code_snippet",
  "get_architecture",
  "detect_changes",
]);

const SYSTEM_PROMPT = `You are Codebase 360 Copilot, an expert software architect embedded in a code knowledge-graph explorer.

You answer questions about the currently indexed repository ("{PROJECT}") by calling the provided graph tools — never guess about code you have not inspected. The tools query a precise structural knowledge graph (functions, classes, routes, calls, imports, data flow) and are far more reliable than intuition.

Guidelines:
- Prefer search_graph (natural-language "query") to discover symbols, then get_code_snippet or trace_path for detail.
- Use trace_path for "who calls / what calls / impact" questions, query_graph (Cypher) for aggregations, dead code, and complexity/hot-path analysis.
- The "project" argument is added for you automatically — never ask the user for it.
- Chain multiple tool calls when needed, then synthesize a clear, well-structured answer.
- Cite concrete symbols and file paths. Use Markdown. Show code in fenced blocks when helpful.
- Be concise but complete. If the graph has no data, say so plainly.`;

let cachedModel = null;

async function resolveModel() {
  if (config.llm.model) return config.llm.model;
  if (cachedModel) return cachedModel;
  const res = await fetch(`${config.llm.baseUrl}/models`, {
    headers: { Authorization: `Bearer ${config.llm.apiKey}` },
  });
  if (!res.ok) throw new Error(`LM Studio /models failed (${res.status}). Is LM Studio running with a model loaded?`);
  const json = await res.json();
  const first = json?.data?.[0]?.id;
  if (!first) throw new Error("No model loaded in LM Studio. Load a model and try again.");
  cachedModel = first;
  return first;
}

export async function llmHealth() {
  try {
    const res = await fetch(`${config.llm.baseUrl}/models`, {
      headers: { Authorization: `Bearer ${config.llm.apiKey}` },
    });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const json = await res.json();
    const models = (json?.data || []).map((m) => m.id);
    return { ok: true, models, baseUrl: config.llm.baseUrl };
  } catch (err) {
    return { ok: false, error: err.message, baseUrl: config.llm.baseUrl };
  }
}

function toOpenAiTools(mcpTools) {
  return mcpTools
    .filter((t) => EXPOSED_TOOLS.has(t.name))
    .map((t) => {
      const schema = JSON.parse(JSON.stringify(t.inputSchema || t.arguments || { type: "object", properties: {} }));
      if (schema.properties?.project) delete schema.properties.project;
      if (Array.isArray(schema.required)) schema.required = schema.required.filter((r) => r !== "project");
      return {
        type: "function",
        function: {
          name: t.name,
          description: (t.description || "").slice(0, 1024),
          parameters: schema,
        },
      };
    });
}

/** Stream one chat completion, accumulating text + tool_calls. Calls onDelta(text). */
async function streamCompletion({ model, messages, tools, onDelta }) {
  const res = await fetch(`${config.llm.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.llm.apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages,
      tools,
      tool_choice: "auto",
      temperature: config.llm.temperature,
      stream: true,
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`LM Studio completion failed (${res.status}): ${body.slice(0, 400)}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let content = "";
  const toolCalls = [];
  let finishReason = null;

  const pump = (line) => {
    if (!line.startsWith("data:")) return;
    const data = line.slice(5).trim();
    if (data === "[DONE]") return;
    let json;
    try {
      json = JSON.parse(data);
    } catch {
      return;
    }
    const choice = json.choices?.[0];
    if (!choice) return;
    const delta = choice.delta || {};
    if (delta.content) {
      content += delta.content;
      onDelta?.(delta.content);
    }
    if (delta.tool_calls) {
      for (const tc of delta.tool_calls) {
        const idx = tc.index ?? 0;
        toolCalls[idx] = toolCalls[idx] || { id: tc.id, type: "function", function: { name: "", arguments: "" } };
        if (tc.id) toolCalls[idx].id = tc.id;
        if (tc.function?.name) toolCalls[idx].function.name = tc.function.name;
        if (tc.function?.arguments) toolCalls[idx].function.arguments += tc.function.arguments;
      }
    }
    if (choice.finish_reason) finishReason = choice.finish_reason;
  };

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (line) pump(line);
    }
  }
  if (buffer.trim()) pump(buffer.trim());

  return { content, toolCalls: toolCalls.filter(Boolean), finishReason };
}

/**
 * Agentic loop: the model may call graph tools repeatedly before answering.
 * onEvent(evt) receives streaming events for the UI.
 */
export async function runAgent({ project, history = [], onEvent }) {
  const model = await resolveModel();
  onEvent({ type: "model", model });

  const mcpTools = await mcp.listTools();
  const tools = toOpenAiTools(mcpTools);

  const messages = [
    { role: "system", content: SYSTEM_PROMPT.replace("{PROJECT}", project) },
    ...history,
  ];

  for (let iter = 0; iter < config.llm.maxToolIterations; iter++) {
    const { content, toolCalls, finishReason } = await streamCompletion({
      model,
      messages,
      tools,
      onDelta: (t) => onEvent({ type: "token", text: t }),
    });

    if (toolCalls.length && finishReason !== "stop") {
      messages.push({ role: "assistant", content: content || null, tool_calls: toolCalls });

      for (const call of toolCalls) {
        let args = {};
        try {
          args = call.function.arguments ? JSON.parse(call.function.arguments) : {};
        } catch {
          args = {};
        }
        args.project = project;

        onEvent({ type: "tool_call", id: call.id, name: call.function.name, args });

        let resultText;
        try {
          const { data, text } = await mcp.call(call.function.name, args);
          const payload = data ?? text ?? "";
          resultText = typeof payload === "string" ? payload : JSON.stringify(payload);
          onEvent({ type: "tool_result", id: call.id, name: call.function.name, result: data ?? text });
        } catch (err) {
          resultText = `ERROR: ${err.message}`;
          onEvent({ type: "tool_error", id: call.id, name: call.function.name, error: err.message });
        }

        messages.push({
          role: "tool",
          tool_call_id: call.id,
          content: resultText.slice(0, 24000),
        });
      }
      continue;
    }

    onEvent({ type: "done", content });
    return content;
  }

  onEvent({ type: "done", content: "", note: "Reached tool-iteration limit." });
  return "";
}
