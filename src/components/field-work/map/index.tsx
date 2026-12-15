"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";
import type { LeafletMapProps } from "./leaflet-map";

/** Leaflet needs `window`: load it in the browser only. */
const LeafletMap = dynamic(() => import("./leaflet-map"), { ssr: false, loading: () => <Skeleton className="h-96 rounded-xl" /> });

export type { MapArea, MapPoint } from "./leaflet-map";

export default function FieldMap(props: LeafletMapProps) {
  return <LeafletMap {...props} />;
}
