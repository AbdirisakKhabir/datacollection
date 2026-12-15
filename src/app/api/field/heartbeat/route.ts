import { heartbeatSchema } from "@/lib/validation/field";
import { db } from "@/server/db";
import { fieldRoute } from "@/server/field-route";
import { parseBody } from "@/server/http";

/** App version, waiting count, storage and phone time; returns the pending device action. */
export const POST = fieldRoute(async (req, ctx) => {
  const body = await parseBody(req, heartbeatSchema);
  const offset = Math.round((Date.parse(body.deviceTime) - Date.now()) / 1000);
  const signedOut = body.signedOut && ctx.device.status === "SIGN_OUT_PENDING";
  await db.fieldDevice.update({
    where: { id: ctx.device.id },
    data: {
      appVersion: body.appVersion ?? undefined,
      waitingCount: body.waitingCount ?? undefined,
      storageUsedMb: body.storageUsedMb ?? undefined,
      clockOffsetSec: Number.isNaN(offset) ? undefined : offset,
      ...(signedOut ? { status: "SIGNED_OUT" } : {}),
    },
  });
  if (signedOut) ctx.action = null;
  return { serverTime: new Date().toISOString(), clockOffsetSec: Number.isNaN(offset) ? null : offset };
});
