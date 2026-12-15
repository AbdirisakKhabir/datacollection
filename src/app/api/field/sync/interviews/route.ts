import { fieldUploadSchema } from "@/lib/validation/field";
import { fieldRoute } from "@/server/field-route";
import { parseBody } from "@/server/http";
import { renewToken } from "@/server/services/field-devices";
import { processUpload } from "@/server/services/field-sync";

/** Up to 25 interviews; a result per interview and a renewed device token. */
export const POST = fieldRoute(async (req, { device, user }) => {
  // Not strict: an older app version may send extra fields, and interviews must never be lost.
  const body = await parseBody(req, fieldUploadSchema, { strict: false });
  const appVersion = (body.interviews[0] as { appVersion?: string } | undefined)?.appVersion ?? null;
  const out = await processUpload(device, user, body.interviews, { waitingCount: body.waitingCount, appVersion });
  return { results: out.results, token: await renewToken(device), serverTime: new Date().toISOString() };
});
