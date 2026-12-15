import { cn } from "@/utils";

/** A full-height page section with the app's spacing. */
export default function Screen({ title, children, className }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("mx-auto w-full max-w-xl space-y-4 px-4 py-4", className)}>
      {title && <h1 className="text-xl font-bold text-gray-900">{title}</h1>}
      {children}
    </section>
  );
}
