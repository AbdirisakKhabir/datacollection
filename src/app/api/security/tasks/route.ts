import { z } from "zod";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { markTaskDone, routineStatus, ROUTINE_TASKS } from "@/server/security/center";

const schema = z.object({ task: z.enum(ROUTINE_TASKS as [string, ...string[]]), note: z.string().trim().max(500).nullish() });

export const GET = route(async () => {
  await requirePermission("security.view");
  return json({ data: await routineStatus() }, { headers: { "Cache-Control": "no-store" } });
});

/** Mark a routine task (§12.3) as done, with a note. */
export const POST = route(async (req) => {
  const actor = await requirePermission("security.update");
  const body = await parseBody(req, schema);
  return json({ data: await markTaskDone(actor, body.task, body.note) });
});
