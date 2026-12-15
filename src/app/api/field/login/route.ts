import { NextResponse } from "next/server";
import { fieldLoginSchema } from "@/lib/validation/field";
import { loadCurrentUser } from "@/server/authorize";
import { HttpError } from "@/server/errors";
import { parseBody, route } from "@/server/http";
import { msg } from "@/server/messages";
import { metaFromHeaders } from "@/server/request-context";
import { LoginError, verifyLogin } from "@/server/services/auth";
import { registerDevice } from "@/server/services/field-devices";
import { fieldDownload } from "@/server/services/field-sync";

/**
 * First login in the field app (online): the Phase 1 login rules, then the
 * phone is registered and gets its device token (shown once) and data.
 */
export const POST = route(async (req) => {
  const body = await parseBody(req, fieldLoginSchema);
  const meta = metaFromHeaders(req.headers);
  let login: { id: string; sessionVersion: number };
  try {
    login = await verifyLogin({ email: body.email, password: body.password }, meta);
  } catch (e) {
    if (e instanceof LoginError) {
      const status = e.code === "rate_limited" ? 429 : 401;
      throw new HttpError(status, msg(`auth.login.errors.${e.code}`), undefined, { code: e.code });
    }
    throw e;
  }
  const user = await loadCurrentUser(login.id, login.sessionVersion);
  if (!user) throw new HttpError(401, msg("auth.login.errors.invalid"));
  if (user.mustChangePassword) throw new HttpError(403, msg("api.fieldMustChangePassword"), undefined, { code: "must_change_password" });
  const { device, token, wrapKey } = await registerDevice(user, { name: body.deviceName, appVersion: body.appVersion, userAgent: req.headers.get("user-agent"), replaceDeviceId: body.replaceDeviceId }, login.sessionVersion);
  const res = NextResponse.json({ token, deviceId: device.id, wrapKey, ...(await fieldDownload(user)) });
  res.headers.set("Cache-Control", "no-store");
  return res;
});
