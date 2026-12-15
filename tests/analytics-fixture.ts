import { customAlphabet } from "nanoid";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { liveSurvey } from "./live-survey";

const id = customAlphabet("abcdefghijklmnopqrstuvwxyz0123456789", 25);

/**
 * 500 counted responses with hand-checkable numbers, plus responses that
 * must NOT count (rejected, test, deleted, in progress). Regions alternate
 * Maroodijeex (even i) / Togdheer (odd i).
 *
 * q_network: good 300 · ok 100 · poor 100           (i % 10 < 6 / < 8 / else)
 * q_services: zaad 375 · data 250 (multiple choice)  (i%2==0 zaad; i%4==1 both; i%4==3 data)
 * q_rating: 1–5, 100 each → avg 3.0, CSAT 40%
 * q_nps: i % 11 → 0–4: 46 each, 5–10: 45 each → promoters 90, detractors 320 → NPS −46
 * q_age: 20 + i % 30, skipped when i % 25 == 0 (20 skipped)
 * q_comment: "Internetka waa gaabis" when i % 50 == 0 (10), else skipped
 * q_again: yes when i % 3 == 0 (167), else no (333)
 * 5 of them (i = 1, 3, 5, 7, 9; all Togdheer) are FLAGGED.
 */
export async function analyticsFixture() {
  const surveyId = await liveSurvey({ settings: { allowMultipleAnswers: true } });
  const survey = await db.survey.findUniqueOrThrow({ where: { id: surveyId } });
  const versionId = survey.currentVersionId!;
  const [mj, tg] = await Promise.all([db.region.findFirstOrThrow({ where: { code: "MJ" } }), db.region.findFirstOrThrow({ where: { code: "TG" } })]);
  const link = await db.shareLink.findFirstOrThrow({ where: { surveyId } });
  const base = Date.now() - 20 * 86_400_000;

  const responses: Prisma.ResponseCreateManyInput[] = [];
  const answers: Prisma.AnswerCreateManyInput[] = [];
  const selections: Prisma.AnswerSelectionCreateManyInput[] = [];

  const add = (i: number, extra: Partial<Prisma.ResponseCreateManyInput>, values: Record<string, unknown>) => {
    const rid = id();
    const at = new Date(base + (i % 20) * 86_400_000);
    responses.push({
      id: rid, surveyId, versionId, shareLinkId: link.id, channel: "WEB", language: i % 5 === 0 ? "en" : "so",
      regionId: i % 2 === 0 ? mj.id : tg.id, customerType: i % 4 < 3 ? "prepaid" : "postpaid",
      status: "COMPLETED", path: [], startedAt: at, lastActivityAt: at, completedAt: at, durationSeconds: 60 + (i % 7) * 10, ...extra,
    });
    const types: Record<string, Prisma.AnswerCreateManyInput["questionType"]> = {
      q_network: "SINGLE_CHOICE", q_services: "MULTIPLE_CHOICE", q_comment: "TEXT", q_age: "NUMBER", q_rating: "RATING", q_nps: "NPS", q_again: "YES_NO",
    };
    for (const [key, v] of Object.entries(values)) {
      const aid = id();
      const options = Array.isArray(v) ? (v as string[]) : typeof v === "string" && key !== "q_comment" ? [v] : null;
      answers.push({
        id: aid, responseId: rid, surveyId, questionKey: key, questionType: types[key], answeredAt: at,
        status: v === null ? "SKIPPED" : "ANSWERED",
        valueNumber: typeof v === "number" ? v : null,
        valueText: key === "q_comment" && typeof v === "string" ? v : null,
        valueOptions: options ?? undefined,
      });
      for (const o of options ?? []) selections.push({ answerId: aid, responseId: rid, surveyId, questionKey: key, optionKey: o });
    }
  };

  for (let i = 0; i < 500; i++) {
    add(i, { qualityStatus: [1, 3, 5, 7, 9].includes(i) ? "FLAGGED" : "OK" }, {
      q_network: i % 10 < 6 ? "opt_good" : i % 10 < 8 ? "opt_ok" : "opt_poor",
      q_services: i % 2 === 0 ? ["opt_zaad"] : i % 4 === 1 ? ["opt_zaad", "opt_data"] : ["opt_data"],
      q_comment: i % 50 === 0 ? "Internetka waa gaabis" : null,
      q_age: i % 25 === 0 ? null : 20 + (i % 30),
      q_rating: (i % 5) + 1,
      q_nps: i % 11,
      q_again: i % 3 === 0 ? "yes" : "no",
    });
  }
  // Not counted: every one answers "poor" so a leak would show.
  const poor = { q_network: "opt_poor", q_rating: 1, q_nps: 0 };
  for (let i = 0; i < 5; i++) add(1000 + i, { qualityStatus: "REJECTED" }, poor);
  for (let i = 0; i < 5; i++) add(1100 + i, { isTest: true }, poor);
  for (let i = 0; i < 5; i++) add(1200 + i, { deletedAt: new Date() }, poor);
  for (let i = 0; i < 5; i++) add(1300 + i, { status: "IN_PROGRESS", completedAt: null, durationSeconds: null }, { q_network: "opt_poor" });

  await db.response.createMany({ data: responses });
  await db.answer.createMany({ data: answers });
  await db.answerSelection.createMany({ data: selections });
  return { surveyId, versionId, mj, tg, link };
}
