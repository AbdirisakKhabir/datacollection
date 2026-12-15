import type { DateFormat, ScoreLimits } from "@/shared/score-limits";
import { getSettings } from "./settings";

/** NPS / CSAT colour limits from Settings › Scores and reports. */
export async function loadScoreLimits(): Promise<ScoreLimits> {
  const s = await getSettings(["scores.npsRedBelow", "scores.npsGreenAbove", "scores.csatRedBelow", "scores.csatGreenAbove"]);
  return { npsRedBelow: s["scores.npsRedBelow"], npsGreenAbove: s["scores.npsGreenAbove"], csatRedBelow: s["scores.csatRedBelow"], csatGreenAbove: s["scores.csatGreenAbove"] };
}

export async function loadDateFormat(): Promise<DateFormat> {
  return (await getSettings(["org.dateFormat"]))["org.dateFormat"];
}
