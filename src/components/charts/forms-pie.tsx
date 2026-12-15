"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip, type PieLabelRenderProps } from "recharts";
import ChartTooltip from "./chart-tooltip";
import { formsColors } from "./palette";

export interface FormsPieDatum {
  label: string;
  count: number;
  /** Share of the answers, 0–100. */
  pct: number;
}

interface FormsPieProps {
  data: FormsPieDatum[];
  height?: number;
}

const RADIAN = Math.PI / 180;

/** The percentage inside its slice (white, like Google Forms); hidden on slivers under 4 %. */
function sliceLabel({ cx, cy, midAngle, innerRadius, outerRadius, payload }: PieLabelRenderProps) {
  const d = payload as FormsPieDatum;
  if (!d || d.pct < 4) return null;
  const r = Number(innerRadius) + (Number(outerRadius) - Number(innerRadius)) * 0.62;
  const x = Number(cx) + r * Math.cos(-Number(midAngle) * RADIAN);
  const y = Number(cy) + r * Math.sin(-Number(midAngle) * RADIAN);
  return (
    <text x={x} y={y} fill="#FFFFFF" textAnchor="middle" dominantBaseline="central" fontSize={12} fontWeight={600}>
      {`${d.pct}%`}
    </text>
  );
}

/**
 * A full pie with the share written in each slice and the legend beside it,
 * like the Google Forms response summary. Every option is in the legend,
 * also those nobody chose.
 */
export default function FormsPie({ data, height = 220 }: FormsPieProps) {
  const colors = formsColors(data.length);
  const rows = data.map((d, i) => ({ ...d, color: colors[i] }));
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:gap-8">
      <div className="w-full max-w-64 shrink-0" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={rows.filter((d) => d.count > 0)}
              dataKey="count"
              nameKey="label"
              outerRadius="95%"
              startAngle={90}
              endAngle={-270}
              stroke="#FFFFFF"
              strokeWidth={rows.filter((d) => d.count > 0).length > 1 ? 1 : 0}
              labelLine={false}
              label={sliceLabel}
              isAnimationActive={false}
            >
              {rows
                .filter((d) => d.count > 0)
                .map((d) => (
                  <Cell key={d.label} fill={d.color} />
                ))}
            </Pie>
            <Tooltip content={<ChartTooltip />} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="min-w-0 space-y-1.5 text-sm">
        {rows.map((d) => (
          <li key={d.label} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: d.color }} />
            <span className="min-w-0 break-words text-gray-700 dark:text-gray-300">{d.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
