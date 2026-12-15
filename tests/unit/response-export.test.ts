import { describe, expect, it } from "vitest";
import { maskPhone, normalizePhone, TELESOM_PHONE } from "@/lib/phone";
import { questionColumns, SKIPPED, type ExportAnswer } from "@/lib/response-export";
import { checkAnswer } from "@/server/survey-engine";
import { opt, sampleSurvey } from "./survey-engine/fixtures";

const ans = (a: Partial<ExportAnswer>): ExportAnswer => ({ status: "ANSWERED", valueText: null, valueNumber: null, valueOptions: null, ...a });

describe("export columns", () => {
  const def = sampleSurvey();
  def.questions[1].options.push(opt("opt_other", "Kale", "Other", { isOther: true }));

  it("multiple choice gets a label column, 0/1 columns and an Other column", () => {
    const cols = questionColumns(def.questions, "en", "so");
    expect(cols.map((c) => c.key)).toEqual(
      expect.arrayContaining(["q_services", "q_services__opt_zaad", "q_services__opt_data", "q_services__opt_voice", "q_services__opt_other", "q_services__other"]),
    );
    const answers = new Map([["q_services", ans({ valueOptions: ["opt_zaad", "opt_other"], valueText: "Bills" })]]);
    const value = (key: string) => cols.find((c) => c.key === key)!.value(answers);
    expect(value("q_services")).toBe("ZAAD; Other");
    expect(value("q_services__opt_zaad")).toBe(1);
    expect(value("q_services__opt_data")).toBe(0);
    expect(value("q_services__other")).toBe("Bills");
  });

  it("labels per language or option values; skipped and not shown", () => {
    const answers = new Map<string, ExportAnswer>([
      ["q_network", ans({ valueOptions: ["opt_poor"] })],
      ["q_comment", ans({ status: "SKIPPED" })],
      ["q_age", ans({ status: "NOT_SHOWN" })],
      ["q_rating", ans({ valueNumber: 4 })],
      ["q_again", ans({ valueOptions: ["yes"] })],
    ]);
    const get = (mode: string, key: string) => questionColumns(def.questions, mode, "so").find((c) => c.key === key)!.value(answers);
    expect(get("en", "q_network")).toBe("Poor");
    expect(get("so", "q_network")).toBe("Liita");
    expect(get("values", "q_network")).toBe("opt_poor");
    expect(get("en", "q_comment")).toBe(SKIPPED);
    expect(get("en", "q_age")).toBeNull();
    expect(get("en", "q_rating")).toBe(4);
    expect(get("en", "q_again")).toBe("yes");
    expect(get("en", "q_nps")).toBeNull(); // not in this response
  });

  it("Yes/No shows the label in the chosen language, the value in values mode", () => {
    const answers = new Map<string, ExportAnswer>([["q_again", ans({ valueOptions: ["no"] })]]);
    const yesNo = () => ({ yes: "Haa", no: "Maya" });
    const col = (mode: string) => questionColumns(def.questions, mode, "so", yesNo).find((c) => c.key === "q_again")!;
    expect(col("so").value(answers)).toBe("Maya");
    expect(col("values").value(answers)).toBe("no");
  });
});

describe("Excel dates", () => {
  it("local (UTC+3) days, stamps and Excel cells", async () => {
    const { excelLocalDate, localStamp, rangeDays, relativeRange } = await import("@/server/analytics/dates");
    const at = new Date("2026-11-30T22:15:00Z"); // 1 December 01:15 in Hargeisa
    expect(localStamp(at)).toBe("2026-12-01 01:15");
    expect(excelLocalDate(at).toISOString()).toBe("2026-12-01T01:15:00.000Z");
    // "Last 7 days" on 9 December: 3–9 December, not 2–9 (the range starts at 21:00 UTC the day before).
    expect(rangeDays(relativeRange("last7", new Date("2026-12-09T08:00:00Z")))).toBe("2026-12-03 – 2026-12-09");
  });
});

describe("phone", () => {
  it("validates Telesom numbers and masks them", () => {
    expect(TELESOM_PHONE.test("+252634000123")).toBe(true);
    expect(TELESOM_PHONE.test("+252654000123")).toBe(false);
    expect(normalizePhone("063 4000 123")).toBe("+252634000123");
    expect(normalizePhone("634000123")).toBe("+252634000123");
    expect(maskPhone("+252634004567")).toBe("+252 63 ••• 4567");
    expect(maskPhone(null)).toBeNull();
  });
});

describe("checkAnswer", () => {
  const def = sampleSurvey();
  const q = (key: string) => def.questions.find((x) => x.key === key)!;
  it("validates each type", () => {
    expect(checkAnswer(q("q_network"), "opt_good")).toEqual({ ok: true, value: "opt_good" });
    expect(checkAnswer(q("q_network"), "nope")).toMatchObject({ ok: false, error: "invalid_option" });
    expect(checkAnswer(q("q_network"), null)).toMatchObject({ ok: false, error: "required" });
    expect(checkAnswer(q("q_services"), ["opt_voice", "opt_zaad"])).toEqual({ ok: true, value: ["opt_zaad", "opt_voice"] });
    expect(checkAnswer(q("q_age"), 10)).toMatchObject({ ok: false, error: "out_of_range" });
    expect(checkAnswer(q("q_age"), "30")).toEqual({ ok: true, value: 30 });
    expect(checkAnswer(q("q_comment"), "")).toEqual({ ok: true, value: null });
    expect(checkAnswer(q("q_comment"), "x".repeat(101))).toMatchObject({ ok: false, error: "too_long" });
    expect(checkAnswer(q("q_again"), "yes")).toEqual({ ok: true, value: "yes" });
    expect(checkAnswer(q("q_nps"), 11)).toMatchObject({ ok: false, error: "out_of_range" });
  });
});
