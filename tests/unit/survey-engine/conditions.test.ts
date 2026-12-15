// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { evaluateCondition, type Condition, type RespondentContext } from "@/shared/survey-engine";

const r: RespondentContext = { language: "so", channel: "SMS", region: "MJ", customerType: "postpaid" };
const ans = (questionKey: string, operator: string, value?: unknown, value2?: number) =>
  ({ source: "answer", questionKey, operator, value, value2 }) as Condition;
const check = (c: Condition, answers: Record<string, unknown>) => evaluateCondition(c, answers as never, r);

describe("answer operators", () => {
  it("single choice: is, is not (and lists as 'one of')", () => {
    expect(check(ans("q", "is", "opt_a"), { q: "opt_a" })).toBe(true);
    expect(check(ans("q", "is", "opt_a"), { q: "opt_b" })).toBe(false);
    expect(check(ans("q", "is_not", "opt_a"), { q: "opt_b" })).toBe(true);
    expect(check(ans("q", "is", ["opt_a", "opt_b"]), { q: "opt_b" })).toBe(true);
  });

  it("multiple choice: includes, does not include", () => {
    expect(check(ans("q", "includes", "opt_a"), { q: ["opt_a", "opt_c"] })).toBe(true);
    expect(check(ans("q", "includes", "opt_b"), { q: ["opt_a", "opt_c"] })).toBe(false);
    expect(check(ans("q", "not_includes", "opt_b"), { q: ["opt_a"] })).toBe(true);
    expect(check(ans("q", "not_includes", "opt_a"), { q: ["opt_a"] })).toBe(false);
  });

  it("numbers, ratings and NPS: =, ≠, >, <, between", () => {
    expect(check(ans("q", "eq", 5), { q: 5 })).toBe(true);
    expect(check(ans("q", "neq", 5), { q: 4 })).toBe(true);
    expect(check(ans("q", "gt", 6), { q: 7 })).toBe(true);
    expect(check(ans("q", "gt", 7), { q: 7 })).toBe(false);
    expect(check(ans("q", "lt", 3), { q: 2 })).toBe(true);
    expect(check(ans("q", "between", 0, 6), { q: 6 })).toBe(true);
    expect(check(ans("q", "between", 9, 10), { q: 8 })).toBe(false);
  });

  it("text: answered and empty; any: skipped", () => {
    expect(check(ans("q", "answered"), { q: "hello" })).toBe(true);
    expect(check(ans("q", "answered"), { q: "" })).toBe(false);
    expect(check(ans("q", "empty"), { q: "" })).toBe(true);
    expect(check(ans("q", "skipped"), { q: { status: "skipped" } })).toBe(true);
    expect(check(ans("q", "skipped"), { q: { status: "not_shown" } })).toBe(true);
    expect(check(ans("q", "skipped"), {})).toBe(true);
    expect(check(ans("q", "skipped"), { q: "x" })).toBe(false);
  });

  it("yes/no uses is", () => {
    expect(check(ans("q", "is", "yes"), { q: "yes" })).toBe(true);
    expect(check(ans("q", "is", "yes"), { q: "no" })).toBe(false);
  });

  it("an unanswered question never matches value operators", () => {
    expect(check(ans("q", "is", "a"), {})).toBe(false);
    expect(check(ans("q", "gt", 1), {})).toBe(false);
  });
});

describe("respondent conditions", () => {
  const resp = (field: string, operator: string, value: unknown) =>
    ({ source: "respondent", field, operator, value }) as Condition;

  it("region, customer type, language and channel", () => {
    expect(check(resp("region", "is", "MJ"), {})).toBe(true);
    expect(check(resp("region", "is_not", "MJ"), {})).toBe(false);
    expect(check(resp("region", "one_of", ["TG", "MJ"]), {})).toBe(true);
    expect(check(resp("customer_type", "is", "postpaid"), {})).toBe(true);
    expect(check(resp("customer_type", "is_not", "prepaid"), {})).toBe(true);
    expect(check(resp("language", "is", "so"), {})).toBe(true);
    expect(check(resp("channel", "one_of", ["USSD", "SMS"]), {})).toBe(true);
    expect(check(resp("channel", "is", "web"), {})).toBe(false);
  });
});
