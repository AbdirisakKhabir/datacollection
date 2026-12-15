import { createCategorySchema } from "@/lib/validation/survey-category";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { createCategory, listCategories } from "@/server/services/survey-categories";

/** ?includeInactive=true also lists deactivated categories. */
export const GET = route(async (req) => {
  await requirePermission("surveys.view");
  const includeInactive = req.nextUrl.searchParams.get("includeInactive") === "true";
  return json({ data: await listCategories({ includeInactive }) });
});

export const POST = route(async (req) => {
  const actor = await requirePermission("surveys.update");
  const input = await parseBody(req, createCategorySchema);
  return json({ data: await createCategory(actor, input) }, { status: 201 });
});
