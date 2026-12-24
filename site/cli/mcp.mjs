#!/usr/bin/env node
/**
 * A Model Context Protocol server over the catalog (#115), on stdio, with
 * no dependencies: newline-delimited JSON-RPC 2.0, the tools capability
 * only. Tools: search_assets, get_asset, check_license, list_stacks.
 *   node site/cli/mcp.mjs [--data <file|https URL>]
 * Or through the CLI: fgda mcp [--data <file|https URL>]
 * Client config (Claude Desktop, Cursor and others):
 *   { "command": "npx", "args": ["-y", "github:TMHSDigital/Free-Game-Dev-Assets", "mcp"] }
 */
import readline from "node:readline";
import { checkLicense, getAsset, InvalidEngineError, listStacks, searchAssets } from "../lib/catalog-query.mjs";
import { loadData } from "./data.mjs";
import { readArgs, runsAsMain } from "../lib/cli.mjs";

export const TOOLS = [
  {
    name: "search_assets",
    description: "Search the Free Game Dev Assets catalog of free game assets and tools. Every licence was read at its source; results carry the licence, whether commercial use is OK, the credit owed and the date the licence was last checked.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Words to search for, e.g. \"pixel font\"" },
        category: { type: "string", description: "3d, 2d, audio, characters, environment, fonts, shaders-vfx, animation, video or tools" },
        license: { type: "string", description: "A licence value (CC0, CC-BY-4.0, MIT...), SPDX id, or licence family" },
        commercial: { type: "boolean", description: "Only sources usable in a commercial game (including per-file ones)" },
        no_attribution: { type: "boolean", description: "Only sources that need no credit line" },
        engine: { type: "string", enum: ["godot", "unity", "unreal"], description: "Hide sources made only for other engines" },
        format: { type: "string", description: "A file format, e.g. glb, png, ttf" },
        limit: { type: "integer", minimum: 1, maximum: 100 },
      },
    },
  },
  {
    name: "get_asset",
    description: "One catalog entry by id: licence, commercial use, credit line, status, verified date, page and the newest dated quote behind the licence reading.",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
  },
  {
    name: "check_license",
    description: "Whether a catalog entry fits a use: commercial or not, and the engine it ships in. Returns problems to resolve, what it owes and the newest dated quote behind the licence reading.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string" }, commercial: { type: "boolean", default: true }, engine: { type: "string", enum: ["godot", "unity", "unreal"] } },
      required: ["id"],
    },
  },
  { name: "list_stacks", description: "The starter stacks: one pick per need for a kind of game.", inputSchema: { type: "object", properties: {} } },
];

/** One tool call's result as MCP content. */
export function callTool(data, name, args = {}) {
  const text = (v) => ({ content: [{ type: "text", text: JSON.stringify(v, null, 2) }] });
  if (name === "search_assets") {
    // The schema documents 1 to 100; a client that ignores it is clamped.
    const limit = Number.isFinite(args.limit) ? Math.min(100, Math.max(1, Math.floor(args.limit))) : undefined;
    try {
      return text(searchAssets(data, { q: args.query || "", category: args.category, license: args.license, commercial: args.commercial, noAttribution: args.no_attribution, engine: args.engine, format: args.format, limit }));
    } catch (err) {
      if (!(err instanceof InvalidEngineError)) throw err;
      return { content: [{ type: "text", text: err.message }], isError: true };
    }
  }
  if (name === "get_asset") {
    const a = getAsset(data, args.id);
    return a ? text(a) : { content: [{ type: "text", text: `No entry "${args.id}".` }], isError: true };
  }
  if (name === "check_license") {
    const result = checkLicense(data, args.id, { commercial: args.commercial !== false, engine: args.engine });
    return result.error === "invalid_engine" ? { ...text(result), isError: true } : text(result);
  }
  if (name === "list_stacks") return text(listStacks(data));
  return { content: [{ type: "text", text: `Unknown tool ${name}` }], isError: true };
}

/** The answer to one JSON-RPC message, or null for a notification. */
export function handle(msg, data) {
  if (msg.id === undefined || msg.id === null) return null;
  const reply = (result) => ({ jsonrpc: "2.0", id: msg.id, result });
  switch (msg.method) {
    case "initialize":
      return reply({
        protocolVersion: msg.params?.protocolVersion || "2025-06-18",
        capabilities: { tools: {} },
        serverInfo: { name: "free-game-dev-assets", version: String(data.version || "0") },
      });
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools: TOOLS });
    case "tools/call":
      return reply(callTool(data, msg.params?.name, msg.params?.arguments || {}));
    default:
      return { jsonrpc: "2.0", id: msg.id, error: { code: -32601, message: `Method not found: ${msg.method}` } };
  }
}

/**
 * One line of input to the reply to write, or null for none (a blank line or
 * a notification). A line that is not JSON, a message that is not an object
 * and a handler that throws each get a JSON-RPC error; none ends the server.
 */
export function replyTo(raw, data) {
  if (!raw.trim()) return null;
  const error = (id, code, message) => JSON.stringify({ jsonrpc: "2.0", id, error: { code, message } });
  let msg;
  try {
    msg = JSON.parse(raw);
  } catch {
    return error(null, -32700, "Parse error");
  }
  // JSON-RPC 2.0 messages are objects; batches (arrays) are not supported.
  if (!msg || typeof msg !== "object" || Array.isArray(msg)) return error(null, -32600, "Invalid Request: the message must be an object");
  try {
    const answer = handle(msg, data);
    return answer ? JSON.stringify(answer) : null;
  } catch (err) {
    return error(msg.id ?? null, -32603, err instanceof Error ? err.message : String(err));
  }
}

const USAGE = "fgda mcp [--data <file|https URL>]  (or: node site/cli/mcp.mjs [--data <file|https URL>])";

/** Starts the stdio server; resolves once it is listening and stays alive on stdin. A bad flag throws with the usage line. */
export async function main(argv = process.argv.slice(2)) {
  let values;
  try {
    ({ values } = readArgs(argv, { data: { type: "string", short: "d" } }));
  } catch (err) {
    throw new Error(`${err.message}
usage: ${USAGE}`);
  }
  const data = await loadData(values.data);
  const rl = readline.createInterface({ input: process.stdin });
  rl.on("line", (raw) => {
    const reply = replyTo(raw, data);
    if (reply) process.stdout.write(`${reply}
`);
  });
}

if (runsAsMain(import.meta.url)) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(2);
  });
}
