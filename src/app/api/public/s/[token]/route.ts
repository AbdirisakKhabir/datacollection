import { route } from "@/server/http";
import {
  deviceIdOf,
  findLink,
  isTestRequest,
  limitPublic,
  publicInfo,
  publicJson,
  responseFromCookie,
  setDeviceCookie,
} from "@/server/public-survey";
import { recordVisit } from "@/server/services/share-links";

type Params = { token: string };

/** Start-screen details. Counts a visit (once per device per day) and says whether there's a response to resume. */
export const GET = route<Params>(async (req, { params }) => {
  await limitPublic(req);
  const { token } = await params;
  const link = await findLink(token);
  const isTest = await isTestRequest(req);
  const info = await publicInfo(link, isTest);
  const device = deviceIdOf(req);
  if (!isTest) await recordVisit(link.id, device.id);
  const existing = await responseFromCookie(req, link);
  const resume = Boolean(existing && (existing.status === "IN_PROGRESS" || existing.status === "ABANDONED"));
  const res = publicJson({ ...info, resume });
  if (device.isNew) setDeviceCookie(res, device.id);
  return res;
});
