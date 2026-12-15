"use client";

import { Bar, BarChart, CartesianGrid, LabelList, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AXIS, categoryColors, GRID } from "./palette";

interface GroupedBarsProps {
  /** One entry per x group; keys = series names. */
  data: Record<string, string | number>[];
  series: string[];
  stacked?: boolean;
  /** Values are percentages. */
  percent?: boolean;
  height?: number;
}

/** Grouped or 100% stacked bars (cross-tab and compare charts). */
export default function GroupedBars({ data, series, stacked, percent, height = 300 }: GroupedBarsProps) {
  const colors = categoryColors(series.length);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 16, right: 8, bottom: 4, left: -8 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="group" tick={AXIS} stroke={AXIS.stroke} interval={0} />
        <YAxis domain={[0, percent ? 100 : "auto"]} tick={AXIS} stroke={AXIS.stroke} unit={percent ? "%" : undefined} allowDecimals={false} />
        <Tooltip formatter={(v: unknown) => (percent ? `${Math.round(Number(v))}%` : String(v))} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        {series.map((s, i) => (
          <Bar key={s} dataKey={s} fill={colors[i]} stackId={stacked ? "a" : undefined} isAnimationActive={false} maxBarSize={40}>
            <LabelList
              dataKey={s}
              position={stacked ? "center" : "top"}
              style={{ fontSize: 10, fill: stacked ? "#FFFFFF" : "#344054" }}
              formatter={(v: unknown) => (Number(v) > 0 && (!stacked || Number(v) >= 6) ? (percent ? `${Math.round(Number(v))}%` : String(v)) : "")}
            />
          </Bar>
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
