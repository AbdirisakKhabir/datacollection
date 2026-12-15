import { describe, expect, it } from "vitest";
import {
  columnState,
  diffPermissions,
  groupCount,
  normalizePermissions,
  rowState,
  toggleCell,
  toggleColumn,
  toggleRow,
  wouldClearRow,
} from "@/lib/permission-matrix";
import { ALL_PERMISSIONS, isValidPermission } from "@/server/access";

const set = (...p: string[]) => new Set(p);

describe("permission matrix logic", () => {
  it("ticking Edit also ticks View", () => {
    const next = toggleCell(set(), "surveys", "update", true);
    expect([...next].sort()).toEqual(["surveys.update", "surveys.view"]);
  });

  it("ticking Export, Publish or Approve also ticks View", () => {
    expect(toggleCell(set(), "responses", "export", true).has("responses.view")).toBe(true);
    expect(toggleCell(set(), "surveys", "publish", true).has("surveys.view")).toBe(true);
    expect(toggleCell(set(), "data_quality", "approve", true).has("data_quality.view")).toBe(true);
  });

  it("unticking View clears the whole row", () => {
    const start = set("surveys.view", "surveys.create", "surveys.publish", "users.view");
    expect(wouldClearRow(start, "surveys", "view")).toEqual(["create", "publish"]);
    const next = toggleCell(start, "surveys", "view", false);
    expect([...next]).toEqual(["users.view"]);
  });

  it("unticking another action leaves View", () => {
    const next = toggleCell(set("surveys.view", "surveys.create"), "surveys", "create", false);
    expect([...next]).toEqual(["surveys.view"]);
  });

  it("ignores actions a module doesn't support", () => {
    const next = toggleCell(set(), "dashboard", "delete", true);
    expect(next.size).toBe(0);
  });

  it("row All ticks every supported action", () => {
    const next = toggleRow(set(), "data_quality", true);
    expect([...next].sort()).toEqual(["data_quality.approve", "data_quality.view"]);
    expect(rowState(next, "data_quality")).toBe("checked");
    expect(rowState(toggleRow(next, "data_quality", false), "data_quality")).toBe("unchecked");
  });

  it("column header shows the indeterminate state", () => {
    const some = set("surveys.view", "surveys.update");
    expect(columnState(some, "update")).toBe("indeterminate");
    expect(columnState(set(), "update")).toBe("unchecked");
    const all = toggleColumn(set(), "update", true);
    expect(columnState(all, "update")).toBe("checked");
    // Ticking a column also ticks View on those rows.
    expect(all.has("settings.view")).toBe(true);
  });

  it("row state is indeterminate when partly ticked", () => {
    expect(rowState(set("surveys.view"), "surveys")).toBe("indeterminate");
  });

  it("counts ticked boxes per group", () => {
    const s = set("surveys.view", "surveys.create", "distributions.view");
    expect(groupCount(s, "Survey Management")).toEqual({ checked: 3, total: 9 });
  });

  it("normalizes missing view and diffs", () => {
    expect(normalizePermissions(["surveys.create"])).toEqual(["surveys.create", "surveys.view"]);
    expect(diffPermissions(["a", "b"], ["b", "c"])).toEqual({ added: ["c"], removed: ["a"] });
  });

  it("access.ts defines 41 valid permissions", () => {
    expect(ALL_PERMISSIONS).toHaveLength(41);
    expect(isValidPermission("surveys.create")).toBe(true);
    expect(isValidPermission("surveys.export")).toBe(false);
  });
});
