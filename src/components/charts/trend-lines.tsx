"use client";

import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useFormatter } from "next-intl";
import { AXIS, categoryColors, GRID } from "./palette";

interface TrendLinesProps {
  /** One entry per day ("YYYY-MM-DD" in `label`); one numeric key per series. */
  data: Record<string, string | number>[];
  series: { key: string; name: string }[];
  height?: number;
}

/** Several counts per day/week on one chart (e.g. started vs completed). */
export default function TrendLines({ data, series, height = 260 }: TrendLinesProps) {
  const format = useFormatter();
  const colors = categoryColors(series.length);
  const points = data.map((d) => ({ ...d, label: format.dateTime(new Date(`${d.label}T12:00:00Z`), { day: "numeric", month: "short", timeZone: "UTC" }) }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={points} margin={{ top: 12, right: 12, bottom: 4, left: -12 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="label" tick={AXIS} stroke={AXIS.stroke} minTickGap={24} />
        <YAxis allowDecimals={false} domain={[0, "auto"]} tick={AXIS} stroke={AXIS.stroke} />
        <Tooltip />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        {series.map((s, i) => (
          <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={colors[i]} strokeWidth={2} dot={data.length <= 31 ? { r: 2.5 } : false} isAnimationActive={false} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}
