"use client";

import L from "leaflet";
import { useEffect, useMemo, useState } from "react";
import { Circle, CircleMarker, MapContainer, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";

export interface MapPoint {
  id: string;
  lat: number;
  lng: number;
  tone: "ok" | "flagged" | "rejected";
  label: string;
}

export interface MapArea {
  id: string;
  lat: number;
  lng: number;
  radiusM: number;
  label: string;
}

export interface LeafletMapProps {
  points?: MapPoint[];
  areas?: MapArea[];
  /** Editable area: click to set the centre. */
  editArea?: { lat: number | null; lng: number | null; radiusM: number };
  onAreaChange?: (centre: { lat: number; lng: number }) => void;
  onPointClick?: (id: string) => void;
  height?: string;
  /** Hargeisa by default. */
  center?: [number, number];
}

const TONE = { ok: "#009639", flagged: "#F79009", rejected: "#D92D20" } as const;

function FitBounds({ points, areas }: { points: MapPoint[]; areas: MapArea[] }) {
  const map = useMap();
  useEffect(() => {
    const latlngs = [...points.map((p) => [p.lat, p.lng] as [number, number]), ...areas.map((a) => [a.lat, a.lng] as [number, number])];
    if (latlngs.length === 1) map.setView(latlngs[0], 14);
    else if (latlngs.length) map.fitBounds(L.latLngBounds(latlngs), { padding: [30, 30], maxZoom: 16 });
  }, [map, points, areas]);
  return null;
}

function ClickToSet({ onPick }: { onPick: (c: { lat: number; lng: number }) => void }) {
  useMapEvents({ click: (e) => onPick({ lat: Math.round(e.latlng.lat * 1e6) / 1e6, lng: Math.round(e.latlng.lng * 1e6) / 1e6 }) });
  return null;
}

/** Groups points that are close on screen at the current zoom (simple grid clustering). */
function Clustered({ points, onPointClick }: { points: MapPoint[]; onPointClick?: (id: string) => void }) {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  const clusters = useMemo(() => {
    const cell = 40; // px
    const groups = new Map<string, MapPoint[]>();
    for (const p of points) {
      const pt = map.project([p.lat, p.lng], zoom);
      const key = `${Math.floor(pt.x / cell)}:${Math.floor(pt.y / cell)}`;
      groups.set(key, [...(groups.get(key) ?? []), p]);
    }
    return [...groups.values()];
  }, [points, zoom, map]);
  return (
    <>
      {clusters.map((group) => {
        if (group.length === 1) {
          const p = group[0];
          return (
            <CircleMarker key={p.id} center={[p.lat, p.lng]} radius={7} pathOptions={{ color: "#FFFFFF", weight: 2, fillColor: TONE[p.tone], fillOpacity: 0.95 }} eventHandlers={{ click: () => onPointClick?.(p.id) }}>
              <Tooltip>{p.label}</Tooltip>
            </CircleMarker>
          );
        }
        const lat = group.reduce((s, p) => s + p.lat, 0) / group.length;
        const lng = group.reduce((s, p) => s + p.lng, 0) / group.length;
        const worst = group.some((p) => p.tone === "rejected") ? "rejected" : group.some((p) => p.tone === "flagged") ? "flagged" : "ok";
        return (
          <CircleMarker
            key={group.map((p) => p.id).join()}
            center={[lat, lng]}
            radius={Math.min(26, 10 + Math.sqrt(group.length) * 2)}
            pathOptions={{ color: "#FFFFFF", weight: 2, fillColor: TONE[worst], fillOpacity: 0.85 }}
            eventHandlers={{ click: () => map.setView([lat, lng], Math.min(map.getZoom() + 2, 18)) }}
          >
            <Tooltip permanent direction="center" className="!border-0 !bg-transparent !p-0 !text-xs !font-bold !text-white !shadow-none">
              {group.length}
            </Tooltip>
          </CircleMarker>
        );
      })}
    </>
  );
}

/** OpenStreetMap with interview points, assignment circles and an editable area. */
export default function LeafletMap({ points = [], areas = [], editArea, onAreaChange, onPointClick, height = "24rem", center = [9.5624, 44.065] }: LeafletMapProps) {
  return (
    <div style={{ height }} className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-800">
      <MapContainer center={center} zoom={12} scrollWheelZoom style={{ height: "100%", width: "100%" }}>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        {areas.map((a) => (
          <Circle key={a.id} center={[a.lat, a.lng]} radius={a.radiusM} pathOptions={{ color: "#1D428A", weight: 2, fillOpacity: 0.06 }}>
            <Tooltip>{a.label}</Tooltip>
          </Circle>
        ))}
        {editArea?.lat != null && editArea.lng != null && <Circle center={[editArea.lat, editArea.lng]} radius={editArea.radiusM} pathOptions={{ color: "#009639", weight: 2, fillOpacity: 0.12 }} />}
        {onAreaChange && <ClickToSet onPick={onAreaChange} />}
        <Clustered points={points} onPointClick={onPointClick} />
        {!editArea && <FitBounds points={points} areas={areas} />}
      </MapContainer>
    </div>
  );
}
