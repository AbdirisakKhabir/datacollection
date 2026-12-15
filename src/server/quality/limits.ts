/** Data-quality thresholds (spec §8.1). Change them here; Settings later. */
export const QUALITY_LIMITS = {
  /** Without a survey minimum: seconds per answered question. */
  SECONDS_PER_QUESTION: 3,
  /** Completed responses from one IP hash within the window. */
  SAME_IP_COUNT: 5,
  SAME_IP_WINDOW_MINUTES: 60,
  /** Straight-lining needs at least this many rating/NPS/single-choice answers. */
  STRAIGHT_LINE_MIN_QUESTIONS: 4,
  /** Gibberish: letters without a vowel longer than this. */
  NO_VOWEL_RUN: 6,
} as const;

/** Field interview checks (Phase 5, spec §10). */
export const FIELD_LIMITS = {
  /** The phone accepts a GPS reading as soon as it is this accurate. */
  GPS_GOOD_ACCURACY_M: 50,
  /** How long the phone tries for a location. */
  GPS_TIMEOUT_MS: 30_000,
  /** Start accuracy worse than this is flagged. */
  LOW_ACCURACY_M: 100,
  /** Start and end further apart than this are flagged. */
  MOVED_M: 500,
  /** This many interviews by one agent within SAME_SPOT_M in the window are flagged. */
  SAME_SPOT_COUNT: 4,
  SAME_SPOT_M: 20,
  SAME_SPOT_WINDOW_MINUTES: 30,
  /** Phone clock wrong by more than this. */
  CLOCK_WRONG_SECONDS: 600,
  /** Sent this long after completion: information only. */
  LATE_SYNC_HOURS: 72,
} as const;
