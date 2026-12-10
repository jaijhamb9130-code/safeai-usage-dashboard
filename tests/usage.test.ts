import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { prepareDataset, searchInsight, summarize } from "../lib/usage";

const source = JSON.parse(readFileSync("data/service-usage.json", "utf8")) as unknown[];
const dataset = prepareDataset(source);

describe("supplied usage dataset", () => {
  it("removes only the exact duplicate", () => {
    expect(dataset.quality.rawRecordCount).toBe(241);
    expect(dataset.quality.exactDuplicatesRemoved).toBe(1);
    expect(dataset.records).toHaveLength(240);
    const duplicate = dataset.records.filter((row) => row.date === "2026-10-12" && row.serviceKey === "payments-api");
    expect(duplicate).toHaveLength(1);
    const extra = { ...duplicate[0], requests: duplicate[0].requests + 1 };
    expect(prepareDataset([duplicate[0], extra]).records).toHaveLength(2);
  });

  it("preserves case variants and the October 19 attribution anomaly", () => {
    expect(dataset.services).toHaveLength(8);
    const variant = dataset.records.find((row) => row.service === "Payments-API");
    expect(variant?.serviceKey).toBe("payments-api");
    expect(variant?.flags).toContain("case_variant");
    expect(variant?.flags).toContain("unusual_service_day");
    expect(dataset.quality.issues).toContainEqual(expect.objectContaining({ type: "missing_coverage", service: "web-gateway", date: "2026-10-19" }));
    expect(dataset.records.filter((row) => row.date === "2026-10-19" && row.serviceKey === "payments-api")).toHaveLength(2);
  });

  it("keeps missing latency and negative cost visible", () => {
    expect(dataset.records.filter((row) => row.p95_ms === null)).toHaveLength(2);
    expect(dataset.records.find((row) => row.date === "2026-10-09" && row.service === "search")?.cost_usd).toBe(-130.28);
    expect(dataset.quality.issues).toContainEqual(expect.objectContaining({ type: "negative_cost", date: "2026-10-09" }));
  });

  it("sorts dates and calculates weighted totals after deduplication", () => {
    expect(dataset.records.map((row) => row.date)).toEqual([...dataset.records.map((row) => row.date)].sort());
    expect(summarize(dataset.records)).toEqual({ totalRequests: 44817354, totalErrors: 168255, errorRate: 168255 / 44817354 * 100, reportedNetCostUsd: 16730 });
    const synthetic = prepareDataset([{ date: "2026-01-01", service: "a", region: "x", requests: 1, errors: 1, p95_ms: null, cost_usd: 0 }, { date: "2026-01-02", service: "a", region: "x", requests: 99, errors: 0, p95_ms: 5, cost_usd: 0 }]);
    expect(summarize(synthetic.records).errorRate).toBe(1);
  });

  it("filters by normalized service and detects the measured search change", () => {
    const payments = dataset.records.filter((row) => row.serviceKey === "payments-api");
    expect(payments).toHaveLength(31);
    expect(payments.some((row) => row.service === "Payments-API")).toBe(true);
    const insight = searchInsight(dataset.records);
    expect(insight).toContain("225 to 1,389 ms");
    expect(insight).toContain("2,192 to 9,911");
    expect(insight).not.toMatch(/caused by/i);
  });
});
