import { firstKey, nextQuestion, type Answers, type AnswerValue, type RespondentContext, type SurveyDefinition } from "@/shared/survey-engine";
import { decryptInterview, encryptInterview } from "./crypto";
import { fieldDb, type FieldAssignmentLocal, type InterviewLocal, type LocalAnswer, type Outcome } from "./db";

/**
 * Interviews on the phone (spec §4.3). Every change is written to
 * IndexedDB at once, so a crash, a dead battery or a phone call loses
 * nothing; reopening the app offers to continue the draft.
 */

export function newInterview(a: FieldAssignmentLocal, versionId: string): InterviewLocal {
  const now = new Date().toISOString();
  return {
    localId: crypto.randomUUID(),
    assignmentId: a.id,
    surveyId: a.surveyId,
    versionId,
    language: "so",
    respondent: { regionId: a.regionId },
    consent: false,
    answers: {},
    path: [],
    step: "gps",
    outcome: "DRAFT",
    startedAt: now,
    syncState: "LOCAL",
    updatedAt: now,
  };
}

/** Saves at once, encrypted (Phase 7 §5.3): only ids, outcome, sync state and times stay readable. */
export async function saveInterview(i: InterviewLocal) {
  const next = { ...i, updatedAt: new Date().toISOString() };
  await fieldDb().interviews.put((await encryptInterview(next)) as unknown as InterviewLocal);
  return next;
}

/** One interview with its answers (the app must be unlocked). */
export async function loadInterview(localId: string) {
  return decryptInterview(await fieldDb().interviews.get(localId));
}

/** The engine's view of the answers. */
export function engineAnswers(i: InterviewLocal): Answers {
  const out: Answers = {};
  for (const [key, a] of Object.entries(i.answers)) {
    if (a.status === "ANSWERED") out[key] = a.value as AnswerValue;
    else out[key] = { status: a.status === "SKIPPED" ? "skipped" : "not_shown" };
  }
  return out;
}

export function respondentOf(i: InterviewLocal, regionCode: string | undefined): RespondentContext {
  return { language: i.language, channel: "FIELD", region: regionCode, customerType: i.respondent.customerType };
}

/**
 * Replays the answers from the first question: the path the survey logic
 * gives, the questions passed over (NOT_SHOWN), and answers off the path
 * removed. Uploads are checked the same way on the server.
 */
export function replay(def: SurveyDefinition, i: InterviewLocal, resp: RespondentContext): { path: string[]; answers: Record<string, LocalAnswer> } {
  const now = new Date().toISOString();
  const working = engineAnswers(i);
  const path: string[] = [];
  const answers: Record<string, LocalAnswer> = {};
  let key = firstKey(def, resp);
  for (let guard = 0; key && guard <= def.questions.length; guard++) {
    path.push(key);
    answers[key] = i.answers[key] ?? { status: "SKIPPED", answeredAt: now };
    if (!i.answers[key]) working[key] = { status: "skipped" };
    const next = nextQuestion(def, working, resp, key);
    for (const skipped of next.notShown) answers[skipped] = { status: "NOT_SHOWN", answeredAt: now };
    key = next.type === "question" ? next.key : null;
  }
  return { path, answers };
}

/** Ends an interview and puts it in the queue to send. */
export async function finishInterview(i: InterviewLocal, outcome: Exclude<Outcome, "DRAFT">, def: SurveyDefinition | null, resp: RespondentContext | null, extra: Partial<InterviewLocal> = {}) {
  const base = { ...i, ...extra };
  const cleaned = outcome === "REFUSED" || !def || !resp ? { path: outcome === "REFUSED" ? [] : base.path, answers: outcome === "REFUSED" ? {} : base.answers } : replay(def, base, resp);
  return saveInterview({
    ...base,
    ...cleaned,
    outcome,
    step: "done",
    completedAt: new Date().toISOString(),
    syncState: "QUEUED",
  });
}

/** True when an assignment accepts new interviews today (phone date) and the survey was live at the last sync. */
export function canStart(a: FieldAssignmentLocal, today = new Date()) {
  const d = new Date(today.getTime() - today.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  return a.status !== "CANCELLED" && a.status !== "COMPLETED" && a.surveyStatus === "LIVE" && d >= a.startDate && d <= a.endDate;
}
