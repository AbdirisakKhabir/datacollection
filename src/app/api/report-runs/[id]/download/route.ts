import { requirePermission } from "@/server/authorize";
import { route } from "@/server/http";
import { attachment } from "@/server/services/report-excel";
import { downloadRun } from "@/server/services/report-runs";

/** The only way to get a report file: permission and report visibility are checked. */
export const GET = route<{ id: string }>(async (_req, { params }) => {
  const user = await requirePermission("reports.export");
  const file = await downloadRun(user, (await params).id);
  return new Response(new Uint8Array(file.buffer), {
    headers: { "Content-Type": file.contentType, "Content-Disposition": attachment(file.filename), "Cache-Control": "private, no-store" },
  });
});
