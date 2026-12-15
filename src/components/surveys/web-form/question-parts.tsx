import { cn } from "@/utils";

/** Texts the card needs, from the dashboard or the respondent messages. */
export interface QuestionLabels {
  required: string;
  yourAnswer: string;
  clearSelection: string;
  otherPlaceholder: string;
  /** Drop-down placeholder. */
  choose: string;
  addFile: string;
  removeFile: string;
  uploading: string;
  file: string;
  /** "Images or PDF, up to 10 MB." */
  fileHint: string;
  /** Shown where files can't be sent (dashboard preview). */
  uploadUnavailable: string;
}

export const ring =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-status-live/40";

export function Radio({ checked }: { checked: boolean }) {
  return (
    <span
      className={cn(
        "flex size-5 shrink-0 items-center justify-center rounded-full border-2",
        checked ? "border-status-live" : "border-gray-400 dark:border-gray-500",
      )}
    >
      {checked && <span className="size-2.5 rounded-full bg-status-live" />}
    </span>
  );
}

export function Box({ checked }: { checked: boolean }) {
  return (
    <span
      className={cn(
        "flex size-5 shrink-0 items-center justify-center rounded-sm border-2",
        checked
          ? "border-status-live bg-status-live text-white"
          : "border-gray-400 dark:border-gray-500",
      )}
    >
      {checked && (
        <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden>
          <path
            d="M3 8.5 6.5 12 13 4.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </span>
  );
}
