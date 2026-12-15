import { changePasswordSchema } from "@/lib/validation/auth";
import { requireUser } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { changePassword } from "@/server/services/me";

export const POST = route(async (req) => {
  const user = await requireUser({ allowPasswordChange: true });
  const input = await parseBody(req, changePasswordSchema);
  await changePassword(user, input);
  return json({ message: "ok" });
});
