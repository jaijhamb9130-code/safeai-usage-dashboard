"use client";

import { useEffect, useState } from "react";
import { searchInsight, type Dataset, type Record as UsageRecord } from "@/lib/usage";

type Response = {
  data: UsageRecord[];
  summary: { totalRequests: number; totalErrors: number; errorRate: number; reportedNetCostUsd: number };
  dataQuality: Dataset["quality"];
  services: string[];
  appliedFilters: { service: string };
};

const number = new Intl.NumberFormat("en-US");
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const date = (value: string) => new Date(`${value}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const title = (value: string) => value.split("-").map((part) => part[0].toUpperCase() + part.slice(1)).join(" ");

export default function Home() {
  const [service, setService] = useState("all");
  const [payload, setPayload] = useState<Response | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/usage${service === "all" ? "" : `?service=${encodeURIComponent(service)}`}`, { signal: controller.signal })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Unable to load usage data.");
        setPayload(body as Response);
      })
      .catch((cause: unknown) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load usage data."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [service, retry]);

  const rows = [...(payload?.data ?? [])].reverse();
  const perPage = 12;
  const pageCount = Math.ceil(rows.length / perPage);
  const shown = rows.slice(page * perPage, (page + 1) * perPage);
  const quality = payload?.dataQuality;
  const searchSignal = searchInsight(payload?.data ?? []);
  const reviewIssues = quality?.issues.filter((issue) => issue.severity === "review") ?? [];
  const relevantIssues = service === "all" ? reviewIssues : reviewIssues.filter((issue) => !issue.service || issue.service.toLowerCase() === service);

  return <main className="shell">
    <header className="masthead">
      <div className="brand"><span className="brand-mark" aria-hidden="true">S</span><span>SafeAI <span className="brand-muted">/ Operations</span></span></div>
      <span className="historical">Historical dataset · October 2026</span>
    </header>
    <div className="intro"><div><p className="eyebrow">SERVICE HEALTH OVERVIEW</p><h1>Service operations</h1><p className="subhead">Thirty days of usage, exceptions, and records that need a closer look.</p></div><div className="date-card"><span>REPORTING WINDOW</span><strong>Oct 1 – 30, 2026</strong><small>Fixed historical data · 30 days</small></div></div>

    <div className="toolbar"><div><label htmlFor="service">Service</label><select id="service" value={service} onChange={(event) => { setLoading(true); setError(null); setService(event.target.value); setPage(0); }}><option value="all">All services</option>{payload?.services.map((value) => <option key={value} value={value}>{title(value)}</option>)}</select></div><p>Summary metrics reflect the selected service. Quality counts describe the full source file.</p></div>

    {loading && <div className="state" role="status">Loading usage data…</div>}
    {error && !loading && <div className="state error" role="alert"><strong>Could not load usage data.</strong><p>{error}</p><button onClick={() => { setLoading(true); setError(null); setRetry((current) => current + 1); }}>Try again</button></div>}
    {!loading && !error && payload && <>
      {payload.data.length === 0 ? <div className="state">No records match this service.</div> : <>
        <section className="metrics" aria-label="Summary metrics">
          <article className="metric"><span>Total requests</span><strong title={number.format(payload.summary.totalRequests)} aria-label={`${number.format(payload.summary.totalRequests)} requests`}>{compact.format(payload.summary.totalRequests)}</strong><small>{number.format(payload.summary.totalRequests)} requests</small></article>
          <article className="metric"><span>Overall error rate</span><strong>{payload.summary.errorRate.toFixed(3)}%</strong><small>{number.format(payload.summary.totalErrors)} errors / {number.format(payload.summary.totalRequests)} requests</small></article>
          <article className="metric"><span>Reported net cost</span><strong>{dollars.format(payload.summary.reportedNetCostUsd)}</strong><small>Includes flagged negative source value</small></article>
        </section>

        <div className="content-grid"><section className="panel attention" aria-labelledby="attention-heading"><div className="section-heading"><div><p className="eyebrow">PRIORITY REVIEW</p><h2 id="attention-heading">Needs attention</h2></div><span className="count">{relevantIssues.length + (searchSignal ? 1 : 0)} signals</span></div>
          {searchSignal && <article className="signal"><span className="signal-label">TREND · SEARCH</span><h3>Search performance deteriorated</h3><p>{searchSignal}</p></article>}
          {relevantIssues.map((issue, index) => <article className="signal" key={`${issue.type}-${issue.date}-${issue.sourceIndex ?? index}`}><span className="signal-label">{issue.type.replaceAll("_", " ").toUpperCase()} · {issue.date ? date(issue.date) : "DATA"}</span><h3>{issue.service ? title(issue.service) : "Coverage"} needs review</h3><p>{issue.message}</p></article>)}
          {!relevantIssues.length && !searchSignal && <p className="muted">No review signals for this selection.</p>}
        </section><aside className="panel quality" aria-labelledby="quality-heading"><p className="eyebrow">DATA TRANSPARENCY</p><h2 id="quality-heading">Source quality</h2><dl><div><dt>Raw records</dt><dd>{quality?.rawRecordCount}</dd></div><div><dt>Exact duplicates removed</dt><dd>{quality?.exactDuplicatesRemoved}</dd></div><div><dt>Records in analytics</dt><dd>{quality?.retainedRecordCount}</dd></div><div><dt>Missing latency</dt><dd>{quality?.issues.filter((issue) => issue.type === "missing_latency").length}</dd></div></dl><p>Suspicious records remain in the calculations with their original values and labels. The October 19 attribution has not been corrected or inferred.</p></aside></div>

        <section className="panel table-panel" aria-labelledby="records-heading"><div className="section-heading"><div><p className="eyebrow">DAILY DETAIL</p><h2 id="records-heading">Service records</h2></div><span className="count">{number.format(rows.length)} records</span></div><p className="table-note">Newest dates first · p95 is a daily measurement, never an aggregate.</p><div className="table-wrap"><table><thead><tr><th scope="col">Date</th><th scope="col">Service / region</th><th scope="col">Requests</th><th scope="col">Errors</th><th scope="col">Error rate</th><th scope="col">P95 latency</th><th scope="col">Reported cost</th><th scope="col">Review</th></tr></thead><tbody>{shown.map((row) => <tr key={row.sourceIndex}><td>{date(row.date)}</td><td><strong>{row.service}</strong><small>{row.region}</small></td><td>{number.format(row.requests)}</td><td>{number.format(row.errors)}</td><td>{row.requests ? (row.errors / row.requests * 100).toFixed(2) : "0.00"}%</td><td>{row.p95_ms === null ? <span className="na">N/A</span> : `${number.format(row.p95_ms)} ms`}</td><td className={row.cost_usd < 0 ? "negative" : ""}>{dollars.format(row.cost_usd)}</td><td>{row.flags.length ? <span className="flag" title={row.flags.join(", ")}>Needs review</span> : <span className="clear">—</span>}</td></tr>)}</tbody></table></div><div className="pagination"><span>Showing {rows.length ? page * perPage + 1 : 0}–{Math.min((page + 1) * perPage, rows.length)} of {rows.length}</span><div><button disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page + 1} of {pageCount}</span><button disabled={page + 1 >= pageCount} onClick={() => setPage(page + 1)}>Next</button></div></div></section>
      </>}
    </>}
    <footer>SafeAI Operations · Source: supplied service-usage.json · Historical, reported values</footer>
  </main>;
}
