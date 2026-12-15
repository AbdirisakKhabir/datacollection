import { route } from "@/server/http";
import { findLink, limitPublic, publicJson, requireResponse } from "@/server/public-survey";
import { currentStep } from "@/server/services/response-recorder";

type Params = { token: string };

/** The current page of the respondent's response (from the resume cookie). */
export const GET = route<Params>(async (req, { params }) => {
  await limitPublic(req);
  const link = await findLink((await params).token);
  const r = await requireResponse(req, link);
  return publicJson(await currentStep(r.id));
});
