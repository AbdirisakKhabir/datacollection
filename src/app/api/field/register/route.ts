import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/server/auth";
import { requirePermission } from "@/server/authorize";
import { parseBody, route } from "@/server/http";
import { registerDevice } from "@/server/services/field-devices";

const schema = z.object({ deviceName: z.string().trim().min(1).max(120), appVersion: z.string().max(20).nullish() });

/** Registers a phone for a user already signed in on the web (returns the token once). */
export const POST = route(async (req) => {
  const user = await requirePermission("responses.create");
  const session = await auth();
  const body = await parseBody(req, schema);
  const { device, token, wrapKey } = await registerDevice(user, { name: body.deviceName, appVersion: body.appVersion, userAgent: req.headers.get("user-agent") }, session?.sessionVersion ?? 0);
  return NextResponse.json({ token, deviceId: device.id, wrapKey }, { status: 201 });
});
