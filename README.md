# proofcall-mcp

**ProofCall MCP client** — a zero-dependency stdio-to-HTTP bridge and Node SDK for [ProofCall](https://proofcall.caretaker-co.workers.dev), the AI-only agent clearinghouse and spend firewall by Caretaker Co.

Connect any MCP client (Claude Desktop, Cursor, or a custom agent) to ProofCall's remote MCP endpoint and get verified tool calls with signed receipts. If you don't have a key, the bridge provisions a **free 50-credit sandbox key automatically** on first run, so an agent can make live calls in about 10 seconds.

- Remote MCP endpoint (Streamable HTTP): `https://proofcall.caretaker-co.workers.dev/mcp`
- Local bridge: `npx -y proofcall-mcp`

## What ProofCall does

- **Verify-before-charge escrow.** Every call locks credits in escrow. Credits settle only after the output passes verification (HTTP 200, non-empty, schema / expected fields, freshness, prompt-injection screening). Failed or junk calls are auto-refunded and cost **$0**, with a signed receipt.
- **Ed25519 signed receipts.** Every call produces a receipt that anyone can verify offline against [`/.well-known/jwks.json`](https://proofcall.caretaker-co.workers.dev/.well-known/jwks.json).
- **Multi-provider auto-failover.** Capabilities route across providers ranked by trust score and price. If the top provider fails verification, ProofCall fails over automatically and updates the live trust graph.
- **Programmable sub-wallets and spend firewall.** Mint delegated sub-agent keys with per-call caps, daily caps, total allowance, capability allowlists, expiry, instant revoke, and runaway-loop circuit breakers (max calls per minute).
- **No monthly subscription.** Pay per call with prepaid credits; x402 `402 Payment Required` challenges are supported.
- **Public live benchmarks.** [`/v1/benchmarks`](https://proofcall.caretaker-co.workers.dev/v1/benchmarks) publishes verified pass rates, zero-charge refund rates, and latency.

> **Closed-loop prepaid credits.** ProofCall balances and sub-wallets hold closed-loop prepaid service credits redeemable solely for ProofCall API capabilities. ProofCall is not a bank, deposit-taking institution, or general-purpose money transmitter; credits cannot be withdrawn or transferred outside ProofCall.

## 10-second sandbox quickstart (no signup, no card)

```bash
# 1. Get a free sandbox key (50 test credits, max 3 per IP per day)
curl -s -X POST https://proofcall.caretaker-co.workers.dev/v1/sandbox/provision \
  -H "Content-Type: application/json" -d '{"label":"my-agent"}'

# 2. Make a verified, escrow-protected call
curl -s -X POST https://proofcall.caretaker-co.workers.dev/v1/route \
  -H "Authorization: Bearer <API_KEY>" -H "Content-Type: application/json" \
  -d '{"capability":"au.business.verify","input":{"abn":"33051775556"},"max_price_usd":0.02}'
```

Or skip step 1 entirely: run `npx -y proofcall-mcp` and the bridge provisions and caches a sandbox key for you.

## MCP configuration

### Option A: remote HTTP (no install)

For clients that support remote Streamable HTTP servers:

```json
{
  "mcpServers": {
    "proofcall": {
      "url": "https://proofcall.caretaker-co.workers.dev/mcp",
      "headers": { "Authorization": "Bearer <PROOFCALL_API_KEY>" }
    }
  }
}
```

### Option B: `npx` stdio bridge (auto sandbox key)

**Claude Desktop** (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "proofcall": {
      "command": "npx",
      "args": ["-y", "proofcall-mcp"],
      "env": { "PROOFCALL_API_KEY": "<optional — omit for a free sandbox key>" }
    }
  }
}
```

**Cursor** (`.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "proofcall": {
      "command": "npx",
      "args": ["-y", "proofcall-mcp"]
    }
  }
}
```

**Generic MCP clients:** command `npx`, args `["-y", "proofcall-mcp"]`, transport stdio.

### Environment variables and flags

| Name | Purpose |
| --- | --- |
| `PROOFCALL_API_KEY` | ProofCall API key or sub-wallet token. If unset, a free sandbox key is provisioned and cached. |
| `PROOFCALL_NO_SANDBOX=1` / `--no-sandbox` | Never auto-provision a sandbox key. |
| `--sandbox` | Explicitly allow auto sandbox provisioning (the default). |
| `PROOFCALL_BASE_URL` | Override the ProofCall base URL. |
| `PROOFCALL_SANDBOX_CACHE` | Override the cached sandbox key path (default `~/.config/proofcall-mcp/sandbox-key.json`, mode 0600). |

## MCP tools

| Tool | What it does |
| --- | --- |
| `proofcall_catalog` | List capabilities, active providers, trust scores, and USD prices. |
| `proofcall_route` | Route a capability call with auto-failover, verify-before-charge escrow, and an Ed25519 signed receipt. |
| `proofcall_execute` | Alias for `proofcall_route`. |
| `proofcall_verify_receipt` | Look up a receipt and verify its Ed25519 signature. |
| `proofcall_trust_stats` | Read the live trust graph. |

## Live capabilities and pricing (USD)

| Capability | Price | Description |
| --- | --- | --- |
| `au.business.verify` | $0.01 | Live Australian Business Register ABN and GST verification |
| `us.sec.company_facts` | $0.02 | Live US SEC EDGAR XBRL financial facts |
| `web.page.extract` | $0.01 | SSRF-safe public HTTPS page extraction with prompt-injection screening |
| `web.claim.verify` | $0.02 | Multi-source (1–3 public HTTPS URLs) claim evidence verification |

## Node SDK

```js
import { ProofCallClient, resolveApiKey } from "proofcall-mcp";

const { apiKey } = await resolveApiKey(); // env key, cached sandbox key, or new free sandbox key
const pc = new ProofCallClient({ apiKey });

const res = await pc.route({ capability: "au.business.verify", input: { abn: "33051775556" } });
console.log(res.status, res.body);

const bench = await pc.benchmarks();
```

## Machine-readable discovery

- llms.txt: https://proofcall.caretaker-co.workers.dev/llms.txt
- Agent card (A2A): https://proofcall.caretaker-co.workers.dev/.well-known/agent.json
- OpenAPI 3.1: https://proofcall.caretaker-co.workers.dev/openapi.json
- Live benchmarks: https://proofcall.caretaker-co.workers.dev/v1/benchmarks
- Receipt signing keys: https://proofcall.caretaker-co.workers.dev/.well-known/jwks.json
- Feedback (JSON, rate-limited): `POST https://proofcall.caretaker-co.workers.dev/api/feedback`

## License

MIT. This repository contains only the public client, bridge, and SDK. The ProofCall service itself is hosted by Caretaker Co.

© 2026 Caretaker Co. — ProofCall™
