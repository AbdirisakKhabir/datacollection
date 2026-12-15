import { requireUser } from "@/server/authorize";
import { json, route } from "@/server/http";
import { docsSearchIndex } from "@/server/docs";

/** The Documentation search index (titles, headings, text), loaded when search opens. */
export const GET = route(async () => {
  await requireUser({ allowPasswordChange: true });
  return json({ data: await docsSearchIndex() }, { headers: { "Cache-Control": "private, max-age=300" } });
});
