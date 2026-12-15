import type { Prisma } from "@/generated/prisma/client";
import type { CurrentUser } from "../authorize";
import { db } from "../db";
import { NotFoundError, ValidationError } from "../errors";
import { msg } from "../messages";
import { logActivity } from "../services/activity-log";
import type { AlertStatus } from "./alerts";

/** Handling an alert: status changes and notes, logged (`alert_updated`). */
export async function updateAlert(actor: CurrentUser, id: string, input: { status?: AlertStatus; note?: string }) {
  const alert = await db.securityAlert.findUnique({ where: { id } });
  if (!alert) throw new NotFoundError(msg("api.notFound"));
  if (!input.status && !input.note) throw new ValidationError({ status: [msg("validation.required")] });
  const notes = Array.isArray(alert.notes) ? (alert.notes as { by: string; at: string; text: string }[]) : [];
  if (input.note) notes.push({ by: actor.name, at: new Date().toISOString(), text: input.note });
  const closing = input.status === "RESOLVED" || input.status === "FALSE_ALARM";
  const updated = await db.$transaction(async (tx) => {
    const row = await tx.securityAlert.update({
      where: { id },
      data: {
        ...(input.status ? { status: input.status, handledById: actor.id, resolvedAt: closing ? new Date() : null } : {}),
        notes: notes as Prisma.InputJsonValue,
      },
    });
    await logActivity(
      {
        action: "alert_updated",
        module: "security",
        subject: { type: "SecurityAlert", id, label: alert.code },
        description: input.status ? msg("activity.security.alert_updated", { code: alert.code, status: msg(`security.alerts.statuses.${input.status}`).toLowerCase() }) : msg("activity.security.alert_noted", { code: alert.code }),
        changes: input.status ? { status: { old: alert.status, new: input.status } } : undefined,
      },
      { tx, actor },
    );
    return row;
  });
  return updated;
}
