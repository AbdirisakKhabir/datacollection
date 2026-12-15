import { z } from "zod";
import { requireUser } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { metaFromHeaders } from "@/server/request-context";
import { confirmStepUp } from "@/server/security/step-up";

const schema = z.object({
  password: z.string().max(200).nullish(),
});

/** Confirms the password for risky actions (Phase 7 §3.4). */
export const POST = route(async (req) => {
  const user = await requireUser({ allowPasswordChange: true });
  const body = await parseBody(req, schema);
  return json({ data: await confirmStepUp(user, body, metaFromHeaders(req.headers)) });
});
