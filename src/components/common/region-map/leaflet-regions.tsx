"use client";

import type { Feature, FeatureCollection } from "geojson";
import L from "leaflet";
import { useEffect } from "react";
import { GeoJSON, MapContainer, TileLayer, useMap } from "react-leaflet";
import { BRAND } from "@/components/charts/palette";

export interface RegionMapProps {
  geo: FeatureCollection;
  /** Count per region code; shades the areas (choropleth). */
  values?: Record<string, number>;
  /** Region names by code, for the tooltips. */
  names?: Record<string, string>;
  height?: string;
}

function Fit({ geo }: { geo: FeatureCollection }) {
  const map = useMap();
  useEffect(() => {
    const b = L.geoJSON(geo).getBounds();
    if (b.isValid()) map.fitBounds(b, { padding: [12, 12] });
  }, [map, geo]);
  return null;
}

const SHADES = ["#D6F3DF", "#8AD5A2", "#5CC07F", "#2EAB5C", BRAND.green, BRAND.darkGreen];

/** Regions from the uploaded GeoJSON, optionally shaded by a value per region code. */
export default function LeafletRegions({ geo, values, names, height = "20rem" }: RegionMapProps) {
  const max = Math.max(1, ...Object.values(values ?? {}));
  const style = (f?: Feature) => {
    const code = String(f?.properties?.code ?? "");
    const v = values?.[code] ?? 0;
    const shade = values ? SHADES[Math.min(SHADES.length - 1, Math.floor((v / max) * (SHADES.length - 1)))] : BRAND.green;
    return { color: "#FFFFFF", weight: 1.5, fillColor: values && !v ? "#E4E7EC" : shade, fillOpacity: 0.75 };
  };
  return (
    <div style={{ height }} className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-800">
      <MapContainer center={[9.6, 45]} zoom={6} scrollWheelZoom={false} style={{ height: "100%", width: "100%" }}>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <GeoJSON
          key={JSON.stringify(values ?? {})}
          data={geo}
          style={style}
          onEachFeature={(f, layer) => {
            const code = String(f.properties?.code ?? "");
            const label = names?.[code] ?? code;
            layer.bindTooltip(values ? `${label}: ${values[code] ?? 0}` : label, { sticky: true });
          }}
        />
        <Fit geo={geo} />
      </MapContainer>
    </div>
  );
}
