import FieldApp from "@/components/field-app";

/** Every /collect URL renders the same app shell, so any of them opens offline. */
export const dynamic = "force-static";
export const dynamicParams = true;

export function generateStaticParams() {
  return [{ slug: [] }];
}

export default async function CollectPage({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug } = await params;
  return <FieldApp initialPath={`/collect/${(slug ?? []).join("/")}`} />;
}
