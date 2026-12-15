import { useTranslations } from "next-intl";
import Image from "next/image";

interface AuthCardProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

/** Centered auth card with the Telesom logo on top of the form. */
export default function AuthCard({ title, subtitle, children }: AuthCardProps) {
  const t = useTranslations("auth");

  return (
    <div className="w-full max-w-md">
      <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-theme-lg sm:p-8 dark:border-gray-800 dark:bg-gray-900">
        <div className="mb-6 flex justify-center">
          {/* White plate keeps the logo readable in dark mode too. */}
          <div className="rounded-xl bg-white px-4 py-2">
            <Image
              width={390}
              height={215}
              unoptimized
              className="h-20 w-auto"
              src="/api/branding/logo"
              alt="Telesom"
              priority
            />
          </div>
        </div>
        <div className="mb-6 text-center">
          <h1 className="mb-2 text-title-sm font-semibold text-gray-800 dark:text-white/90">{title}</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">{subtitle}</p>
        </div>
        {children}
      </div>
      <p className="mt-6 text-center text-sm text-gray-500 dark:text-gray-400">{t("panelTagline")}</p>
    </div>
  );
}
