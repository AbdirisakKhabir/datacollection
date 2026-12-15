import { cn } from "@/utils";

interface SummaryTileProps {
  label: string;
  value: string;
  hint?: string;
  tone?: "default" | "warning";
}

export default function SummaryTile({ label, value, hint, tone = "default" }: SummaryTileProps) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/3">
      <p className="text-sm text-gray-500 dark:text-gray-400">{label}</p>
      <p className={cn("mt-2 text-heading-six font-semibold text-gray-800 dark:text-white/90", tone === "warning" && "text-amber-600 dark:text-amber-400")}>{value}</p>
      {hint && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{hint}</p>}
    </div>
  );
}
