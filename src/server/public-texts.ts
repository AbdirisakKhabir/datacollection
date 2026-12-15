import { publicMessages, type PublicMessages, type PublicOverrides } from "@/lib/public-messages";
import { getSettings } from "./settings";

/**
 * Respondent texts with the admin's changes from Settings › Public survey
 * page laid over the built-in (English) texts.
 */
export async function publicOverrides(): Promise<PublicOverrides> {
  const s = await getSettings([
    "public.privacyNote",
    "public.msgInvalidLink",
    "public.msgPaused",
    "public.msgEnded",
    "public.msgRegionFull",
    "public.msgSurveyFull",
    "public.msgAlreadyCompleted",
  ]);
  return {
    privacy: s["public.privacyNote"],
    invalidLink: s["public.msgInvalidLink"],
    paused: s["public.msgPaused"],
    ended: s["public.msgEnded"],
    quotaFull: s["public.msgRegionFull"],
    limitReached: s["public.msgSurveyFull"],
    alreadyCompleted: s["public.msgAlreadyCompleted"],
  };
}

/** Respondent texts: always English (question texts are whatever the survey's author wrote). */
export async function publicTexts(): Promise<PublicMessages> {
  return publicMessages(await publicOverrides());
}

/** Survey consent text, or the default consent from Settings when the survey has none. */
export async function defaultConsent(): Promise<string | null> {
  const s = await getSettings(["public.defaultConsent"]);
  return s["public.defaultConsent"].trim() || null;
}

/** The phone number pattern respondents' numbers must match. */
export async function phonePattern(): Promise<RegExp> {
  const s = await getSettings(["public.phonePattern"]);
  try {
    return new RegExp(s["public.phonePattern"]);
  } catch {
    return /^\+2526[3]\d{7}$/;
  }
}
