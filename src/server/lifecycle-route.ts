import type { Permission } from "./access";
import { requirePermission } from "./authorize";
import { json, route } from "./http";
import { changeStatus, type StatusAction } from "./services/survey-publishing";

/** POST handler for one survey status change (pause, close, archive, …). */
export function lifecycleRoute(action: StatusAction, permission: Permission) {
  return route<{ id: string }>(async (_req, { params }) => {
    const actor = await requirePermission(permission);
    return json({ data: await changeStatus(actor, (await params).id, action) });
  });
}
