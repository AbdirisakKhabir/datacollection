import { dashboardQuerySchema } from "@/lib/validation/analytics";
import { requirePermission } from "@/server/authorize";
import { scopeOf } from "@/server/analytics/countable";
import { dashboardOverview } from "@/server/analytics/dashboard";
import { json, parseQuery, route } from "@/server/http";

export const GET = route(async (req) => {
  const user = await requirePermission("dashboard.view");
  return json({ data: await dashboardOverview(scopeOf(user), parseQuery(req, dashboardQuerySchema)) });
});
