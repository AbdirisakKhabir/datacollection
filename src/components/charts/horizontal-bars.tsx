"use client";

import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import ChartTooltip from "./chart-tooltip";
import { AXIS, BRAND, GRID } from "./palette";

export interface BarDatum {
  label: string;
  count: number;
  pct?: number | null;
  base?: number;
  color?: string;
}

interface HorizontalBarsProps {
  data: BarDatum[];
  /** Show "count · pct%" labels; percentages rounded to whole numbers on charts. */
  showPct?: boolean;
  color?: string;
}

/** Horizontal bars with a value label on every bar (spec §5.5). */
export default function HorizontalBars({ data, showPct = true, color = BRAND.green }: HorizontalBarsProps) {
  const rows = data.map((d) => ({ ...d, display: showPct && d.pct != null ? `${d.count} · ${Math.round(d.pct)}%` : String(d.count) }));
  const height = Math.max(80, data.length * 36 + 30);
  const longest = Math.max(...data.map((d) => d.label.length), 4);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 84, bottom: 4, left: 4 }}>
        <CartesianGrid horizontal={false} stroke={GRID} />
        <XAxis type="number" domain={[0, (max: number) => Math.max(1, Math.ceil(max * 1.1))]} allowDecimals={false} tick={AXIS} stroke={AXIS.stroke} />
        <YAxis type="category" dataKey="label" width={Math.min(220, longest * 7 + 16)} tick={AXIS} stroke={AXIS.stroke} interval={0} />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(0,0,0,0.04)" }} />
        <Bar dataKey="count" fill={color} radius={[0, 4, 4, 0]} isAnimationActive={false} maxBarSize={26}>
          {data.map((d, i) => (
            <Cell key={i} fill={d.color ?? color} />
          ))}
          <LabelList dataKey="display" position="right" style={{ fontSize: 12, fill: "#344054" }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
