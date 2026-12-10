# SafeAI Service Operations

A compact dashboard for reviewing 30 days of supplied service usage and the records that deserve human attention.

## Run locally

Requires Node.js 20.9 or newer (verified here with Node.js 24.13.1).

```bash
npm ci
npm run dev
```

Open <http://localhost:3000>. For production, run `npm run build` then `npm start`. Run `npm test`, `npm run lint`, `npm run typecheck`, and `npm run build` to verify the project.

## What it shows

- Three summary metrics: request volume, overall error rate, and reported net cost.
- A case-insensitive service filter that updates the metrics and paginated daily table.
- Inclusive date-range controls and a reset action; the default range covers all 30 days.
- Table-only search across service, region, and ISO date, plus stable, keyboard-accessible Date sorting (newest first by default).
- A daily trend chart for requests, error rate, and reported cost; selecting one service also enables daily p95. Formatted details appear on hover, focus or tap; underlying values are available in an accessible data dialog. Ambiguous multi-record p95 days remain gaps.
- A service comparison ranked by observed error rate, without implying an SLA.
- A first-to-last search deterioration signal and grouped source-quality cases. Evidence opens in a dialog without resizing dashboard panels; Escape or Close returns focus and scroll position.
- A data-quality panel with raw, removed duplicate, retained, and missing latency counts.

The API is `GET /api/usage`; use `GET /api/usage?service=search` for one service. Responses include cleaned records, a summary for the selected records, full-source quality metadata, and available service keys. Unknown service names return HTTP 400 with valid choices. Source loading or validation failures return HTTP 500 without exposing a local path or stack trace to the caller.

Focusing a service changes KPIs, the chart, findings and daily records; the comparison always retains all eight services for the selected dates. Clear service preserves dates and search, while Reset filters restores the full view.

Dashboard filters are applied to the 240 cleaned records returned by the API. The search box affects only the daily table; KPIs, trend chart, service overview, and attention signals follow the service and date controls. KPI comparisons use the immediately preceding period of equal length only when it fits within the supplied dates. An unavailable period or zero baseline is stated explicitly. Error-rate comparisons show percentage-point changes; requests and reported cost show relative percentage changes. Daily error rates divide daily errors by daily requests. The all-service chart shows daily totals, never an aggregate p95.

## Data decisions

The supplied dataset is preserved byte-for-byte at `data/service-usage.json`. Every record is validated at the server boundary. The 241 source rows contain one exact duplicate, removed from analytics by a fingerprint of all source fields; 240 rows remain. Calculations retain the two null latency values as unavailable and the `search` negative cost as reported. The cost KPI is **reported net cost**, not a billing verification.

`Payments-API` is grouped under `payments-api` for filtering, while its original spelling remains visible. The unusual October 19 record remains attributed to `Payments-API`; the dashboard flags both the extra payments row and missing `web-gateway` coverage. No attribution is inferred. Dates are sorted before trend calculations. Daily p95 values are displayed per record and are never averaged into a purported overall p95.

The search signal compares the first and last available daily measurements and appears when both p95 latency and error count at least double. It is a heuristic for investigation, not an SLA or root-cause finding.

## Stack and limitations

Next.js App Router, React, TypeScript, CSS, and Vitest. The source is a fixed historical JSON file, not live telemetry. The UI displays 12 daily records per page. The first-to-last deterioration rule is an investigation heuristic rather than an SLA.

With more time, I would add configurable service-level thresholds so the review panel reflects agreed operating expectations instead of only a first-to-last heuristic.

## How I used Codex

I used Codex to audit the supplied dataset, propose an implementation approach, and assist with the API, UI, and tests. I reviewed its data-handling decisions, kept ambiguous source records unchanged rather than inferring corrections, and verified the implementation through tests, linting, type-checking, a production build, and local API checks.

## Product context

After looking at frty2's Assure and WAWM products, one design pattern that stood out was surfacing exceptions that need human attention rather than asking users to inspect every record manually. I applied that principle through the Needs Attention panel, which highlights deteriorating service performance and questionable source records.
