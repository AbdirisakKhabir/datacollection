import { z } from "zod";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { ALERT_STATUSES } from "@/server/security/alerts";
import { updateAlert } from "@/server/security/alert-admin";

const schema = z.object({ status: z.enum(ALERT_STATUSES).optional(), note: z.string().trim().max(1000).optional() });

/** Status (Open → Investigating → Resolved / False alarm) and notes. */
export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const actor = await requirePermission("security.update");
  return json({ data: await updateAlert(actor, (await params).id, await parseBody(req, schema)) });
});
