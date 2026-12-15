import { NextResponse } from "next/server";
import { requirePermission } from "@/server/authorize";
import { route } from "@/server/http";
import { getResponseFile } from "@/server/services/responses";

type Params = { id: string; fileId: string };

/** A file sent with a File upload answer. Images open in the browser; PDFs download. */
export const GET = route<Params>(async (_req, { params }) => {
  const actor = await requirePermission("responses.view");
  const { id, fileId } = await params;
  const file = await getResponseFile(actor, id, fileId);
  const inline = file.type.startsWith("image/");
  return new NextResponse(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.type,
      "Content-Length": String(file.data.length),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'; img-src 'self'",
      "Cache-Control": "private, no-store",
    },
  });
});
