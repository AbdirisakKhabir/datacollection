import type { Prisma } from "@/generated/prisma/client";
import type { CurrentUser } from "../authorize";
import { db } from "../db";
import { ForbiddenError, ValidationError } from "../errors";
import { msg, validationMsg } from "../messages";
import { logActivity } from "../services/activity-log";
import { decrypt, encrypt, isEncrypted } from "./crypto";
import {
  groupKeys,
  groupRules,
  REGISTRY,
  settingDef,
  SUPER_ADMIN_GROUPS,
  type SettingGroup,
  type SettingKey,
  type SettingValue,
} from "./registry";

/**
 * Stored settings (spec §4.1): stored value → .env value → registry default.
 * Read through a 60-second in-memory cache that every update clears, so a
 * change applies everywhere within a minute.
 */

const TTL_MS = 60_000;
// On globalThis: production builds give each route its own copy of this
// module, and an update in one route must clear the cache for all of them.
const shared = globalThis as unknown as { __dctSettingsCache?: { at: number; rows: Map<string, unknown> } | null };

async function storedRows(): Promise<Map<string, unknown>> {
  const cache = shared.__dctSettingsCache;
  if (cache && Date.now() - cache.at < TTL_MS) return cache.rows;
  const rows = await db.setting.findMany({ select: { key: true, value: true } });
  shared.__dctSettingsCache = { at: Date.now(), rows: new Map(rows.map((r) => [r.key, r.value])) };
  return shared.__dctSettingsCache.rows;
}

/** Forget cached values (after an update, and in tests). */
export function clearSettingsCache() {
  shared.__dctSettingsCache = null;
}

type Source = "stored" | "env" | "default";

function envValue(key: SettingKey): unknown {
  const env = settingDef(key).env;
  const raw = env ? process.env[env.name] : undefined;
  if (!env || raw === undefined || raw === "") return undefined;
  const parsed = env.parse(raw);
  return parsed === undefined ? undefined : settingDef(key).schema.safeParse(parsed).success ? parsed : undefined;
}

function resolve(key: SettingKey, rows: Map<string, unknown>): { value: unknown; source: Source } {
  const d = settingDef(key);
  if (rows.has(key)) {
    let raw = rows.get(key);
    if (d.secret && isEncrypted(raw)) {
      try {
        raw = decrypt(raw);
      } catch {
        raw = undefined;
      }
    }
    const parsed = d.schema.safeParse(raw);
    // A stored value that no longer fits the schema (e.g. after an upgrade) falls back.
    if (parsed.success) return { value: parsed.data, source: "stored" };
  }
  const env = envValue(key);
  if (env !== undefined) return { value: env, source: "env" };
  return { value: d.default, source: "default" };
}

export async function getSetting<K extends SettingKey>(key: K): Promise<SettingValue<K>> {
  return resolve(key, await storedRows()).value as SettingValue<K>;
}

export async function getSettings<K extends SettingKey>(keys: readonly K[]): Promise<{ [P in K]: SettingValue<P> }> {
  const rows = await storedRows();
  return Object.fromEntries(keys.map((k) => [k, resolve(k, rows).value])) as { [P in K]: SettingValue<P> };
}

export interface SettingView {
  key: SettingKey;
  value: unknown;
  /** Secret settings: whether a value exists (the value itself is never sent). */
  hasValue?: boolean;
  source: Source;
  default: unknown;
  secret: boolean;
  input: (typeof REGISTRY)[SettingKey]["input"];
  envName: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
}

/** A settings group for the form; secret values are masked. */
export async function readGroup(group: SettingGroup): Promise<SettingView[]> {
  const keys = groupKeys(group);
  const [rows, meta] = await Promise.all([
    storedRows(),
    db.setting.findMany({ where: { key: { in: keys } }, select: { key: true, updatedAt: true, updatedBy: { select: { name: true } } } }),
  ]);
  return keys.map((key) => {
    const d = settingDef(key);
    const { value, source } = resolve(key, rows);
    const m = meta.find((x) => x.key === key);
    return {
      key,
      value: d.secret ? null : value,
      hasValue: d.secret ? Boolean(value) : undefined,
      source,
      default: d.secret ? null : d.default,
      secret: Boolean(d.secret),
      input: d.input,
      envName: d.env?.name ?? null,
      updatedAt: m?.updatedAt.toISOString() ?? null,
      updatedBy: m?.updatedBy?.name ?? null,
    };
  });
}

export function canEditGroup(user: Pick<CurrentUser, "role">, group: SettingGroup) {
  return !SUPER_ADMIN_GROUPS.includes(group) || user.role.isLocked;
}

const show = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : Array.isArray(v) ? v.join(", ") || "—" : typeof v === "object" ? JSON.stringify(v) : String(v));

