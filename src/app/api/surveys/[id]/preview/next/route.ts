import { previewNextSchema } from "@/lib/validation/survey";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { previewNext } from "@/server/services/survey-preview";

/** One step of a preview session. Preview answers are never saved. */
export const POST = route<{ id: string }>(async (req, { params }) => {
  const user = await requirePermission("surveys.view");
  const input = await parseBody(req, previewNextSchema);
  return json(await previewNext(user, (await params).id, input));
});
