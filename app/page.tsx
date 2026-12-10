"use client";
import { useEffect, useMemo, useState } from "react";
import { Attention } from "@/components/attention";
import { Trend, type Metric } from "@/components/trend";
import {
  comparison,
  rateComparison,
  filterRecords,
  previousPeriod,
  serviceOverview,
  sortRecords,
  summary,
  type Sort,
} from "@/lib/dashboard";
import {
  searchInsight,
  type Dataset,
  type Record as UsageRecord,
} from "@/lib/usage";

type Payload = {
  data: UsageRecord[];
  dataQuality: Dataset["quality"];
  services: string[];
};
const EMPTY: UsageRecord[] = [];
const number = new Intl.NumberFormat("en-US");
const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 2,
});
const dollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});
const label = (key: string) =>
  key
    .split("-")
    .map((part) =>
      part.toLowerCase() === "api"
        ? "API"
        : part[0].toUpperCase() + part.slice(1),
    )
    .join(" ");
const date = (value: string) =>
  value
    ? new Date(value + "T00:00:00Z").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      })
    : "Choose date";
const metricLabels: Record<Metric, string> = {
  requests: "Requests",
  errorRate: "Error rate",
  cost_usd: "Reported cost",
  p95_ms: "P95 latency",
};

export default function Home() {
  const [payload, setPayload] = useState<Payload | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [service, setService] = useState("all");
  const [start, setStart] = useState("2026-10-01");
  const [end, setEnd] = useState("2026-10-30");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<Sort>("desc");
  const [page, setPage] = useState(0);
  const [metric, setMetric] = useState<Metric>("requests");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/usage", { signal: controller.signal })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok)
          throw new Error(
            "Usage data is temporarily unavailable. Please try again.",
          );
        if (
          !Array.isArray(body.data) ||
          !Array.isArray(body.services) ||
          !body.dataQuality
        )
          throw new Error("Usage data could not be read. Please try again.");
        if (!controller.signal.aborted) setPayload(body as Payload);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setError(
            cause instanceof Error
              ? cause.message
              : "Unable to load usage data.",
          );
      });
    return () => controller.abort();
  }, [retry]);
  const all = payload?.data ?? EMPTY;
  const invalid =
    !start || !end || start > end || start < "2026-10-01" || end > "2026-10-30";
  const filtered = useMemo(
    () => filterRecords(all, service, start, end),
    [all, service, start, end],
  );
  const totals = useMemo(() => summary(filtered), [filtered]);
  const prior = useMemo(
    () =>
      invalid ? null : previousPeriod(all, service, start, end, "2026-10-01"),
    [all, service, start, end, invalid],
  );
  const rows = useMemo(
    () => sortRecords(filterRecords(filtered, "all", start, end, search), sort),
    [filtered, start, end, search, sort],
  );
  const overview = useMemo(
    () => serviceOverview(all, payload?.services ?? [], start, end),
    [all, payload?.services, start, end],
  );
  const issues =
    payload?.dataQuality.issues.filter(
      (issue) =>
        issue.type !== "exact_duplicate" &&
        (!issue.date || (issue.date >= start && issue.date <= end)) &&
        (service === "all" || issue.service?.toLowerCase() === service),
    ) ?? [];
  const focus = (key: string) => {
    setService(key);
    setPage(0);
    setMetric("requests");
  };
  const reset = () => {
    focus("all");
    setStart("2026-10-01");
    setEnd("2026-10-30");
    setSearch("");
    setSort("desc");
  };
  const clearSearch = () => {
    setSearch("");
    setPage(0);
  };
  const pages = Math.ceil(rows.length / 12);
  const visible = rows.slice(page * 12, (page + 1) * 12);
  return (
    <main className="shell">
      <header className="masthead">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            S
          </span>
          SafeAI <span>Operations</span>
        </div>
        <span className="historical">Historical dataset · October 2026</span>
      </header>
      <div className="intro">
        <div>
          <h1>Service Operations</h1>
          <p>Monitor activity. Compare services. Investigate exceptions.</p>
        </div>
        <div className="period">
          <span>Reporting period</span>
          <strong>
            {date(start)} – {date(end)}, 2026
          </strong>
        </div>
      </div>
      <section className="toolbar" aria-label="Dashboard filters">
        <div className="control">
          <label htmlFor="service">Focused service</label>
          <select
            id="service"
            value={service}
            onChange={(event) => focus(event.target.value)}
          >
            <option value="all">All services</option>
            {payload?.services.map((key) => (
              <option key={key} value={key}>
                {label(key)}
              </option>
            ))}
          </select>
        </div>
        <div className="control">
          <label htmlFor="start">Start date</label>
          <input
            id="start"
            type="date"
            min="2026-10-01"
            max="2026-10-30"
            value={start}
            onChange={(event) => {
              setStart(event.target.value);
              setPage(0);
            }}
          />
        </div>
        <div className="control">
          <label htmlFor="end">End date</label>
          <input
            id="end"
            type="date"
            min="2026-10-01"
            max="2026-10-30"
            value={end}
            onChange={(event) => {
              setEnd(event.target.value);
              setPage(0);
            }}
          />
        </div>
        <button onClick={reset}>Reset filters</button>
      </section>
      {invalid && (
        <p className="form-error" role="alert">
          Select dates within October 1–30, with start on or before end.
        </p>
      )}
      {!payload && !error && (
        <div className="state" role="status">
          Loading usage data…
        </div>
      )}
      {error && (
        <div className="state error" role="alert">
          <h2>Could not load usage data</h2>
          <p>{error}</p>
          <button
            onClick={() => {
              setError("");
              setRetry((value) => value + 1);
            }}
          >
            Try again
          </button>
        </div>
      )}
      {payload && !invalid && (
        <>
          <p className="comparison-note">
            {prior
              ? "Compared with " +
                date(prior.start) +
                " – " +
                date(prior.end) +
                " · equal-length preceding period"
              : "No earlier equal-length comparison period is available for these dates."}
          </p>
          <section
            className="metrics"
            aria-label="Summary metrics"
            aria-live="polite"
          >
            <article className="metric">
              <span>Total requests</span>
              <strong>{compact.format(totals.totalRequests)}</strong>
              <small>
                {number.format(totals.totalRequests)} requests in period
              </small>
              {prior && (
                <em>{comparison(totals.totalRequests, prior.totalRequests)}</em>
              )}
            </article>
            <article className="metric">
              <span>Overall error rate</span>
              <strong>{totals.errorRate.toFixed(3)}%</strong>
              <small>
                {number.format(totals.totalErrors)} errors /{" "}
                {number.format(totals.totalRequests)} requests
              </small>
              {prior && (
                <em>{rateComparison(totals.errorRate, prior.errorRate)}</em>
              )}
            </article>
            <article className="metric">
              <span>Reported net cost</span>
              <strong>{dollars.format(totals.reportedNetCostUsd)}</strong>
              <small>Source-reported amounts, including negatives</small>
              {prior && (
                <em>
                  {comparison(
                    totals.reportedNetCostUsd,
                    prior.reportedNetCostUsd,
                  )}
                </em>
              )}
            </article>
          </section>
          <div className="analysis-grid">
            <section
              className="panel chart-panel"
              aria-labelledby="trend-heading"
            >
              <div className="section-heading">
                <div>
                  <p className="eyebrow">
                    {service === "all" ? "All services" : label(service)}
                  </p>
                  <h2 id="trend-heading">Daily activity</h2>
                </div>
                <div className="control">
                  <label htmlFor="metric">Chart metric</label>
                  <select
                    id="metric"
                    value={metric}
                    onChange={(event) =>
                      setMetric(event.target.value as Metric)
                    }
                  >
                    {Object.entries(metricLabels)
                      .filter(([key]) => service !== "all" || key !== "p95_ms")
                      .map(([key, value]) => (
                        <option key={key} value={key}>
                          {value}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
              <Trend rows={filtered} metric={metric} start={start} end={end} />
            </section>
            <Attention issues={issues} trend={searchInsight(filtered)} />
          </div>
          <section
            className="panel overview"
            aria-labelledby="overview-heading"
          >
            <div className="section-heading">
              <div>
                <p className="eyebrow">All eight services · selected dates</p>
                <h2 id="overview-heading">Service performance</h2>
              </div>
              <div className="context-actions">
                <span>
                  {service === "all"
                    ? "Select a service to investigate"
                    : "Focused: " + label(service)}
                </span>
                {service !== "all" && (
                  <button onClick={() => focus("all")}>Clear service</button>
                )}
              </div>
            </div>
            <p className="section-note">Ranked by observed error rate.</p>
            <div className="table-wrap">
              <table>
                <colgroup>
                  {[24, 18, 14, 18, 16, 10].map((width, index) => (
                    <col key={index} style={{ width: width + "%" }} />
                  ))}
                </colgroup>
                <thead>
                  <tr>
                    {[
                      "Service",
                      "Requests",
                      "Error rate",
                      "Reported cost",
                      "Latest daily p95",
                      "Review",
                    ].map((text, index) => (
                      <th
                        scope="col"
                        key={text}
                        className={
                          index >= 1 && index <= 4
                            ? "numeric-column"
                            : "text-column"
                        }
                      >
                        {text}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {overview.map((item) => (
                    <tr
                      key={item.key}
                      className={service === item.key ? "selected-row" : ""}
                    >
                      <th scope="row" className="text-column">
                        <button
                          className="service-button"
                          aria-pressed={service === item.key}
                          onClick={() =>
                            focus(service === item.key ? "all" : item.key)
                          }
                        >
                          {label(item.key)}
                          {service === item.key && (
                            <span className="selected-label">Focused</span>
                          )}
                        </button>
                      </th>
                      <td className="numeric-column">
                        {item.records.length
                          ? number.format(item.totals.totalRequests)
                          : "No records in range"}
                      </td>
                      <td className="numeric-column">
                        {item.records.length
                          ? item.totals.errorRate.toFixed(3) + "%"
                          : "N/A"}
                      </td>
                      <td className="numeric-column">
                        {item.records.length
                          ? dollars.format(item.totals.reportedNetCostUsd)
                          : "N/A"}
                      </td>
                      <td className="numeric-column" title={item.latestDate}>
                        {item.latency === null
                          ? "N/A"
                          : number.format(item.latency) + " ms"}
                      </td>
                      <td className="text-column">
                        {item.review ? (
                          <span className="flag">Review</span>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="panel quality" aria-labelledby="quality-heading">
            <div className="section-heading">
              <h2 id="quality-heading">Source quality</h2>
              <span className="section-note">
                Full dataset · unaffected by filters
              </span>
            </div>
            <div className="quality-stats">
              {[
                [payload.dataQuality.rawRecordCount, "Raw records"],
                [
                  payload.dataQuality.exactDuplicatesRemoved,
                  "Exact duplicate removed",
                ],
                [payload.dataQuality.retainedRecordCount, "Records analyzed"],
                [
                  payload.dataQuality.issues.filter(
                    (issue) => issue.type === "missing_latency",
                  ).length,
                  "Unavailable p95 values",
                ],
              ].map(([value, text]) => (
                <div key={text}>
                  <strong>{value}</strong>
                  <span>{text}</span>
                </div>
              ))}
            </div>
          </section>
          <section
            className="panel table-panel"
            aria-labelledby="records-heading"
          >
            <div className="section-heading">
              <div>
                <p className="eyebrow">
                  {service === "all" ? "All services" : label(service)} ·{" "}
                  {date(start)} – {date(end)}
                </p>
                <h2 id="records-heading">Daily records</h2>
              </div>
              <div className="context-actions">
                {service !== "all" && (
                  <button onClick={() => focus("all")}>Clear service</button>
                )}
                <button onClick={reset}>Reset all filters</button>
              </div>
            </div>
            <div className="table-tools">
              <div className="control">
                <label htmlFor="search">Search records</label>
                <div className="search-field">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <circle
                      cx="10"
                      cy="10"
                      r="6"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    />
                    <path
                      d="m15 15 5 5"
                      stroke="currentColor"
                      strokeWidth="2"
                    />
                  </svg>
                  <input
                    id="search"
                    type="search"
                    placeholder="Search service, region, or date"
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value);
                      setPage(0);
                    }}
                  />
                  {search && (
                    <button onClick={clearSearch}>Clear search</button>
                  )}
                </div>
              </div>
              <span className="section-note" role="status">
                {rows.length} matching records · table search only
              </span>
            </div>
            {!rows.length ? (
              <div className="state">
                <h3>No matching records</h3>
                <p>Try a different search or clear the current filters.</p>
                {search && <button onClick={clearSearch}>Clear search</button>}
                <button onClick={reset}>Reset filters</button>
              </div>
            ) : (
              <>
                <div className="table-wrap">
                  <table>
                    <colgroup>
                      {[8, 14, 14, 11, 8, 8, 10, 12, 15].map((width, index) => (
                        <col key={index} style={{ width: width + "%" }} />
                      ))}
                    </colgroup>
                    <thead>
                      <tr>
                        <th
                          scope="col"
                          className="text-column"
                          aria-sort={
                            sort === "asc" ? "ascending" : "descending"
                          }
                        >
                          <button
                            className="sort-button"
                            onClick={() => {
                              setSort(sort === "desc" ? "asc" : "desc");
                              setPage(0);
                            }}
                          >
                            Date {sort === "asc" ? "↑" : "↓"}
                          </button>
                        </th>
                        {[
                          "Service",
                          "Region",
                          "Requests",
                          "Errors",
                          "Error rate",
                          "P95 latency",
                          "Reported cost",
                          "Review",
                        ].map((text, index) => (
                          <th
                            scope="col"
                            key={text}
                            className={
                              index >= 2 && index <= 6
                                ? "numeric-column"
                                : "text-column"
                            }
                          >
                            {text}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {visible.map((row) => (
                        <tr key={row.sourceIndex}>
                          <td className="text-column">{date(row.date)}</td>
                          <td className="text-column">{row.service}</td>
                          <td className="text-column">{row.region}</td>
                          <td className="numeric-column">
                            {number.format(row.requests)}
                          </td>
                          <td className="numeric-column">
                            {number.format(row.errors)}
                          </td>
                          <td className="numeric-column">
                            {(row.requests
                              ? (row.errors / row.requests) * 100
                              : 0
                            ).toFixed(2)}
                            %
                          </td>
                          <td className="numeric-column">
                            {row.p95_ms === null
                              ? "N/A"
                              : number.format(row.p95_ms) + " ms"}
                          </td>
                          <td
                            className={
                              row.cost_usd < 0
                                ? "numeric-column negative"
                                : "numeric-column"
                            }
                          >
                            {dollars.format(row.cost_usd)}
                          </td>
                          <td className="text-column">
                            {row.flags.length ? (
                              <span
                                className="flag"
                                title="See Needs attention for source evidence"
                              >
                                Needs review
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="pagination">
                  <span>
                    Showing {page * 12 + 1}–
                    {Math.min((page + 1) * 12, rows.length)} of {rows.length}
                  </span>
                  <div>
                    <button
                      disabled={page === 0}
                      onClick={() => setPage(page - 1)}
                    >
                      Previous
                    </button>
                    <span>
                      Page {page + 1} of {pages}
                    </span>
                    <button
                      disabled={page + 1 >= pages}
                      onClick={() => setPage(page + 1)}
                    >
                      Next
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>
        </>
      )}
      <footer>
        SafeAI Operations · Historical reported data · October 2026
      </footer>
    </main>
  );
}
