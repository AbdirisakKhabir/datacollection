import { updateRegionSchema } from "@/lib/validation/region";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { deleteRegion, updateRegion } from "@/server/services/regions";

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const user = await requirePermission("regions.update");
  const input = await parseBody(req, updateRegionSchema);
  return json({ data: await updateRegion(user, (await params).id, input) });
});

/** Only when nothing uses it (409 otherwise: deactivate instead). */
export const DELETE = route<{ id: string }>(async (_req, { params }) => {
  const user = await requirePermission("regions.delete");
  await deleteRegion(user, (await params).id);
  return new Response(null, { status: 204 });
});
