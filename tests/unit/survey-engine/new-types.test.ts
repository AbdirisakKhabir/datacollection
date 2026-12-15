import { describe, expect, it } from "vitest";
import {
  checkAnswer,
  gridCell,
  parseDateReply,
  parseReply,
  parseTimeReply,
  scaleRange,
  splitGridCell,
  validateSurvey,
  type IssueCode,
} from "@/shared/survey-engine";
import { opt, q, sampleSurvey } from "./fixtures";

const grid = (type: "CHOICE_GRID" | "CHECKBOX_GRID", extra = {}) =>
  q("q_grid", type, "Qiimee", "Rate", {
    options: [opt("col_good", "Fiican", "Good"), opt("col_poor", "Liita", "Poor")],
    rows: [opt("row_speed", "Xawaare", "Speed"), opt("row_price", "Qiime", "Price")],
    ...extra,
  });

describe("Google-style question types: answers", () => {
  it("dropdown takes one known option", () => {
    const d = q("q_dd", "DROPDOWN", "Gobol", "Region", { options: [opt("a", "A", "A"), opt("b", "B", "B")] });
    expect(checkAnswer(d, "b")).toEqual({ ok: true, value: "b" });
    expect(checkAnswer(d, "z")).toMatchObject({ ok: false, error: "invalid_option" });
  });

  it("linear scale uses its own range", () => {
    const s = q("q_scale", "LINEAR_SCALE", "Cabbir", "Scale", { minValue: 0, maxValue: 10 });
    expect(scaleRange(s)).toEqual({ min: 0, max: 10 });
    expect(checkAnswer(s, 0)).toEqual({ ok: true, value: 0 });
    expect(checkAnswer(s, 11)).toMatchObject({ ok: false, error: "out_of_range" });
    expect(scaleRange(q("q_s2", "LINEAR_SCALE", "", ""))).toEqual({ min: 1, max: 5 });
  });

  it("paragraph is trimmed and limited", () => {
    const p = q("q_p", "PARAGRAPH", "", "", { maxLength: 5 });
    expect(checkAnswer(p, "  hi  ")).toEqual({ ok: true, value: "hi" });
    expect(checkAnswer(p, "too long")).toMatchObject({ ok: false, error: "too_long" });
  });

  it("date and time are checked and normalised", () => {
    const d = q("q_d", "DATE", "", "");
    expect(checkAnswer(d, "2026-02-28")).toEqual({ ok: true, value: "2026-02-28" });
    expect(checkAnswer(d, "2026-02-30")).toMatchObject({ ok: false, error: "invalid_date" });
    const t = q("q_t", "TIME", "", "");
    expect(checkAnswer(t, "09:05")).toEqual({ ok: true, value: "09:05" });
    expect(checkAnswer(t, "24:00")).toMatchObject({ ok: false, error: "invalid_time" });
    expect(parseDateReply("5/3/2026")).toBe("2026-03-05");
    expect(parseDateReply("31/4/2026")).toBeNull();
    expect(parseTimeReply("930")).toBe("09:30");
    expect(parseTimeReply("9.30")).toBe("09:30");
  });

  it("grid cells round-trip", () => {
    expect(splitGridCell(gridCell("row_a", "col_b"))).toEqual({ row: "row_a", column: "col_b" });
  });

  it("multiple-choice grid: one column per row, every row when required", () => {
    const g = grid("CHOICE_GRID");
    expect(checkAnswer(g, [gridCell("row_speed", "col_good"), gridCell("row_price", "col_poor")])).toMatchObject({ ok: true });
    expect(checkAnswer(g, [gridCell("row_speed", "col_good")])).toMatchObject({ ok: false, error: "row_required" });
    expect(checkAnswer(g, [gridCell("row_speed", "col_good"), gridCell("row_speed", "col_poor"), gridCell("row_price", "col_poor")])).toMatchObject({ ok: false });
    expect(checkAnswer(g, [gridCell("row_x", "col_good"), gridCell("row_price", "col_poor")])).toMatchObject({ ok: false, error: "invalid_option" });
  });

  it("tick box grid allows several columns in a row", () => {
    const g = grid("CHECKBOX_GRID", { isRequired: false });
    expect(checkAnswer(g, [gridCell("row_speed", "col_good"), gridCell("row_speed", "col_poor")])).toMatchObject({ ok: true });
  });

  it("file upload takes at most maxSelections ids", () => {
    const f = q("q_f", "FILE_UPLOAD", "", "", { maxSelections: 2 });
    expect(checkAnswer(f, ["a1", "b2"])).toEqual({ ok: true, value: ["a1", "b2"] });
    expect(checkAnswer(f, ["a1", "b2", "c3"])).toMatchObject({ ok: false, error: "too_many" });
    expect(checkAnswer(f, ["../etc"])).toMatchObject({ ok: false, error: "invalid_option" });
  });
});

describe("Google-style question types: channels and validation", () => {
  const now = new Date("2026-11-19T08:00:00Z");
  const codes = (r: { errors: { code: IssueCode }[] }) => r.errors.map((i) => i.code);

  it("SMS can answer dates, times and linear scales", () => {
    const def = sampleSurvey({
      questions: [q("q_d", "DATE", "Taariikh", "Date"), q("q_t", "TIME", "Waqti", "Time"), q("q_s", "LINEAR_SCALE", "Cabbir", "Scale")],
    });
    expect(parseReply(def, "q_d", "SMS", "05/03/2026")).toMatchObject({ ok: true, value: "2026-03-05" });
    expect(parseReply(def, "q_t", "SMS", "1745")).toMatchObject({ ok: true, value: "17:45" });
    expect(parseReply(def, "q_s", "SMS", "6")).toMatchObject({ ok: false });
    expect(codes(validateSurvey(def, { channels: ["WEB", "SMS"], now }))).toEqual([]);
  });

  it("grids and file uploads are screen-only", () => {
    const def = sampleSurvey({ questions: [grid("CHOICE_GRID"), q("q_f", "FILE_UPLOAD", "Fayl", "File")] });
    expect(codes(validateSurvey(def, { channels: ["WEB"], now }))).toEqual([]);
    expect(codes(validateSurvey(def, { channels: ["WEB", "SMS"], now }))).toContain("channel_unsupported_type");
  });

  it("grid rows, scale and file limits are checked", () => {
    const def = sampleSurvey({
      questions: [grid("CHOICE_GRID", { rows: [] }), q("q_s", "LINEAR_SCALE", "C", "S", { minValue: 3, maxValue: 5 }), q("q_f", "FILE_UPLOAD", "F", "F", { maxSelections: 9 })],
    });
    expect(codes(validateSurvey(def, { channels: ["WEB"], now }))).toEqual(expect.arrayContaining(["too_few_rows", "scale_invalid", "files_invalid"]));
  });
});
