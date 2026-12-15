"use client";

import { setDateFormat, setScoreLimits, type DateFormat, type ScoreLimits as Limits } from "@/shared/score-limits";

/** Hands display settings (score colour limits, date format) to the browser (renders nothing). */
export default function ScoreLimits({ limits, dateFormat = "medium" }: { limits: Limits; dateFormat?: DateFormat }) {
  setScoreLimits(limits);
  setDateFormat(dateFormat);
  return null;
}
