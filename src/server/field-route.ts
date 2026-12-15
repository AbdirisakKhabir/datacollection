import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { HttpError } from "./errors";
import { route } from "./http";
import { msg } from "./messages";
import { isOn } from "./security/emergency";
import { authenticateDevice, type FieldContext } from "./services/field-devices";

/** Request bodies above this are refused (spec §11.1). */
export const MAX_BODY_BYTES = 2 * 1024 * 1024;

/**
 * Field app Route Handler: device token auth, body size limit, and the
 * pending device action (sign out / wipe) on every response.
 */
export function fieldRoute(handler: (req: NextRequest, ctx: FieldContext) => Promise<Record<string, unknown>>, options: { maxBytes?: number } = {}) {
  return route(async (req) => {
    const length = Number(req.headers.get("content-length") ?? 0);
    if (length > (options.maxBytes ?? MAX_BODY_BYTES)) throw new HttpError(413, msg("api.fieldBodyTooLarge"));
    const ctx = await authenticateDevice(req);
    // Phase 7 §10.1 "Stop field sync": phones keep their interviews and try again later.
    if (req.method !== "GET" && (await isOn("stop_field_sync"))) throw new HttpError(503, msg("api.fieldSyncPaused"), undefined, { code: "SYNC_PAUSED" });
    const body = await handler(req, ctx);
    const res = NextResponse.json({ ...body, action: ctx.action });
    res.headers.set("Cache-Control", "no-store");
    return res;
  });
}
