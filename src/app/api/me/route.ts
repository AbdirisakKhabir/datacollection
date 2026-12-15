import { requireUser } from "@/server/authorize";
import { json, route } from "@/server/http";
import { getMe } from "@/server/services/me";

export const GET = route(async () => {
  const user = await requireUser({ allowPasswordChange: true });
  return json(await getMe(user));
});
