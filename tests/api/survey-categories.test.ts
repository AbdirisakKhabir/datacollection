import { describe, expect, it } from "vitest";
import * as categoriesRoute from "@/app/api/survey-categories/route";
import * as categoryRoute from "@/app/api/survey-categories/[id]/route";
import * as surveysRoute from "@/app/api/surveys/route";
import * as surveyRoute from "@/app/api/surveys/[id]/route";
import { actAs, call, lastLog, makeUser } from "../helpers";

const name = (prefix: string) => `${prefix} ${Math.random().toString(36).slice(2, 7)}`;

describe("survey categories", () => {
  it("the five built-in categories exist", async () => {
    await actAs(await makeUser("Viewer"));
    const res = await call(categoriesRoute.GET);
    expect(res.status).toBe(200);
    expect(res.body.data.map((c: { name: string }) => c.name)).toEqual(
      expect.arrayContaining(["Customer Satisfaction", "Network Quality", "Product Feedback", "Market Research", "Other"]),
    );
  });

  it("needs surveys.update to create/edit and surveys.delete to delete", async () => {
    await actAs(await makeUser("Viewer"));
    expect((await call(categoriesRoute.POST, { method: "POST", body: { name: name("No") } })).status).toBe(403);
    expect((await call(categoryRoute.PATCH, { method: "PATCH", params: { id: "cat_other" }, body: { name: "X" } })).status).toBe(403);
    expect((await call(categoryRoute.DELETE, { method: "DELETE", params: { id: "cat_other" } })).status).toBe(403);
  });

  it("creates, renames and logs; names must be unique", async () => {
    await actAs(await makeUser("Survey Manager"));
    const n = name("Brand Awareness");
    const created = await call(categoriesRoute.POST, { method: "POST", body: { name: n, description: "Do people know us?" } });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ name: n, isActive: true, surveysCount: 0 });
    expect((await call(categoriesRoute.POST, { method: "POST", body: { name: n } })).status).toBe(422);

    const id = created.body.data.id;
    const renamed = await call(categoryRoute.PATCH, { method: "PATCH", params: { id }, body: { name: `${n} 2` } });
    expect(renamed.body.data.name).toBe(`${n} 2`);
    expect((await lastLog({ subjectId: id }))?.description).toBe(`Renamed survey category "${n}" to "${n} 2"`);
  });

  it("an inactive category is hidden and can't be chosen for a new survey", async () => {
    await actAs(await makeUser("Survey Manager"));
    const c = (await call(categoriesRoute.POST, { method: "POST", body: { name: name("Old") } })).body.data;
    await call(categoryRoute.PATCH, { method: "PATCH", params: { id: c.id }, body: { name: c.name, isActive: false } });

    const active = await call(categoriesRoute.GET);
    expect(active.body.data.some((x: { id: string }) => x.id === c.id)).toBe(false);
    const all = await call(categoriesRoute.GET, { url: "/api/survey-categories?includeInactive=true" });
    expect(all.body.data.some((x: { id: string }) => x.id === c.id)).toBe(true);

    const survey = await call(surveysRoute.POST, {
      method: "POST",
      body: { title: "Uses old", categoryId: c.id, channels: ["WEB"] },
    });
    expect(survey.status).toBe(422);
    expect(survey.body.errors.categoryId).toBeDefined();
  });

  it("a category in use can't be deleted (409); an unused one can", async () => {
    await actAs(await makeUser("Survey Manager"));
    const c = (await call(categoriesRoute.POST, { method: "POST", body: { name: name("Used") } })).body.data;
    const survey = await call(surveysRoute.POST, {
      method: "POST",
      body: { title: "Uses it", categoryId: c.id, channels: ["WEB"] },
    });
    expect(survey.body.data.category).toEqual({ id: c.id, name: c.name, isActive: true });

    const blocked = await call(categoryRoute.DELETE, { method: "DELETE", params: { id: c.id } });
    expect(blocked.status).toBe(409);
    expect(blocked.body.message).toMatch(/^1 survey uses this category/);

    // Move the survey to no category, then the delete works.
    await call(surveyRoute.PATCH, { method: "PATCH", params: { id: survey.body.data.id }, body: { title: "Uses it", categoryId: null } });
    expect((await call(categoryRoute.DELETE, { method: "DELETE", params: { id: c.id } })).status).toBe(200);
    expect((await lastLog({ subjectId: c.id }))?.action).toBe("category_deleted");
  });

  it("the survey list filters by category", async () => {
    await actAs(await makeUser("Survey Manager"));
    const res = await call(surveysRoute.GET, { url: "/api/surveys?categoryId=cat_network_quality&perPage=100" });
    expect(res.body.data.every((s: { category: { id: string } | null }) => s.category?.id === "cat_network_quality")).toBe(true);
  });
});
