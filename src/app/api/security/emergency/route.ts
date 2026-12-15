import { z } from "zod";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { EMERGENCY_ACTIONS, EMERGENCY_SWITCHES, emergencyState, runAction, setSwitch } from "@/server/security/emergency";
import { requireStepUp } from "@/server/security/step-up";

const schema = z.union([
  z.object({ switch: z.enum(EMERGENCY_SWITCHES), on: z.boolean(), reason: z.string().trim().min(3, "reasonRequired").max(255) }),
  z.object({ action: z.enum(EMERGENCY_ACTIONS), reason: z.string().trim().min(3, "reasonRequired").max(255) }),
]);

export const GET = route(async () => {
  await requirePermission("security.view");
  return json({ data: await emergencyState() }, { headers: { "Cache-Control": "no-store" } });
});

/** Turn a switch on/off or run an emergency action (security.update + step-up + reason). */
export const PUT = route(async (req) => {
  const actor = await requirePermission("security.update");
  const body = await parseBody(req, schema);
  await requireStepUp(actor, "security.emergency");
  if ("switch" in body) await setSwitch(actor, body.switch, body.on, body.reason);
  else return json({ data: { state: await emergencyState(), ...(await runAction(actor, body.action, body.reason)) } });
  return json({ data: { state: await emergencyState() } });
});
