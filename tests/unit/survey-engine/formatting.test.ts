// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { parseFormatting, renderQuestion, stripFormatting } from "@/shared/survey-engine";
import { sampleSurvey } from "./fixtures";

describe("text formatting", () => {
  it("parses bold, italic and underline (and nesting)", () => {
    expect(parseFormatting("Is our **network** *fast* __today__?")).toEqual([
      { text: "Is our " },
      { text: "network", bold: true },
      { text: " " },
      { text: "fast", italic: true },
      { text: " " },
      { text: "today", underline: true },
      { text: "?" },
    ]);
    expect(parseFormatting("**very __big__**")).toEqual([
      { text: "very ", bold: true },
      { text: "big", bold: true, underline: true },
    ]);
  });

  it("leaves lone markers and plain text alone", () => {
    expect(stripFormatting("5 * 3 = 15")).toBe("5 * 3 = 15");
    expect(stripFormatting("snake_case_key")).toBe("snake_case_key");
  });

  it("SMS and USSD get plain text; lengths count without markers", () => {
    const def = sampleSurvey();
    def.questions[0].texts.en.text = "How do you rate the **network**?";
    def.questions[0].options[0].labels.en = "*Good*";
    const sms = renderQuestion(def, "q_network", "en", "SMS");
    expect(sms.text).toBe("How do you rate the network?\n1. Good\n2. Okay\n3. Poor\nReply with one number.");
    expect(renderQuestion(def, "q_network", "en", "USSD").text).not.toContain("*");
  });
});
