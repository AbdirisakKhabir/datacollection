import { getCurrentUser } from "@/server/authorize";
import { json, route } from "@/server/http";
import { logLogout } from "@/server/services/me";

/** Records the logout; the client then calls Auth.js signOut(). */
export const POST = route(async () => {
  const user = await getCurrentUser();
  if (user) await logLogout(user);
  return json({ message: "ok" });
});
