import { updateCategorySchema } from "@/lib/validation/survey-category";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { deleteCategory, updateCategory } from "@/server/services/survey-categories";

type Params = { id: string };

export const PATCH = route<Params>(async (req, { params }) => {
  const actor = await requirePermission("surveys.update");
  const input = await parseBody(req, updateCategorySchema);
  return json({ data: await updateCategory(actor, (await params).id, input) });
});

export const DELETE = route<Params>(async (_req, { params }) => {
  const actor = await requirePermission("surveys.delete");
  await deleteCategory(actor, (await params).id);
  return json({ message: "ok" });
});
