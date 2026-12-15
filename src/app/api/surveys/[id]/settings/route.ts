import { surveySettingsSchema } from "@/lib/validation/survey";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { updateSettings } from "@/server/services/surveys";

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const actor = await requirePermission("surveys.update");
  const input = await parseBody(req, surveySettingsSchema);
  return json({ data: await updateSettings(actor, (await params).id, input) });
});
