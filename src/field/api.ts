import { getMeta, setMeta } from "./db";

/** Calls the field API with the device token. Never throws (status 0 = no connection). */
export interface FieldResponse<T> {
  ok: boolean;
  status: number;
  body: T & { action?: "SIGN_OUT" | "WIPE" | "LOGIN_REQUIRED" | null; code?: string; message?: string; errors?: Record<string, string[]> };
}

export async function fieldFetch<T = Record<string, unknown>>(path: string, init: { method?: string; body?: unknown; token?: string } = {}): Promise<FieldResponse<T>> {
  const token = init.token ?? (await getMeta<string>("token"));
  try {
    const res = await fetch(path, {
      method: init.method ?? (init.body === undefined ? "GET" : "POST"),
      headers: { ...(init.body === undefined ? {} : { "Content-Type": "application/json" }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
    });
    const body = (await res.json().catch(() => ({}))) as FieldResponse<T>["body"];
    if (res.status === 401 && (body.code === "LOGIN_REQUIRED" || body.code === "NO_TOKEN")) await setMeta("needsLogin", true);
    return { ok: res.ok, status: res.status, body };
  } catch {
    return { ok: false, status: 0, body: {} as FieldResponse<T>["body"] };
  }
}
