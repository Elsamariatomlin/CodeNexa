"use client";

import React from "react";
import { ActivityTrendPoint } from "@/lib/analytics/types";

interface TrendChartProps {
  data: ActivityTrendPoint[];
  height?: number;
}

/**
 * Dual-line SVG trend chart comparing Static Analysis and AI Review scores
 * strictly separately on a shared 0–100 axis. Zero external chart dependencies.
 */
export function ScoreTrendChart({ data, height = 200 }: TrendChartProps) {
  const hasAnyScore = data.some(
    (d) => d.avgStaticScore !== null || d.avgAiScore !== null
  );

  if (data.length === 0 || !hasAnyScore) {
    return (
      <div className="flex h-48 flex-col items-center justify-center rounded-md border border-dashed border-[#CFD4D0] bg-[#F6F7F6]/60 px-4 text-center dark:border-[#292D2A] dark:bg-[#080A09]">
        <p className="text-xs font-medium text-[#111512] dark:text-[#F5F5F5]">
          No score trend data yet
        </p>
        <p className="mt-1 text-[11px] text-[#5E645F] dark:text-[#A0A5A1]">
          Run static or AI code reviews to populate score progression over time.
        </p>
      </div>
    );
  }

  const width = 560;
  const padLeft = 36;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 34;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const getX = (idx: number) =>
    data.length <= 1
      ? padLeft + innerW / 2
      : padLeft + (idx / (data.length - 1)) * innerW;

  const getY = (score: number) =>
    padTop + innerH - (Math.max(0, Math.min(100, score)) / 100) * innerH;

  const buildPath = (picker: (p: ActivityTrendPoint) => number | null) => {
    let d = "";
    let penDown = false;
    data.forEach((pt, idx) => {
      const val = picker(pt);
      if (val === null) {
        penDown = false;
        return;
      }
      const x = getX(idx).toFixed(1);
      const y = getY(val).toFixed(1);
      d += penDown ? ` L ${x} ${y}` : `M ${x} ${y}`;
      penDown = true;
    });
    return d;
  };

  const staticPath = buildPath((p) => p.avgStaticScore);
  const aiPath = buildPath((p) => p.avgAiScore);
  const labelStep = data.length > 8 ? Math.ceil(data.length / 6) : 1;

  const staticPoints = data.filter((p) => p.avgStaticScore !== null);
  const aiPoints = data.filter((p) => p.avgAiScore !== null);
  const summaryText = `Showing ${data.length} time points: ${staticPoints.length} with static scores and ${aiPoints.length} with AI scores.`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono text-[#5E645F] dark:text-[#A0A5A1]">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full bg-[#525853] dark:bg-[#A0A5A1]" />
          Static Score
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full bg-[#6B9100] dark:bg-[#C6F52A]" />
          AI Score
        </span>
      </div>

      <p className="sr-only">{summaryText}</p>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="Static and AI review score trends over time"
          className="h-auto w-full min-w-[300px]"
        >
          <title>Review Score Trends</title>
          <desc>{summaryText}</desc>
          {/* Horizontal gridlines */}
          {[0, 25, 50, 75, 100].map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="currentColor"
                  strokeOpacity="0.12"
                  strokeDasharray={tick === 0 || tick === 100 ? undefined : "3 3"}
                  className="text-[#5E645F] dark:text-[#A0A5A1]"
                />
                <text
                  x={padLeft - 8}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-[#6E7470] font-mono text-[10px]"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Static Score line */}
          {staticPath && (
            <path
              d={staticPath}
              fill="none"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="stroke-[#525853] dark:stroke-[#A0A5A1]"
            />
          )}

          {/* AI Score line */}
          {aiPath && (
            <path
              d={aiPath}
              fill="none"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="stroke-[#6B9100] dark:stroke-[#C6F52A]"
            />
          )}

          {/* Points & accessible tooltips */}
          {data.map((pt, idx) => {
            const x = getX(idx);
            const showLabel =
              idx === 0 || idx === data.length - 1 || idx % labelStep === 0;
            return (
              <g key={pt.dateKey}>
                {pt.avgStaticScore !== null && (
                  <circle
                    cx={x}
                    cy={getY(pt.avgStaticScore)}
                    r="3.5"
                    className="fill-[#525853] stroke-white dark:fill-[#A0A5A1] dark:stroke-[#0D100E]"
                    strokeWidth="1.5"
                  >
                    <title>
                      {pt.label}: Static {pt.avgStaticScore}/100 ({pt.submissions}{" "}
                      submissions)
                    </title>
                  </circle>
                )}
                {pt.avgAiScore !== null && (
                  <circle
                    cx={x}
                    cy={getY(pt.avgAiScore)}
                    r="3.8"
                    className="fill-[#6B9100] stroke-white dark:fill-[#C6F52A] dark:stroke-[#0D100E]"
                    strokeWidth="1.5"
                  >
                    <title>
                      {pt.label}: AI {pt.avgAiScore}/100 ({pt.aiReviews} AI
                      reviews)
                    </title>
                  </circle>
                )}
                {showLabel && (
                  <text
                    x={x}
                    y={height - 10}
                    textAnchor="middle"
                    className="fill-[#6E7470] font-mono text-[10px]"
                  >
                    {pt.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

/**
 * Minimal stacked/paired bar visualization showing daily submission & AI review volume.
 */
export function ActivityBarChart({ data }: { data: ActivityTrendPoint[] }) {
  const maxCount = Math.max(
    1,
    ...data.map((pt) => Math.max(pt.submissions, pt.aiReviews))
  );

  if (data.length === 0 || data.every((pt) => pt.submissions === 0 && pt.aiReviews === 0)) {
    return (
      <div className="flex h-48 flex-col items-center justify-center rounded-md border border-dashed border-[#CFD4D0] bg-[#F6F7F6]/60 px-4 text-center dark:border-[#292D2A] dark:bg-[#080A09]">
        <p className="text-xs font-medium text-[#111512] dark:text-[#F5F5F5]">
          No review activity in this period
        </p>
        <p className="mt-1 text-[11px] text-[#5E645F] dark:text-[#A0A5A1]">
          Submit source code or expand the timeframe selector to inspect history.
        </p>
      </div>
    );
  }

  const totalSubs = data.reduce((sum, pt) => sum + pt.submissions, 0);
  const totalAi = data.reduce((sum, pt) => sum + pt.aiReviews, 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono text-[#5E645F] dark:text-[#A0A5A1]">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-sm bg-[#525853] dark:bg-[#6E7470]" />
          Static Submissions
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-sm bg-[#6B9100] dark:bg-[#C6F52A]" />
          AI Reviews
        </span>
      </div>

      <p className="sr-only">
        Activity summary across {data.length} periods: {totalSubs} static
        submissions and {totalAi} AI reviews.
      </p>

      <div
        role="img"
        aria-label={`Daily activity chart: ${totalSubs} static submissions and ${totalAi} AI reviews across ${data.length} periods`}
        className="flex h-44 items-end justify-between gap-1.5 overflow-x-auto pt-3"
      >
        {data.map((pt) => {
          const subPct = pt.submissions > 0 ? Math.max(8, Math.round((pt.submissions / maxCount) * 100)) : 0;
          const aiPct = pt.aiReviews > 0 ? Math.max(8, Math.round((pt.aiReviews / maxCount) * 100)) : 0;
          return (
            <div
              key={pt.dateKey}
              className="flex min-w-[26px] flex-1 flex-col items-center gap-1.5"
              title={`${pt.label}: ${pt.submissions} static submission${pt.submissions === 1 ? "" : "s"}, ${pt.aiReviews} AI review${pt.aiReviews === 1 ? "" : "s"}`}
            >
              <span className="font-mono text-[10px] text-[#6E7470]">
                {pt.submissions}
              </span>
              <div className="flex h-28 w-full max-w-9 items-end justify-center gap-0.5 rounded bg-[#ECEEEC] p-0.5 dark:bg-[#141816]">
                {subPct > 0 && (
                  <div
                    className="w-1/2 rounded-sm bg-[#525853] transition-all duration-300 dark:bg-[#6E7470]"
                    style={{ height: `${subPct}%` }}
                  />
                )}
                {aiPct > 0 && (
                  <div
                    className="w-1/2 rounded-sm bg-[#6B9100] transition-all duration-300 dark:bg-[#C6F52A]"
                    style={{ height: `${aiPct}%` }}
                  />
                )}
              </div>
              <span className="truncate font-mono text-[9px] text-[#6E7470]">
                {pt.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
