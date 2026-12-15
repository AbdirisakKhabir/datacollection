import { z } from "zod";
import { ValidationError } from "@/server/errors";
import { route } from "@/server/http";
import { msg } from "@/server/messages";
import { findLink, limitPublic, publicJson, requireResponse } from "@/server/public-survey";
import { db } from "@/server/db";
import { assertFileQuestion, storeResponseFile } from "@/server/services/response-files";

type Params = { token: string };

const questionKey = z.string().regex(/^[a-z][a-z0-9_]{0,59}$/);

/**
 * One file for a File upload question (multipart: `file`, `questionKey`).
 * The resume cookie identifies the response; the answer later lists the
 * returned id, and the recorder checks it belongs to this response.
 */
export const POST = route<Params>(async (req, { params }) => {
  await limitPublic(req);
  const link = await findLink((await params).token);
  const r = await requireResponse(req, link);
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const key = questionKey.safeParse(form?.get("questionKey"));
  if (!(file instanceof File) || !key.success) throw new ValidationError({ file: [msg("validation.required")] });

  const response = await db.response.findUniqueOrThrow({ where: { id: r.id }, select: { surveyId: true, versionId: true, status: true } });
  if (response.status !== "IN_PROGRESS") throw new ValidationError({ file: [msg("api.notFound")] });
  const question = await db.question.findFirst({ where: { versionId: response.versionId, key: key.data }, select: { type: true } });
  assertFileQuestion(question?.type);

  const stored = await storeResponseFile({
    buf: Buffer.from(await file.arrayBuffer()),
    name: file.name,
    surveyId: response.surveyId,
    questionKey: key.data,
    owner: { responseId: r.id },
  });
  return publicJson(stored, { status: 201 });
});
