import Forbidden from "@/components/common/forbidden";
import ResponseDetail from "@/components/responses/response-detail";
import type { ResponseDetail as Detail } from "@/components/responses/types";
import { serialize } from "@/lib/serialize";
import { NotFoundError } from "@/server/errors";
import { guardPage } from "@/server/page-guard";
import { getResponse } from "@/server/services/responses";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("response") };
}

export default async function ResponsePage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await guardPage("responses.view");
  if (!user) return <Forbidden />;
  const response = await getResponse(user, id).catch((e: unknown) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  return <ResponseDetail initial={serialize<Detail>(response)} />;
}
