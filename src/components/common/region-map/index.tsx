"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";
import type { RegionMapProps } from "./leaflet-regions";

/** Leaflet needs `window`: load it in the browser only. */
const LeafletRegions = dynamic(() => import("./leaflet-regions"), { ssr: false, loading: () => <Skeleton className="h-80 rounded-xl" /> });

export default function RegionMap(props: RegionMapProps) {
  return <LeafletRegions {...props} />;
}
