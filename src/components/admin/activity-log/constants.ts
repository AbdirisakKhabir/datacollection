export const LOG_MODULES = ["auth", "users", "roles", "surveys", "distributions", "responses", "data_quality", "reports", "field_assignments", "settings", "regions", "privacy", "security", "activity_log"] as const;

export const LOG_ACTIONS = [
  "login",
  "logout",
  "login_failed",
  "account_locked",
  "password_changed",
  "created",
  "updated",
  "status_changed",
  "password_reset",
  "unlocked",
  "deleted",
  "permissions_updated",
  "exported",
  "settings_updated",
  "draft_edited",
  "published",
  "scheduled",
  "unscheduled",
  "went_live",
  "paused",
  "resumed",
  "closed",
  "reopened",
  "archived",
  "restored",
  "duplicated",
  "new_version",
  "version_restored",
  "translations_imported",
  "category_created",
  "category_updated",
  "category_deleted",
  "link_created",
  "link_updated",
  "link_deleted",
  "notes_updated",
  "marked_test",
  "unmarked_test",
  "approved",
  "rejected",
  "results_exported",
  "report_created",
  "report_updated",
  "report_deleted",
  "report_generated",
  "schedule_created",
  "schedule_updated",
  "schedule_paused",
  "schedule_deleted",
  "schedule_sent",
  "schedule_failed",
  "bulk_created",
  "cancelled",
  "completed",
  "device_registered",
  "device_signed_out",
  "device_blocked",
  "device_unblocked",
  "upload_issue_accepted",
  "upload_issue_dismissed",
  "synced",
  "analysis_exported",
  "reordered",
  "map_uploaded",
  "map_removed",
  "email_tested",
  "2fa_enabled",
  "2fa_disabled",
  "2fa_reset",
  "2fa_failed",
  "2fa_recovery_codes",
  "recovery_code_used",
  "data_erased",
  "cleanup",
  // Phase 7
  "new_device_login",
  "session_revoked",
  "step_up",
  "password_rejected_weak",
  "auto_deactivated",
  "deactivated",
  "alert_updated",
  "access_review_started",
  "access_review_completed",
  "emergency_switch",
  "emergency_action",
  "export_approved",
  "export_rejected",
  "role_change_approved",
  "role_change_rejected",
  "key_rotated",
  "log_chain_verified",
  "task_done",
] as const;

export type RangeKey = "" | "today" | "7d" | "30d" | "custom";

/** Somaliland time has no daylight saving: always UTC+3. */
const OFFSET = "+03:00";

function localDay(date: Date) {
  // YYYY-MM-DD of `date` in UTC+3.
  return new Date(date.getTime() + 3 * 3_600_000).toISOString().slice(0, 10);
}

/** Turns the date filter in the URL into ISO bounds for the API. */
export function rangeToDates(range: RangeKey, from?: string, to?: string) {
  const now = new Date();
  const startOf = (day: string) => new Date(`${day}T00:00:00${OFFSET}`).toISOString();
  const endOf = (day: string) => new Date(`${day}T23:59:59.999${OFFSET}`).toISOString();
  const daysAgo = (n: number) => localDay(new Date(now.getTime() - n * 86_400_000));

  switch (range) {
    case "today":
      return { dateFrom: startOf(localDay(now)), dateTo: undefined };
    case "7d":
      return { dateFrom: startOf(daysAgo(6)), dateTo: undefined };
    case "30d":
      return { dateFrom: startOf(daysAgo(29)), dateTo: undefined };
    case "custom":
      return { dateFrom: from ? startOf(from) : undefined, dateTo: to ? endOf(to) : undefined };
    default:
      return { dateFrom: undefined, dateTo: undefined };
  }
}
