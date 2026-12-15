/** Small fetch wrapper for the JSON API used by client components. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public errors: Record<string, string[]> = {},
    /** Any extra fields in the error body (e.g. `issues`). */
    public body: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function api<T = unknown>(
  url: string,
  init: Omit<RequestInit, "body"> & { body?: unknown } = {},
  /** Internal: already retried after a step-up confirmation. */
  retried = false,
): Promise<T> {
  const { body, headers, ...rest } = init;
  const res = await fetch(url, {
    ...rest,
    headers: { Accept: "application/json", ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && typeof window !== "undefined") {
      // Session expired: a full reload to /login also clears client caches.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/login");
    }
    // Phase 7 §3.4: confirm the password in a dialog, then try once more.
    if (res.status === 403 && data?.code === "STEP_UP_REQUIRED" && !retried && typeof window !== "undefined") {
      const { askStepUp } = await import("./security-prompts");
      if (await askStepUp()) return api<T>(url, init, true);
    }
    throw new ApiError(res.status, data?.message ?? res.statusText, data?.errors ?? {}, data ?? {});
  }
  return data as T;
}

/**
 * Exports (Phase 7 §9.2): the server builds the file and returns a link that
 * works once, for 10 minutes. Asks for a step-up, a reason or an approval
 * when the server needs one. Resolves "started", "requested" (approval
 * asked) or "cancelled".
 */
export async function downloadExport(url: string): Promise<"started" | "requested" | "cancelled"> {
  const { askExportApproval, askExportReason } = await import("./security-prompts");
  let target = url;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await api<{ data: { downloadUrl: string } }>(target);
      window.location.assign(res.data.downloadUrl);
      return "started";
    } catch (e) {
      if (!(e instanceof ApiError) || e.status !== 409) throw e;
      if (e.body.code === "EXPORT_REASON_REQUIRED") {
        const reason = await askExportReason(Number(e.body.rows ?? 0));
        if (!reason) return "cancelled";
        target = `${url}${url.includes("?") ? "&" : "?"}reason=${encodeURIComponent(reason)}`;
        continue;
      }
      if (e.body.code === "EXPORT_APPROVAL_REQUIRED") {
        return (await askExportApproval({ kind: String(e.body.kind ?? ""), surveyId: (e.body.surveyId as string | null) ?? null })) ? "requested" : "cancelled";
      }
      throw e;
    }
  }
  return "cancelled";
}

/** Builds a query string, skipping empty values. */
export function toQuery(params: Record<string, string | number | undefined | null>) {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") search.set(k, String(v));
  }
  const s = search.toString();
  return s ? `?${s}` : "";
}

/** Copies server field errors into react-hook-form. */
export function applyFieldErrors(
  error: unknown,
  setError: (name: never, e: { type: string; message: string }) => void,
): boolean {
  if (!(error instanceof ApiError) || error.status !== 422) return false;
  let applied = false;
  for (const [field, messages] of Object.entries(error.errors)) {
    if (field === "_") continue;
    setError(field as never, { type: "server", message: messages[0] });
    applied = true;
  }
  return applied;
}
