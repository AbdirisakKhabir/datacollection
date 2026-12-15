import type { previewNextSchema } from "@/lib/validation/survey";
import type { z } from "zod";
import type { CurrentUser } from "../authorize";
import { db } from "../db";
import { NotFoundError } from "../errors";
import { msg } from "../messages";
import {
  channelText,
  findQuestion,
  nextQuestion,
  optionLabel,
  parseReply,
  questionText,
  renderAddAnother,
  renderQuestion,
  stripFormatting,
  yesNoLabels,
  type AnswerValue,
  type Answers,
  type Channel,
  type PathReason,
  type SurveyDefinition,
} from "../survey-engine";
import { draftOf, findSurveyForUser, loadDefinition } from "./surveys";

type Input = z.output<typeof previewNextSchema>;

/** What the web preview needs to draw a question. */
function webQuestion(def: SurveyDefinition, key: string, language: string) {
  const q = findQuestion(def, key);
  const t = questionText(def, q, language);
  const yn = yesNoLabels(def, q, language);
  return {
    key: q.key,
    number: def.questions.findIndex((x) => x.key === key) + 1,
    total: def.questions.length,
    type: q.type,
    isRequired: q.isRequired,
    text: t.text,
    helpText: t.helpText,
    lowLabel: t.lowLabel,
    highLabel: t.highLabel,
    yesLabel: yn.yes,
    noLabel: yn.no,
    icon: q.icon ?? null,
    minValue: q.minValue ?? null,
    maxValue: q.maxValue ?? null,
    maxLength: q.maxLength ?? null,
    minSelections: q.minSelections ?? null,
    maxSelections: q.maxSelections ?? null,
    options: q.options.map((o) => ({ key: o.key, label: optionLabel(def, o, language), icon: o.icon ?? null, isOther: o.isOther })),
  };
}

function render(def: SurveyDefinition, key: string, language: string, channel: Channel, page = 0) {
  const r = renderQuestion(def, key, language, channel);
  return {
    text: r.pages ? r.pages[Math.min(page, r.pages.length - 1)] : r.text,
    length: r.length,
    smsParts: r.smsParts ?? null,
    smsEncoding: r.smsEncoding ?? null,
    pageCount: r.pages?.length ?? 1,
  };
}

export interface PathStep {
  from: string | null;
  to: string | null;
  reason: PathReason;
  notShown: string[];
  answer?: AnswerValue | null;
}

