import type { BuilderSurvey } from "@/components/reports/builder/types";
import type { CurrentUser } from "../authorize";
import { db } from "../db";
import { stripFormatting } from "../survey-engine";
import { loadDefinition, surveyScopeWhere } from "./surveys";

/** Published surveys in scope, with their current questions, for the report builder. */
export async function builderSurveys(user: CurrentUser): Promise<BuilderSurvey[]> {
  const [surveys, regions] = await Promise.all([
    db.survey.findMany({
      where: { AND: [surveyScopeWhere(user), { currentVersionId: { not: null } }, { status: { not: "DRAFT" } }] },
      include: { versions: { where: { status: { not: "DRAFT" } }, select: { id: true, versionNo: true }, orderBy: { versionNo: "asc" } }, regions: { include: { region: true } } },
      orderBy: { updatedAt: "desc" },
      take: 200,
    }),
    db.region.findMany({ where: { isActive: true, type: "REGION" }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
  ]);
  const mine = (ids: string[]) => (user.regionScope === "ALL" ? ids : ids.filter((id) => user.regionIds.includes(id)));
  return Promise.all(
    surveys.map(async (s) => {
      const def = await loadDefinition(s.currentVersionId!);
      const regionIds = mine(s.regionTarget === "SELECTED" ? s.regions.map((r) => r.regionId) : regions.map((r) => r.id));
      return {
        id: s.id,
        code: s.code,
        title: s.title,
        defaultLanguage: s.defaultLanguage,
        questions: def.questions.map((q) => ({ key: q.key, type: q.type, removed: false, texts: Object.fromEntries(Object.entries(q.texts).map(([l, x]) => [l, stripFormatting(x?.text ?? "")])) })),
        regions: regions.filter((r) => regionIds.includes(r.id)).map((r) => ({ id: r.id, name: r.name })),
        versions: s.versions,
      };
    }),
  );
}

export function activeUsers() {
  return db.user.findMany({ where: { status: "ACTIVE", deletedAt: null }, select: { id: true, name: true, email: true }, orderBy: { name: "asc" } });
}
