import QRCode from "qrcode";
import { qrQuerySchema } from "@/lib/validation/share-link";
import { requirePermission } from "@/server/authorize";
import { parseQuery, route } from "@/server/http";
import { getShareLink } from "@/server/services/share-links";

type Params = { id: string };

/** The link's QR code as PNG or SVG (`?format=svg&size=1024&download=1`). */
export const GET = route<Params>(async (req, { params }) => {
  const actor = await requirePermission("distributions.view");
  const { format, size, download } = parseQuery(req, qrQuerySchema);
  const link = await getShareLink(actor, (await params).id);
  // High error correction so it still scans when printed small or a bit damaged.
  const options = { errorCorrectionLevel: "H" as const, margin: 2, width: size };
  const filename = `qr-${link.token}.${format}`;
  const headers: Record<string, string> = {
    "Cache-Control": "private, max-age=300",
    ...(download ? { "Content-Disposition": `attachment; filename="${filename}"` } : {}),
  };
  if (format === "svg") {
    const svg = await QRCode.toString(link.url, { ...options, type: "svg" });
    return new Response(svg, { headers: { ...headers, "Content-Type": "image/svg+xml" } });
  }
  const png = await QRCode.toBuffer(link.url, { ...options, type: "png" });
  return new Response(new Uint8Array(png), { headers: { ...headers, "Content-Type": "image/png" } });
});
