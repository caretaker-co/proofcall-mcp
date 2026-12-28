// ProofCall TypeScript/Node SDK — thin client for https://proofcall.caretaker-co.workers.dev
// © 2026 Caretaker Co. — ProofCall™

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, dirname } from "node:path";

export const PROOFCALL_BASE_URL = (process.env.PROOFCALL_BASE_URL || "https://proofcall.caretaker-co.workers.dev").replace(/\/+$/, "");
export const PROOFCALL_MCP_URL = PROOFCALL_BASE_URL + "/mcp";

export function sandboxCachePath() {
  if (process.env.PROOFCALL_SANDBOX_CACHE) return process.env.PROOFCALL_SANDBOX_CACHE;
  const base = process.env.XDG_CONFIG_HOME || join(homedir(), ".config");
  return join(base, "proofcall-mcp", "sandbox-key.json");
}

function readCachedSandboxKey() {
  try {
    const j = JSON.parse(readFileSync(sandboxCachePath(), "utf8"));
    if (j && typeof j.api_key === "string" && j.base_url === PROOFCALL_BASE_URL) return j.api_key;
  } catch {}
  return null;
}

function cacheSandboxKey(apiKey, keyId) {
  try {
    const p = sandboxCachePath();
    mkdirSync(dirname(p), { recursive: true, mode: 0o700 });
    writeFileSync(p, JSON.stringify({ base_url: PROOFCALL_BASE_URL, api_key: apiKey, key_id: keyId ?? null, cached_at: new Date().toISOString() }), { mode: 0o600 });
  } catch {}
}

/** Mint a free 50-credit sandbox key (rate-limited to 3 per IP per day by the server). */
export async function provisionSandbox(label = "proofcall-mcp") {
  const res = await fetch(PROOFCALL_BASE_URL + "/v1/sandbox/provision", {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": "proofcall-mcp" },
    body: JSON.stringify({ label }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(`Sandbox provisioning failed (HTTP ${res.status}): ${body.error || body.message || "unknown"}`);
    err.status = res.status;
    err.body = body;
    throw err;
  }
  return body;
}

function findKey(obj) {
  if (!obj || typeof obj !== "object") return null;
  for (const k of ["api_key", "key", "token", "sandbox_key"]) {
    if (typeof obj[k] === "string" && obj[k].length > 8) return obj[k];
  }
  for (const v of Object.values(obj)) {
    if (v && typeof v === "object") {
      const f = findKey(v);
      if (f) return f;
    }
  }
  return null;
}

/**
 * Resolve the API key to use:
 *  1. explicit argument, 2. PROOFCALL_API_KEY env,
 *  3. cached sandbox key, 4. freshly provisioned sandbox key (unless sandbox=false).
 */
export async function resolveApiKey({ apiKey, sandbox = true, log = () => {} } = {}) {
  if (apiKey) return { apiKey, source: "argument" };
  if (process.env.PROOFCALL_API_KEY) return { apiKey: process.env.PROOFCALL_API_KEY, source: "env" };
  if (!sandbox || process.env.PROOFCALL_NO_SANDBOX === "1") return { apiKey: null, source: "none" };
  const cached = readCachedSandboxKey();
  if (cached) return { apiKey: cached, source: "cached-sandbox" };
  try {
    const body = await provisionSandbox();
    const key = findKey(body);
    if (key) {
      cacheSandboxKey(key, body.key_id || body.id);
      log("proofcall-mcp: provisioned a free 50-credit sandbox key (cached at " + sandboxCachePath() + ")");
      return { apiKey: key, source: "new-sandbox" };
    }
    log("proofcall-mcp: sandbox response did not contain an API key");
  } catch (e) {
    log("proofcall-mcp: " + e.message + " — continuing without a key (catalog/trust tools still work)");
  }
  return { apiKey: null, source: "none" };
}

async function request(path, { method = "GET", apiKey, body, idempotencyKey, baseUrl } = {}) {
  const headers = { Accept: "application/json", "User-Agent": "proofcall-mcp" };
  if (apiKey) headers.Authorization = "Bearer " + apiKey;
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const root = (baseUrl || PROOFCALL_BASE_URL).replace(/\/+$/, "");
  const res = await fetch(root + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text }; }
  return { status: res.status, ok: res.ok, body: json };
}

export class ProofCallClient {
  constructor({ apiKey, baseUrl } = {}) {
    this.apiKey = apiKey || process.env.PROOFCALL_API_KEY || null;
    this.baseUrl = (baseUrl || PROOFCALL_BASE_URL).replace(/\/+$/, "");
  }
  route(payload, { idempotencyKey } = {}) { return request("/v1/route", { method: "POST", apiKey: this.apiKey, body: payload, idempotencyKey, baseUrl: this.baseUrl }); }
  execute(payload, { idempotencyKey } = {}) { return request("/v1/execute", { method: "POST", apiKey: this.apiKey, body: payload, idempotencyKey, baseUrl: this.baseUrl }); }
  /** Flagship #1: Spend-Capped External API & Tool Firewall Proxy ($0.01) */
  guardedCall(input, { maxPriceUsd = 0.02, idempotencyKey } = {}) { return this.route({ capability: "proxy.guarded_call", input, max_price_usd: maxPriceUsd }, { idempotencyKey }); }
  /** Flagship #2: One-Call Multi-Source Company & Domain KYB Verification ($0.03) */
  kybVendorCheck(input, { maxPriceUsd = 0.05, idempotencyKey } = {}) { return this.route({ capability: "kyb.vendor_check", input, max_price_usd: maxPriceUsd }, { idempotencyKey }); }
  account() { return request("/v1/account", { apiKey: this.apiKey }); }
  receipt(receiptId) { return request("/v1/receipts/" + encodeURIComponent(receiptId)); }
  benchmarks() { return request("/v1/benchmarks"); }
  trust() { return request("/v1/trust"); }
  createSubWallet(payload) { return request("/v1/wallets/sub", { method: "POST", apiKey: this.apiKey, body: payload }); }
  jwks() { return request("/.well-known/jwks.json"); }
  /** Send a raw JSON-RPC message to the remote MCP endpoint. */
  async mcp(message) {
    const headers = { "Content-Type": "application/json", Accept: "application/json, text/event-stream", "User-Agent": "proofcall-mcp" };
    if (this.apiKey) headers.Authorization = "Bearer " + this.apiKey;
    const res = await fetch(this.baseUrl + "/mcp", { method: "POST", headers, body: JSON.stringify(message) });
    const text = await res.text();
    if (!text) return { status: res.status, body: null };
    return { status: res.status, body: JSON.parse(text) };
  }
}

export default ProofCallClient;
