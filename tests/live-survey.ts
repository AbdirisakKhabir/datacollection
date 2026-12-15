import { expect } from "vitest";
import * as surveysRoute from "@/app/api/surveys/route";
import * as draftRoute from "@/app/api/surveys/[id]/draft/route";
import { PATCH as settings } from "@/app/api/surveys/[id]/settings/route";
import { GET as getSurvey } from "@/app/api/surveys/[id]/route";
import { POST as publish } from "@/app/api/surveys/[id]/publish/route";
import { actAs, call, makeUser } from "./helpers";
import type { QuestionDef } from "@/shared/survey-engine";
import { sampleSurvey } from "./unit/survey-engine/fixtures";

/** A published survey with the sample questions (Q1 Poor → Q5). */
export async function liveSurvey(options: { pages?: boolean; settings?: Record<string, unknown>; questions?: QuestionDef[] } = {}) {
  await actAs(await makeUser("Survey Manager"));
  const created = await call(surveysRoute.POST, {
    method: "POST",
    body: { title: `Live ${Math.random().toString(36).slice(2, 7)}`, channels: ["WEB"] },
  });
  const id = created.body.data.id as string;
  const draft = (await call(draftRoute.GET, { params: { id } })).body.data;
  const def = sampleSurvey(options.questions ? { questions: options.questions } : {});
  if (!options.questions) def.questions[0].rules = [
    { match: "ALL", action: "GO_TO", targetKey: "q_rating", conditions: [{ source: "answer", questionKey: "q_network", operator: "is", value: "opt_poor" }] },
  ];
  if (options.pages) {
    def.questions[3].newPage = true; // page 2 starts at q_age
    def.questions[5].newPage = true; // page 3 starts at q_nps
  }
  await call(draftRoute.PUT, { method: "PUT", params: { id }, body: { revision: draft.revision, texts: def.texts, questions: def.questions } });
  if (options.settings) {
    const s = (await call(getSurvey, { params: { id } })).body.data;
    await call(settings, {
      method: "PATCH",
      params: { id },
      body: {
        channels: s.channels, startAt: null, endAt: null,
        regionTarget: "ALL", regionIds: [], quotas: [], responseLimit: null, minCompletionSeconds: null, allowMultipleAnswers: false,
        ...options.settings,
      },
    });
  }
  expect((await call(publish, { method: "POST", params: { id }, body: {} })).status).toBe(200);
  return id;
}

