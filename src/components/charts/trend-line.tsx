"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useFormatter } from "next-intl";
import ChartTooltip from "./chart-tooltip";
import { AXIS, BRAND, GRID } from "./palette";

interface TrendLineProps {
  data: { label: string; count: number }[];
  height?: number;
}

/** Completed responses per day/week. Labels are "YYYY-MM-DD". */
export default function TrendLine({ data, height = 240 }: TrendLineProps) {
  const format = useFormatter();
  const day = (s: string) => format.dateTime(new Date(`${s}T12:00:00Z`), { day: "numeric", month: "short", timeZone: "UTC" });
  const points = data.map((d) => ({ ...d, label: day(d.label) }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={points} margin={{ top: 12, right: 12, bottom: 4, left: -12 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="label" tick={AXIS} stroke={AXIS.stroke} minTickGap={24} />
        <YAxis allowDecimals={false} domain={[0, "auto"]} tick={AXIS} stroke={AXIS.stroke} />
        <Tooltip content={<ChartTooltip />} />
        <Line type="monotone" dataKey="count" stroke={BRAND.green} strokeWidth={2} dot={data.length <= 31 ? { r: 2.5 } : false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}
