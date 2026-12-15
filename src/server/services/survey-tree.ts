import { Prisma } from "@/generated/prisma/client";
import type {
  Condition,
  ConditionGroup,
  QuestionDef,
  SurveyDefinition,
  SurveyStyle,
  SurveyTexts,
} from "@/server/survey-engine";
import { db, type Tx } from "../db";

/**
 * Converting between database rows and the engine's SurveyDefinition, and
 * writing / copying a whole version tree. Keys (not ids) link everything,
 * so copies keep their logic intact.
 */

export const versionTreeInclude = {
  texts: true,
  questions: {
    orderBy: { orderNo: "asc" },
    include: {
      translations: true,
      options: { orderBy: { orderNo: "asc" }, include: { translations: true } },
      logicRules: { orderBy: { orderNo: "asc" } },
    },
  },
} satisfies Prisma.SurveyVersionInclude;

export type VersionWithTree = Prisma.SurveyVersionGetPayload<{ include: typeof versionTreeInclude }>;

export interface DraftTree extends SurveyDefinition {
  surveyId: string;
  versionNo: number;
  status: "DRAFT" | "PUBLISHED" | "SUPERSEDED";
  revision: number;
  publishedAt: Date | null;
  changeNote: string | null;
}

/** A survey has one language: the one its questions are written in (older translations are ignored). */
export function versionLanguages(_version: VersionWithTree, survey: { defaultLanguage: string }): string[] {
  return [survey.defaultLanguage];
}

type OptionRow = VersionWithTree["questions"][number]["options"][number];

function toOption(o: OptionRow) {
  return {
    key: o.key,
    value: o.value,
    icon: o.icon,
    isOther: o.isOther,
    labels: Object.fromEntries(o.translations.map((t) => [t.language, t.label])),
  };
}

export function toDefinition(
  version: VersionWithTree,
  survey: { defaultLanguage: string; languages: { language: string }[] },
): SurveyDefinition {
  const texts: Record<string, SurveyTexts> = {};
  for (const t of version.texts) {
    texts[t.language] = { intro: t.intro, thankYou: t.thankYou, retry: t.retry, consent: t.consent };
  }
  const questions: QuestionDef[] = version.questions.map((q) => ({
    key: q.key,
    type: q.type,
    isRequired: q.isRequired,
    newPage: q.newPage,
    minValue: q.minValue,
    maxValue: q.maxValue,
    maxLength: q.maxLength,
    minSelections: q.minSelections,
    maxSelections: q.maxSelections,
    allowOther: q.allowOther,
    icon: q.icon,
    displayConditions: (q.displayConditions as unknown as ConditionGroup | null) ?? null,
    texts: Object.fromEntries(
      q.translations.map((t) => [
        t.language,
        { text: t.text, helpText: t.helpText, lowLabel: t.lowLabel, highLabel: t.highLabel },
      ]),
    ),
    options: q.options.filter((o) => !o.isRow).map(toOption),
    ...(q.options.some((o) => o.isRow) ? { rows: q.options.filter((o) => o.isRow).map(toOption) } : {}),
    rules: q.logicRules.map((r) => ({
      match: r.match === "ANY" ? "ANY" : "ALL",
      conditions: r.conditions as unknown as Condition[],
      action: r.action === "END" ? "END" : "GO_TO",
      targetKey: r.targetKey,
    })),
  }));
  return {
    versionId: version.id,
    style: (version.style as unknown as SurveyStyle | null) ?? null,
    defaultLanguage: survey.defaultLanguage,
    languages: versionLanguages(version, survey),
    texts,
    questions,
  };
}

export function toDraftTree(
  version: VersionWithTree,
  survey: { id: string; defaultLanguage: string; languages: { language: string }[] },
): DraftTree {
  return {
    ...toDefinition(version, survey),
    surveyId: survey.id,
    versionNo: version.versionNo,
    status: version.status,
    revision: version.revision,
    publishedAt: version.publishedAt,
    changeNote: version.changeNote,
  };
}

const json = (v: unknown) => (v === null || v === undefined ? undefined : (v as Prisma.InputJsonValue));

/**
 * Replaces the whole content of a version (texts, questions, translations,
 * options, rules). Only texts in `languages` are written.
 */
export async function writeVersionContent(
  tx: Tx,
  versionId: string,
  content: Pick<SurveyDefinition, "texts" | "questions" | "style">,
  languages: string[],
) {
  if (content.style !== undefined) {
    await tx.surveyVersion.update({
      where: { id: versionId },
      data: { style: content.style ? (content.style as unknown as Prisma.InputJsonValue) : Prisma.DbNull },
    });
  }
  await tx.question.deleteMany({ where: { versionId } });
  await tx.surveyVersionText.deleteMany({ where: { versionId } });

  await tx.surveyVersionText.createMany({
    data: languages.map((language) => ({
      versionId,
      language,
      intro: content.texts[language]?.intro || null,
      thankYou: content.texts[language]?.thankYou || null,
      retry: content.texts[language]?.retry || null,
      consent: content.texts[language]?.consent || null,
    })),
  });

  for (const [orderNo, q] of content.questions.entries()) {
    await tx.question.create({
      data: {
        versionId,
        key: q.key,
        orderNo,
        type: q.type,
        isRequired: q.isRequired,
        newPage: Boolean(q.newPage) && orderNo > 0,
        minValue: q.minValue ?? null,
        maxValue: q.maxValue ?? null,
        maxLength: q.maxLength ?? null,
        minSelections: q.minSelections ?? null,
        maxSelections: q.maxSelections ?? null,
        allowOther: q.allowOther,
        icon: q.icon ?? null,
        displayConditions: q.displayConditions?.conditions.length ? json(q.displayConditions) : undefined,
        translations: {
          create: languages
            .filter((l) => q.texts[l])
            .map((language) => ({
              language,
              text: q.texts[language].text ?? "",
              helpText: q.texts[language].helpText || null,
              lowLabel: q.texts[language].lowLabel || null,
              highLabel: q.texts[language].highLabel || null,
            })),
        },
        options: {
          // Grid rows are stored with the options (isRow), after the columns.
          create: [...q.options.map((o) => ({ o, isRow: false })), ...(q.rows ?? []).map((o) => ({ o, isRow: true }))].map(({ o, isRow }, i) => ({
            key: o.key,
            orderNo: i,
            value: o.value,
            icon: o.icon ?? null,
            isOther: o.isOther,
            isRow,
            translations: {
              create: languages
                .filter((l) => o.labels[l] !== undefined)
                .map((language) => ({ language, label: o.labels[language] ?? "" })),
            },
          })),
        },
        logicRules: {
          create: q.rules.map((r, i) => ({
            orderNo: i,
            match: r.match,
            conditions: r.conditions as unknown as Prisma.InputJsonValue,
            action: r.action,
            targetKey: r.action === "GO_TO" ? (r.targetKey ?? null) : null,
          })),
        },
      },
    });
  }
}

export function loadVersionTree(versionId: string, client: Tx | typeof db = db) {
  return client.surveyVersion.findUnique({ where: { id: versionId }, include: versionTreeInclude });
}

/** Deep-copies one version's content into another (keys stay the same). */
export async function copyVersionContent(
  tx: Tx,
  fromVersionId: string,
  toVersionId: string,
  survey: { defaultLanguage: string; languages: { language: string }[] },
  languages?: string[],
) {
  const source = await loadVersionTree(fromVersionId, tx);
  if (!source) throw new Error(`Version ${fromVersionId} not found`);
  const def = toDefinition(source, survey);
  await writeVersionContent(tx, toVersionId, def, languages ?? def.languages);
}
