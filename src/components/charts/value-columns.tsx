"use client";

import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import ChartTooltip from "./chart-tooltip";
import { AXIS, BRAND, GRID } from "./palette";

export interface ColumnDatum {
  label: string;
  count: number;
  pct?: number | null;
  base?: number;
  color?: string;
}

/** Vertical columns for 1–5, 0–10 and histograms, with value labels. */
export default function ValueColumns({ data, height = 220 }: { data: ColumnDatum[]; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 20, right: 8, bottom: 4, left: -12 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="label" tick={AXIS} stroke={AXIS.stroke} interval={0} />
        <YAxis allowDecimals={false} domain={[0, "auto"]} tick={AXIS} stroke={AXIS.stroke} />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(0,0,0,0.04)" }} />
        <Bar dataKey="count" radius={[4, 4, 0, 0]} isAnimationActive={false} maxBarSize={48}>
          {data.map((d, i) => (
            <Cell key={i} fill={d.color ?? BRAND.green} />
          ))}
          <LabelList dataKey="count" position="top" style={{ fontSize: 11, fill: "#344054" }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
