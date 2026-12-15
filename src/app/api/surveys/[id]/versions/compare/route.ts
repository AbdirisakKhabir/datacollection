import { requirePermission } from "@/server/authorize";
import { ValidationError } from "@/server/errors";
import { json, route } from "@/server/http";
import { msg } from "@/server/messages";
import { compareVersions } from "@/server/services/survey-versions";

export const GET = route<{ id: string }>(async (req, { params }) => {
  const user = await requirePermission("surveys.view");
  const a = req.nextUrl.searchParams.get("a");
  const b = req.nextUrl.searchParams.get("b");
  if (!a || !b) throw new ValidationError({ a: [msg("validation.required")] });
  return json({ data: await compareVersions(user, (await params).id, a, b) });
});
