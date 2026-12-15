import { notFound } from "next/navigation";
import type { CurrentUser } from "./authorize";
import { NotFoundError } from "./errors";
import { getSurvey } from "./services/surveys";

/** Loads a survey for a page, or shows the 404 page (also for other regions). */
export async function surveyForPage(user: CurrentUser, id: string) {
  try {
    return await getSurvey(user, id);
  } catch (e) {
    if (e instanceof NotFoundError) notFound();
    throw e;
  }
}
