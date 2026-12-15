import { z } from "zod";
import { NextResponse } from "next/server";
import { requireUser } from "@/server/authorize";
import { db } from "@/server/db";
import { parseBody, route } from "@/server/http";
import { msg } from "@/server/messages";
import { logActivity } from "@/server/services/activity-log";

const schema = z.object({ language: z.enum(["EN", "SO"]) });

/** Saves the dashboard language to the profile and sets the locale cookie. */
export const PUT = route(async (req) => {
  const user = await requireUser({ allowPasswordChange: true });
  const { language } = await parseBody(req, schema);
  if (language !== user.language) {
    await db.user.update({ where: { id: user.id }, data: { language } });
    await logActivity({
      action: "updated",
      module: "users",
      subject: { type: "User", id: user.id, label: user.name },
      description: msg("activity.users.language_changed", { language: msg(`users.language.${language}`) }),
      changes: { language: { old: user.language, new: language } },
    });
  }
  const res = NextResponse.json({ data: { language } });
  res.cookies.set("NEXT_LOCALE", language.toLowerCase(), { path: "/", sameSite: "lax", maxAge: 365 * 86_400 });
  return res;
});
