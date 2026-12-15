/** PWA manifest of the field app (spec §2, §16). */
export const dynamic = "force-static";

export function GET() {
  return Response.json(
    {
      name: "Telesom Field",
      short_name: "Telesom Field",
      description: "Telesom data collection – field interviews",
      id: "/collect",
      start_url: "/collect",
      scope: "/collect",
      display: "standalone",
      orientation: "portrait",
      background_color: "#FFFFFF",
      theme_color: "#009639",
      icons: [
        { src: "/icons/field-192.png", sizes: "192x192", type: "image/png" },
        { src: "/icons/field-512.png", sizes: "512x512", type: "image/png" },
        { src: "/icons/field-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    },
    { headers: { "Content-Type": "application/manifest+json" } },
  );
}
