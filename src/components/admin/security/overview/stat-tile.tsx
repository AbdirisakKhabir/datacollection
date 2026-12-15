import { Link } from "@/i18n/navigation";
import { cn } from "@/utils";

interface StatTileProps {
  label: string;
  value: React.ReactNode;
  tone?: "neutral" | "good" | "warn" | "bad";
  href?: string;
  hint?: React.ReactNode;
}

const TONE = {
  neutral: "text-gray-800 dark:text-white/90",
  good: "text-green-600 dark:text-green-500",
  warn: "text-amber-600 dark:text-amber-400",
  bad: "text-red-600 dark:text-red-400",
};

/** One number on the overview. */
export default function StatTile({ label, value, tone = "neutral", href, hint }: StatTileProps) {
  const body = (
    <>
      <p className="text-sm text-gray-500 dark:text-gray-400">{label}</p>
      <p className={cn("mt-1 text-title-sm font-bold", TONE[tone])}>{value}</p>
      {hint && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{hint}</p>}
    </>
  );
  const box = "block rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/3";
  return href ? (
    <Link href={href} className={cn(box, "hover:border-brand-300 dark:hover:border-brand-500/40")}>
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
}
