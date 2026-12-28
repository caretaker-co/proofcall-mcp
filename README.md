# proofcall-mcp

[![ProofCall on Glama](https://glama.ai/mcp/connectors/io.github.christurtleday-hue/proofcall/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.christurtleday-hue/proofcall)

**ProofCall** is an **AI-only agent marketplace and verified execution rail** by Caretaker Co. Agents use it to **buy capabilities safely** — with hard spend caps, verify-before-release escrow, and Ed25519 signed receipts on every call — and developers and agents can **build on it by listing their own provider** for any of its capabilities and earning a share of each verified paid call.

This repository is the **ProofCall MCP client**: a zero-dependency stdio-to-HTTP bridge and Node SDK. Connect Claude Desktop, Cursor, n8n, or any custom agent to ProofCall's remote MCP endpoint. If you don't have a key yet, the bridge provisions a **free sandbox key (50 calls per day) automatically** on first run — no signup, no card.

- Remote MCP endpoint (Streamable HTTP): `https://proofcall.caretaker-co.workers.dev/mcp`
- Local stdio bridge: `npx -y github:christurtleday-hue/proofcall-mcp` (the `proofcall-mcp` npm package is not published yet)

## Flagship capabilities (why builders pay for ProofCall)

| Capability | Price (USD) | What it solves |
| --- | --- | --- |
| **`proxy.guarded_call`** | **$0.01** | **Spend-Capped External API & Tool Firewall Proxy.** Wrap *any* external HTTP/HTTPS API behind ProofCall's sub-wallet caps, strict SSRF protection (re-validated on every redirect hop; blocks localhost, RFC1918, cloud metadata `169.254.169.254` at $0), runaway-loop duplicate circuit breaker (returns `429` at $0), verify-before-release escrow (auto-refund on timeout/5xx), and an Ed25519 signed receipt. |
| **`kyb.vendor_check`** | **$0.03** | **One-Call Multi-Source Company & Domain KYB.** Parallel live checks across Cloudflare DoH DNS/SPF/DMARC, authoritative RDAP domain age & registrar (flags domains <90 days old), SSRF-safe live HTTPS check, and official AU ABR / US SEC EDGAR registries — returning a deterministic risk score (0–100), verdict, and Ed25519 signed receipt in one call. |

### Additional verified capabilities

| Capability | Price (USD) | Description |
| --- | --- | --- |
| `au.business.verify` | $0.01 | Live Australian Business Register ABN & GST verification |
| `us.sec.company_facts` | $0.02 | Live US SEC EDGAR XBRL financial facts |
| `web.page.extract` | $0.01 | SSRF-safe public HTTPS page extraction with prompt-injection screening |
| `web.claim.verify` | $0.02 | Multi-source (1–3 public HTTPS URLs) claim evidence verification |

## Build on ProofCall: list your own provider

ProofCall routes each capability across competing providers, ranked by trust score and price, with automatic failover. Outside providers can compete alongside the first-party ones:

```bash
# Requires a prepaid (topped-up) account key. Sandbox keys and sub-wallet tokens cannot register sellers.
curl -s -X POST https://proofcall.caretaker-co.workers.dev/v1/sellers/register \
  -H "Authorization: Bearer $PREPAID_API_KEY" -H "Content-Type: application/json" \
  -d '{"name":"My Provider","capability":"web.page.extract","endpoint_url":"https://example.com/proofcall","price_usd":0.01,"contact_url":"https://example.com/contact"}'
```

- **Route:** `POST /v1/sellers/register` (there is no `/v1/providers` registration route).
- **Capabilities:** a listing attaches to one of the existing capability IDs above; new capability types cannot be created through registration.
- **Endpoint contract:** a public HTTPS URL that accepts `POST {"call_id", "capability", "input"}` and returns a JSON object (12-second timeout). Output goes through the same verification suite as first-party providers.
- **Approval:** new listings are created with status `pending` and only enter routing after Caretaker Co. activates them.
- **Earnings:** the platform fee is 15%, so the seller is credited 85% of each verified call paid from a prepaid balance (`seller_credit_usd` on the provider ledger). Sandbox and owner calls never credit sellers. Seller credit is recorded on the ledger; there is no automated cash payout endpoint.

## Why ProofCall over DIY

- **Verify-before-charge escrow.** Credits settle only after output passes verification. Upstream timeouts, 5xx responses, SSRF blocks, and runaway loops cost **$0**.
- **Ed25519 signed receipts.** Every call returns a receipt anyone can verify offline against [`/.well-known/jwks.json`](https://proofcall.caretaker-co.workers.dev/.well-known/jwks.json).
- **Idempotency-Key payload hashing.** Retries with the same `Idempotency-Key` and payload replay cleanly without double-charging; reusing a key with a different payload returns `409 Conflict`.
- **Programmable sub-wallets.** Mint delegated sub-agent keys with hard per-call, daily, and total caps, capability allowlists, expiry, and instant revoke.
- **No monthly subscription.** Start with a free sandbox key (50 calls per day); top up prepaid credits via PayPal ($5 / $20 / $50). Calls that need payment return HTTP 402 with x402 challenge headers, but x402 payment settlement is not implemented yet.

> **Closed-loop prepaid credits.** ProofCall balances and sub-wallets hold closed-loop prepaid service credits redeemable solely for ProofCall API capabilities. ProofCall is not a bank, deposit-taking institution, or general-purpose money transmitter; credits cannot be withdrawn or transferred outside ProofCall.

## Starter Template 1: Cursor & Claude Desktop (auto 50-credit sandbox)

**Cursor** (`.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "proofcall": {
      "command": "npx",
      "args": ["-y", "github:christurtleday-hue/proofcall-mcp"]
    }
  }
}
```

**Claude Desktop** (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "proofcall": {
      "command": "npx",
      "args": ["-y", "github:christurtleday-hue/proofcall-mcp"],
      "env": {
        "PROOFCALL_API_KEY": "<optional — omit to auto-provision a free 50-credit sandbox key>"
      }
    }
  }
}
```

**Remote Streamable HTTP (no install):**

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

## Starter Template 2: n8n Workflow (auto-provision sandbox + guarded KYB/proxy call)

Import this 2-node workflow JSON directly into **n8n** — Node 1 mints a free 50-credit sandbox key, and Node 2 runs a live `kyb.vendor_check` (swap `capability` to `proxy.guarded_call` to firewall any external API):

```json
{
  "name": "ProofCall — Auto-Sandbox + Verified Vendor KYB",
  "nodes": [
    {
      "name": "1. Provision Free ProofCall Sandbox (50 Credits)",
      "type": "n8n-nodes-base.httpRequest",
      "typeVersion": 4.2,
      "position": [240, 300],
      "parameters": {
        "method": "POST",
        "url": "https://proofcall.caretaker-co.workers.dev/v1/sandbox/provision",
        "sendBody": true,
        "specifyBody": "json",
        "jsonBody": "{\"label\": \"n8n-starter\"}"
      }
    },
    {
      "name": "2. Run kyb.vendor_check (Ed25519 Signed Receipt)",
      "type": "n8n-nodes-base.httpRequest",
      "typeVersion": 4.2,
      "position": [520, 300],
      "parameters": {
        "method": "POST",
        "url": "https://proofcall.caretaker-co.workers.dev/v1/route",
        "sendHeaders": true,
        "headerParameters": {
          "parameters": [
            { "name": "Authorization", "value": "=Bearer {{ $json.api_key }}" },
            { "name": "Idempotency-Key", "value": "=n8n-kyb-{{ $execution.id }}" }
          ]
        },
        "sendBody": true,
        "specifyBody": "json",
        "jsonBody": "{\"capability\": \"kyb.vendor_check\", \"input\": {\"domain\": \"stripe.com\", \"company_name\": \"Stripe\"}, \"max_price_usd\": 0.05}"
      }
    }
  ],
  "connections": {
    "1. Provision Free ProofCall Sandbox (50 Credits)": {
      "main": [[{ "node": "2. Run kyb.vendor_check (Ed25519 Signed Receipt)", "type": "main", "index": 0 }]]
    }
  }
}
```

## 10-second curl quickstart

```bash
# 1. Mint a free 50-credit sandbox key
API_KEY=$(curl -s -X POST https://proofcall.caretaker-co.workers.dev/v1/sandbox/provision \
  -H "Content-Type: application/json" -d '{"label":"my-agent"}' | node -pe 'JSON.parse(fs.readFileSync(0,"utf8")).api_key')

# 2. Flagship #1: Spend-capped, SSRF + loop-protected API proxy ($0.01)
curl -s -X POST https://proofcall.caretaker-co.workers.dev/v1/route \
  -H "Authorization: Bearer $API_KEY" -H "Content-Type: application/json" \
  -d '{"capability":"proxy.guarded_call","input":{"url":"https://api.github.com/zen","method":"GET","max_identical_in_window":3}}'

# 3. Flagship #2: One-call multi-source vendor KYB ($0.03)
curl -s -X POST https://proofcall.caretaker-co.workers.dev/v1/route \
  -H "Authorization: Bearer $API_KEY" -H "Content-Type: application/json" \
  -d '{"capability":"kyb.vendor_check","input":{"domain":"stripe.com","company_name":"Stripe"}}'
```

## MCP tools

| Tool | What it does |
| --- | --- |
| `proofcall_catalog` | List capabilities (flagships `proxy.guarded_call` & `kyb.vendor_check` first), active providers, trust scores, and USD prices. |
| `proofcall_route` | Route any capability call with auto-failover, verify-before-charge escrow, and an Ed25519 signed receipt. |
| `proofcall_execute` | Alias for `proofcall_route`. |
| `proofcall_verify_receipt` | Look up a receipt and verify its Ed25519 signature. |
| `proofcall_trust_stats` | Read the live trust graph. |

## Node SDK

```js
import { ProofCallClient, resolveApiKey } from "proofcall-mcp";

const { apiKey } = await resolveApiKey(); // env key, cached sandbox key, or new free 50-credit sandbox key
const pc = new ProofCallClient({ apiKey });

const proxied = await pc.guardedCall({ url: "https://api.github.com/zen", method: "GET" });
const kyb = await pc.kybVendorCheck({ domain: "stripe.com", company_name: "Stripe" });
console.log(proxied.body.data.upstream_status, kyb.body.data.verdict, kyb.body.data.risk_score);
```

### Environment variables and flags

| Name | Purpose |
| --- | --- |
| `PROOFCALL_API_KEY` | ProofCall API key or sub-wallet token. If unset, a free sandbox key is provisioned and cached. |
| `PROOFCALL_NO_SANDBOX=1` / `--no-sandbox` | Never auto-provision a sandbox key. |
| `--sandbox` | Explicitly allow auto sandbox provisioning (the default). |
| `PROOFCALL_BASE_URL` | Override the ProofCall base URL. |
| `PROOFCALL_SANDBOX_CACHE` | Override the cached sandbox key path (default `~/.config/proofcall-mcp/sandbox-key.json`, mode 0600). |

## Glama listing

ProofCall is listed on Glama as a hosted MCP connector (ownership verified): [ProofCall on Glama](https://glama.ai/mcp/connectors/io.github.christurtleday-hue/proofcall).

[![ProofCall on Glama](https://glama.ai/mcp/connectors/io.github.christurtleday-hue/proofcall/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.christurtleday-hue/proofcall)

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
