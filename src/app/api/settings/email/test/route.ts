import { requirePermission } from "@/server/authorize";
import { HttpError } from "@/server/errors";
import { json, route } from "@/server/http";
import { msg } from "@/server/messages";
import { logActivity } from "@/server/services/activity-log";
import { mailConfigured, sendMail } from "@/server/services/mailer";

/** Sends a test email to the signed-in user (Settings › Email). */
export const POST = route(async () => {
  const user = await requirePermission("settings.update");
  if (!(await mailConfigured())) throw new HttpError(422, msg("api.emailNotConfigured"));
  let error: string | null = null;
  try {
    await sendMail({ to: [user.email], subject: msg("settings.email.testSubject"), text: msg("settings.email.testBody", { name: user.name }) });
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  await logActivity({
    action: "email_tested",
    module: "settings",
    subject: { type: "Settings", id: "email", label: msg("settings.groups.email") },
    description: msg(error ? "activity.settings.email_tested_failed" : "activity.settings.email_tested", { email: user.email, error: error ?? "" }),
  });
  if (error) throw new HttpError(502, msg("api.emailTestFailed", { error: error.slice(0, 200) }));
  return json({ data: { sentTo: user.email } });
});
