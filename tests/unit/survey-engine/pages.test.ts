// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { firstKey, pageCount, pageIndexes, walkPage, type RespondentContext } from "@/shared/survey-engine";
import { sampleSurvey } from "./fixtures";

const web: RespondentContext = { language: "en", channel: "WEB" };

/** Pages: [network, services, comment] [age, rating] [nps, again] */
function paged() {
  const def = sampleSurvey();
  def.questions[3].newPage = true;
  def.questions[5].newPage = true;
  return def;
}

describe("web pages", () => {
  it("groups questions into pages at each page break", () => {
    const def = paged();
    expect(pageCount(def)).toBe(3);
    expect([...pageIndexes(def).values()]).toEqual([0, 0, 0, 1, 1, 2, 2]);
    expect(pageCount(sampleSurvey())).toBe(1);
  });

  it("shows every question on the page and exits to the next page", () => {
    const def = paged();
    const w = walkPage(def, {}, web, firstKey(def, web)!);
    expect(w.visible).toEqual(["q_network", "q_services", "q_comment"]);
    expect(w.exit).toMatchObject({ type: "question", key: "q_age" });
    expect(walkPage(def, {}, web, "q_nps").exit.type).toBe("end");
  });

  it("hides questions whose display condition is false, live as answers change", () => {
    const def = paged();
    def.questions[2].displayConditions = {
      match: "ALL",
      conditions: [{ source: "answer", questionKey: "q_network", operator: "is", value: "opt_poor" }],
    };
    expect(walkPage(def, { q_network: "opt_good" }, web, "q_network")).toMatchObject({
      visible: ["q_network", "q_services"],
      notShown: ["q_comment"],
    });
    expect(walkPage(def, { q_network: "opt_poor" }, web, "q_network").visible).toContain("q_comment");
  });

  it("a rule jumping to a later page leaves the page there; END finishes", () => {
    const def = paged();
    def.questions[0].rules = [
      { match: "ALL", action: "GO_TO", targetKey: "q_nps", conditions: [{ source: "answer", questionKey: "q_network", operator: "is", value: "opt_poor" }] },
      { match: "ALL", action: "END", conditions: [{ source: "answer", questionKey: "q_network", operator: "is", value: "opt_ok" }] },
    ];
    const poor = walkPage(def, { q_network: "opt_poor" }, web, "q_network");
    expect(poor.visible).toEqual(["q_network"]);
    expect(poor.exit).toMatchObject({ type: "question", key: "q_nps" });
    expect(walkPage(def, { q_network: "opt_ok" }, web, "q_network").exit.type).toBe("end");
  });
});
