interface SectionProps {
  title: string;
  desc?: string;
  children: React.ReactNode;
}

/** A titled block of the analysis ("Why", "Who", "What people said"). */
export default function Section({ title, desc, children }: SectionProps) {
  return (
    <section className="space-y-4">
      <div className="border-s-4 border-brand-500 ps-3">
        <h2 className="text-lg font-semibold text-gray-800 dark:text-white/90">
          {title}
        </h2>
        {desc && (
          <p className="text-sm text-gray-500 dark:text-gray-400">{desc}</p>
        )}
      </div>
      {children}
    </section>
  );
}
