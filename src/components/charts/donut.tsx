"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import ChartTooltip from "./chart-tooltip";
import { categoryColors } from "./palette";

export interface DonutDatum {
  label: string;
  count: number;
  pct?: number | null;
  base?: number;
  color?: string;
}

interface DonutProps {
  data: DonutDatum[];
  /** Big text in the middle (e.g. "75%") and a small line under it. */
  centerValue?: string;
  centerLabel?: string;
  height?: number;
  /** Show the legend under the chart. */
  legend?: boolean;
}

/** A pie with a hole: shares of a whole, with the main number in the middle and a legend with percentages. */
export default function Donut({
  data,
  centerValue,
  centerLabel,
  height = 200,
  legend = true,
}: DonutProps) {
  const colors = categoryColors(data.length);
  const total = data.reduce((a, d) => a + d.count, 0);
  const rows = data.map((d, i) => ({
    ...d,
    color: d.color ?? colors[i],
    pct: d.pct ?? (total ? Math.round((d.count / total) * 1000) / 10 : 0),
  }));
  return (
    <div className="min-w-0">
      <div className="relative" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={rows}
              dataKey="count"
              nameKey="label"
              innerRadius="62%"
              outerRadius="92%"
              paddingAngle={rows.length > 1 ? 1.5 : 0}
              stroke="none"
              isAnimationActive={false}
            >
              {rows.map((d) => (
                <Cell key={d.label} fill={d.color} />
              ))}
            </Pie>
            <Tooltip content={<ChartTooltip />} />
          </PieChart>
        </ResponsiveContainer>
        {centerValue && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-xl font-bold text-gray-800 dark:text-white/90">
              {centerValue}
            </span>
            {centerLabel && (
              <span className="max-w-24 truncate text-center text-xs text-gray-500 dark:text-gray-400">
                {centerLabel}
              </span>
            )}
          </div>
        )}
      </div>
      {legend && (
        <ul className="mt-3 space-y-1.5 text-xs">
          {rows.map((d) => (
            <li key={d.label} className="flex items-center gap-2">
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: d.color }}
              />
              <span className="min-w-0 flex-1 truncate text-gray-700 dark:text-gray-300">
                {d.label}
              </span>
              <span className="font-medium text-gray-800 dark:text-white/90">
                {Math.round(d.pct)}%
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
