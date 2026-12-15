import { z } from "zod";
import publicEn from "@/messages/public.en.json";
import { FIELD_LIMITS, QUALITY_LIMITS } from "../quality/limits";

/**
 * Every system setting (spec §4): key, group, Zod schema, default and how
 * the form shows it. A key with no stored value uses its default, so a
 * fresh install works with nothing saved. Labels and help texts live in
 * en.json under `settings.fields.<id>` (id = key with dots → underscores).
 */

export const SETTING_GROUPS = ["general", "public", "quality", "scores", "email", "field", "security", "securityPlus", "retention"] as const;
/** "internal" settings are kept by the system (e.g. the region map file) and not shown on the Settings pages. */
export type SettingGroup = (typeof SETTING_GROUPS)[number] | "internal";

/** Only a Super Admin may change these groups. */
export const SUPER_ADMIN_GROUPS: readonly SettingGroup[] = ["security", "securityPlus", "retention"];

export type SettingInput =
  | { kind: "text"; maxLength?: number }
  | { kind: "textarea"; maxLength?: number }
  | { kind: "number"; min: number; max: number; step?: number; unit?: string }
  | { kind: "switch" }
  | { kind: "select"; options: readonly string[] }
  | { kind: "multiselect"; options: readonly string[] | "roles" | "qualityChecks" }
  | { kind: "tags" }
  | { kind: "password" }
  | { kind: "logo" };

interface Def<S extends z.ZodType> {
  group: SettingGroup;
  schema: S;
  default: z.output<S>;
  input: SettingInput;
  secret?: boolean;
  /** Environment variable used when nothing is stored (stored value wins). */
  env?: { name: string; parse: (raw: string) => z.output<S> | undefined };
}

const def = <S extends z.ZodType>(d: Def<S>) => d;

/** Respondent text (English). Values saved when these were Somali + English pairs are read as their English part. */
const respondentText = (max: number) =>
  z.preprocess((v) => (v && typeof v === "object" && "en" in v ? (v as { en: unknown }).en : v), z.string().trim().max(max));
const int = (min: number, max: number) => z.coerce.number().int().min(min).max(max);
const list = (raw: string) => raw.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);
const domains = z.array(z.string().trim().toLowerCase().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/, "domainInvalid")).max(20);
const origins = z.array(z.string().trim().regex(/^https?:\/\/[^\s/]+$/, "originInvalid")).max(20);
const regex = z.string().trim().min(1).max(200).refine((v) => {
  try {
    new RegExp(v);
    return true;
  } catch {
    return false;
  }
}, "patternInvalid");

/** Codes of the quality checks that can be switched off. */
export const QUALITY_CHECKS = [
  "TOO_FAST", "DUPLICATE_PHONE", "DUPLICATE_DEVICE", "SAME_IP_BURST", "STRAIGHT_LINING", "GIBBERISH_TEXT",
  "NO_GPS", "LOW_GPS_ACCURACY", "OUTSIDE_AREA", "MOVED_DURING_INTERVIEW", "SAME_SPOT_BURST", "CLOCK_WRONG", "PATH_MISMATCH", "AFTER_CLOSE", "LATE_SYNC",
] as const;

const pub = (k: "privacy" | "invalidLink" | "paused" | "ended" | "quotaFull" | "limitReached" | "alreadyCompleted") => publicEn[k];

