import { requireUser } from "@/server/authorize";
import { route } from "@/server/http";
import { attachmentHeader, takeDownload } from "@/server/security/exports";

/** A prepared export file: the owner only, signed, within 10 minutes, once (Phase 7 §9.2). */
export const GET = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser();
  const p = req.nextUrl.searchParams;
  const file = await takeDownload(user, (await params).id, p.get("exp"), p.get("sig"));
  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.contentType,
      "Content-Disposition": attachmentHeader(file.filename),
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
