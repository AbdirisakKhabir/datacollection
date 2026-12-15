import { customAlphabet } from "nanoid";
import type { Prisma, PrismaClient } from "../src/generated/prisma/client";

/**
 * SEED_LOAD_TEST=true: one LIVE survey with 100,000 completed responses, to
 * check the results page stays under 2 seconds (spec §10). Not for production.
 */
const id = customAlphabet("abcdefghijklmnopqrstuvwxyz0123456789", 25);

export async function seedLoadTest(db: PrismaClient, adminId: string, total = Number(process.env.LOAD_TEST_RESPONSES || 100_000)) {
  if (process.env.NODE_ENV === "production") return;
  if (await db.survey.findFirst({ where: { title: "Load test – 100,000 responses" } })) {
    console.log("• load test survey already exists");
    return;
  }
  const { writeVersionContent } = await import("../src/server/services/survey-tree");
  const { networkSurvey } = await import("./demo-surveys");
  const regions = await db.region.findMany();
  const year = new Date().getUTCFullYear();
  const count = await db.survey.count();

  const survey = await db.$transaction(async (tx) => {
    const s = await tx.survey.create({
      data: {
        code: `SRV-${year}-9${String(count).padStart(3, "0")}`,
        title: "Load test – 100,000 responses",
        status: "LIVE",
        defaultLanguage: "so",
        regionTarget: "ALL",
        wasEverPublished: true,
        createdById: adminId,
        languages: { create: [{ language: "so" }, { language: "en" }] },
        channels: { create: [{ channel: "WEB" }] },
      },
    });
    const v = await tx.surveyVersion.create({ data: { surveyId: s.id, versionNo: 1, status: "PUBLISHED", publishedAt: new Date(), publishedById: adminId } });
    await writeVersionContent(tx as never, v.id, networkSurvey, ["so", "en"]);
    await tx.survey.update({ where: { id: s.id }, data: { currentVersionId: v.id } });
    return { id: s.id, versionId: v.id };
  }, { timeout: 60_000 });

  const qs = networkSurvey.questions;
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)];
  const BATCH = 2000;
  const started = Date.now();
  for (let done = 0; done < total; done += BATCH) {
    const responses: Prisma.ResponseCreateManyInput[] = [];
    const answers: Prisma.AnswerCreateManyInput[] = [];
    const selections: Prisma.AnswerSelectionCreateManyInput[] = [];
    for (let i = 0; i < Math.min(BATCH, total - done); i++) {
      const rid = id();
      const at = new Date(Date.now() - rand() * 120 * 86_400_000);
      responses.push({
        id: rid, surveyId: survey.id, versionId: survey.versionId, channel: "WEB", language: rand() < 0.8 ? "so" : "en",
        status: "COMPLETED", regionId: pick(regions).id, customerType: rand() < 0.75 ? "prepaid" : "postpaid", path: [],
        startedAt: at, lastActivityAt: at, completedAt: at, durationSeconds: 40 + Math.floor(rand() * 300),
        qualityStatus: rand() < 0.03 ? "FLAGGED" : "OK",
      });
      for (const q of qs) {
        const aid = id();
        let options: string[] | null = null;
        let number: number | null = null;
        let text: string | null = null;
        if (q.type === "SINGLE_CHOICE") options = [pick(q.options).key];
        else if (q.type === "MULTIPLE_CHOICE") options = q.options.filter(() => rand() < 0.4).map((o) => o.key).slice(0, 3);
        else if (q.type === "YES_NO") options = [rand() < 0.6 ? "yes" : "no"];
        else if (q.type === "RATING") number = 1 + Math.floor(rand() * 5);
        else if (q.type === "NPS") number = Math.floor(rand() * 11);
        else if (q.type === "TEXT") text = rand() < 0.1 ? pick(["Internetka waa gaabis", "Adeeg fiican", "Shabakadda ha la hagaajiyo"]) : null;
        const answered = (options && options.length) || number !== null || text !== null;
        answers.push({
          id: aid, responseId: rid, surveyId: survey.id, questionKey: q.key, questionType: q.type, answeredAt: at,
          status: answered ? "ANSWERED" : "SKIPPED", valueNumber: number, valueText: text, valueOptions: options?.length ? options : undefined,
        });
        for (const o of options ?? []) selections.push({ answerId: aid, responseId: rid, surveyId: survey.id, questionKey: q.key, optionKey: o });
      }
    }
    await db.response.createMany({ data: responses });
    await db.answer.createMany({ data: answers });
    await db.answerSelection.createMany({ data: selections });
    if ((done / BATCH) % 10 === 0) console.log(`  … ${done + responses.length} responses`);
  }
  await db.survey.update({ where: { id: survey.id }, data: { completedCount: total } });
  console.log(`✔ load test survey with ${total.toLocaleString("en")} responses (${Math.round((Date.now() - started) / 1000)} s)`);
  return survey.id;
}
