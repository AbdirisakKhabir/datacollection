import { requirePermission } from "@/server/authorize";
import { route } from "@/server/http";
import { accessReviewPdf } from "@/server/security/access-review-pdf";
import { attachmentHeader } from "@/server/security/exports";

/** The finished review as a PDF for audits. */
export const GET = route<{ id: string }>(async (_req, { params }) => {
  const actor = await requirePermission("security.view");
  const { buffer, filename } = await accessReviewPdf(actor, (await params).id);
  return new Response(new Uint8Array(buffer), { headers: { "Content-Type": "application/pdf", "Content-Disposition": attachmentHeader(filename), "Cache-Control": "no-store" } });
});
