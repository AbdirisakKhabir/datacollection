import { z } from "zod";
import { route, parseBody } from "@/server/http";
import { findLink, limitPublic, publicJson, requireResponse } from "@/server/public-survey";
import { submitPage } from "@/server/services/response-recorder";

type Params = { token: string };

const schema = z.object({
  startKey: z.string().max(64),
  values: z.record(z.string().max(64), z.unknown()),
  otherTexts: z.record(z.string().max(64), z.string().max(250)).optional(),
});

/** Saves one page; returns the next page or the end. */
export const POST = route<Params>(async (req, { params }) => {
  await limitPublic(req);
  const link = await findLink((await params).token);
  const r = await requireResponse(req, link);
  const body = await parseBody(req, schema);
  return publicJson(await submitPage(r.id, body.startKey, body.values, body.otherTexts ?? {}));
});
