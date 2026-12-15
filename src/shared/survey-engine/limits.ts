/**
 * Channel and size limits. Telesom's gateway values may differ; change them here.
 */
export const LIMITS = {
  /** One GSM-7 SMS, and each part of a multi-part GSM-7 SMS. */
  SMS_GSM_SINGLE: 160,
  SMS_GSM_PART: 153,
  /** One Unicode (UCS-2) SMS, and each part of a multi-part one. */
  SMS_UNICODE_SINGLE: 70,
  SMS_UNICODE_PART: 67,
  /** Characters on one USSD screen (question + menu). */
  USSD_SCREEN: 182,
  /** Options shown per USSD page before "0. More" paging. */
  USSD_OPTIONS_PER_PAGE: 8,
  /** Longest text answer accepted on USSD. */
  USSD_TEXT_MAX: 160,
  MAX_QUESTIONS: 200,
  MAX_OPTIONS: 20,
  MIN_CHOICE_OPTIONS: 2,
  TEXT_MAX_LENGTH: 1000,
  TEXT_DEFAULT_LENGTH: 250,
  /** Above this, SMS/USSD surveys get a "long survey" warning. */
  LONG_SURVEY_QUESTIONS: 15,
  RATING_MIN: 1,
  RATING_MAX: 5,
  NPS_MIN: 0,
  NPS_MAX: 10,
  /** Linear scale: starts at 0 or 1 and ends at 2–10 (default 1–5). */
  SCALE_DEFAULT_MIN: 1,
  SCALE_DEFAULT_MAX: 5,
  SCALE_MAX_TOP: 10,
  PARAGRAPH_DEFAULT_LENGTH: 1000,
  MAX_ROWS: 20,
  /** File upload: files per answer (default 1). */
  MAX_FILES: 5,
} as const;
