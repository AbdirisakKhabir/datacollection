import type { Prisma } from "@/generated/prisma/client";
import type { ReportInput } from "@/lib/validation/report";
import type { CurrentUser } from "../authorize";
import { db } from "../db";
import { ForbiddenError, NotFoundError } from "../errors";
import { msg } from "../messages";
import { logActivity } from "./activity-log";
import { surveyScopeWhere } from "./surveys";

/** Saved reports (spec §9): own reports plus those shared with everyone who has report access. */

export function isAdmin(user: CurrentUser) {
  return user.role.isLocked || user.role.name === "Admin";
}

export function visibleWhere(user: CurrentUser): Prisma.SavedReportWhereInput {
  return { AND: [{ OR: [{ ownerId: user.id }, { isShared: true }] }, { survey: surveyScopeWhere(user) }] };
}

const include = {
  survey: { select: { id: true, code: true, title: true, status: true } },
  owner: { select: { id: true, name: true } },
  schedules: { select: { id: true, frequency: true, isActive: true, nextRunAt: true } },
  runs: { orderBy: { createdAt: "desc" as const }, take: 1, select: { id: true, createdAt: true, status: true, format: true } },
} satisfies Prisma.SavedReportInclude;

export type ReportRow = Prisma.SavedReportGetPayload<{ include: typeof include }>;

export async function listReports(user: CurrentUser) {
  return db.savedReport.findMany({ where: visibleWhere(user), include, orderBy: { updatedAt: "desc" } });
}

export async function getReport(user: CurrentUser, id: string) {
  const r = await db.savedReport.findFirst({ where: { AND: [{ id }, visibleWhere(user)] }, include });
  if (!r) throw new NotFoundError(msg("api.reportNotFound"));
  return r;
}

/** Owner or an Admin may change a report. */
export async function editableReport(user: CurrentUser, id: string) {
  const r = await getReport(user, id);
  if (r.ownerId !== user.id && !isAdmin(user)) throw new ForbiddenError(msg("api.reportNotOwner"));
  return r;
}

async function checkSurvey(user: CurrentUser, surveyId: string) {
  const s = await db.survey.findFirst({ where: { id: surveyId, ...surveyScopeWhere(user) }, select: { id: true } });
  if (!s) throw new NotFoundError(msg("api.surveyNotFound"));
}

const data = (input: ReportInput) => ({
  title: input.title,
  subtitle: input.subtitle ?? null,
  surveyId: input.surveyId,
  language: input.language,
  filters: JSON.parse(JSON.stringify(input.filters)) as Prisma.InputJsonValue,
  sections: input.sections as unknown as Prisma.InputJsonValue,
  isShared: input.isShared,
});

export async function createReport(user: CurrentUser, input: ReportInput) {
  await checkSurvey(user, input.surveyId);
  return db.$transaction(async (tx) => {
    const r = await tx.savedReport.create({ data: { ...data(input), ownerId: user.id }, include });
    await logActivity(
      { action: "report_created", module: "reports", subject: { type: "SavedReport", id: r.id, label: r.title }, description: msg("activity.reports.report_created", { title: r.title }) },
      { tx, actor: user },
    );
    return r;
  });
}

export async function updateReport(user: CurrentUser, id: string, input: ReportInput) {
  const before = await editableReport(user, id);
  await checkSurvey(user, input.surveyId);
  return db.$transaction(async (tx) => {
    const r = await tx.savedReport.update({ where: { id }, data: data(input), include });
    await logActivity(
      {
        action: "report_updated",
        module: "reports",
        subject: { type: "SavedReport", id, label: r.title },
        description: msg("activity.reports.report_updated", { title: r.title }),
        changes: before.title !== r.title ? { title: { old: before.title, new: r.title } } : undefined,
      },
      { tx, actor: user },
    );
    return r;
  });
}

export async function deleteReport(user: CurrentUser, id: string) {
  const r = await editableReport(user, id);
  const files = await db.reportRun.findMany({ where: { reportId: id, filePath: { not: null } }, select: { filePath: true } });
  await db.$transaction(async (tx) => {
    await tx.savedReport.delete({ where: { id } });
    await logActivity(
      { action: "report_deleted", module: "reports", subject: { type: "SavedReport", id, label: r.title }, description: msg("activity.reports.report_deleted", { title: r.title }) },
      { tx, actor: user },
    );
  });
  const { storage } = await import("../storage");
  await Promise.all(files.map((f) => storage().delete(f.filePath!).catch(() => undefined)));
}

export async function duplicateReport(user: CurrentUser, id: string) {
  const r = await getReport(user, id);
  return createReport(user, {
    title: msg("reports.copyOf", { title: r.title }).slice(0, 150),
    subtitle: r.subtitle,
    surveyId: r.surveyId,
    language: r.language,
    filters: r.filters as never,
    sections: r.sections as never,
    isShared: false,
  });
}
