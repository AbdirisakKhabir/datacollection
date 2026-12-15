import { route } from "@/server/http";
import { findLink, limitPublic, publicJson, requireResponse } from "@/server/public-survey";
import { goBack } from "@/server/services/response-recorder";

type Params = { token: string };

/** Back to the previous page, its answers filled in. */
export const POST = route<Params>(async (req, { params }) => {
  await limitPublic(req);
  const link = await findLink((await params).token);
  const r = await requireResponse(req, link);
  return publicJson(await goBack(r.id));
});
