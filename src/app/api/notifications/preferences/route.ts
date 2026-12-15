import { preferencesSchema } from "@/lib/validation/notifications";
import { requireUser } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { getPreferences, setPreferences } from "@/server/services/notifications";

export const GET = route(async () => {
  const user = await requireUser({ allowPasswordChange: true });
  return json({ data: await getPreferences(user.id) });
});

export const PUT = route(async (req) => {
  const user = await requireUser({ allowPasswordChange: true });
  const { preferences } = await parseBody(req, preferencesSchema);
  return json({ data: await setPreferences(user.id, preferences) });
});
