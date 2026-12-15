import type { GpsPoint } from "./db";

/**
 * Location at the start and end of an interview only (spec §10.1). Tries for
 * up to 30 s, keeps the most accurate reading, stops at 50 m or better.
 * No background tracking.
 */
export const GPS_TIMEOUT_MS = 30_000;
export const GPS_GOOD_M = 50;

export interface GpsResult {
  point: GpsPoint | null;
  error: "denied" | "unavailable" | "unsupported" | null;
}

export function captureLocation(onProgress?: (accuracy: number | null, secondsLeft: number) => void, timeoutMs = GPS_TIMEOUT_MS): Promise<GpsResult> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return resolve({ point: null, error: "unsupported" });
    let best: GpsPoint | null = null;
    const started = Date.now();
    let done = false;
    const finish = (error: GpsResult["error"]) => {
      if (done) return;
      done = true;
      navigator.geolocation.clearWatch(watch);
      clearInterval(tick);
      resolve({ point: best, error: best ? null : error });
    };
    const watch = navigator.geolocation.watchPosition(
      (pos) => {
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy), at: new Date(pos.timestamp || Date.now()).toISOString() };
        if (!best || p.accuracy < best.accuracy) best = p;
        onProgress?.(best.accuracy, Math.max(0, Math.round((timeoutMs - (Date.now() - started)) / 1000)));
        if (best.accuracy <= GPS_GOOD_M) finish(null);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) finish("denied");
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: timeoutMs },
    );
    const tick = setInterval(() => {
      const left = timeoutMs - (Date.now() - started);
      onProgress?.(best?.accuracy ?? null, Math.max(0, Math.round(left / 1000)));
      if (left <= 0) finish("unavailable");
    }, 1000);
  });
}

export async function locationPermission(): Promise<PermissionState | "unknown"> {
  try {
    return (await navigator.permissions.query({ name: "geolocation" })).state;
  } catch {
    return "unknown";
  }
}
