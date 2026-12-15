import { z } from "zod";
import { can, requirePermission } from "@/server/authorize";
import { ConflictError, NotFoundError } from "@/server/errors";
import { json, parseBody, route } from "@/server/http";
import { msg } from "@/server/messages";
import { listRoles } from "@/server/services/roles";
import { retentionImpact } from "@/server/services/privacy";
import { canEditGroup, getSettings, readGroup, updateSettings } from "@/server/settings";
import { SETTING_GROUPS, type SettingGroup } from "@/server/settings/registry";

const bodySchema = z.object({
  values: z.record(z.string(), z.unknown()).default({}),
  reset: z.array(z.string().max(80)).max(100).default([]),
  /** Lowering retention needs a second request with this set (spec §4.2). */
  confirmed: z.boolean().optional(),
});

function groupOf(raw: string): SettingGroup {
  if (!(SETTING_GROUPS as readonly string[]).includes(raw)) throw new NotFoundError(msg("api.settingsGroupNotFound"));
  return raw as SettingGroup;
}

export const GET = route<{ group: string }>(async (_req, { params }) => {
  const user = await requirePermission("settings.view");
  const group = groupOf((await params).group);
  const [items, roles] = await Promise.all([readGroup(group), group === "security" ? listRoles() : Promise.resolve([])]);
  return json({
    data: {
      group,
      items,
      canEdit: can(user, "settings.update") && canEditGroup(user, group),
      options: { roles: roles.map((r) => r.name) },
    },
  });
});

export const PUT = route<{ group: string }>(async (req, { params }) => {
  const user = await requirePermission("settings.update");
  const group = groupOf((await params).group);
  const body = await parseBody(req, bodySchema);

  if (group === "retention" && !body.confirmed) {
    const now = await getSettings(["retention.phoneMonths", "retention.partialMonths"]);
    const next = (key: "retention.phoneMonths" | "retention.partialMonths") =>
      body.reset.includes(key) ? (key === "retention.phoneMonths" ? 12 : 6) : key in body.values ? Number(body.values[key]) : now[key];
    const lower = (key: "retention.phoneMonths" | "retention.partialMonths") => {
      const v = next(key);
      return v > 0 && (now[key] === 0 || v < now[key]);
    };
    if (lower("retention.phoneMonths") || lower("retention.partialMonths")) {
      const impact = await retentionImpact(lower("retention.phoneMonths") ? next("retention.phoneMonths") : 0, lower("retention.partialMonths") ? next("retention.partialMonths") : 0);
      if (impact.phones || impact.partials) {
        throw new ConflictError(msg("api.retentionConfirm", { phones: impact.phones.toLocaleString("en"), partials: impact.partials.toLocaleString("en") }), { code: "confirm_required", impact });
      }
    }
  }

  const result = await updateSettings(user, group, body.values, body.reset);
  return json({ data: { ...result, items: await readGroup(group) } });
});
