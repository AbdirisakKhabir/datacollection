import { updateResponseSchema } from "@/lib/validation/response";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { deleteResponse, getResponse, updateResponse } from "@/server/services/responses";

type Params = { id: string };

export const GET = route<Params>(async (_req, { params }) => {
  const actor = await requirePermission("responses.view");
  return json({ data: await getResponse(actor, (await params).id) });
});

/** Internal notes and the test flag. */
export const PATCH = route<Params>(async (req, { params }) => {
  const actor = await requirePermission("responses.update");
  const input = await parseBody(req, updateResponseSchema);
  return json({ data: await updateResponse(actor, (await params).id, input) });
});

export const DELETE = route<Params>(async (_req, { params }) => {
  const actor = await requirePermission("responses.delete");
  await deleteResponse(actor, (await params).id);
  return new Response(null, { status: 204 });
});
