import { describe, expect, it } from "vitest";
import {
  changeType,
  deleteQuestion,
  duplicateQuestion,
  incomingRefs,
  moveQuestion,
  newQuestion,
  renameKey,
  addOption,
  removeOption,
  setAllowOther,
  setOptionLabel,
  slugKey,
} from "@/components/survey-builder/ops";
import { sampleSurvey } from "./survey-engine/fixtures";

const withLogic = () => {
  const def = sampleSurvey();
  def.questions[0].rules = [
    { match: "ALL", action: "GO_TO", targetKey: "q_rating", conditions: [{ source: "answer", questionKey: "q_network", operator: "is", value: "opt_poor" }] },
  ];
  def.questions[5].displayConditions = { match: "ALL", conditions: [{ source: "answer", questionKey: "q_rating", operator: "gt", value: 3 }] };
  return { texts: def.texts, questions: def.questions };
};

describe("builder operations", () => {
  it("slugKey makes unique, valid keys", () => {
    expect(slugKey("How is the network quality today?", [])).toBe("q_how_is_the_network_quality");
    expect(slugKey("Network", ["q_network"])).toBe("q_network_1");
    expect(slugKey("", [])).toBe("q_1");
  });

  it("new questions get type defaults", () => {
    const q = newQuestion("NPS", ["so", "en"], []);
    expect(q.texts.en.lowLabel).toBe("Not likely");
    expect(newQuestion("SINGLE_CHOICE", ["so"], []).options).toHaveLength(2);
    expect(newQuestion("TEXT", ["so"], []).maxLength).toBe(250);
  });

  it("renaming a key updates rules and conditions that point at it", () => {
    const c = renameKey(withLogic(), "q_rating", "q_service_rating");
    expect(c.questions[0].rules[0].targetKey).toBe("q_service_rating");
    expect(c.questions[5].displayConditions!.conditions[0]).toMatchObject({ questionKey: "q_service_rating" });
  });

  it("deleting a question removes rules and conditions pointing at it", () => {
    const c = withLogic();
    expect(incomingRefs(c, "q_rating")).toBe(2);
    const next = deleteQuestion(c, "q_rating");
    expect(next.questions).toHaveLength(6);
    expect(next.questions[0].rules).toEqual([]);
    expect(next.questions.find((q) => q.key === "q_nps")!.displayConditions).toBeNull();
  });

  it("duplicate inserts a copy after the original with a new key; move reorders", () => {
    const { content, newKey } = duplicateQuestion(withLogic(), "q_network");
    expect(content.questions[1].key).toBe(newKey);
    expect(newKey).not.toBe("q_network");
    const moved = moveQuestion(content, 0, 2);
    expect(moved.questions[2].key).toBe("q_network");
  });

  it("the Other option is added once and removed", () => {
    const c = withLogic();
    const on = setAllowOther(c, "q_network", true, ["so", "en"]);
    expect(on.questions[0].options.at(-1)).toMatchObject({ isOther: true, labels: { en: "Other (please say)" } });
    expect(setAllowOther(on, "q_network", true, ["so", "en"]).questions[0].options).toHaveLength(4);
    expect(setAllowOther(on, "q_network", false, ["so", "en"]).questions[0].options).toHaveLength(3);
  });

  it("changing the type keeps the text; options only between choice types", () => {
    const c = withLogic();
    const multi = changeType(c, "q_network", "MULTIPLE_CHOICE", ["so", "en"]);
    expect(multi.questions[0]).toMatchObject({ key: "q_network", type: "MULTIPLE_CHOICE", minSelections: 1 });
    expect(multi.questions[0].options).toEqual(c.questions[0].options);
    expect(multi.questions[0].rules).toHaveLength(1);
    const text = changeType(c, "q_network", "TEXT", ["so", "en"]);
    expect(text.questions[0]).toMatchObject({ type: "TEXT", options: [], rules: [] });
    expect(text.questions[0].texts.en.text).toBe(c.questions[0].texts.en.text);
    expect(changeType(c, "q_network", "SINGLE_CHOICE", ["so", "en"])).toBe(c);
  });

  it("grids get rows; row edits don't touch the columns", () => {
    const g = newQuestion("CHOICE_GRID", ["so", "en"], []);
    expect(g.rows?.map((r) => r.key)).toEqual(["row_1", "row_2"]);
    let c = { texts: {}, questions: [g] };
    c = addOption(c, g.key, ["so", "en"], "rows");
    expect(c.questions[0].rows).toHaveLength(3);
    expect(c.questions[0].options).toEqual(g.options);
    c = setOptionLabel(c, g.key, "row_1", "en", "Speed", "rows");
    expect(c.questions[0].rows?.[0].labels.en).toBe("Speed");
    c = removeOption(c, g.key, "row_2", "rows");
    expect(c.questions[0].rows?.map((r) => r.key)).not.toContain("row_2");
  });

  it("changeType: choice options become grid columns; Other is dropped where unsupported", () => {
    const c = setAllowOther(withLogic(), "q_network", true, ["so", "en"]);
    const grid = changeType(c, "q_network", "CHOICE_GRID", ["so", "en"]);
    expect(grid.questions[0].options.map((o) => o.key)).toEqual(["opt_good", "opt_ok", "opt_poor"]);
    expect(grid.questions[0].rows?.length).toBeGreaterThan(0);
    expect(grid.questions[0].allowOther).toBe(false);
    const dropdown = changeType(c, "q_network", "DROPDOWN", ["so", "en"]);
    expect(dropdown.questions[0].options.some((o) => o.isOther)).toBe(false);
    expect(dropdown.questions[0].allowOther).toBe(false);
    expect(dropdown.questions[0].rules).toHaveLength(1);
    const back = changeType(grid, "q_network", "SINGLE_CHOICE", ["so", "en"]);
    expect(back.questions[0].rows).toBeUndefined();
  });
});
