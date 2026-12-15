import type { ApiResult } from "./types";

/** Calls the public survey API; never throws (status 0 = no connection). */
export async function publicApi<T>(token: string, path: string, body?: unknown): Promise<ApiResult<T>> {
  const test = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("test") === "1";
  const url = `/api/public/s/${encodeURIComponent(token)}${path}${test ? "?test=1" : ""}`;
  try {
    const res = await fetch(url, {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      credentials: "same-origin",
    });
    const json = (await res.json().catch(() => ({}))) as { data?: T; message?: string; errors?: Record<string, string[]> };
    return { ok: res.ok, status: res.status, data: json.data, message: json.message, errors: json.errors };
  } catch {
    return { ok: false, status: 0 };
  }
}

/** Sends one file for a File upload question; returns its id, name and size. */
export async function publicUpload(token: string, questionKey: string, file: File): Promise<ApiResult<{ id: string; name: string; size: number }>> {
  const test = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("test") === "1";
  const form = new FormData();
  form.set("questionKey", questionKey);
  form.set("file", file);
  try {
    const res = await fetch(`/api/public/s/${encodeURIComponent(token)}/files${test ? "?test=1" : ""}`, { method: "POST", body: form, cache: "no-store", credentials: "same-origin" });
    const json = (await res.json().catch(() => ({}))) as { data?: { id: string; name: string; size: number }; message?: string; errors?: Record<string, string[]> };
    return { ok: res.ok, status: res.status, data: json.data, message: json.errors?.file?.[0] ?? json.message, errors: json.errors };
  } catch {
    return { ok: false, status: 0 };
  }
}
