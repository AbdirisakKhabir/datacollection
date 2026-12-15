import type { NextRequest } from "next/server";
import { analyticsFilterSchema } from "@/lib/validation/analytics";
import type { Permission } from "../access";
import { requirePermission } from "../authorize";
import { parseQuery } from "../http";
import { languageFor, resultsSurvey } from "../services/results";
import { scopeOf } from "./countable";

/** Permission + survey (in the user's region scope) + filters + label language. */
export async function resultsContext(req: NextRequest, surveyId: string, permission: Permission = "reports.view") {
  const user = await requirePermission(permission);
  const scope = scopeOf(user);
  const survey = await resultsSurvey(scope, surveyId);
  const filters = parseQuery(req, analyticsFilterSchema);
  const language = languageFor(survey, req.nextUrl.searchParams.get("lang"));
  return { user, scope, survey, filters, language };
}