/**
 * Saves a group. `values` holds only the keys being changed; a key set to
 * `null` in `reset` goes back to its default. Secret keys: an empty or
 * missing value keeps the saved one.
 */
/** Groups whose changes need step-up and raise SECURITY_SETTING_CHANGED. */
export const SENSITIVE_GROUPS: readonly SettingGroup[] = ["security", "securityPlus", "retention", "email"];

export async function updateSettings(
  user: CurrentUser,
  group: SettingGroup,
  values: Record<string, unknown>,
  reset: string[] = [],
) {
  if (!canEditGroup(user, group)) throw new ForbiddenError(msg("api.settingsSuperAdminOnly"));
  // Phase 7 §3.4: Security, Security+, Retention and Email need a fresh password confirmation.
  if (SENSITIVE_GROUPS.includes(group)) {
    const { requireStepUp } = await import("../security/step-up");
    await requireStepUp(user, "settings.sensitive");
  }
  const keys = groupKeys(group);
  const rows = await storedRows();
  const errors: Record<string, string[]> = {};
  const next: Record<string, unknown> = {};
  for (const key of keys) next[key] = resolve(key, rows).value;

  const writes: { key: SettingKey; value: unknown }[] = [];
  for (const [key, raw] of Object.entries(values)) {
    if (!keys.includes(key as SettingKey)) continue;
    const d = settingDef(key as SettingKey);
    if (d.secret && (raw === undefined || raw === null || raw === "")) continue;
    const parsed = d.schema.safeParse(raw);
    if (!parsed.success) {
      errors[key] = [validationMsg(parsed.error.issues[0]?.message ?? "invalid")];
      continue;
    }
    next[key] = parsed.data;
    writes.push({ key: key as SettingKey, value: parsed.data });
  }
  const resets = reset.filter((k): k is SettingKey => keys.includes(k as SettingKey));
  for (const key of resets) next[key] = envValue(key) ?? settingDef(key).default;
  for (const [key, code] of Object.entries(groupRules(group, next))) errors[key] = [validationMsg(code)];
  if (Object.keys(errors).length) throw new ValidationError(errors, msg("api.validationFailed"));

  const changes: Record<string, { old: string; new: string }> = {};
  const lines: string[] = [];
  for (const { key, value } of writes) {
    const before = resolve(key, rows).value;
    if (JSON.stringify(before) === JSON.stringify(value)) continue;
    const secret = settingDef(key).secret;
    changes[key] = secret ? { old: "•••", new: msg("settings.changed") } : { old: show(before), new: show(value) };
    lines.push(secret ? msg("activity.settings.secretChanged", { setting: label(key) }) : msg("activity.settings.changedFromTo", { setting: label(key), old: show(before), new: show(value) }));
  }
  for (const key of resets) {
    if (!rows.has(key)) continue;
    changes[key] = { old: settingDef(key).secret ? "•••" : show(resolve(key, rows).value), new: msg("settings.default") };
    lines.push(msg("activity.settings.reset", { setting: label(key) }));
  }
  if (!lines.length) return { changed: 0 };

  await db.$transaction(async (tx) => {
    for (const { key, value } of writes) {
      if (!changes[key]) continue;
      const stored = (settingDef(key).secret ? encrypt(String(value)) : value) as Prisma.InputJsonValue;
      await tx.setting.upsert({ where: { key }, update: { value: stored, updatedById: user.id }, create: { key, value: stored, updatedById: user.id } });
    }
    if (resets.length) await tx.setting.deleteMany({ where: { key: { in: resets } } });
    await logActivity(
      {
        action: "updated",
        module: "settings",
        subject: { type: "Settings", id: group, label: msg(`settings.groups.${group}`) },
        description: msg("activity.settings.updated", { group: msg(`settings.groups.${group}`).toLowerCase(), changes: lines.join("; ") }),
        changes,
      },
      { tx, actor: { id: user.id, name: user.name } },
    );
  });
  clearSettingsCache();
  const { onSettingsChanged } = await import("../security/monitor");
  await onSettingsChanged({ id: user.id, name: user.name }, group, Object.keys(changes));
  return { changed: lines.length };
}

/** Sets an internal setting without the form rules (the caller logs the change). */
export async function updateSettingRaw<K extends SettingKey>(key: K, value: SettingValue<K> | null, userId: string | null) {
  if (value === null) await db.setting.deleteMany({ where: { key } });
  else await db.setting.upsert({ where: { key }, update: { value: value as Prisma.InputJsonValue, updatedById: userId }, create: { key, value: value as Prisma.InputJsonValue, updatedById: userId } });
  clearSettingsCache();
}

const label = (key: SettingKey) => msg(`settings.fields.${key.replace(/\./g, "_")}.label`);
