import { defaultConsent, publicTexts } from "@/server/public-texts";
import { z } from "zod";
import { recordEvent } from "@/server/security/monitor";
import { ConflictError, ValidationError } from "@/server/errors";
import { loadDefinition } from "@/server/services/surveys";
import { parseBody, route } from "@/server/http";
import {
  deviceDetails,
  deviceIdOf,
  findLink,
  ipHash,
  isTestRequest,
  limitPublic,
  limitStart,
  publicJson,
  setDeviceCookie,
  setResumeCookie,
  verifyTurnstile,
} from "@/server/public-survey";
import { startResponse } from "@/server/services/response-recorder";

type Params = { token: string };

const schema = z.object({
  consent: z.boolean().optional(),
  regionId: z.string().max(40).nullish(),
  customerType: z.enum(["prepaid", "postpaid"]).nullish(),
  phone: z.string().max(20).nullish(),
  turnstileToken: z.string().max(4096).nullish(),
});

/** Starts a response; the resume cookie identifies it from now on. */
export const POST = route<Params>(async (req, { params }) => {
  await limitPublic(req);
  const { token } = await params;
  const body = await parseBody(req, schema);
  const link = await findLink(token);
  const isTest = await isTestRequest(req);
  const m = await publicTexts();
  if (!isTest) await limitStart(req, link.surveyId);
  if (link.survey.botCheck && !isTest && !(await verifyTurnstile(body.turnstileToken, req))) {
    // PUBLIC_ABUSE detector: many bot-check failures on one survey.
    await recordEvent("bot_failed", { subject: link.survey.id });
    throw new ConflictError(m.botCheckFailed);
  }

  // A consent text means the respondent must agree before starting.
  if (link.survey.currentVersionId) {
    const def = await loadDefinition(link.survey.currentVersionId);
    // The survey's own consent text, or the default one from Settings › Public survey page.
    const consent = def.texts[def.defaultLanguage]?.consent || (await defaultConsent());
    if (consent && body.consent !== true) throw new ValidationError({ consent: [m.consentRequired] });
  }

  const device = deviceIdOf(req);
  const step = await startResponse({
    surveyId: link.surveyId,
    shareLinkId: link.id,
    channel: "WEB",
    respondent: { regionId: body.regionId, customerType: body.customerType, phone: body.phone?.replace(/[\s-]/g, "") },
    device: { deviceId: device.id, ipHash: ipHash(req), ...deviceDetails(req) },
    isTest,
  });
  const { resumeToken, ...rest } = step;
  const res = publicJson(rest);
  if (device.isNew) setDeviceCookie(res, device.id);
  if (resumeToken) setResumeCookie(res, token, resumeToken);
  return res;
});
