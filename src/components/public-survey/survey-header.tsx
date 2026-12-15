import Image from "next/image";
import FormattedText from "@/components/surveys/formatted-text";

interface SurveyHeaderProps {
  title?: string | null;
  intro?: string | null;
  children?: React.ReactNode;
}

/** Top card: green stripe, Telesom logo, survey title and intro. */
export default function SurveyHeader({ title, intro, children }: SurveyHeaderProps) {
  return (
    <header className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-theme-xs">
      <div className="h-2.5 bg-status-live" />
      <div className="space-y-3 p-5 sm:p-6">
        <Image src="/api/branding/logo" alt="Telesom" width={390} height={215} priority unoptimized className="h-12 w-auto" />
        {title && <h1 className="text-xl font-semibold text-gray-900 sm:text-2xl">{title}</h1>}
        {intro && (
          <p className="text-sm whitespace-pre-line text-gray-700">
            <FormattedText text={intro} />
          </p>
        )}
        {children}
      </div>
    </header>
  );
}
