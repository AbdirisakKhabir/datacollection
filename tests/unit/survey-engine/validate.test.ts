// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { validateSurvey, type IssueCode, type SurveyDefinition } from "@/shared/survey-engine";
import { opt, q, sampleSurvey } from "./fixtures";

const codes = (r: { errors: { code: IssueCode }[]; warnings: { code: IssueCode }[] }) => ({
  errors: r.errors.map((i) => i.code),
  warnings: r.warnings.map((i) => i.code),
});

const now = new Date("2026-11-19T08:00:00Z");

describe("validateSurvey", () => {
  it("a complete survey has no errors or warnings", () => {
    expect(codes(validateSurvey(sampleSurvey(), { channels: ["WEB", "SMS", "USSD"], now }))).toEqual({ errors: [], warnings: [] });
  });

  it("no questions / no channel", () => {
    const r = codes(validateSurvey(sampleSurvey({ questions: [] }), { channels: [], now }));
    expect(r.errors).toEqual(expect.arrayContaining(["no_questions", "no_channel"]));
  });

  it("missing text in an enabled language (question, option, labels, intro)", () => {
    const def = sampleSurvey();
    def.questions[0].texts.en = { text: "" };
    def.questions[1].options[0].labels.en = "";
    def.questions[4].texts.en = { text: "Rate", lowLabel: "Very poor" };
    def.texts.en = { thankYou: "Thanks" };
    const r = validateSurvey(def, { channels: ["WEB"], now });
    const missing = r.errors.filter((e) => e.code === "missing_text");
    expect(missing.map((m) => [m.questionKey ?? "survey", m.params?.field])).toEqual(
      expect.arrayContaining([["q_network", "text"], ["q_services", "option"], ["q_rating", "highLabel"], ["survey", "intro"]]),
    );
    expect(missing.every((m) => m.language === "en")).toBe(true);
  });

  it("choice options: fewer than 2, duplicate labels", () => {
    const def = sampleSurvey();
    def.questions[0].options = [opt("a", "A", "A")];
    def.questions[1].options[1].labels.so = "ZAAD";
    expect(codes(validateSurvey(def, { channels: ["WEB"], now })).errors).toEqual(
      expect.arrayContaining(["too_few_options", "duplicate_option_label"]),
    );
  });

  it("multiple choice min/max and number min/max", () => {
    const def = sampleSurvey();
    def.questions[1].minSelections = 3;
    def.questions[1].maxSelections = 2;
    def.questions[3].minValue = 50;
    def.questions[3].maxValue = 10;
    expect(codes(validateSurvey(def, { channels: ["WEB"], now })).errors).toEqual(
      expect.arrayContaining(["selections_min_gt_max", "number_min_gt_max"]),
    );
    const def2 = sampleSurvey();
    def2.questions[1].maxSelections = 5;
    expect(codes(validateSurvey(def2, { channels: ["WEB"], now })).errors).toContain("selections_max_gt_options");
  });

  it("logic: backwards, missing target, condition on a later question", () => {
    const def = sampleSurvey();
    def.questions[3].rules = [
      { match: "ALL", action: "GO_TO", targetKey: "q_network", conditions: [] },
      { match: "ALL", action: "GO_TO", targetKey: "q_gone", conditions: [] },
    ];
    def.questions[1].rules = [
      { match: "ALL", action: "END", conditions: [{ source: "answer", questionKey: "q_nps", operator: "eq", value: 1 }] },
    ];
    def.questions[2].displayConditions = {
      match: "ALL",
      conditions: [{ source: "answer", questionKey: "q_missing", operator: "answered" }],
    };
    expect(codes(validateSurvey(def, { channels: ["WEB"], now })).errors).toEqual(
      expect.arrayContaining(["rule_backwards", "rule_missing_target", "condition_forward_ref", "condition_missing_question"]),
    );
  });

  it("USSD screen over 182 characters is an error; more than 8 options is a paging warning", () => {
    const def = sampleSurvey();
    def.questions[2].texts = { so: { text: "x".repeat(190) }, en: { text: "y".repeat(190) } };
    def.questions[0].options = Array.from({ length: 10 }, (_, i) => opt(`o${i}`, `S${i}`, `E${i}`));
    const r = codes(validateSurvey(def, { channels: ["USSD"], now }));
    expect(r.errors).toContain("ussd_too_long");
    expect(r.warnings).toContain("ussd_paged");
  });

  it("SMS multi-part is a warning", () => {
    const def = sampleSurvey();
    def.questions[2].texts = { so: { text: "x".repeat(170) }, en: { text: "y".repeat(10) } };
    const r = validateSurvey(def, { channels: ["SMS"], now });
    expect(r.errors).toEqual([]);
    expect(r.warnings[0]).toMatchObject({ code: "sms_multipart", questionKey: "q_comment", language: "so", params: { parts: 2 } });
  });

  it("IVR with text or multiple choice is an error", () => {
    expect(codes(validateSurvey(sampleSurvey(), { channels: ["IVR"], now })).errors).toEqual(["ivr_unsupported_type", "ivr_unsupported_type"]);
  });

  it("schedule: end before start, end in the past", () => {
    expect(codes(validateSurvey(sampleSurvey(), { channels: ["WEB"], now, startAt: "2026-12-10", endAt: "2026-12-01" })).errors).toEqual(["end_before_start"]);
    expect(codes(validateSurvey(sampleSurvey(), { channels: ["WEB"], now, endAt: "2026-11-01" })).errors).toEqual(["end_in_past"]);
  });

  it("regions and quotas", () => {
    const r = codes(
      validateSurvey(sampleSurvey(), {
        channels: ["WEB"],
        now,
        regionTarget: "SELECTED",
        regionIds: ["r1"],
        quotas: [{ regionId: "r1", target: 80 }, { regionId: "r2", target: 50 }],
        responseLimit: 100,
      }),
    );
    expect(r.errors).toEqual(["quota_region_not_targeted"]);
    expect(r.warnings).toEqual(["quotas_exceed_limit"]);
    expect(codes(validateSurvey(sampleSurvey(), { channels: ["WEB"], now, regionTarget: "SELECTED", regionIds: [] })).errors).toEqual(["no_regions_selected"]);
  });

  it("warnings: unreachable, no intro/thank-you, long SMS/USSD survey", () => {
    const def: SurveyDefinition = sampleSurvey({ texts: { so: {}, en: {} } });
    def.questions[0].rules = [{ match: "ALL", action: "GO_TO", targetKey: "q_comment", conditions: [] }];
    for (let i = 0; i < 10; i++) def.questions.push(q(`q_extra${i}`, "TEXT", `S${i}`, `E${i}`));
    const r = codes(validateSurvey(def, { channels: ["SMS"], now }));
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual(expect.arrayContaining(["unreachable", "no_intro", "no_thank_you", "long_survey"]));
    expect(validateSurvey(def, { channels: ["SMS"], now }).warnings.filter((w) => w.code === "unreachable").map((w) => w.questionKey)).toEqual(["q_services"]);
  });

  it("duplicate question keys", () => {
    const def = sampleSurvey();
    def.questions[1].key = "q_network";
    expect(codes(validateSurvey(def, ["WEB"])).errors).toContain("duplicate_key");
  });
});
