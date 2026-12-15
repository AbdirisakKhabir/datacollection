import RegionsPage from "@/components/admin/regions";
import type { MapStatus, RegionNode } from "@/components/admin/regions/types";
import Forbidden from "@/components/common/forbidden";
import { serialize } from "@/lib/serialize";
import { guardPage } from "@/server/page-guard";
import { regionMap, regionMapStatus, regionTree } from "@/server/services/regions";
import type { FeatureCollection } from "geojson";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("regions") };
}

export default async function RegionsRoute({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!(await guardPage("regions.view"))) return <Forbidden />;
  const [tree, geo, status] = await Promise.all([regionTree(), regionMap(), regionMapStatus()]);
  return <RegionsPage tree={serialize<RegionNode[]>(tree)} geo={geo as FeatureCollection | null} mapStatus={status as MapStatus | null} />;
}
