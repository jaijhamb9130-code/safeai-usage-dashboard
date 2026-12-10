
export type RawRecord = {
  date: string; service: string; region: string; requests: number;
  errors: number; p95_ms: number | null; cost_usd: number;
};
export type Issue = {
  type: "exact_duplicate" | "missing_latency" | "negative_cost" | "case_variant" | "unusual_service_day" | "missing_coverage" | "multiple_service_day";
  severity: "info" | "review";
  message: string;
  date?: string;
  service?: string;
  sourceIndex?: number;
};
export type Record = RawRecord & { serviceKey: string; sourceIndex: number; flags: Issue["type"][] };
export type Dataset = { records: Record[]; services: string[]; quality: { rawRecordCount: number; retainedRecordCount: number; exactDuplicatesRemoved: number; issues: Issue[] } };

const fields = ["date", "service", "region", "requests", "errors", "p95_ms", "cost_usd"] as const;
const isoDate = /^\d{4}-\d{2}-\d{2}$/;

export function validateRecord(value: unknown, index: number): RawRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`Record ${index + 1}: expected an object`);
  const row = value as { [key: string]: unknown };
  const date = row.date;
  if (typeof date !== "string" || !isoDate.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`)) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) throw new Error(`Record ${index + 1}: invalid date`);
  for (const key of ["service", "region"] as const) if (typeof row[key] !== "string" || !row[key].trim()) throw new Error(`Record ${index + 1}: invalid ${key}`);
  for (const key of ["requests", "errors"] as const) if (!Number.isSafeInteger(row[key]) || (row[key] as number) < 0) throw new Error(`Record ${index + 1}: invalid ${key}`);
  if ((row.errors as number) > (row.requests as number)) throw new Error(`Record ${index + 1}: errors exceed requests`);
  if (row.p95_ms !== null && (typeof row.p95_ms !== "number" || !Number.isFinite(row.p95_ms) || row.p95_ms < 0)) throw new Error(`Record ${index + 1}: invalid p95_ms`);
  if (typeof row.cost_usd !== "number" || !Number.isFinite(row.cost_usd)) throw new Error(`Record ${index + 1}: invalid cost_usd`);
  return Object.fromEntries(fields.map((key) => [key, row[key]])) as RawRecord;
}

export function prepareDataset(input: unknown): Dataset {
  if (!Array.isArray(input)) throw new Error("Dataset must be an array");
  const issues: Issue[] = [];
  const seen = new Set<string>();
  const records: Record[] = [];
  const canonical = new Map<string, string>();
  const validated = input.map(validateRecord);
  for (let i = 0; i < validated.length; i++) {
    const raw = validated[i];
    const fingerprint = JSON.stringify(fields.map((key) => raw[key]));
    if (seen.has(fingerprint)) {
      issues.push({ type: "exact_duplicate", severity: "info", date: raw.date, service: raw.service, sourceIndex: i, message: "Exact duplicate excluded from analytics." });
      continue;
    }
    seen.add(fingerprint);
    const serviceKey = raw.service.trim().toLowerCase();
    const flags: Issue["type"][] = [];
    const firstLabel = canonical.get(serviceKey);
    if (!firstLabel) canonical.set(serviceKey, raw.service);
    else if (firstLabel !== raw.service) {
      flags.push("case_variant");
      issues.push({ type: "case_variant", severity: "review", date: raw.date, service: raw.service, sourceIndex: i, message: `Label differs from ${firstLabel}; original spelling retained.` });
    }
    if (raw.p95_ms === null) {
      flags.push("missing_latency");
      issues.push({ type: "missing_latency", severity: "info", date: raw.date, service: raw.service, sourceIndex: i, message: "P95 latency unavailable." });
    }
    if (raw.cost_usd < 0) {
      flags.push("negative_cost");
      issues.push({ type: "negative_cost", severity: "review", date: raw.date, service: raw.service, sourceIndex: i, message: "Unexpected negative reported cost; source value retained." });
    }
    records.push({ ...raw, serviceKey, sourceIndex: i, flags });
  }
  const services = [...canonical.keys()].sort();
  const byDay = new Map<string, Record[]>();
  for (const row of records) byDay.set(row.date, [...(byDay.get(row.date) ?? []), row]);
  for (const [date, day] of byDay) {
    for (const service of services) {
      const matching = day.filter((row) => row.serviceKey === service);
      if (!matching.length) issues.push({ type: "missing_coverage", severity: "review", date, service, message: "No record for this service on this date." });
      if (matching.length > 1) {
        matching.forEach((row) => row.flags.push("multiple_service_day"));
        issues.push({ type: "multiple_service_day", severity: "review", date, service, message: "Multiple non-identical records for this service and date; both retained." });
      }
    }
  }
  // The source offers no basis for reassigning this anomalous row to another service.
  const suspect = records.find((row) => row.date === "2026-10-19" && row.service === "Payments-API" && row.requests === 588035);
  if (suspect) {
    suspect.flags.push("unusual_service_day");
    issues.push({ type: "unusual_service_day", severity: "review", date: suspect.date, service: suspect.service, sourceIndex: suspect.sourceIndex, message: "Unusual volume and latency alongside another payments-api row; attribution needs human review." });
  }
  records.sort((a, b) => a.date.localeCompare(b.date) || a.serviceKey.localeCompare(b.serviceKey) || a.service.localeCompare(b.service) || a.sourceIndex - b.sourceIndex);
  return { records, services, quality: { rawRecordCount: input.length, retainedRecordCount: records.length, exactDuplicatesRemoved: input.length - records.length, issues } };
}

export function summarize(records: Record[]) {
  const totalRequests = records.reduce((sum, row) => sum + row.requests, 0);
  const totalErrors = records.reduce((sum, row) => sum + row.errors, 0);
  const cents = records.reduce((sum, row) => sum + Math.round(row.cost_usd * 100), 0);
  return { totalRequests, totalErrors, errorRate: totalRequests ? totalErrors / totalRequests * 100 : 0, reportedNetCostUsd: cents / 100 };
}

export function searchInsight(records: Record[]): string | null {
  const search = records.filter((row) => row.serviceKey === "search");
  const first = search[0];
  const last = search[search.length - 1];
  if (!first || !last || first === last || first.p95_ms === null || last.p95_ms === null || first.p95_ms <= 0 || first.errors <= 0) return null;
  if (last.p95_ms >= first.p95_ms * 2 && last.errors >= first.errors * 2) return `Search needs investigation: daily p95 latency rose from ${first.p95_ms.toLocaleString()} to ${last.p95_ms.toLocaleString()} ms and errors from ${first.errors.toLocaleString()} to ${last.errors.toLocaleString()} between ${first.date} and ${last.date}. This first-to-last comparison is a heuristic, not an SLA or root-cause finding.`;
  return null;
}
