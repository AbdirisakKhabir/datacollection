import { z } from "zod";
import { db } from "@/server/db";
import { ValidationError } from "@/server/errors";
import { fieldRoute } from "@/server/field-route";
import { msg } from "@/server/messages";
import { assertFileQuestion, storeResponseFile } from "@/server/services/response-files";

const fields = z.object({
  surveyId: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  versionId: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  questionKey: z.string().regex(/^[a-z][a-z0-9_]{0,59}$/),
  clientResponseId: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
});

/**
 * A file for a File upload answer, sent before its interview (multipart:
 * `file`, `surveyId`, `versionId`, `questionKey`, `clientResponseId`). It
 * waits until the interview syncs, then joins the response.
 */
export const POST = fieldRoute(
  async (req, ctx) => {
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    const parsed = fields.safeParse({
      surveyId: form?.get("surveyId"),
      versionId: form?.get("versionId"),
      questionKey: form?.get("questionKey"),
      clientResponseId: form?.get("clientResponseId"),
    });
    if (!(file instanceof File) || !parsed.success) throw new ValidationError({ file: [msg("validation.required")] });
    const input = parsed.data;

    // Only for surveys this agent is assigned to.
    const assigned = await db.fieldAssignment.findFirst({ where: { agentId: ctx.user.id, surveyId: input.surveyId }, select: { id: true } });
    if (!assigned) throw new ValidationError({ file: [msg("api.notFound")] });
    const question = await db.question.findFirst({
      where: { key: input.questionKey, version: { id: input.versionId, surveyId: input.surveyId } },
      select: { type: true },
    });
    assertFileQuestion(question?.type);

    const stored = await storeResponseFile({
      buf: Buffer.from(await file.arrayBuffer()),
      name: file.name,
      surveyId: input.surveyId,
      questionKey: input.questionKey,
      owner: { deviceId: ctx.device.id, clientResponseId: input.clientResponseId },
    });
    return { file: stored };
  },
  { maxBytes: 11 * 1024 * 1024 },
);
