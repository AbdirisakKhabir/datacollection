"use client";

import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useFormatter } from "next-intl";
import ChartTooltip from "./chart-tooltip";
import { AXIS, BRAND, GRID } from "./palette";

interface ScoreTrendProps {
  data: { label: string; score: number | null; n: number; unusual: boolean }[];
  /** NPS (−100…100) or CSAT (0…100). */
  min: number;
  /** Top of the scale (default 100). */
  max?: number;
  overall: number;
  height?: number;
}

/** A score (NPS or CSAT) per day or week, the overall score as a dashed line, unusual points in red. */
export default function ScoreTrend({ data, min, max = 100, overall, height = 260 }: ScoreTrendProps) {
  const format = useFormatter();
  const day = (s: string) => format.dateTime(new Date(`${s}T12:00:00Z`), { day: "numeric", month: "short", timeZone: "UTC" });
  const points = data.map((d) => ({ ...d, label: day(d.label) }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={points} margin={{ top: 12, right: 12, bottom: 4, left: -12 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="label" tick={AXIS} stroke={AXIS.stroke} minTickGap={24} />
        <YAxis domain={[min, max]} tick={AXIS} stroke={AXIS.stroke} />
        <ReferenceLine y={overall} stroke={BRAND.grey} strokeDasharray="4 4" />
        <Tooltip content={<ChartTooltip />} />
        <Line
          type="monotone"
          dataKey="score"
          stroke={BRAND.blue}
          strokeWidth={2}
          connectNulls
          isAnimationActive={false}
          dot={(p: { cx?: number; cy?: number; index?: number; payload?: { unusual: boolean } }) => (
            <circle key={p.index} cx={p.cx} cy={p.cy} r={p.payload?.unusual ? 5 : 2.5} fill={p.payload?.unusual ? BRAND.red : BRAND.blue} stroke="none" />
          )}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
