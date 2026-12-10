import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  comparison,
  rateComparison,
  filterRecords,
  previousPeriod,
  sortRecords,
  summary,
  serviceOverview,
  trendPoints,
  axisTicks,
} from "../lib/dashboard";
import { prepareDataset, searchInsight } from "../lib/usage";

const rows = prepareDataset(
  JSON.parse(readFileSync("data/service-usage.json", "utf8")) as unknown,
).records;
describe("dashboard selections", () => {
  it("uses inclusive dates and composes service and table search", () => {
    const selected = filterRecords(
      rows,
      "payments-api",
      "2026-10-19",
      "2026-10-19",
    );
    expect(selected).toHaveLength(2);
    expect(selected.some((row) => row.service === "Payments-API")).toBe(true);
    expect(
      filterRecords(
        selected,
        "all",
        "2026-10-19",
        "2026-10-19",
        " AP-SOUTH-1 ",
      ),
    ).toHaveLength(2);
    expect(filterRecords(rows, "all", "2026-10-20", "2026-10-19")).toHaveLength(
      0,
    );
    expect(
      filterRecords(rows, "all", "2026-10-01", "2026-10-30", "not-a-region"),
    ).toHaveLength(0);
  });
  it("sorts dates before pagination with stable ties", () => {
    expect(
      sortRecords(rows, "desc")
        .slice(0, 12)
        .map((row) => row.date),
    ).toEqual([...Array(8).fill("2026-10-30"), ...Array(4).fill("2026-10-29")]);
    expect(sortRecords(rows, "asc")[0].date).toBe("2026-10-01");
    const tied = rows.filter((row) => row.date === "2026-10-19");
    expect(sortRecords(tied, "asc").map((row) => row.sourceIndex)).toEqual(
      [...tied]
        .sort((a, b) => a.sourceIndex - b.sourceIndex)
        .map((row) => row.sourceIndex),
    );
  });
  it("preserves all services including missing coverage in the comparison", () => {
    const services = [...new Set(rows.map((row) => row.serviceKey))];
    const overview = serviceOverview(
      rows,
      services,
      "2026-10-19",
      "2026-10-19",
    );
    expect(overview).toHaveLength(8);
    expect(
      overview.find((row) => row.key === "web-gateway")?.records,
    ).toHaveLength(0);
    expect(
      overview.find((row) => row.key === "payments-api")?.latency,
    ).toBeNull();
  });
  it("uses honest chart domains and preserves gaps and negative values", () => {
    const selected = filterRecords(rows, "search", "2026-10-01", "2026-10-30");
    const ticks = axisTicks(selected.map((row) => row.requests));
    expect(ticks[0]).toBeLessThanOrEqual(
      Math.min(...selected.map((row) => row.requests)),
    );
    expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(
      Math.max(...selected.map((row) => row.requests)),
    );
    expect(ticks.every((value, i) => !i || value > ticks[i - 1])).toBe(true);
    const negativeTicks = axisTicks([-0.0001]);
    expect(negativeTicks[negativeTicks.length - 1]).toBe(0);
    expect(negativeTicks.length).toBeLessThanOrEqual(6);
    expect(axisTicks([0]).every((tick) => Number.isFinite(tick))).toBe(true);
    expect(
      trendPoints(
        filterRecords(rows, "search", "2026-10-09", "2026-10-09"),
        "cost_usd",
        "2026-10-09",
        "2026-10-09",
      )[0].value,
    ).toBe(-130.28);
    expect(
      trendPoints(
        filterRecords(rows, "web-gateway", "2026-10-18", "2026-10-20"),
        "requests",
        "2026-10-18",
        "2026-10-20",
      )[1].value,
    ).toBeNull();
    expect(
      trendPoints(
        filterRecords(rows, "auth-api", "2026-10-15", "2026-10-15"),
        "p95_ms",
        "2026-10-15",
        "2026-10-15",
      )[0].value,
    ).toBeNull();
  });
  it("compares only an available equal-duration prior period", () => {
    expect(
      previousPeriod(rows, "search", "2026-10-01", "2026-10-30", "2026-10-01"),
    ).toBeNull();
    const previous = previousPeriod(
      rows,
      "search",
      "2026-10-16",
      "2026-10-30",
      "2026-10-01",
    );
    expect(previous?.start).toBe("2026-10-01");
    expect(previous?.end).toBe("2026-10-15");
    expect(previous?.totalRequests).toBe(
      summary(filterRecords(rows, "search", "2026-10-01", "2026-10-15"))
        .totalRequests,
    );
    expect(rateComparison(0.5, 0.25)).toContain("0.250 percentage points");
    expect(comparison(10, 0)).toBe("Previous value was zero");
    expect(comparison(10, undefined)).toBe("No comparison period");
  });
  it("keeps selected-range insight tied to observed measurements", () => {
    expect(
      searchInsight(filterRecords(rows, "search", "2026-10-30", "2026-10-30")),
    ).toBeNull();
    expect(
      searchInsight(filterRecords(rows, "search", "2026-10-01", "2026-10-30")),
    ).toContain("1,389");
  });
});
