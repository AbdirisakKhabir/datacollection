import { updateShareLinkSchema } from "@/lib/validation/share-link";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { deleteShareLink, getShareLink, updateShareLink } from "@/server/services/share-links";

type Params = { id: string };

export const GET = route<Params>(async (_req, { params }) => {
  const actor = await requirePermission("distributions.view");
  return json({ data: await getShareLink(actor, (await params).id) });
});

export const PATCH = route<Params>(async (req, { params }) => {
  const actor = await requirePermission("distributions.update");
  const input = await parseBody(req, updateShareLinkSchema);
  return json({ data: await updateShareLink(actor, (await params).id, input) });
});

export const DELETE = route<Params>(async (_req, { params }) => {
  const actor = await requirePermission("distributions.delete");
  await deleteShareLink(actor, (await params).id);
  return new Response(null, { status: 204 });
});
