import { TONE_TEXT } from "./palette";

export interface ShareSegment {
  label: string;
  pct: number | null;
  color: string;
}

/**
 * One 100% bar split into parts (Yes/No, NPS groups), with the label and
 * percentage written on each part, so it reads in black and white too.
 */
export default function ShareBar({ segments }: { segments: ShareSegment[] }) {
  const shown = segments.filter((s) => (s.pct ?? 0) > 0);
  if (!shown.length) return <div className="h-8 rounded-md bg-gray-100 dark:bg-white/5" />;
  return (
    <div className="flex h-8 w-full overflow-hidden rounded-md text-xs font-medium" role="img" aria-label={segments.map((s) => `${s.label} ${s.pct ?? 0}%`).join(", ")}>
      {shown.map((s) => (
        <div
          key={s.label}
          className="flex min-w-0 items-center justify-center truncate px-1"
          style={{ width: `${s.pct}%`, backgroundColor: s.color, color: s.color === "#FEDD00" ? TONE_TEXT.yellow : "#FFFFFF" }}
          title={`${s.label}: ${s.pct}%`}
        >
          {(s.pct ?? 0) >= 8 ? `${s.label} ${Math.round(s.pct!)}%` : ""}
        </div>
      ))}
    </div>
  );
}
