import { COMPARE_TYPES, type CompareResult } from "@/lib/analytics-types";
import type { AnalyticsFilter, CompareInput } from "@/lib/validation/analytics";
import { db } from "../db";
import { msg } from "../messages";
import type { SurveyDefinition } from "../survey-engine";
import { questionResults } from "./aggregate";
import type { Scope } from "./countable";
import { responseSql } from "./filters";
import type { MergedQuestion } from "./questions";

type Side = CompareInput["a"];

/** The filter for one side of a comparison. */
export function sideFilter(by: CompareInput["by"], side: Side, base: AnalyticsFilter): AnalyticsFilter {
  switch (by) {
    case "period":
      return { ...base, relativeRange: undefined, dateFrom: side.dateFrom, dateTo: side.dateTo };
    case "region":
      return { ...base, regionIds: side.value ? [side.value] : [] };
    case "customerType":
      return { ...base, customerType: side.value === "prepaid" || side.value === "postpaid" ? side.value : undefined };
    case "source":
      return { ...base, sources: side.value ? [side.value as AnalyticsFilter["sources"][number]] : [] };
    case "version":
      return { ...base, versionIds: side.value ? [side.value] : [] };
  }
}

async function sideLabel(by: CompareInput["by"], side: Side) {
  const day = (d?: Date) => (d ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Mogadishu" }).format(d) : "…");
  switch (by) {
    case "period":
      return `${day(side.dateFrom)} – ${day(side.dateTo)}`;
    case "region":
      return (await db.region.findUnique({ where: { id: side.value ?? "" }, select: { name: true } }))?.name ?? "—";
    case "customerType":
      return side.value ? msg(`responses.customerTypes.${side.value}`) : "—";
    case "source":
      return side.value ? msg(`share.sources.${side.value}`) : "—";
    case "version": {
      const v = await db.surveyVersion.findUnique({ where: { id: side.value ?? "" }, select: { versionNo: true } });
      return v ? msg("analytics.versionN", { n: v.versionNo }) : "—";
    }
  }
}

export async function compare(
  scope: Scope,
  surveyId: string,
  def: SurveyDefinition,
  questions: MergedQuestion[],
  input: CompareInput,
  language: string,
): Promise<CompareResult> {
  const build = async (side: Side) => {
    const f = sideFilter(input.by, side, input.filters);
    const [results, count, label] = await Promise.all([
      questionResults(scope, surveyId, def, questions, f, language, { withTexts: false }),
      db.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*) AS n FROM responses r WHERE ${responseSql(scope, f, { surveyId })}`,
      sideLabel(input.by, side),
    ]);
    return { label, completed: Number(count[0]?.n ?? 0), questions: results.filter((q) => COMPARE_TYPES.includes(q.type)) };
  };
  const [a, b] = await Promise.all([build(input.a), build(input.b)]);
  return { a, b };
}
