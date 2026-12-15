import { createUserSchema, userListQuerySchema } from "@/lib/validation/user";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, parseQuery, route } from "@/server/http";
import { createUser, listUsers } from "@/server/services/users";

export const GET = route(async (req) => {
  await requirePermission("users.view");
  return json(await listUsers(parseQuery(req, userListQuerySchema)));
});

export const POST = route(async (req) => {
  const actor = await requirePermission("users.create");
  const input = await parseBody(req, createUserSchema);
  const { user, temporaryPassword } = await createUser(actor, input);
  // The temporary password is returned once, here, and never again.
  return json({ data: user, temporaryPassword }, { status: 201 });
});
