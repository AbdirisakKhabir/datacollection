import { createShareLinkSchema } from "@/lib/validation/share-link";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { createShareLink, listShareLinks } from "@/server/services/share-links";

type Params = { id: string };

export const GET = route<Params>(async (_req, { params }) => {
  const actor = await requirePermission("distributions.view");
  return json({ data: await listShareLinks(actor, (await params).id) });
});

export const POST = route<Params>(async (req, { params }) => {
  const actor = await requirePermission("distributions.create");
  const input = await parseBody(req, createShareLinkSchema);
  return json({ data: await createShareLink(actor, (await params).id, input) }, { status: 201 });
});
