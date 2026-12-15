import { updateUserSchema } from "@/lib/validation/user";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { deleteUser, getUser, updateUser } from "@/server/services/users";

type Params = { id: string };

export const GET = route<Params>(async (_req, { params }) => {
  await requirePermission("users.view");
  return json({ data: await getUser((await params).id) });
});

export const PATCH = route<Params>(async (req, { params }) => {
  const actor = await requirePermission("users.update");
  const input = await parseBody(req, updateUserSchema);
  return json({ data: await updateUser(actor, (await params).id, input) });
});

export const DELETE = route<Params>(async (_req, { params }) => {
  const actor = await requirePermission("users.delete");
  await deleteUser(actor, (await params).id);
  return json({ message: "ok" });
});
