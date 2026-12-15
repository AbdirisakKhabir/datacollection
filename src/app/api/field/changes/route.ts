import { fieldRoute } from "@/server/field-route";
import { fieldDownload } from "@/server/services/field-sync";

/** Changes since the last sync; `versions` lists survey versions the phone already has. */
export const GET = fieldRoute(async (req, { user }) => {
  const p = req.nextUrl.searchParams;
  const since = p.get("since") ? new Date(p.get("since")!) : null;
  return fieldDownload(user, {
    since: since && !Number.isNaN(since.getTime()) ? since : null,
    haveVersions: (p.get("versions") ?? "").split(",").filter(Boolean),
  });
});
