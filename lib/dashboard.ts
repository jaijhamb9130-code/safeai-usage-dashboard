import { summarize as summary, type Record as UsageRecord } from "./usage";
export { summarize as summary } from "./usage";

export type Sort = "asc" | "desc";

export function filterRecords(
  rows: UsageRecord[],
  service: string,
  start: string,
  end: string,
  search = "",
) {
  if (start > end) return [];
  const query = search.trim().toLowerCase();
  return rows.filter(
    (row) =>
      (service === "all" || row.serviceKey === service) &&
      row.date >= start &&
      row.date <= end &&
      (!query ||
        [row.service, row.region, row.date].some((value) =>
          value.toLowerCase().includes(query),
        )),
  );
}

export function sortRecords(rows: UsageRecord[], direction: Sort) {
  return [...rows].sort(
    (a, b) =>
      (direction === "asc" ? 1 : -1) * a.date.localeCompare(b.date) ||
      a.sourceIndex - b.sourceIndex,
  );
}

export function serviceOverview(
  rows: UsageRecord[],
  services: string[],
  start: string,
  end: string,
) {
  return services
    .map((key) => {
      const records = filterRecords(rows, key, start, end);
      const latestDate = records[records.length - 1]?.date;
      const latest = records.filter((row) => row.date === latestDate);
      return {
        key,
        records,
        totals: summary(records),
        latestDate,
        latency: latest.length === 1 ? latest[0].p95_ms : null,
        review: records.some((row) => row.flags.length),
      };
    })
    .sort((a, b) => b.totals.errorRate - a.totals.errorRate);
}

export type TrendMetric = "requests" | "errorRate" | "p95_ms" | "cost_usd";
export function trendPoints(
  rows: UsageRecord[],
  metric: TrendMetric,
  start: string,
  end: string,
) {
  const points = [];
  for (
    let time = Date.parse(start);
    time <= Date.parse(end);
    time += 86400000
  ) {
    const date = new Date(time).toISOString().slice(0, 10);
    const day = rows.filter((row) => row.date === date);
    const totals = summary(day);
    const value = !day.length
      ? null
      : metric === "requests"
        ? totals.totalRequests
        : metric === "errorRate"
          ? totals.errorRate
          : metric === "cost_usd"
            ? totals.reportedNetCostUsd
            : day.length === 1
              ? day[0].p95_ms
              : null;
    points.push({ date, value });
  }
  return points;
}

export function axisTicks(values: number[]) {
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  const rough = (high - low || 1) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step =
    [1, 2, 2.5, 5, 10].map((n) => n * magnitude).find((n) => n >= rough) ??
    magnitude * 10;
  const min = Math.floor(low / step) * step;
  const max = Math.ceil((high === low ? high + 1 : high) / step) * step;
  return Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) =>
    Number((min + i * step).toPrecision(12)),
  );
}

export function previousPeriod(
  rows: UsageRecord[],
  service: string,
  start: string,
  end: string,
  datasetStart: string,
) {
  if (!start || !end || start > end) return null;
  const days = Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1;
  const previousStart = new Date(Date.parse(start) - days * 86400000)
    .toISOString()
    .slice(0, 10);
  if (previousStart < datasetStart) return null;
  const previousEnd = new Date(Date.parse(start) - 86400000)
    .toISOString()
    .slice(0, 10);
  const previous = filterRecords(rows, service, previousStart, previousEnd);
  return previous.length
    ? { ...summary(previous), start: previousStart, end: previousEnd }
    : null;
}

export function comparison(current: number, previous: number | undefined) {
  if (previous === undefined) return "No comparison period";
  if (previous === 0)
    return current === 0
      ? "No change vs previous period"
      : "Previous value was zero";
  const change = ((current - previous) / Math.abs(previous)) * 100;
  return `${change > 0 ? "↑ Increase" : change < 0 ? "↓ Decrease" : "→ No change"} ${Math.abs(change).toFixed(1)}% vs previous period`;
}

export function rateComparison(current: number, previous: number) {
  const delta = current - previous;
  return `${delta > 0 ? "↑" : delta < 0 ? "↓" : "→"} ${Math.abs(delta).toFixed(3)} percentage points vs previous period`;
}