export const REGISTRY = {
  /* ------------------------------ General ------------------------------ */
  "org.name": def({ group: "general", schema: z.string().trim().min(1).max(80), default: "Telesom", input: { kind: "text", maxLength: 80 } }),
  "org.department": def({ group: "general", schema: z.string().trim().min(1).max(80), default: "Marketing Department", input: { kind: "text", maxLength: 80 } }),
  "org.logo": def({ group: "general", schema: z.string().max(255).nullable(), default: null, input: { kind: "logo" } }),
  "org.timeZone": def({ group: "general", schema: z.enum(["Africa/Mogadishu", "Africa/Nairobi", "Africa/Addis_Ababa", "Africa/Djibouti", "UTC"]), default: "Africa/Mogadishu", input: { kind: "select", options: ["Africa/Mogadishu", "Africa/Nairobi", "Africa/Addis_Ababa", "Africa/Djibouti", "UTC"] } }),
  "org.defaultLanguage": def({ group: "general", schema: z.enum(["EN", "SO"]), default: "EN", input: { kind: "select", options: ["EN", "SO"] } }),
  "org.dateFormat": def({ group: "general", schema: z.enum(["medium", "numeric", "iso"]), default: "medium", input: { kind: "select", options: ["medium", "numeric", "iso"] } }),

  /* ------------------------------ Public survey page ------------------------------ */
  "public.privacyNote": def({ group: "public", schema: respondentText(500), default: pub("privacy"), input: { kind: "textarea", maxLength: 500 } }),
  "public.fileMaxMb": def({ group: "public", schema: int(1, 10), default: 10, input: { kind: "number", min: 1, max: 10, unit: "MB" } }),
  "public.defaultConsent": def({ group: "public", schema: respondentText(2000), default: "", input: { kind: "textarea", maxLength: 2000 } }),
  "public.msgSurveyFull": def({ group: "public", schema: respondentText(300), default: pub("limitReached"), input: { kind: "text", maxLength: 300 } }),
  "public.msgRegionFull": def({ group: "public", schema: respondentText(300), default: pub("quotaFull"), input: { kind: "text", maxLength: 300 } }),
  "public.msgEnded": def({ group: "public", schema: respondentText(300), default: pub("ended"), input: { kind: "text", maxLength: 300 } }),
  "public.msgPaused": def({ group: "public", schema: respondentText(300), default: pub("paused"), input: { kind: "text", maxLength: 300 } }),
  "public.msgAlreadyCompleted": def({ group: "public", schema: respondentText(300), default: pub("alreadyCompleted"), input: { kind: "text", maxLength: 300 } }),
  "public.msgInvalidLink": def({ group: "public", schema: respondentText(300), default: pub("invalidLink"), input: { kind: "text", maxLength: 300 } }),
  "public.phonePattern": def({ group: "public", schema: regex, default: "^\\+2526[3]\\d{7}$", input: { kind: "text", maxLength: 200 } }),
  "public.embedOrigins": def({ group: "public", schema: origins, default: [], input: { kind: "tags" }, env: { name: "PUBLIC_EMBED_ORIGINS", parse: (r) => list(r) } }),

  /* ------------------------------ Data quality ------------------------------ */
  "quality.tooFastSecondsPerQuestion": def({ group: "quality", schema: int(1, 60), default: QUALITY_LIMITS.SECONDS_PER_QUESTION, input: { kind: "number", min: 1, max: 60, unit: "s" } }),
  "quality.sameNetworkPerHour": def({ group: "quality", schema: int(2, 1000), default: QUALITY_LIMITS.SAME_IP_COUNT, input: { kind: "number", min: 2, max: 1000 } }),
  "quality.straightLineMinQuestions": def({ group: "quality", schema: int(2, 50), default: QUALITY_LIMITS.STRAIGHT_LINE_MIN_QUESTIONS, input: { kind: "number", min: 2, max: 50 } }),
  "quality.gpsLowAccuracyM": def({ group: "quality", schema: int(10, 5000), default: FIELD_LIMITS.LOW_ACCURACY_M, input: { kind: "number", min: 10, max: 5000, unit: "m" } }),
  "quality.gpsMovedM": def({ group: "quality", schema: int(50, 50000), default: FIELD_LIMITS.MOVED_M, input: { kind: "number", min: 50, max: 50000, unit: "m" } }),
  "quality.sameSpotCount": def({ group: "quality", schema: int(2, 100), default: FIELD_LIMITS.SAME_SPOT_COUNT, input: { kind: "number", min: 2, max: 100 } }),
  "quality.sameSpotM": def({ group: "quality", schema: int(5, 1000), default: FIELD_LIMITS.SAME_SPOT_M, input: { kind: "number", min: 5, max: 1000, unit: "m" } }),
  "quality.sameSpotMinutes": def({ group: "quality", schema: int(5, 1440), default: FIELD_LIMITS.SAME_SPOT_WINDOW_MINUTES, input: { kind: "number", min: 5, max: 1440, unit: "min" } }),
  "quality.clockWrongMinutes": def({ group: "quality", schema: int(1, 1440), default: FIELD_LIMITS.CLOCK_WRONG_SECONDS / 60, input: { kind: "number", min: 1, max: 1440, unit: "min" } }),
  "quality.lateSyncHours": def({ group: "quality", schema: int(1, 2160), default: FIELD_LIMITS.LATE_SYNC_HOURS, input: { kind: "number", min: 1, max: 2160, unit: "h" } }),
  "quality.enabledChecks": def({ group: "quality", schema: z.array(z.enum(QUALITY_CHECKS)), default: [...QUALITY_CHECKS], input: { kind: "multiselect", options: "qualityChecks" } }),

  /* ------------------------------ Scores and reports ------------------------------ */
  "scores.npsRedBelow": def({ group: "scores", schema: int(-100, 100), default: 0, input: { kind: "number", min: -100, max: 100 } }),
  "scores.npsGreenAbove": def({ group: "scores", schema: int(-100, 100), default: 30, input: { kind: "number", min: -100, max: 100 } }),
  "scores.csatRedBelow": def({ group: "scores", schema: int(0, 100), default: 50, input: { kind: "number", min: 0, max: 100, unit: "%" } }),
  "scores.csatGreenAbove": def({ group: "scores", schema: int(0, 100), default: 75, input: { kind: "number", min: 0, max: 100, unit: "%" } }),
  "scores.smallSample": def({ group: "scores", schema: int(1, 1000), default: 30, input: { kind: "number", min: 1, max: 1000 } }),
  "reports.retentionDays": def({ group: "scores", schema: int(1, 3650), default: 90, input: { kind: "number", min: 1, max: 3650, unit: "days" }, env: { name: "REPORT_RETENTION_DAYS", parse: (r) => (Number(r) > 0 ? Math.round(Number(r)) : undefined) } }),
  "reports.emailDomains": def({ group: "scores", schema: domains, default: ["telesom.net"], input: { kind: "tags" }, env: { name: "REPORT_EMAIL_DOMAINS", parse: (r) => list(r).map((d) => d.toLowerCase()) } }),

  /* ------------------------------ Email ------------------------------ */
  "email.host": def({ group: "email", schema: z.string().trim().max(190), default: "", input: { kind: "text", maxLength: 190 }, env: { name: "SMTP_HOST", parse: (r) => r } }),
  "email.port": def({ group: "email", schema: int(1, 65535), default: 587, input: { kind: "number", min: 1, max: 65535 }, env: { name: "SMTP_PORT", parse: (r) => (Number(r) > 0 ? Number(r) : undefined) } }),
  "email.user": def({ group: "email", schema: z.string().trim().max(190), default: "", input: { kind: "text", maxLength: 190 }, env: { name: "SMTP_USER", parse: (r) => r } }),
  "email.password": def({ group: "email", schema: z.string().max(255), default: "", input: { kind: "password" }, secret: true, env: { name: "SMTP_PASSWORD", parse: (r) => r } }),
  "email.security": def({
    group: "email",
    schema: z.enum(["STARTTLS", "SSL", "NONE"]),
    default: "STARTTLS",
    input: { kind: "select", options: ["STARTTLS", "SSL", "NONE"] },
    env: { name: "SMTP_PORT", parse: (r) => (Number(r) === 465 ? "SSL" : undefined) },
  }),
  "email.fromName": def({ group: "email", schema: z.string().trim().min(1).max(80), default: "Telesom Data Collection", input: { kind: "text", maxLength: 80 }, env: { name: "SMTP_FROM", parse: (r) => /^\s*"?([^"<]+?)"?\s*</.exec(r)?.[1]?.trim() } }),
  "email.fromAddress": def({ group: "email", schema: z.string().trim().email("emailInvalid").max(190), default: "no-reply@telesom.net", input: { kind: "text", maxLength: 190 }, env: { name: "SMTP_FROM", parse: (r) => /<([^>]+)>/.exec(r)?.[1] ?? (/^[^\s<]+@[^\s>]+$/.test(r.trim()) ? r.trim() : undefined) } }),

  /* ------------------------------ Field app ------------------------------ */
  "field.tokenDays": def({ group: "field", schema: int(1, 365), default: 30, input: { kind: "number", min: 1, max: 365, unit: "days" } }),
  "field.maxDevices": def({ group: "field", schema: int(1, 10), default: 2, input: { kind: "number", min: 1, max: 10 } }),
  "field.pinMin": def({ group: "field", schema: int(4, 8), default: 4, input: { kind: "number", min: 4, max: 8 } }),
  "field.pinMax": def({ group: "field", schema: int(4, 8), default: 6, input: { kind: "number", min: 4, max: 8 } }),
  "field.lockMinutes": def({ group: "field", schema: int(1, 120), default: 5, input: { kind: "number", min: 1, max: 120, unit: "min" } }),
  "field.keepSentDays": def({ group: "field", schema: int(1, 90), default: 7, input: { kind: "number", min: 1, max: 90, unit: "days" } }),
  "field.notSyncedWarnDays": def({ group: "field", schema: int(1, 60), default: 3, input: { kind: "number", min: 1, max: 60, unit: "days" } }),
  "field.defaultGpsMode": def({ group: "field", schema: z.enum(["OFF", "OPTIONAL", "REQUIRED"]), default: "REQUIRED", input: { kind: "select", options: ["OFF", "OPTIONAL", "REQUIRED"] } }),

  /* ------------------------------ Security (Super Admin) ------------------------------ */
  "security.sessionHours": def({ group: "security", schema: int(1, 24), default: 8, input: { kind: "number", min: 1, max: 24, unit: "h" } }),
  "security.maxFailedLogins": def({ group: "security", schema: int(3, 20), default: 5, input: { kind: "number", min: 3, max: 20 } }),
  "security.lockMinutes": def({ group: "security", schema: int(1, 1440), default: 15, input: { kind: "number", min: 1, max: 1440, unit: "min" } }),
  "security.minPasswordLength": def({ group: "security", schema: int(8, 64), default: 10, input: { kind: "number", min: 8, max: 64 } }),
  "security.hidePhones": def({ group: "security", schema: z.boolean(), default: true, input: { kind: "switch" } }),

  /* ------------------------------ Security+ (Super Admin, Phase 7 §12.2) ------------------------------ */
  // Passwords (§3.2)
  "security.minPasswordLengthAdmin": def({ group: "securityPlus", schema: int(8, 64), default: 12, input: { kind: "number", min: 8, max: 64 } }),
  "security.minPasswordScore": def({ group: "securityPlus", schema: int(0, 4), default: 3, input: { kind: "number", min: 0, max: 4 } }),
  "security.passwordHistory": def({ group: "securityPlus", schema: int(0, 24), default: 5, input: { kind: "number", min: 0, max: 24 } }),
  // Sessions (§3.1, §3.4, §3.5)
  "security.absoluteSessionHours": def({ group: "securityPlus", schema: int(1, 72), default: 12, input: { kind: "number", min: 1, max: 72, unit: "h" } }),
  "security.maxSessions": def({ group: "securityPlus", schema: int(1, 20), default: 3, input: { kind: "number", min: 1, max: 20 } }),
  "security.stepUpMinutes": def({ group: "securityPlus", schema: int(1, 60), default: 10, input: { kind: "number", min: 1, max: 60, unit: "min" } }),
  "security.ipFailedLogins": def({ group: "securityPlus", schema: int(5, 1000), default: 20, input: { kind: "number", min: 5, max: 1000 } }),
  "security.ipBlockMinutes": def({ group: "securityPlus", schema: int(1, 1440), default: 15, input: { kind: "number", min: 1, max: 1440, unit: "min" } }),
  "security.newDeviceDays": def({ group: "securityPlus", schema: int(7, 365), default: 90, input: { kind: "number", min: 7, max: 365, unit: "days" } }),
  // Accounts and access reviews (§4.1, §4.2)
  "security.unusedAccountDays": def({ group: "securityPlus", schema: int(0, 730), default: 90, input: { kind: "number", min: 0, max: 730, unit: "days" } }),
  "security.neverUsedDays": def({ group: "securityPlus", schema: int(0, 365), default: 14, input: { kind: "number", min: 0, max: 365, unit: "days" } }),
  "security.accessReviewMonths": def({ group: "securityPlus", schema: int(0, 24), default: 3, input: { kind: "number", min: 0, max: 24, unit: "months" } }),
  "security.accessReviewDueDays": def({ group: "securityPlus", schema: int(1, 90), default: 14, input: { kind: "number", min: 1, max: 90, unit: "days" } }),
  // Separation of duties (§4.4, off by default)
  "security.publishNeedsSecondPerson": def({ group: "securityPlus", schema: z.boolean(), default: false, input: { kind: "switch" } }),
  "security.adminRoleNeedsApproval": def({ group: "securityPlus", schema: z.boolean(), default: false, input: { kind: "switch" } }),
  // Alerts (§8)
  "security.contacts": def({ group: "securityPlus", schema: z.array(z.string().trim().toLowerCase().email("emailInvalid")).max(20), default: [], input: { kind: "tags" }, env: { name: "SECURITY_CONTACTS", parse: (r) => list(r).map((x) => x.toLowerCase()) } }),
  "security.sprayAccounts": def({ group: "securityPlus", schema: int(3, 1000), default: 10, input: { kind: "number", min: 3, max: 1000 } }),
  "security.unusualHourStart": def({ group: "securityPlus", schema: int(0, 23), default: 23, input: { kind: "number", min: 0, max: 23, unit: "h" } }),
  "security.unusualHourEnd": def({ group: "securityPlus", schema: int(0, 23), default: 5, input: { kind: "number", min: 0, max: 23, unit: "h" } }),
  "security.largeExportRows": def({ group: "securityPlus", schema: int(100, 10_000_000), default: 10_000, input: { kind: "number", min: 100, max: 10_000_000 } }),
  "security.exportsPerHour": def({ group: "securityPlus", schema: int(1, 1000), default: 5, input: { kind: "number", min: 1, max: 1000 } }),
  "security.massDeletePerHour": def({ group: "securityPlus", schema: int(1, 100_000), default: 50, input: { kind: "number", min: 1, max: 100_000 } }),
  "security.publicStartFactor": def({ group: "securityPlus", schema: int(2, 100), default: 5, input: { kind: "number", min: 2, max: 100 } }),
  "security.botFailuresPerHour": def({ group: "securityPlus", schema: int(5, 100_000), default: 50, input: { kind: "number", min: 5, max: 100_000 } }),
  "security.cronBadSecretPerHour": def({ group: "securityPlus", schema: int(1, 1000), default: 5, input: { kind: "number", min: 1, max: 1000 } }),
  // Exports (§9.2)
  "security.exportReasonRows": def({ group: "securityPlus", schema: int(100, 10_000_000), default: 50_000, input: { kind: "number", min: 100, max: 10_000_000 } }),
  "security.exportPhoneApproval": def({ group: "securityPlus", schema: z.boolean(), default: false, input: { kind: "switch" } }),
  "security.csvWatermark": def({ group: "securityPlus", schema: z.boolean(), default: true, input: { kind: "switch" } }),
  // Browser protection (§7): report-only on staging for a week, then enforce.
  "security.cspReportOnly": def({ group: "securityPlus", schema: z.boolean(), default: false, input: { kind: "switch" }, env: { name: "CSP_REPORT_ONLY", parse: (r) => (r === "true" ? true : r === "false" ? false : undefined) } }),

  /* ------------------------------ Data retention (Super Admin) ------------------------------ */
  "retention.phoneMonths": def({ group: "retention", schema: int(0, 120), default: 12, input: { kind: "number", min: 0, max: 120, unit: "months" } }),
  "retention.partialMonths": def({ group: "retention", schema: int(0, 120), default: 6, input: { kind: "number", min: 0, max: 120, unit: "months" } }),
  /* ------------------------------ Internal (not on the Settings pages) ------------------------------ */
  "regions.mapFile": def({ group: "internal", schema: z.string().max(255).nullable(), default: null, input: { kind: "text" } }),
  /** Result of the last activity log chain check (Phase 7 §8.3). */
  "security.lastChainCheck": def({
    group: "internal",
    schema: z.object({ ok: z.boolean(), checked: z.number(), firstBrokenSeq: z.number().nullable(), lastSeq: z.number(), lastHash: z.string().nullable(), checkedAt: z.string() }).nullable(),
    default: null,
    input: { kind: "text" },
  }),

  "retention.notificationDays": def({ group: "retention", schema: int(7, 3650), default: 90, input: { kind: "number", min: 7, max: 3650, unit: "days" } }),
} as const;

export type SettingKey = keyof typeof REGISTRY;
export type SettingValue<K extends SettingKey> = z.output<(typeof REGISTRY)[K]["schema"]>;
export type SettingDef = Def<z.ZodType> & { key: SettingKey };

export const settingId = (key: string) => key.replace(/\./g, "_");

export function settingDef(key: SettingKey): SettingDef {
  return { key, ...(REGISTRY[key] as unknown as Def<z.ZodType>) };
}

export function groupKeys(group: SettingGroup): SettingKey[] {
  return (Object.keys(REGISTRY) as SettingKey[]).filter((k) => REGISTRY[k].group === group);
}

export function isSettingKey(key: string): key is SettingKey {
  return key in REGISTRY;
}

/** Cross-field rules checked when a group is saved. */
export function groupRules(group: SettingGroup, v: Record<string, unknown>): Record<string, string> {
  const e: Record<string, string> = {};
  if (group === "scores") {
    if (Number(v["scores.npsRedBelow"]) > Number(v["scores.npsGreenAbove"])) e["scores.npsGreenAbove"] = "limitsOrder";
    if (Number(v["scores.csatRedBelow"]) > Number(v["scores.csatGreenAbove"])) e["scores.csatGreenAbove"] = "limitsOrder";
  }
  if (group === "field" && Number(v["field.pinMin"]) > Number(v["field.pinMax"])) e["field.pinMax"] = "limitsOrder";
  if (group === "securityPlus" && Number(v["security.largeExportRows"]) > Number(v["security.exportReasonRows"])) e["security.exportReasonRows"] = "limitsOrder";
  return e;
}
