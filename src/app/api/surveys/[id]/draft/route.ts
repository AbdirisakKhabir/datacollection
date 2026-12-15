import { draftSaveSchema } from "@/lib/validation/survey";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { discardDraft, getDraft, saveDraft, startNewVersion } from "@/server/services/survey-drafts";

type Params = { id: string };

/** The full draft tree (or the published version, read-only) with its revision. */
export const GET = route<Params>(async (_req, { params }) => {
  const user = await requirePermission("surveys.view");
  return json({ data: await getDraft(user, (await params).id) });
});

/** Saves the whole tree; 409 when the revision is out of date. */
export const PUT = route<Params>(async (req, { params }) => {
  const actor = await requirePermission("surveys.update");
  const input = await parseBody(req, draftSaveSchema);
  return json(await saveDraft(actor, (await params).id, input));
});

/** "Edit survey": a new draft from the current published version. */
export const POST = route<Params>(async (_req, { params }) => {
  const actor = await requirePermission("surveys.update");
  return json(await startNewVersion(actor, (await params).id), { status: 201 });
});

export const DELETE = route<Params>(async (_req, { params }) => {
  const actor = await requirePermission("surveys.update");
  await discardDraft(actor, (await params).id);
  return json({ message: "ok" });
});
