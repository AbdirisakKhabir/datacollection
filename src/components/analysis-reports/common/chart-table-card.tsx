import ComponentCard from "@/components/common/component-card";
import type { ReactNode } from "react";

interface ChartTableCardProps {
  title: string;
  desc?: string;
  chart: ReactNode;
  table: ReactNode;
  className?: string;
}

/** A report section: the chart on top, the same numbers as a table below. */
export default function ChartTableCard({ title, desc, chart, table, className }: ChartTableCardProps) {
  return (
    <ComponentCard title={title} desc={desc} className={className}>
      <div className="space-y-5">
        {chart}
        <div className="border-t border-gray-100 pt-4 dark:border-gray-800">{table}</div>
      </div>
    </ComponentCard>
  );
}
