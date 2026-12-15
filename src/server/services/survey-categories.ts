import type { CreateCategoryData, UpdateCategoryData } from "@/lib/validation/survey-category";
import type { CurrentUser } from "../authorize";
import { db } from "../db";
import { ConflictError, NotFoundError, ValidationError } from "../errors";
import { msg } from "../messages";
import { diffFields, logActivity } from "./activity-log";

/** Categories that group surveys (Customer Satisfaction, Network Quality, …). */

export async function listCategories(options: { includeInactive?: boolean } = {}) {
  const rows = await db.surveyCategory.findMany({
    where: options.includeInactive ? {} : { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { surveys: true } } },
  });
  return rows.map((c) => ({
    id: c.id,
    name: c.name,
    description: c.description,
    isActive: c.isActive,
    sortOrder: c.sortOrder,
    surveysCount: c._count.surveys,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  }));
}

export type CategoryRow = Awaited<ReturnType<typeof listCategories>>[number];

async function findOrThrow(id: string) {
  const category = await db.surveyCategory.findUnique({ where: { id }, include: { _count: { select: { surveys: true } } } });
  if (!category) throw new NotFoundError(msg("api.categoryNotFound"));
  return category;
}

async function assertNameFree(name: string, excludeId?: string) {
  const taken = await db.surveyCategory.findFirst({
    where: { name, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true },
  });
  if (taken) throw new ValidationError({ name: [msg("api.categoryNameTaken")] });
}

export async function createCategory(actor: CurrentUser, input: CreateCategoryData) {
  await assertNameFree(input.name);
  const last = await db.surveyCategory.aggregate({ _max: { sortOrder: true } });
  const created = await db.$transaction(async (tx) => {
    const category = await tx.surveyCategory.create({
      data: { name: input.name, description: input.description ?? null, sortOrder: (last._max.sortOrder ?? 0) + 1 },
    });
    await logActivity(
      {
        action: "category_created",
        module: "surveys",
        subject: { type: "SurveyCategory", id: category.id, label: category.name },
        description: msg("activity.surveys.category_created", { name: category.name }),
        changes: { name: { old: null, new: category.name }, description: { old: null, new: category.description } },
      },
      { tx, actor },
    );
    return category;
  });
  return (await listCategories({ includeInactive: true })).find((c) => c.id === created.id)!;
}

export async function updateCategory(actor: CurrentUser, id: string, input: UpdateCategoryData) {
  const category = await findOrThrow(id);
  await assertNameFree(input.name, id);
  const changes = diffFields(
    { name: category.name, description: category.description, isActive: category.isActive },
    { name: input.name, description: input.description ?? null, isActive: input.isActive ?? category.isActive },
  );
  if (Object.keys(changes).length) {
    await db.$transaction(async (tx) => {
      await tx.surveyCategory.update({
        where: { id },
        data: { name: input.name, description: input.description ?? null, isActive: input.isActive ?? category.isActive },
      });
      const toggled = changes.isActive && Object.keys(changes).length === 1;
      await logActivity(
        {
          action: "category_updated",
          module: "surveys",
          subject: { type: "SurveyCategory", id, label: input.name },
          description: toggled
            ? msg(input.isActive ? "activity.surveys.category_activated" : "activity.surveys.category_deactivated", { name: input.name })
            : changes.name
              ? msg("activity.surveys.category_renamed", { old: category.name, name: input.name })
              : msg("activity.surveys.category_updated", { name: input.name }),
          changes,
        },
        { tx, actor },
      );
    });
  }
  return (await listCategories({ includeInactive: true })).find((c) => c.id === id)!;
}

/** Only categories no survey uses can be deleted; others can be deactivated. */
export async function deleteCategory(actor: CurrentUser, id: string) {
  const category = await findOrThrow(id);
  if (category._count.surveys > 0) {
    throw new ConflictError(msg("api.categoryInUse", { count: category._count.surveys }));
  }
  await db.$transaction(async (tx) => {
    await tx.surveyCategory.delete({ where: { id } });
    await logActivity(
      {
        action: "category_deleted",
        module: "surveys",
        subject: { type: "SurveyCategory", id, label: category.name },
        description: msg("activity.surveys.category_deleted", { name: category.name }),
      },
      { tx, actor },
    );
  });
}

/**
 * Checks a category chosen for a survey: it must exist, and must be active
 * unless the survey already had it.
 */
export async function assertCategoryUsable(categoryId: string | null | undefined, currentId?: string | null) {
  if (!categoryId) return;
  const category = await db.surveyCategory.findUnique({ where: { id: categoryId } });
  if (!category || (!category.isActive && category.id !== currentId)) {
    throw new ValidationError({ categoryId: [msg("api.categoryNotFound")] });
  }
}
