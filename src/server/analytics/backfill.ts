import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { selectionRows } from "./selections";

/**
 * Fills `answers.surveyId` and `answer_selections` for answers saved before
 * Phase 4. Safe to run any number of times: it only touches answers that
 * are still missing them.
 */
export async function backfillAnalytics(db: PrismaClient, batchSize = 2000) {
  const surveyIds = await db.$executeRaw`
    UPDATE answers a JOIN responses r ON r.id = a.responseId
    SET a.surveyId = r.surveyId
    WHERE a.surveyId IS NULL`;

  let selections = 0;
  let cursor: string | undefined;
  for (;;) {
    const answers = await db.answer.findMany({
      where: {
        status: "ANSWERED",
        valueOptions: { not: Prisma.DbNull },
        selections: { none: {} },
        ...(cursor ? { id: { gt: cursor } } : {}),
      },
      select: { id: true, responseId: true, surveyId: true, questionKey: true, questionType: true, valueOptions: true },
      orderBy: { id: "asc" },
      take: batchSize,
    });
    if (answers.length === 0) break;
    const rows = answers.flatMap((a) =>
      selectionRows(a.questionType, a.valueOptions).map((sel) => ({
        answerId: a.id,
        responseId: a.responseId,
        surveyId: a.surveyId!,
        questionKey: a.questionKey,
        ...sel,
      })),
    );
    if (rows.length) await db.answerSelection.createMany({ data: rows });
    selections += rows.length;
    cursor = answers[answers.length - 1].id;
    if (answers.length < batchSize) break;
  }
  return { answersUpdated: Number(surveyIds), selectionsCreated: selections };
}
