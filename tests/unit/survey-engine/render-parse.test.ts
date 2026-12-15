// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { LIMITS, parseReply, renderAddAnother, renderQuestion, smsInfo, toGsmFriendly } from "@/shared/survey-engine";
import { opt, q, sampleSurvey } from "./fixtures";

const def = sampleSurvey();

describe("renderQuestion", () => {
  it("renders every type on Web, SMS and USSD in Somali and English", () => {
    for (const question of def.questions) {
      for (const language of ["so", "en"]) {
        for (const channel of ["WEB", "SMS", "USSD"] as const) {
          const r = renderQuestion(def, question.key, language, channel);
          expect(r.text.startsWith(question.texts[language].text)).toBe(true);
          expect(r.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it("SMS: numbered options and a reply hint", () => {
    expect(renderQuestion(def, "q_network", "en", "SMS").text).toBe(
      "How do you rate the network?\n1. Good\n2. Okay\n3. Poor\nReply with one number.",
    );
    expect(renderQuestion(def, "q_network", "so", "SMS").text).toContain("1. Fiican");
    expect(renderQuestion(def, "q_services", "en", "SMS").text).toContain("separated by commas");
    expect(renderQuestion(def, "q_rating", "en", "SMS").text).toBe(
      "Rate the service\n1 = Very poor\n5 = Excellent\nReply 1-5.",
    );
    expect(renderQuestion(def, "q_nps", "en", "SMS").text).toContain("Reply 0-10.");
    expect(renderQuestion(def, "q_again", "so", "SMS").text).toContain("1. Yes\n2. No");
    expect(renderQuestion(def, "q_age", "en", "SMS").text).toContain("Reply 15-99.");
    expect(renderQuestion(def, "q_comment", "en", "SMS").text).toContain("Reply with your answer.");
  });

  it("Yes/No labels can be changed per language", () => {
    const custom = sampleSurvey();
    custom.questions[6].texts.en = { text: "Again?", lowLabel: "Sure", highLabel: "Never" };
    expect(renderQuestion(custom, "q_again", "en", "SMS").text).toContain("1. Sure\n2. Never");
  });

  it("USSD: menu, NPS as input, and paging above 8 options", () => {
    expect(renderQuestion(def, "q_network", "en", "USSD").text).toBe("How do you rate the network?\n1. Good\n2. Okay\n3. Poor");
    expect(renderQuestion(def, "q_nps", "en", "USSD").text).toContain("Enter 0-10");

    const big = sampleSurvey();
    big.questions[0].options = Array.from({ length: 12 }, (_, i) => opt(`o${i + 1}`, `S${i + 1}`, `Option ${i + 1}`));
    const r = renderQuestion(big, "q_network", "en", "USSD");
    expect(r.pages).toHaveLength(2);
    expect(r.pages![0]).toContain("8. Option 8\n0. More");
    expect(r.pages![1]).toContain("1. Option 9");
    expect(r.pages![1]).toContain("9. Back");
    expect(r.pages![1]).not.toContain("0. More");
  });

  it("falls back to the default language when a translation is missing", () => {
    const partial = sampleSurvey();
    partial.questions[0].texts.en = { text: "" };
    expect(renderQuestion(partial, "q_network", "en", "SMS").text.startsWith("Sidee")).toBe(true);
  });

  it("USSD add-another screen", () => {
    expect(renderAddAnother()).toBe("Add another?\n1. Yes\n2. No");
  });
});

describe("SMS length", () => {
  it("counts 160 GSM-7 characters as one SMS", () => {
    expect(smsInfo("a".repeat(160))).toMatchObject({ encoding: "GSM7", length: 160, parts: 1 });
    expect(smsInfo("a".repeat(161))).toMatchObject({ parts: 2 });
    expect(smsInfo("a".repeat(306))).toMatchObject({ parts: 2 });
    expect(smsInfo("a".repeat(307))).toMatchObject({ parts: 3 });
  });

  it("extension characters count twice", () => {
    expect(smsInfo("{}").length).toBe(4);
    expect(smsInfo("€").encoding).toBe("GSM7");
  });

  it("a curly quote switches to Unicode with 70 per SMS", () => {
    const info = smsInfo("Ma’ruuf " + "a".repeat(60));
    expect(info.encoding).toBe("UNICODE");
    expect(info.unicodeChars).toEqual(["’"]);
    expect(smsInfo("’" + "a".repeat(69)).parts).toBe(1);
    expect(smsInfo("’" + "a".repeat(70)).parts).toBe(2);
    expect(smsInfo("’" + "a".repeat(133)).parts).toBe(2);
    expect(smsInfo("’" + "a".repeat(134)).parts).toBe(3);
  });

  it("the quick fix makes text GSM-7", () => {
    expect(smsInfo(toGsmFriendly("“Ma’ruuf” – ok…")).encoding).toBe("GSM7");
  });

  it("renderQuestion reports SMS parts", () => {
    const long = sampleSurvey();
    long.questions[2].texts.en = { text: "x".repeat(200) };
    expect(renderQuestion(long, "q_comment", "en", "SMS").smsParts).toBe(2);
    expect(LIMITS.SMS_GSM_SINGLE).toBe(160);
  });
});

describe("parseReply", () => {
  const ok = (key: string, reply: string, channel: "SMS" | "USSD" = "SMS", page?: number) =>
    parseReply(def, key, channel, reply, { language: "so", page });

  it("single choice", () => {
    expect(ok("q_network", "2")).toEqual({ ok: true, value: "opt_ok" });
    expect(ok("q_network", " 3 ")).toEqual({ ok: true, value: "opt_poor" });
    expect(ok("q_network", "4")).toMatchObject({ ok: false });
    expect(ok("q_network", "abc")).toMatchObject({ ok: false, retryMessage: "Please choose 1 to 3." });
  });

  it("multiple choice: 1,3 · 1, 3 · 3,1 give the same answer", () => {
    for (const reply of ["1,3", "1, 3", "3,1", "1 3"]) {
      expect(ok("q_services", reply)).toEqual({ ok: true, value: ["opt_zaad", "opt_voice"] });
    }
    expect(ok("q_services", "1,4")).toMatchObject({ ok: false });
    expect(ok("q_services", "x")).toMatchObject({ ok: false });
    expect(ok("q_services", "2", "USSD")).toEqual({ ok: true, value: ["opt_data"] });
  });

  it("respects min/max selections", () => {
    const strict = sampleSurvey();
    strict.questions[1].maxSelections = 2;
    expect(parseReply(strict, "q_services", "SMS", "1,2,3")).toMatchObject({ ok: false });
  });

  it("number, rating, NPS, yes/no", () => {
    expect(ok("q_age", "30")).toEqual({ ok: true, value: 30 });
    expect(ok("q_age", "12")).toMatchObject({ ok: false });
    expect(ok("q_rating", "5")).toEqual({ ok: true, value: 5 });
    expect(ok("q_rating", "6")).toMatchObject({ ok: false, retryMessage: "Please enter a number from 1 to 5." });
    expect(ok("q_nps", "0")).toEqual({ ok: true, value: 0 });
    expect(ok("q_nps", "10")).toEqual({ ok: true, value: 10 });
    expect(ok("q_nps", "11")).toMatchObject({ ok: false });
    expect(ok("q_again", "1")).toEqual({ ok: true, value: "yes" });
    expect(ok("q_again", "2")).toEqual({ ok: true, value: "no" });
    expect(ok("q_again", "Haa")).toEqual({ ok: true, value: "yes" });
    expect(ok("q_again", "3")).toMatchObject({ ok: false });
  });

  it("text and the USSD 160-character limit", () => {
    expect(ok("q_comment", "Wanaagsan")).toEqual({ ok: true, value: "Wanaagsan" });
    expect(ok("q_comment", "x".repeat(101))).toMatchObject({ ok: false });
    const long = sampleSurvey();
    long.questions[2].maxLength = 500;
    expect(parseReply(long, "q_comment", "USSD", "x".repeat(161))).toMatchObject({ ok: false });
    expect(parseReply(long, "q_comment", "SMS", "x".repeat(161))).toMatchObject({ ok: true });
  });

  it("optional questions can be skipped", () => {
    expect(ok("q_comment", "")).toEqual({ ok: true, value: null });
    expect(ok("q_network", "")).toMatchObject({ ok: false });
  });

  it("uses the survey's own retry message when set", () => {
    const custom = sampleSurvey({ texts: { so: { retry: "Isku day mar kale." }, en: {} } });
    expect(parseReply(custom, "q_network", "SMS", "9", { language: "so" })).toEqual({ ok: false, retryMessage: "Isku day mar kale." });
  });

  it("USSD paging: 0 = more, 9 = back, numbers are per page", () => {
    const big = sampleSurvey();
    big.questions[0].options = Array.from({ length: 12 }, (_, i) => opt(`o${i + 1}`, `S${i + 1}`, `O${i + 1}`));
    expect(parseReply(big, "q_network", "USSD", "0", { page: 0 })).toEqual({ ok: true, nav: "more" });
    expect(parseReply(big, "q_network", "USSD", "9", { page: 1 })).toEqual({ ok: true, nav: "back" });
    expect(parseReply(big, "q_network", "USSD", "2", { page: 1 })).toEqual({ ok: true, value: "o10" });
    expect(parseReply(big, "q_network", "USSD", "5", { page: 1 })).toMatchObject({ ok: false });
  });

  it("unknown keys throw", () => {
    expect(() => parseReply(def, "nope", "SMS", "1")).toThrow();
    expect(() => renderQuestion({ ...def, questions: [q("a", "TEXT", "a", "a")] }, "b", "so", "SMS")).toThrow();
  });
});
