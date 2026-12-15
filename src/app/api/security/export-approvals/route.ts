import { z } from "zod";
import { requirePermission, requireUser } from "@/server/authorize";
import { json, parseBody, parseQuery, route, SAFE_ID } from "@/server/http";
import { listApprovals, requestExportApproval } from "@/server/security/center";

const listSchema = z.object({ status: z.enum(["PENDING", "APPROVED", "REJECTED", "USED"]).optional().catch(undefined) });
const createSchema = z.object({
  kind: z.enum(["responses", "results", "crosstab", "texts", "primary", "activity_log", "access_report"]),
  surveyId: z.string().regex(SAFE_ID).nullish(),
  reason: z.string().trim().min(5, "reasonRequired").max(255),
});

export const GET = route(async (req) => {
  await requirePermission("security.view");
  return json({ data: await listApprovals(parseQuery(req, listSchema).status) }, { headers: { "Cache-Control": "no-store" } });
});

/** Any signed-in user may ask for an export approval (they still need the export permission to use it). */
export const POST = route(async (req) => {
  const actor = await requireUser();
  return json({ data: await requestExportApproval(actor, await parseBody(req, createSchema)) }, { status: 201 });
});
