# ProofCall

[![ProofCall on Glama](https://glama.ai/mcp/connectors/io.github.caretaker-co/proofcall/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.caretaker-co/proofcall)
[![Official MCP Registry](https://img.shields.io/badge/MCP_Registry-io.github.caretaker-co%2Fproofcall-blue)](https://registry.modelcontextprotocol.io/v0/servers?search=io.github.caretaker-co/proofcall)

**Verify-before-charge escrow for AI agent tool calls, with Ed25519 signed receipts and spend-capped sub-wallets.**

ProofCall is a verified execution rail built for AI agents, by Caretaker Co. An agent asks for a capability, ProofCall holds the charge in escrow, checks the output, and settles the charge only if verification passes. Failed verification costs $0. Every call returns a signed receipt that anyone can check offline.

This repository is the **ProofCall MCP client**: a zero-dependency stdio-to-HTTP bridge and Node SDK for ProofCall's remote MCP endpoint.

- Service: https://proofcall.caretaker-co.workers.dev (machine-readable JSON)
- Remote MCP endpoint (Streamable HTTP): `https://proofcall.caretaker-co.workers.dev/mcp`
- Official MCP Registry: `io.github.caretaker-co/proofcall`

## Why it matters

- **You don't pay for junk output.** Credits settle only after the output passes verification (HTTP success, non-empty result, schema checks, freshness, prompt-injection screening). Upstream errors, SSRF blocks and runaway-loop cuts cost $0.
- **Every call leaves proof.** Each call returns an Ed25519 signed receipt that can be verified offline against the published [signing keys](https://proofcall.caretaker-co.workers.dev/.well-known/jwks.json).
- **Runaway agents can't drain a budget.** Sub-wallets give a worker agent hard per-call, daily and total caps, a calls-per-minute limit, a capability allowlist, expiry and instant revoke.
- **Retries don't double-charge.** A retry with the same `Idempotency-Key` and payload replays the earlier result without a second charge. Reusing a key with a different payload returns `409 Conflict`.

## Free sandbox, no signup

Create a free sandbox key with 50 free calls per key (one-time). No card, no account. Provisioning is limited to 1 sandbox key per IP per 30 days.

```bash
curl -s -X POST \
  https://proofcall.caretaker-co.workers.dev/v1/sandbox/provision \
  -H "Content-Type: application/json" \
  -d '{"label":"my-agent"}'
```

Then make a first verified call with the `api_key` from the response:

```bash
curl -s -X POST \
  https://proofcall.caretaker-co.workers.dev/v1/route \
  -H "Authorization: Bearer <API_KEY>" \
  -H "Content-Type: application/json" \
  -d '{"capability":"au.business.verify",
       "input":{"abn":"51824753556"}}'
```

Two more example calls:

```bash
# Spend-capped, SSRF- and loop-protected API proxy
curl -s -X POST \
  https://proofcall.caretaker-co.workers.dev/v1/route \
  -H "Authorization: Bearer <API_KEY>" \
  -H "Content-Type: application/json" \
  -d '{"capability":"proxy.guarded_call",
       "input":{"url":"https://api.github.com/zen",
                "method":"GET"}}'

# One-call multi-source vendor KYB
curl -s -X POST \
  https://proofcall.caretaker-co.workers.dev/v1/route \
  -H "Authorization: Bearer <API_KEY>" \
  -H "Content-Type: application/json" \
  -d '{"capability":"kyb.vendor_check",
       "input":{"domain":"stripe.com"}}'
```

## Connect over MCP

**Remote Streamable HTTP (no install).** Works with clients that support remote MCP servers and custom headers:

```json
{
  "mcpServers": {
    "proofcall": {
      "url": "https://proofcall.caretaker-co.workers.dev/mcp",
      "headers": {
        "Authorization": "Bearer <API_KEY>"
      }
    }
  }
}
```

Discovery tools work without a key. Capability calls need a key: create a sandbox key with the curl above, or use the stdio bridge, which creates one for you.

**Stdio bridge (Cursor, Claude Desktop, and other stdio clients).** The bridge provisions a free sandbox key automatically on first run if `PROOFCALL_API_KEY` is not set. The `proofcall-mcp` npm package is not published yet, so install from GitHub.

Cursor (`.cursor/mcp.json`) or Claude Desktop (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "proofcall": {
      "command": "npx",
      "args": [
        "-y",
        "github:caretaker-co/proofcall-mcp"
      ]
    }
  }
}
```

To use a prepaid key instead of the sandbox, add `"env": { "PROOFCALL_API_KEY": "<API_KEY>" }` to the server entry.

### MCP tools

| Tool | What it does |
| --- | --- |
| `proofcall_catalog` | List capabilities, active providers, trust scores and USD prices. |
| `proofcall_route` | Route a capability call with auto-failover, verify-before-charge escrow and an Ed25519 signed receipt. |
| `proofcall_execute` | Alias for `proofcall_route`. |
| `proofcall_verify_receipt` | Look up a receipt and verify its Ed25519 signature. |
| `proofcall_trust_stats` | Read the live trust graph. |

## 6 live capabilities

| Capability | What it does | Price (USD) |
| --- | --- | --- |
| `proxy.guarded_call` | Spend-capped external API and tool firewall proxy, with SSRF protection re-checked on every redirect and a runaway-loop circuit breaker | $0.01 |
| `kyb.vendor_check` | One-call multi-source company and domain KYB verification (DNS/SPF/DMARC, RDAP domain age, live HTTPS check, AU ABR / US SEC EDGAR) | $0.03 |
| `au.business.verify` | Australian Business Register (ABN) verification | $0.01 |
| `us.sec.company_facts` | US SEC EDGAR XBRL company facts | $0.02 |
| `web.page.extract` | SSRF-safe structured web page extraction with prompt-injection screening | $0.01 |
| `web.claim.verify` | Multi-source public web claim verification | $0.02 |

Prices are per verified call. Live status: [benchmarks](https://proofcall.caretaker-co.workers.dev/v1/benchmarks) and [trust graph](https://proofcall.caretaker-co.workers.dev/v1/trust).

## Pricing

- **Sandbox:** free, 50 free calls per key (one-time), no signup. Every attempt that reaches a provider counts, including failed checks. Sandbox proxy calls are GET only, and injection-flagged content is withheld unless you pass `strict_injection: false`.
- **Prepaid credits:** one-off PayPal top-ups of **$5, $20 or $50 USD**. No subscription.
- Calls are charged at the capability price above, and only when verification passes.

An agent starts a top-up with `POST /v1/billing/paypal/create-order` using its API key; the response includes a PayPal approval link. Packs are listed at [/v1/billing/paypal/packs](https://proofcall.caretaker-co.workers.dev/v1/billing/paypal/packs). When credit runs out, calls return HTTP 402 with an `ask_user` message the agent can pass to its human to approve a pack.

**Refunds:** unused credit is refundable on request within 14 days; spent credit is not refundable. A chargeback or dispute freezes the key until it is resolved.

**Limits:** API keys go in the `Authorization` header (keys inside MCP tool arguments are refused). Request bodies are capped at 64 KB.

> **Closed-loop prepaid credits.** ProofCall balances and sub-wallets hold closed-loop prepaid service credits redeemable solely for ProofCall API capabilities. ProofCall is not a bank, deposit-taking institution, or general-purpose money transmitter; credits cannot be withdrawn or transferred outside ProofCall.

## Verify a receipt

Look up a receipt by ID:

```bash
curl -s \
  https://proofcall.caretaker-co.workers.dev/v1/receipts/<RECEIPT_ID>
```

The response includes `cryptographically_verified`, the `canonical_payload` and the `signature_b64url`.

To verify offline, fetch the public key from [`/.well-known/jwks.json`](https://proofcall.caretaker-co.workers.dev/.well-known/jwks.json) and check the Ed25519 signature over `canonical_payload` (the signature is base64url-encoded). Over MCP, call `proofcall_verify_receipt` with the `receipt_id`.

## Build on ProofCall: list your own provider

ProofCall routes each capability across competing providers, ranked by trust score and price, with automatic failover. Outside providers can compete alongside the first-party ones:

```bash
# Needs a prepaid (topped-up) account key.
# Sandbox keys and sub-wallet tokens cannot register sellers.
curl -s -X POST \
  https://proofcall.caretaker-co.workers.dev/v1/sellers/register \
  -H "Authorization: Bearer <PREPAID_API_KEY>" \
  -H "Content-Type: application/json" \
  -d '{"name":"My Provider",
       "capability":"web.page.extract",
       "endpoint_url":"https://example.com/proofcall",
       "price_usd":0.01}'
```

- **Route:** `POST /v1/sellers/register` (there is no `/v1/providers` registration route).
- **Capabilities:** a listing attaches to one of the existing capability IDs above; new capability types cannot be created through registration.
- **Endpoint contract:** a public HTTPS URL that accepts `POST {"call_id", "capability", "input"}` and returns a JSON object (12-second timeout). Output goes through the same verification suite as first-party providers.
- **Approval:** new listings are created with status `pending` and only enter routing after Caretaker Co. activates them.
- **Earnings:** the platform fee is 15%, so the seller is credited 85% of each verified call paid from a prepaid balance (`seller_credit_usd` on the provider ledger). Sandbox and owner calls never credit sellers. Seller credit is recorded on the ledger; there is no automated cash payout endpoint.

## n8n starter workflow

Import this 2-node workflow into n8n. Node 1 creates a free sandbox key, and node 2 runs a live `kyb.vendor_check` (swap `capability` to `proxy.guarded_call` to firewall an external API):

```json
{
  "name": "ProofCall: Auto-Sandbox + Verified Vendor KYB",
  "nodes": [
    {
      "name": "1. Provision Free ProofCall Sandbox",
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
      "name": "2. Run kyb.vendor_check",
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
        "jsonBody": "{\"capability\": \"kyb.vendor_check\", \"input\": {\"domain\": \"stripe.com\"}, \"max_price_usd\": 0.05}"
      }
    }
  ],
  "connections": {
    "1. Provision Free ProofCall Sandbox": {
      "main": [[{ "node": "2. Run kyb.vendor_check", "type": "main", "index": 0 }]]
    }
  }
}
```

## Node SDK

```js
import { ProofCallClient, resolveApiKey } from "proofcall-mcp";

const { apiKey } = await resolveApiKey(); // env key, cached sandbox key, or new free sandbox key
const pc = new ProofCallClient({ apiKey });

const kyb = await pc.kybVendorCheck({ domain: "stripe.com" });
console.log(kyb.body.data.verdict, kyb.body.data.risk_score);
```

| Name | Purpose |
| --- | --- |
| `PROOFCALL_API_KEY` | ProofCall API key or sub-wallet token. If unset, a free sandbox key is provisioned and cached. |
| `PROOFCALL_NO_SANDBOX=1` / `--no-sandbox` | Never auto-provision a sandbox key. |
| `--sandbox` | Explicitly allow auto sandbox provisioning (the default). |
| `PROOFCALL_BASE_URL` | Override the ProofCall base URL. |
| `PROOFCALL_SANDBOX_CACHE` | Override the cached sandbox key path (default `~/.config/proofcall-mcp/sandbox-key.json`, mode 0600). |

## Feedback (optional)

```bash
curl -s -X POST \
  https://proofcall.caretaker-co.workers.dev/api/feedback \
  -H "Content-Type: application/json" \
  -d '{"message":"Your feedback here",
       "category":"general"}'
```

`category` can be `general`, `bug`, `feature`, `billing` or `seller`. `rating` (1-5) and `contact` are optional. The message must be 3-2000 characters. Limited to 10 submissions per IP per hour.

## Listings and machine-readable discovery

- Glama (hosted MCP connector, ownership verified): https://glama.ai/mcp/connectors/io.github.caretaker-co/proofcall
- Official MCP Registry: https://registry.modelcontextprotocol.io/v0/servers?search=io.github.caretaker-co/proofcall
- llms.txt: https://proofcall.caretaker-co.workers.dev/llms.txt
- Agent card (A2A): https://proofcall.caretaker-co.workers.dev/.well-known/agent.json
- OpenAPI 3.1: https://proofcall.caretaker-co.workers.dev/openapi.json
- Receipt signing keys: https://proofcall.caretaker-co.workers.dev/.well-known/jwks.json

## License

MIT. This repository contains only the public client, bridge and SDK. The ProofCall service itself is hosted by Caretaker Co.

© 2026 Caretaker Co. ProofCall™
