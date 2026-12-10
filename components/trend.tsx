import { useEffect, useMemo, useRef, useState } from "react";
import { axisTicks, trendPoints, type TrendMetric } from "@/lib/dashboard";
import type { Record as UsageRecord } from "@/lib/usage";

import { DetailDialog } from "./detail-dialog";

export type Metric = TrendMetric;
const labels = {
  requests: "Requests",
  errorRate: "Error rate (%)",
  p95_ms: "Daily p95 (ms)",
  cost_usd: "Reported cost (USD)",
};
const dateLabel = (date: string) =>
  new Date(date + "T00:00:00Z").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
export function Trend({
  rows,
  metric,
  start,
  end,
}: {
  rows: UsageRecord[];
  metric: Metric;
  start: string;
  end: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(710);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.max(260, entry.contentRect.width)),
    );
    if (container.current) observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  const points = useMemo(
    () => trendPoints(rows, metric, start, end),
    [rows, metric, start, end],
  );
  const [active, setActive] = useState<number | null>(null);
  const ticks = axisTicks(
    points.flatMap((point) => (point.value === null ? [] : [point.value])),
  );
  const min = ticks[0],
    max = ticks[ticks.length - 1];
  const x = (index: number) =>
    68 + (index / Math.max(1, points.length - 1)) * (width - 92);
  const y = (value: number) => 220 - ((value - min) / (max - min || 1)) * 180;
  const format = (value: number, axis = false) =>
    metric === "errorRate"
      ? value.toFixed(2) + "%"
      : new Intl.NumberFormat("en-US", {
          notation: axis ? "compact" : "standard",
          maximumFractionDigits: axis ? 2 : metric === "cost_usd" ? 2 : 0,
          ...(metric === "cost_usd"
            ? { style: "currency", currency: "USD" }
            : {}),
        }).format(value) + (metric === "p95_ms" ? " ms" : "");
  let drawing = "";
  let gap = true;
  points.forEach((point, index) => {
    if (point.value === null) gap = true;
    else {
      drawing += (gap ? " M " : " L ") + x(index) + " " + y(point.value);
      gap = false;
    }
  });
  const selected = active === null ? undefined : points[active];
  if (!points.some((point) => point.value !== null))
    return (
      <div className="trend-wrap" ref={container}>
        <div className="chart-empty">
          No measurements available for this selection.
        </div>
      </div>
    );
  return (
    <div className="trend-wrap" ref={container}>
      <div className="chart-unit">{labels[metric]}</div>
      <svg
        viewBox={`0 0 ${width} 265`}
        role="group"
        aria-label={labels[metric] + " by day"}
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1="68"
              x2={width - 24}
              y1={y(tick)}
              y2={y(tick)}
              className="gridline"
            />
            <text x="57" y={y(tick) + 4} textAnchor="end">
              {format(tick, true)}
            </text>
          </g>
        ))}
        <path d={drawing} fill="none" className="trend-line" />
        {points.map((point, index) =>
          point.value === null ? null : (
            <g key={point.date}>
              <circle
                cx={x(index)}
                cy={y(point.value)}
                r="2.5"
                className="data-point"
              />
              <circle
                cx={x(index)}
                cy={y(point.value)}
                r="9"
                fill="transparent"
                tabIndex={0}
                role="button"
                aria-label={dateLabel(point.date) + ": " + format(point.value)}
                onMouseEnter={() => setActive(index)}
                onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(index)}
                onBlur={() => setActive(null)}
                onClick={() => setActive(index)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setActive(index);
                  }
                  if (event.key === "Escape") setActive(null);
                }}
              />
            </g>
          ),
        )}
        {[0, Math.floor((points.length - 1) / 2), points.length - 1]
          .filter((v, i, list) => list.indexOf(v) === i)
          .map((index) => (
            <text
              key={index}
              x={x(index)}
              y="248"
              textAnchor={
                index === 0
                  ? "start"
                  : index === points.length - 1
                    ? "end"
                    : "middle"
              }
            >
              {dateLabel(points[index].date).replace(", 2026", "")}
            </text>
          ))}
      </svg>
      {selected && selected.value !== null && (
        <div className="chart-tooltip" role="status">
          <b>{dateLabel(selected.date)}</b>
          <span>
            {labels[metric]}: {format(selected.value)}
          </span>
        </div>
      )}
      <DetailDialog
        title="Underlying daily data"
        triggerClass="chart-data-action"
        trigger="View underlying data"
      >
        <p>
          Daily totals for requests and reported cost; daily errors / requests
          for error rate. P95 requires one service and one measurement per day.
          Missing or ambiguous days are gaps.
        </p>
        <table className="underlying-table">
          <thead>
            <tr>
              <th scope="col" className="text-column">
                Date
              </th>
              <th scope="col" className="numeric-column">
                {labels[metric]}
              </th>
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.date}>
                <th scope="row" className="text-column">
                  {dateLabel(point.date)}
                </th>
                <td className="numeric-column">
                  {point.value === null ? "Unavailable" : format(point.value)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </DetailDialog>
    </div>
  );
}