/** Runs one step of a preview session. Nothing is ever saved. */
export async function previewNext(actor: CurrentUser, surveyId: string, input: Input) {
  const survey = await findSurveyForUser(actor, surveyId);
  let versionId = input.versionId ?? draftOf(survey)?.id ?? survey.currentVersionId;
  if (input.versionId) {
    const owned = await db.surveyVersion.count({ where: { id: input.versionId, surveyId } });
    if (!owned) throw new NotFoundError(msg("api.versionNotFound"));
  }
  if (!versionId) throw new NotFoundError(msg("api.versionNotFound"));
  const def = await loadDefinition(versionId);
  versionId = def.versionId;

  const { language, channel } = input;
  const respondent = {
    language,
    channel,
    region: input.respondent.region ?? undefined,
    customerType: input.respondent.customerType ?? undefined,
  };
  const answers: Answers = { ...input.answers } as Answers;
  const texts = def.texts[language] ?? {};
  const fallback = def.texts[def.defaultLanguage] ?? {};
  const base = { versionId, answers, style: def.style ?? null };
  // SMS, USSD and IVR can't show bold/italic/underline.
  const plain = (text: string | null | undefined) =>
    text && channel !== "WEB" && channel !== "FIELD" ? stripFormatting(text) : (text ?? null);

  let answered: AnswerValue | null | undefined;

  if (input.currentKey) {
    const key = input.currentKey;
    const q = findQuestion(def, key);
    const textChannel = channel !== "WEB" && channel !== "FIELD";
    const same = (extra: object) => ({
      ...base,
      kind: "question" as const,
      key,
      page: input.page,
      rendered: render(def, key, language, channel, input.page),
      question: webQuestion(def, key, language),
      ussdSelections: input.ussdSelections,
      ussdStage: "menu" as const,
      ...extra,
    });

    if (textChannel) {
      // USSD multiple choice: "Add another? 1. Yes 2. No"
      if (channel === "USSD" && q.type === "MULTIPLE_CHOICE" && input.ussdStage === "add_another") {
        const reply = (input.reply ?? "").trim();
        if (reply === "1") return same({ ussdSelections: input.ussdSelections });
        if (reply !== "2") {
          return {
            ...same({}),
            kind: "retry" as const,
            retryMessage: channelText().retryChoice(2),
            rendered: { text: renderAddAnother(), length: renderAddAnother().length, smsParts: null, smsEncoding: null, pageCount: 1 },
            ussdStage: "add_another" as const,
          };
        }
        if (input.ussdSelections.length < (q.minSelections ?? 1)) {
          return same({ kind: "retry" as const, retryMessage: channelText().retryChoice(q.options.length) });
        }
        answered = q.options.filter((o) => input.ussdSelections.includes(o.key)).map((o) => o.key);
      } else {
        const parsed = parseReply(def, key, channel, input.reply ?? "", { language, page: input.page });
        if (!parsed.ok) return same({ kind: "retry" as const, retryMessage: parsed.retryMessage });
        if ("nav" in parsed) {
          const page = parsed.nav === "more" ? input.page + 1 : Math.max(0, input.page - 1);
          return same({ page, rendered: render(def, key, language, channel, page) });
        }
        if (channel === "USSD" && q.type === "MULTIPLE_CHOICE" && Array.isArray(parsed.value)) {
          const selections = [...new Set([...input.ussdSelections, ...parsed.value])];
          const max = q.maxSelections ?? q.options.length;
          if (selections.length < max) {
            const text = renderAddAnother();
            return {
              ...same({}),
              kind: "add_another" as const,
              ussdSelections: selections,
              ussdStage: "add_another" as const,
              rendered: { text, length: text.length, smsParts: null, smsEncoding: null, pageCount: 1 },
            };
          }
          answered = q.options.filter((o) => selections.includes(o.key)).map((o) => o.key);
        } else {
          answered = parsed.value;
        }
      }
    } else {
      answered = input.value ?? null;
      const empty = answered === null || answered === "" || (Array.isArray(answered) && answered.length === 0);
      if (empty && q.isRequired) {
        return same({ kind: "retry" as const, retryMessage: msg("surveys.preview.required") });
      }
      if (empty) answered = null;
    }
    answers[key] = answered === null || answered === undefined ? { status: "skipped" } : answered;
  }

  const next = nextQuestion(def, answers, respondent, input.currentKey);
  for (const k of next.notShown) answers[k] = { status: "not_shown" };
  const step: PathStep = {
    from: input.currentKey,
    to: next.type === "question" ? next.key : null,
    reason: next.reason,
    notShown: next.notShown,
    answer: input.currentKey ? (answered ?? null) : undefined,
  };

  if (next.type === "end") {
    return {
      ...base,
      kind: "end" as const,
      step,
      thankYou: plain(texts.thankYou || fallback.thankYou) || msg("surveys.preview.defaultThankYou"),
    };
  }
  return {
    ...base,
    kind: "question" as const,
    key: next.key,
    page: 0,
    step,
    intro: input.currentKey ? null : plain(texts.intro || fallback.intro),
    rendered: render(def, next.key, language, channel),
    question: webQuestion(def, next.key, language),
    ussdSelections: [] as string[],
    ussdStage: "menu" as const,
  };
}

export type PreviewResult = Awaited<ReturnType<typeof previewNext>>;
