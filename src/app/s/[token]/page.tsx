import { publicTexts } from "@/server/public-texts";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import PublicSurvey from "@/components/public-survey";
import MessageScreen from "@/components/public-survey/message-screen";
import { db } from "@/server/db";
import { findLink, isTestRequest, publicInfo, resumeCookie } from "@/server/public-survey";

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ test?: string }> };

async function load(token: string) {
  try {
    return await findLink(token);
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const link = await load((await params).token);
  return { title: link ? link.survey.title : "Telesom" };
}

/** The public survey page: anyone with the link can answer (spec §3). */
export default async function PublicSurveyPage({ params, searchParams }: Props) {
  const { token } = await params;
  const link = await load(token);
  if (!link) return <MessageScreen message={(await publicTexts()).invalidLink} />;

  const isTest = await isTestRequest(new URLSearchParams({ test: (await searchParams).test ?? "" }));
  const info = await publicInfo(link, isTest);

  // A response this browser started earlier can be continued.
  const resumeToken = (await cookies()).get(resumeCookie(token))?.value;
  const existing = resumeToken
    ? await db.response.findFirst({
        where: { resumeToken, surveyId: link.surveyId, deletedAt: null, status: { in: ["IN_PROGRESS", "ABANDONED"] } },
        select: { id: true },
      })
    : null;

  return <PublicSurvey info={info} resume={Boolean(existing)} />;
}
