import { z } from "zod";
import { requirePermission } from "@/server/authorize";
import { json, parseQuery, route } from "@/server/http";
import { ALERT_STATUSES, listAlerts, SEVERITIES } from "@/server/security/alerts";

const schema = z.object({
  severity: z.enum(SEVERITIES).optional().catch(undefined),
  status: z.enum(ALERT_STATUSES).optional().catch(undefined),
  code: z.string().max(40).regex(/^[A-Z0-9_]+$/).optional().catch(undefined),
  dateFrom: z.coerce.date().optional().catch(undefined),
  dateTo: z.coerce.date().optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
  perPage: z.coerce.number().int().min(1).max(100).catch(25),
});

export const GET = route(async (req) => {
  await requirePermission("security.view");
  return json(await listAlerts(parseQuery(req, schema)), { headers: { "Cache-Control": "no-store" } });
});
