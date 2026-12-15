import { cn } from "@/utils";

interface BigButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: "primary" | "secondary" | "danger";
}

/** At least 48 px high, readable outdoors (spec §4). */
export default function BigButton({ tone = "primary", className, ...props }: BigButtonProps) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-base font-semibold transition-colors disabled:opacity-50",
        tone === "primary" && "bg-status-live text-white active:bg-status-live/85",
        tone === "secondary" && "border-2 border-gray-300 bg-white text-gray-900 active:bg-gray-100",
        tone === "danger" && "border-2 border-red-600 bg-white text-red-700 active:bg-red-50",
        className,
      )}
    />
  );
}
