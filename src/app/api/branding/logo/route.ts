import { NextResponse } from "next/server";
import { DEFAULT_LOGO, logoFile } from "@/server/branding";
import { route } from "@/server/http";

/** Public: the organisation logo for the dashboard, public page, PDFs and emails. */
export const GET = route(async (req) => {
  const file = await logoFile();
  if (!file) return NextResponse.redirect(new URL(DEFAULT_LOGO, req.url));
  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.type,
      "Cache-Control": "public, max-age=300",
      // An uploaded SVG must never run scripts.
      "Content-Security-Policy": "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; sandbox",
      "Content-Disposition": `inline; filename="logo.${file.type === "image/png" ? "png" : "svg"}"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
});
