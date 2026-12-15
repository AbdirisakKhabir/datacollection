// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { nextQuestion, type RespondentContext, type SurveyDefinition } from "@/shared/survey-engine";
import { q, sampleSurvey } from "./fixtures";

const web: RespondentContext = { language: "so", channel: "WEB" };

function walk(def: SurveyDefinition, answers: Record<string, unknown>, r: RespondentContext = web) {
  const path: string[] = [];
  let current: string | null = null;
  for (let i = 0; i < 50; i++) {
    const next = nextQuestion(def, answers as never, r, current);
    if (next.type === "end") break;
    path.push(next.key);
    current = next.key;
  }
  return path;
}

describe("nextQuestion", () => {
  it("follows the default order with no rules", () => {
    const def = sampleSurvey();
    expect(walk(def, {})).toEqual(def.questions.map((x) => x.key));
    expect(nextQuestion(def, {}, web, "q_again")).toMatchObject({ type: "end", reason: { kind: "last" } });
  });

  it("GO_TO jumps forward and END ends the survey", () => {
    const def = sampleSurvey();
    def.questions[0].rules = [
      { match: "ALL", action: "GO_TO", targetKey: "q_rating", conditions: [{ source: "answer", questionKey: "q_network", operator: "is", value: "opt_poor" }] },
      { match: "ALL", action: "END", conditions: [{ source: "answer", questionKey: "q_network", operator: "is", value: "opt_good" }] },
    ];
    expect(nextQuestion(def, { q_network: "opt_poor" }, web, "q_network")).toMatchObject({
      type: "question",
      key: "q_rating",
      reason: { kind: "rule", ruleIndex: 0, action: "GO_TO" },
    });
    expect(nextQuestion(def, { q_network: "opt_good" }, web, "q_network")).toMatchObject({ type: "end", reason: { ruleIndex: 1 } });
    expect(nextQuestion(def, { q_network: "opt_ok" }, web, "q_network")).toMatchObject({ key: "q_services", reason: { kind: "default" } });
  });

  it("the first matching rule wins", () => {
    const def = sampleSurvey();
    def.questions[3].rules = [
      { match: "ALL", action: "GO_TO", targetKey: "q_nps", conditions: [{ source: "answer", questionKey: "q_age", operator: "gt", value: 18 }] },
      { match: "ALL", action: "END", conditions: [{ source: "answer", questionKey: "q_age", operator: "gt", value: 10 }] },
    ];
    expect(nextQuestion(def, { q_age: 30 }, web, "q_age")).toMatchObject({ key: "q_nps" });
    expect(nextQuestion(def, { q_age: 16 }, web, "q_age")).toMatchObject({ type: "end" });
  });

  it("ALL and ANY combine conditions", () => {
    const def = sampleSurvey();
    const conditions = [
      { source: "answer" as const, questionKey: "q_age", operator: "gt" as const, value: 18 },
      { source: "respondent" as const, field: "region" as const, operator: "is" as const, value: "MJ" },
    ];
    def.questions[3].rules = [{ match: "ALL", action: "END", conditions }];
    expect(nextQuestion(def, { q_age: 30 }, { ...web, region: "MJ" }, "q_age").type).toBe("end");
    expect(nextQuestion(def, { q_age: 30 }, { ...web, region: "TG" }, "q_age").type).toBe("question");
    def.questions[3].rules[0].match = "ANY";
    expect(nextQuestion(def, { q_age: 30 }, { ...web, region: "TG" }, "q_age").type).toBe("end");
    expect(nextQuestion(def, { q_age: 10 }, { ...web, region: "TG" }, "q_age").type).toBe("question");
  });

  it("display conditions skip questions and report them as not shown", () => {
    const def = sampleSurvey();
    def.questions[1].displayConditions = {
      match: "ALL",
      conditions: [{ source: "respondent", field: "customer_type", operator: "is", value: "postpaid" }],
    };
    const prepaid = nextQuestion(def, { q_network: "opt_ok" }, { ...web, customerType: "prepaid" }, "q_network");
    expect(prepaid).toMatchObject({ type: "question", key: "q_comment", notShown: ["q_services"] });
    const postpaid = nextQuestion(def, { q_network: "opt_ok" }, { ...web, customerType: "postpaid" }, "q_network");
    expect(postpaid).toMatchObject({ key: "q_services", notShown: [] });
  });

  it("a hidden first question starts at the next one", () => {
    const def = sampleSurvey();
    def.questions[0].displayConditions = {
      match: "ALL",
      conditions: [{ source: "respondent", field: "channel", operator: "is", value: "USSD" }],
    };
    expect(nextQuestion(def, {}, web, null)).toMatchObject({ key: "q_services", notShown: ["q_network"], reason: { kind: "start" } });
  });

  it("ends when the remaining questions are all hidden", () => {
    const def = { ...sampleSurvey(), questions: [q("a", "TEXT", "A", "A"), q("b", "TEXT", "B", "B", {
      displayConditions: { match: "ALL", conditions: [{ source: "respondent", field: "language", operator: "is", value: "en" }] },
    })] };
    expect(nextQuestion(def, { a: "x" }, web, "a")).toMatchObject({ type: "end", notShown: ["b"] });
  });
});
