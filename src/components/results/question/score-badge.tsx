import { TONE_COLOR, TONE_TEXT } from "@/components/charts/palette";
import { csatTone, npsTone } from "@/server/analytics/scores";
import { cn } from "@/utils";

interface ScoreBadgeProps {
  kind: "nps" | "csat";
  value: number | null | undefined;
  size?: "sm" | "lg";
}

/** NPS / CSAT number on its red / yellow / green colour (spec §5.3). */
export default function ScoreBadge({ kind, value, size = "sm" }: ScoreBadgeProps) {
  if (value == null) return <span className="text-gray-400">–</span>;
  const tone = kind === "nps" ? npsTone(value) : csatTone(value);
  const text = kind === "nps" ? (value > 0 ? `+${value}` : String(value)) : `${value}%`;
  return (
    <span
      className={cn("inline-flex items-center justify-center rounded-lg font-semibold tabular-nums", size === "lg" ? "min-w-20 px-3 py-1.5 text-heading-six" : "min-w-12 px-2 py-0.5 text-sm")}
      style={{ backgroundColor: TONE_COLOR[tone], color: TONE_TEXT[tone] }}
    >
      {text}
    </span>
  );
}
