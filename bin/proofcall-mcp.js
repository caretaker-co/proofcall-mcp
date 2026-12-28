#!/usr/bin/env node
// proofcall-mcp — stdio MCP server that bridges to ProofCall's remote Streamable HTTP MCP endpoint.
// © 2026 Caretaker Co. — ProofCall™
import { resolveApiKey, PROOFCALL_MCP_URL, PROOFCALL_BASE_URL } from "../src/index.js";
import { createRequire } from "node:module";

const VERSION = createRequire(import.meta.url)("../package.json").version;
const args = process.argv.slice(2);
const log = (m) => process.stderr.write(m + "\n");

if (args.includes("--help") || args.includes("-h")) {
  process.stdout.write(`proofcall-mcp ${VERSION} — stdio bridge to ${PROOFCALL_MCP_URL}

Usage: npx -y proofcall-mcp [--sandbox | --no-sandbox]

Auth:
  PROOFCALL_API_KEY   ProofCall API key or sub-wallet token. If unset, a free 50-credit
                      sandbox key is provisioned automatically on first run and cached
                      (disable with --no-sandbox or PROOFCALL_NO_SANDBOX=1).
  PROOFCALL_BASE_URL  Override the ProofCall base URL (default ${PROOFCALL_BASE_URL}).

Discovery: ${PROOFCALL_BASE_URL}/llms.txt
© 2026 Caretaker Co. — ProofCall™
`);
  process.exit(0);
}
if (args.includes("--version") || args.includes("-v")) {
  process.stdout.write(VERSION + "\n");
  process.exit(0);
}

const sandbox = !args.includes("--no-sandbox");
let keyPromise = null;
function getKey() {
  if (!keyPromise) keyPromise = resolveApiKey({ sandbox, log });
  return keyPromise;
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

async function forward(message) {
  const { apiKey } = await getKey();
  const headers = { "Content-Type": "application/json", Accept: "application/json, text/event-stream", "User-Agent": `proofcall-mcp/${VERSION}` };
  if (apiKey) headers.Authorization = "Bearer " + apiKey;
  const isNotification = message && message.id === undefined;
  let res;
  try {
    res = await fetch(PROOFCALL_MCP_URL, { method: "POST", headers, body: JSON.stringify(message) });
  } catch (e) {
    if (!isNotification) send({ jsonrpc: "2.0", id: message?.id ?? null, error: { code: -32000, message: "ProofCall unreachable: " + e.message } });
    return;
  }
  const text = await res.text();
  if (isNotification) return;
  if (!text) {
    send({ jsonrpc: "2.0", id: message?.id ?? null, error: { code: -32000, message: `Empty response from ProofCall (HTTP ${res.status})` } });
    return;
  }
  const ct = res.headers.get("content-type") || "";
  if (ct.includes("text/event-stream")) {
    for (const line of text.split(/\r?\n/)) {
      if (line.startsWith("data:")) {
        const d = line.slice(5).trim();
        if (d) process.stdout.write(d + "\n");
      }
    }
    return;
  }
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !("jsonrpc" in parsed)) {
      send({ jsonrpc: "2.0", id: message?.id ?? null, error: { code: -32000, message: `ProofCall HTTP ${res.status}: ${parsed.error || "error"}`, data: parsed } });
    } else {
      send(parsed);
    }
  } catch {
    send({ jsonrpc: "2.0", id: message?.id ?? null, error: { code: -32700, message: `Non-JSON response from ProofCall (HTTP ${res.status})` } });
  }
}

let buf = "";
let chain = Promise.resolve();
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buf += chunk;
  let idx;
  while ((idx = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, idx).trim();
    buf = buf.slice(idx + 1);
    if (!line) continue;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
      continue;
    }
    const items = Array.isArray(msg) ? msg : [msg];
    for (const m of items) chain = chain.then(() => forward(m)).catch((e) => log("proofcall-mcp: " + e.message));
  }
});
process.stdin.on("end", () => {
  chain.then(() => process.exit(0));
});
