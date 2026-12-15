import { Link } from "@/i18n/navigation";
import { cn } from "@/utils";

const TONES = {
  blue: "bg-brand-500 shadow-brand-500/30 hover:bg-brand-600",
  green: "bg-green-600 shadow-green-600/30 hover:bg-green-700",
  amber: "bg-amber-500 shadow-amber-500/30 hover:bg-amber-600",
  purple: "bg-violet-600 shadow-violet-600/30 hover:bg-violet-700",
} as const;

export type StatTone = keyof typeof TONES;

interface StatCardProps {
  label: string;
  value: number;
  icon: React.ReactNode;
  tone: StatTone;
  href?: string;
  /** Small note under the number. */
  hint?: string;
}

export default function StatCard({ label, value, icon, tone, href, hint }: StatCardProps) {
  const body = (
    <div
      className={cn(
        "relative flex h-full min-h-40 flex-col justify-between overflow-hidden rounded-2xl p-6 text-white shadow-lg transition-all duration-200 hover:-translate-y-0.5",
        TONES[tone],
      )}
    >
      {/* Decorative circles */}
      <span aria-hidden className="absolute -inset-e-8 -top-8 size-32 rounded-full bg-white/10" />
      <span aria-hidden className="absolute -inset-e-2 -bottom-12 size-24 rounded-full bg-white/10" />

      <span className="relative flex size-14 items-center justify-center rounded-xl bg-white/20 text-white [&_svg]:size-7">
        {icon}
      </span>
      <div className="relative mt-6">
        <p className="text-sm font-medium text-white/85">{label}</p>
        <p className="mt-1 text-heading-five font-bold">{value.toLocaleString("en")}</p>
        {hint && <p className="mt-0.5 text-xs text-white/80">{hint}</p>}
      </div>
    </div>
  );
  return href ? (
    <Link href={href} className="block h-full rounded-2xl focus-visible:ring-3 focus-visible:ring-brand-500/40 focus-visible:outline-none">
      {body}
    </Link>
  ) : (
    body
  );
}
