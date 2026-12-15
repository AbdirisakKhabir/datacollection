import { Prisma } from "@/generated/prisma/client";
import type { CurrentUser } from "../authorize";
import { db } from "../db";
import { questionText, scaleRange, stripFormatting, yesNoLabels, type QuestionDef } from "../survey-engine";
import { exportQuestions } from "./response-export";
import { findSurveyForUser } from "./surveys";

/**
 * The Google Forms–style "Summary" of the Response report: one card per
 * question, counted over exactly the responses the report's filters select
 * (`where` is the report's `responseSql`). Only answered questions count:
 * "68 responses" under a question = people who answered it.
 */

type Row = Record<string, unknown>;
const num = (v: unknown) => Number(v ?? 0);
const pct = (n: number, of: number) => (of ? Math.round((n / of) * 1000) / 10 : 0);

/** How many latest answers a text question lists. */
export const SUMMARY_TEXT_LIMIT = 100;

const CHOICE = new Set(["SINGLE_CHOICE", "DROPDOWN", "YES_NO", "MULTIPLE_CHOICE"]);
const SCALE = new Set(["RATING", "NPS", "LINEAR_SCALE", "NUMBER"]);
const TEXTS = new Set(["TEXT", "PARAGRAPH", "DATE", "TIME"]);

export interface SummarySlice {
  key: string;
  label: string;
  count: number;
  /** Share of the people who answered the question (checkboxes can add up to more than 100). */
  pct: number;
}

export interface SummaryQuestion {
  key: string;
  no: number;
  type: string;
  title: string;
  answered: number;
  /** Choice questions and scales: every option / value, in order, with zeros. */
  slices?: SummarySlice[];
  /** Grids: one entry per row, the columns' counts in `slices` order. */
  grid?: { columns: { key: string; label: string }[]; rows: { key: string; label: string; counts: number[] }[] };
  /** Text, date and time: the latest answers. */
  texts?: string[];
  /** Number questions: the average. */
  average?: number | null;
}

export async function questionSummary(actor: CurrentUser, surveyId: string, where: Prisma.Sql): Promise<SummaryQuestion[] | null> {
  const survey = await findSurveyForUser(actor, surveyId).catch(() => null);
  if (!survey) return null;
  const { questions, def } = await exportQuestions(survey.id, survey.currentVersionId);
  if (!def || !questions.length) return [];
  const lang = def.defaultLanguage;
  const title = (q: QuestionDef) => stripFormatting(questionText(def, q, lang).text) || q.key;
  const label = (o: { value: string; labels: Record<string, string> }) => stripFormatting(o.labels[lang] ?? "") || o.value;

  const answeredOnly = Prisma.sql`${where} AND r.surveyId = ${survey.id}`;
  const [answeredRows, selectionRows, numberRows] = await Promise.all([
    db.$queryRaw<Row[]>`
      SELECT a.questionKey AS k, COUNT(*) AS n FROM answers a JOIN responses r ON r.id = a.responseId
      WHERE ${answeredOnly} AND a.status = 'ANSWERED' GROUP BY a.questionKey`,
    // People per option (and per grid row); a checkbox answer counts once per option it picked.
    db.$queryRaw<Row[]>`
      SELECT s.questionKey AS k, s.rowKey AS rk, s.optionKey AS o, COUNT(DISTINCT s.responseId) AS n
      FROM answer_selections s JOIN responses r ON r.id = s.responseId
      WHERE ${answeredOnly} GROUP BY s.questionKey, s.rowKey, s.optionKey`,
    db.$queryRaw<Row[]>`
      SELECT a.questionKey AS k, a.valueNumber AS v, COUNT(*) AS n FROM answers a JOIN responses r ON r.id = a.responseId
      WHERE ${answeredOnly} AND a.status = 'ANSWERED' AND a.valueNumber IS NOT NULL GROUP BY a.questionKey, a.valueNumber`,
  ]);
  const answered = new Map(answeredRows.map((r) => [String(r.k), num(r.n)]));
  const picked = (k: string, o: string, row: string | null = null) =>
    num(selectionRows.find((r) => r.k === k && r.o === o && (r.rk == null ? null : String(r.rk)) === row)?.n);

  const textKeys = questions.filter((q) => TEXTS.has(q.type)).map((q) => q.key);
  const texts = new Map<string, string[]>();
  await Promise.all(
    textKeys.map(async (k) => {
      const rows = await db.$queryRaw<Row[]>`
        SELECT a.valueText AS t FROM answers a JOIN responses r ON r.id = a.responseId
        WHERE ${answeredOnly} AND a.questionKey = ${k} AND a.status = 'ANSWERED' AND a.valueText IS NOT NULL AND a.valueText <> ''
        ORDER BY a.answeredAt DESC LIMIT ${SUMMARY_TEXT_LIMIT}`;
      texts.set(k, rows.map((r) => String(r.t)));
    }),
  );

  return questions.map((q, i): SummaryQuestion => {
    const n = answered.get(q.key) ?? 0;
    const base: SummaryQuestion = { key: q.key, no: i + 1, type: q.type, title: title(q), answered: n };
    if (q.type === "YES_NO") {
      const yn = yesNoLabels(def, q, lang);
      return { ...base, slices: (["yes", "no"] as const).map((k) => ({ key: k, label: yn[k], count: picked(q.key, k), pct: pct(picked(q.key, k), n) })) };
    }
    if (CHOICE.has(q.type)) {
      return { ...base, slices: q.options.map((o) => ({ key: o.key, label: label(o), count: picked(q.key, o.key), pct: pct(picked(q.key, o.key), n) })) };
    }
    if (q.type === "CHOICE_GRID" || q.type === "CHECKBOX_GRID") {
      const columns = q.options.map((o) => ({ key: o.key, label: label(o) }));
      return { ...base, grid: { columns, rows: (q.rows ?? []).map((r) => ({ key: r.key, label: label(r), counts: columns.map((c) => picked(q.key, c.key, r.key)) })) } };
    }
    if (SCALE.has(q.type)) {
      const values = numberRows.filter((r) => r.k === q.key).map((r) => ({ v: num(r.v), n: num(r.n) }));
      const total = values.reduce((a, x) => a + x.n, 0);
      const average = total ? Math.round((values.reduce((a, x) => a + x.v * x.n, 0) / total) * 100) / 100 : null;
      if (q.type === "NUMBER") {
        // Free numbers: the values given, smallest first.
        const slices = values.sort((a, b) => a.v - b.v).map((x) => ({ key: String(x.v), label: String(x.v), count: x.n, pct: pct(x.n, n) }));
        return { ...base, slices, average };
      }
      const { min, max } = scaleRange(q);
      const slices: SummarySlice[] = [];
      for (let v = min; v <= max; v++) {
        const count = values.find((x) => x.v === v)?.n ?? 0;
        slices.push({ key: String(v), label: String(v), count, pct: pct(count, n) });
      }
      return { ...base, slices, average };
    }
    if (TEXTS.has(q.type)) return { ...base, texts: texts.get(q.key) ?? [] };
    return base; // file uploads: the count only
  });
}
