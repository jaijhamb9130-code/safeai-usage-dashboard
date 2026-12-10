# SafeAI Service Operations

A compact dashboard for reviewing 30 days of supplied service usage and the records that deserve human attention.

## Run locally

Requires Node.js 20.9 or newer (verified here with Node.js 24.13.1).

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. Run `npm test`, `npm run lint`, `npm run typecheck`, and `npm run build` to verify the project.

## What it shows

- Three summary metrics: request volume, overall error rate, and reported net cost.
- A case-insensitive service filter that updates the metrics and paginated daily table.
- A first-to-last search deterioration signal and source-quality review items.
- A data-quality panel with raw, removed duplicate, retained, and missing latency counts.

The API is `GET /api/usage`; use `GET /api/usage?service=search` for one service. Responses include cleaned records, a summary for the selected records, full-source quality metadata, and available service keys. Unknown service names return HTTP 400 with valid choices. Source loading or validation failures return HTTP 500 without exposing a local path or stack trace to the caller.

## Data decisions

The supplied dataset is preserved byte-for-byte at `data/service-usage.json`. Every record is validated at the server boundary. The 241 source rows contain one exact duplicate, removed from analytics by a fingerprint of all source fields; 240 rows remain. Calculations retain the two null latency values as unavailable and the `search` negative cost as reported. The cost KPI is **reported net cost**, not a billing verification.

`Payments-API` is grouped under `payments-api` for filtering, while its original spelling remains visible. The unusual October 19 record remains attributed to `Payments-API`; the dashboard flags both the extra payments row and missing `web-gateway` coverage. No attribution is inferred. Dates are sorted before trend calculations. Daily p95 values are displayed per record and are never averaged into a purported overall p95.

The search signal compares the first and last available daily measurements and appears when both p95 latency and error count at least double. It is a heuristic for investigation, not an SLA or root-cause finding.

## Stack and limitations

Next.js App Router, React, TypeScript, CSS, and Vitest. The source is a fixed historical JSON file, not live telemetry. The UI displays 12 daily records per page. No date-range control or configurable alert rules are included.

With more time, I would add configurable service-level thresholds so the review panel reflects agreed operating expectations instead of only a first-to-last heuristic.

## How I used Codex

I used Codex to audit the supplied dataset, propose an implementation plan, and assist with the API, UI, and tests. I reviewed the data-handling decisions, kept the ambiguous October 19 record unchanged instead of inferring a correction, and verified the implementation through tests, linting, type-checking, a production build, and local API and UI checks.

## Product context

After looking at frty2's Assure and WAWM products, one design pattern that stood out was surfacing exceptions that need human attention rather than asking users to inspect every record manually. I applied that principle through the Needs Attention panel, which highlights deteriorating service performance and questionable source records.
