import { cn } from "@/utils";
import { useTranslations } from "next-intl";

const GREEN = new Set(["created", "login", "unlocked", "published", "went_live", "resumed", "reopened", "restored", "category_created", "link_created", "approved", "report_created", "schedule_created", "schedule_sent", "bulk_created", "device_registered", "device_unblocked", "upload_issue_accepted", "completed", "synced", "map_uploaded", "2fa_enabled", "email_tested", "access_review_completed", "export_approved", "role_change_approved", "key_rotated", "log_chain_verified", "task_done"]);
const BLUE = new Set(["updated", "permissions_updated", "status_changed", "password_changed", "password_reset", "settings_updated", "draft_edited", "scheduled", "new_version", "version_restored", "translations_imported", "duplicated", "category_updated", "link_updated", "notes_updated", "marked_test", "unmarked_test", "report_updated", "schedule_updated", "device_signed_out", "reordered", "2fa_recovery_codes", "recovery_code_used", "step_up", "alert_updated", "access_review_started", "new_device_login"]);
const RED = new Set(["deleted", "login_failed", "account_locked", "category_deleted", "link_deleted", "rejected", "report_deleted", "schedule_deleted", "schedule_failed", "cancelled", "device_blocked", "upload_issue_dismissed", "map_removed", "2fa_disabled", "2fa_reset", "2fa_failed", "data_erased", "session_revoked", "password_rejected_weak", "auto_deactivated", "deactivated", "emergency_switch", "emergency_action", "export_rejected", "role_change_rejected"]);

/** Action name coloured by kind: green created, blue updated, red deleted/failed, grey others. */
export default function ActionLabel({ action }: { action: string }) {
  const t = useTranslations("activityLog.actions");
  const color = GREEN.has(action)
    ? "text-green-600 dark:text-green-500"
    : BLUE.has(action)
      ? "text-brand-500 dark:text-brand-400"
      : RED.has(action)
        ? "text-red-600 dark:text-red-500"
        : "text-gray-500 dark:text-gray-400";
  return (
    <span className={cn("font-medium whitespace-nowrap", color)}>
      {t.has(action) ? t(action) : action}
    </span>
  );
}
