import Image from "next/image";
import QRCode from "qrcode";
import Forbidden from "@/components/common/forbidden";
import PrintButton from "@/components/surveys/share/print-button";
import { publicMessages } from "@/lib/public-messages";
import { guardPage } from "@/server/page-guard";
import { getShareLink, listShareLinks } from "@/server/services/share-links";
import { surveyForPage } from "@/server/survey-page";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("surveyPoster") };
}

/** A4 poster with the link's QR code, ready to print (spec §5.5). */
export default async function PosterPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ link?: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await guardPage("distributions.view");
  if (!user) return <Forbidden />;
  const survey = await surveyForPage(user, id);
  const linkId = (await searchParams).link;
  const link = linkId ? await getShareLink(user, linkId) : (await listShareLinks(user, id)).find((l) => l.source === "DEFAULT");
  if (!link || link.surveyId !== id) notFound();

  const svg = await QRCode.toString(link.url, { type: "svg", errorCorrectionLevel: "H", margin: 1 });
  const t = await getTranslations("share");

  return (
    <div className="min-h-screen bg-gray-100 py-8 print:bg-white print:py-0">
      <div className="mx-auto mb-4 flex max-w-[210mm] justify-end print:hidden">
        <PrintButton label={t("print")} />
      </div>
      <article className="mx-auto flex aspect-[210/297] w-full max-w-[210mm] flex-col items-center justify-between bg-white p-[14mm] text-center shadow-theme-lg print:shadow-none">
        <div className="h-3 w-full rounded-full bg-status-live" />
        <Image src="/api/branding/logo" alt="Telesom" width={390} height={215} unoptimized className="h-28 w-auto" />
        <h1 className="text-4xl leading-tight font-bold text-gray-900">{survey.title}</h1>
        <p className="text-2xl font-medium text-gray-700">{publicMessages().scanToAnswer}</p>
        <div className="w-[95mm] [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
        <p dir="ltr" className="font-mono text-xl text-gray-800">
          {link.url.replace(/^https?:\/\//, "")}
        </p>
        <div className="h-3 w-full rounded-full bg-status-live" />
      </article>
    </div>
  );
}
