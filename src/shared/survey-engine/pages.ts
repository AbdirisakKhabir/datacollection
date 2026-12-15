import { nextQuestion } from "./next-question";
import type { Answers, NextResult, RespondentContext, SurveyDefinition } from "./types";

/**
 * Web form pages. A page starts at the first question and at every question
 * marked `newPage`. SMS and USSD ignore pages (one question at a time).
 */

/** Index of the page each question is on. */
export function pageIndexes(def: SurveyDefinition): Map<string, number> {
  const map = new Map<string, number>();
  let page = 0;
  def.questions.forEach((q, i) => {
    if (i > 0 && q.newPage) page++;
    map.set(q.key, page);
  });
  return map;
}

export function pageCount(def: SurveyDefinition): number {
  return def.questions.length === 0 ? 0 : def.questions.filter((q, i) => i > 0 && q.newPage).length + 1;
}

export interface PageWalk {
  page: number;
  /** Questions to show on this page, in order. */
  visible: string[];
  /** Questions passed over on this page because their display condition is false. */
  notShown: string[];
  /** Where "Next" goes: the first question of a later page, or the end. */
  exit: NextResult;
}

/**
 * Walks one page from `startKey` with the current answers: follows logic
 * rules and display conditions while the path stays on the same page.
 * Re-run it whenever an answer changes; questions appear and disappear live.
 */
export function walkPage(
  def: SurveyDefinition,
  answers: Answers,
  respondent: RespondentContext,
  startKey: string,
): PageWalk {
  const pages = pageIndexes(def);
  const page = pages.get(startKey);
  if (page === undefined) throw new Error(`Unknown question: ${startKey}`);
  const visible = [startKey];
  const notShown: string[] = [];
  let current = startKey;
  for (let guard = 0; guard <= def.questions.length; guard++) {
    const next = nextQuestion(def, answers, respondent, current);
    if (next.type === "question" && pages.get(next.key) === page) {
      notShown.push(...next.notShown);
      visible.push(next.key);
      current = next.key;
      continue;
    }
    // Hidden questions skipped on the way out that are still on this page.
    notShown.push(...next.notShown.filter((k) => pages.get(k) === page));
    return { page, visible, notShown, exit: next };
  }
  throw new Error("Page walk did not finish");
}

/** Where the survey starts for this respondent (null when nothing is shown). */
export function firstKey(def: SurveyDefinition, respondent: RespondentContext): string | null {
  const start = nextQuestion(def, {}, respondent, null);
  return start.type === "question" ? start.key : null;
}
