"use client";

import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import ChartTooltip from "./chart-tooltip";
import { AXIS, BRAND } from "./palette";

interface ScoreBarsProps {
  data: { label: string; score: number; n: number }[];
  /** NPS (−100…100) or CSAT (0…100). */
  min: number;
  /** Top of the scale (default 100). */
  max?: number;
  overall: number;
}

/** One bar per answer or group: its score, green above the overall score, red below. */
export default function ScoreBars({ data, min, max = 100, overall }: ScoreBarsProps) {
  const height = Math.max(120, data.length * 34 + 30);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 24, bottom: 4, left: 8 }}>
        <XAxis type="number" domain={[min, max]} tick={AXIS} stroke={AXIS.stroke} />
        <YAxis type="category" dataKey="label" width={150} tick={AXIS} stroke={AXIS.stroke} interval={0} />
        <ReferenceLine x={overall} stroke={BRAND.grey} strokeDasharray="4 4" />
        <ReferenceLine x={0} stroke={AXIS.stroke} />
        <Tooltip content={<ChartTooltip />} cursor={{ fillOpacity: 0.05 }} />
        <Bar dataKey="score" isAnimationActive={false} radius={3}>
          {data.map((d) => (
            <Cell key={d.label} fill={d.score >= overall ? BRAND.green : BRAND.red} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
