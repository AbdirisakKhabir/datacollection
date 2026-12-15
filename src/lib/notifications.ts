/** Notification types (spec Phase 6 §6) — shared by the server and the preferences screen. */
export const NOTIFICATION_TYPES = [
  "report_ready",
  "schedule_failed",
  "survey_starting",
  "survey_target_reached",
  "quota_full",
  "survey_ending",
  "review_waiting",
  "agent_not_synced",
  "assignment_overdue",
  "upload_issue",
  "system_job_failed",
  "account_security",
  "security_alert",
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** Email is on by default only for these. */
export const EMAIL_BY_DEFAULT: readonly NotificationType[] = ["schedule_failed", "survey_target_reached", "agent_not_synced", "system_job_failed", "account_security"];

/** Can't be switched off. */
export const ALWAYS_ON: readonly NotificationType[] = ["account_security", "security_alert"];

export function isNotificationType(v: string): v is NotificationType {
  return (NOTIFICATION_TYPES as readonly string[]).includes(v);
}
