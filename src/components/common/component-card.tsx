import { cn } from "@/utils";

interface ComponentCardProps {
  title?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  desc?: React.ReactNode;
  /** Content shown at the end of the header row (buttons, badges). */
  action?: React.ReactNode;
}

export default function ComponentCard({
  title,
  children,
  className,
  bodyClassName,
  desc,
  action,
}: ComponentCardProps) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3",
        className,
      )}
    >
      {(title || action) && (
        <div className="flex flex-wrap items-start justify-between gap-3 px-6 py-5">
          <div>
            {title && (
              <h3 className="text-base font-medium text-gray-800 dark:text-white/90">{title}</h3>
            )}
            {desc && <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{desc}</p>}
          </div>
          {action}
        </div>
      )}
      <div
        className={cn(
          "p-4 sm:p-6",
          (title || action) && "border-t border-gray-100 dark:border-gray-800",
          bodyClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}
