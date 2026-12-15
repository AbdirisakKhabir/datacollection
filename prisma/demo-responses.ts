import { phoneColumns } from "../src/server/security/crypto/field-crypto";
import { createHash } from "node:crypto";
import type { PrismaClient } from "../src/generated/prisma/client";

/**
 * About 300 believable responses for the demo surveys (SEED_DEMO=true):
 * real paths through the survey logic, spread over the last two weeks,
 * from a few share links, with some that the quality checks will flag.
 * Skipped when any response exists.
 */
export async function seedDemoResponses(db: PrismaClient, adminId: string) {
  if ((await db.response.count()) > 0) {
    console.log("• responses already exist, demo responses skipped");
    return;
  }
  const { firstKey, nextQuestion } = await import("../src/server/survey-engine");
  const { loadDefinition } = await import("../src/server/services/surveys");
  const { runQualityChecks } = await import("../src/server/quality/run-checks");
  const { ensureDefaultLink } = await import("../src/server/services/share-links");
  type Answers = import("../src/server/survey-engine").Answers;
  type QuestionDef = import("../src/server/survey-engine").QuestionDef;

  const surveys = await db.survey.findMany({
    where: { status: { in: ["LIVE", "CLOSED"] }, currentVersionId: { not: null } },
    include: { regions: true },
  });
  const regions = await db.region.findMany();
  let seed = 42;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)];
  const day = 86_400_000;
  let total = 0;

  for (const survey of surveys) {
    const def = await loadDefinition(survey.currentVersionId!);
    const main = await ensureDefaultLink(survey.id, adminId);
    const extra = await Promise.all(
      (
        [
          ["WhatsApp – community groups", "WHATSAPP"],
          ["Facebook page post", "FACEBOOK"],
          ["Branch QR poster", "QR_POSTER"],
        ] as const
      ).map(([name, source], i) =>
        db.shareLink.create({
          data: { surveyId: survey.id, token: `demo${survey.code.slice(-2)}${i}`, name, source, createdById: adminId },
        }),
      ),
    );
    const links = [main.id, main.id, ...extra.map((l) => l.id)];
    const allowed = survey.regionTarget === "SELECTED" ? regions.filter((r) => survey.regions.some((s) => s.regionId === r.id)) : regions;
    const count = survey.status === "LIVE" ? 220 : 80;
    // The LIVE survey gets a quota so the progress bars show something.
    if (survey.status === "LIVE") {
      await db.survey.update({ where: { id: survey.id }, data: { responseLimit: 500, minCompletionSeconds: 25, askRegion: "OPTIONAL", askCustomerType: "OPTIONAL" } });
      for (const r of allowed) await db.surveyQuota.upsert({ where: { surveyId_regionId: { surveyId: survey.id, regionId: r.id } }, update: { target: 300 }, create: { surveyId: survey.id, regionId: r.id, target: 300 } });
    }
    const span = survey.status === "LIVE" ? 3 : 30;
    const endedAt = survey.endAt && survey.endAt < new Date() ? survey.endAt.getTime() : Date.now();

    for (let n = 0; n < count; n++) {
      const region = pick(allowed);
      const customerType = pick(["prepaid", "prepaid", "prepaid", "postpaid"] as const);
      const language = rand() < 0.8 ? "so" : "en";
      const resp = { language, channel: "WEB" as const, region: region.code, customerType };
      const good = rand() < 0.7; // most people are happy
      const value = (q: QuestionDef) => {
        switch (q.type) {
          case "SINGLE_CHOICE":
            return good ? q.options[Math.floor(rand() * Math.min(2, q.options.length))].key : pick(q.options).key;
          case "MULTIPLE_CHOICE":
            return q.options.filter(() => rand() < 0.4).map((o) => o.key).slice(0, q.maxSelections ?? q.options.length);
          case "RATING":
            return good ? 3 + Math.floor(rand() * 3) : 1 + Math.floor(rand() * 3);
          case "NPS":
            return good ? 7 + Math.floor(rand() * 4) : Math.floor(rand() * 7);
          case "NUMBER":
            return Math.max(q.minValue ?? 0, Math.min(q.maxValue ?? 50, Math.floor(rand() * 30)));
          case "YES_NO":
            return good ? "yes" : pick(["yes", "no"]);
          case "TEXT":
            return rand() < 0.3 ? pick(["Adeeg fiican", "Internetka habeenkii waa gaabis", "Mahadsanid", "Shabakadda baadiyaha ha la hagaajiyo", "Good service overall"]) : null;
        }
      };

      // Walk the survey with the engine so paths respect the logic.
      const answers: Answers = {};
      const path: string[] = [];
      const rows: { questionKey: string; questionType: QuestionDef["type"]; status: "ANSWERED" | "SKIPPED" | "NOT_SHOWN"; valueText?: string | null; valueNumber?: number | null; valueOptions?: string[] }[] = [];
      let key = firstKey(def, resp);
      while (key) {
        const q = def.questions.find((x) => x.key === key)!;
        let v = value(q);
        if (Array.isArray(v) && v.length < (q.minSelections ?? 1)) v = [q.options[0].key];
        path.push(key);
        if (v === null || v === undefined) {
          answers[key] = { status: "skipped" };
          rows.push({ questionKey: key, questionType: q.type, status: "SKIPPED" });
        } else {
          answers[key] = v;
          rows.push({
            questionKey: key,
            questionType: q.type,
            status: "ANSWERED",
            valueText: typeof v === "string" && q.type === "TEXT" ? v : null,
            valueNumber: typeof v === "number" ? v : null,
            valueOptions: Array.isArray(v) ? v : typeof v === "string" && q.type !== "TEXT" ? [v] : undefined,
          });
        }
        const next = nextQuestion(def, answers, resp, key);
        for (const skipped of next.notShown) rows.push({ questionKey: skipped, questionType: def.questions.find((x) => x.key === skipped)!.type, status: "NOT_SHOWN" });
        key = next.type === "question" ? next.key : null;
      }

      // Most finish; some drop out halfway.
      const finished = rand() < 0.85;
      const shown = finished ? rows : rows.slice(0, Math.max(1, Math.floor(rows.length / 2)));
      const startedAt = new Date(endedAt - rand() * span * day - 600_000);
      const duration = n % 37 === 5 ? 8 + Math.floor(rand() * 10) : 45 + Math.floor(rand() * 200); // a few too fast
      const completedAt = finished ? new Date(startedAt.getTime() + duration * 1000) : null;
      const phone = rand() < 0.4 ? `+25263${String(4000000 + Math.floor(rand() * 999999)).padStart(7, "0")}` : null;
      const device = rand() < 0.75 ? "mobile" : pick(["desktop", "tablet"]);

      const created = await db.response.create({
        data: {
          surveyId: survey.id,
          versionId: survey.currentVersionId!,
          shareLinkId: pick(links),
          channel: "WEB",
          language,
          status: finished ? "COMPLETED" : rand() < 0.5 ? "ABANDONED" : "IN_PROGRESS",
          regionId: rand() < 0.9 ? region.id : null,
          customerType,
          ...phoneColumns(n % 53 === 7 ? "+252634000123" : phone), // a few duplicate numbers
          deviceId: `demo${survey.code.slice(-2)}${n}`,
          deviceType: device,
          browser: device === "mobile" ? pick(["Chrome 120", "Safari 17", "Samsung Internet 23"]) : "Chrome 120",
          ipHash: createHash("sha256").update(`demo-${n % 120}`).digest("hex"),
          path: finished ? path : path.slice(0, shown.filter((r) => r.status !== "NOT_SHOWN").length),
          startedAt,
          lastActivityAt: completedAt ?? new Date(startedAt.getTime() + 60_000),
          completedAt,
          durationSeconds: finished ? duration : null,
          answers: { create: shown.map((r) => ({ ...r, answeredAt: startedAt })) },
        },
      });
      if (finished) await runQualityChecks(created.id);
      total++;
    }

    // Counts from what was created (quality checks may have flagged some, which still count).
    const counted = { surveyId: survey.id, status: "COMPLETED" as const, isTest: false, deletedAt: null, qualityStatus: { not: "REJECTED" as const } };
    await db.survey.update({ where: { id: survey.id }, data: { completedCount: await db.response.count({ where: counted }) } });
    for (const q of await db.surveyQuota.findMany({ where: { surveyId: survey.id } })) {
      await db.surveyQuota.update({ where: { id: q.id }, data: { achieved: await db.response.count({ where: { ...counted, regionId: q.regionId } }) } });
    }
    for (const link of await db.shareLink.findMany({ where: { surveyId: survey.id } })) {
      const starts = await db.response.count({ where: { shareLinkId: link.id } });
      const completes = await db.response.count({ where: { ...counted, shareLinkId: link.id } });
      await db.shareLink.update({ where: { id: link.id }, data: { starts, completes, visits: Math.round(starts * 1.6) } });
    }
  }
  const { backfillAnalytics } = await import("../src/server/analytics/backfill");
  await backfillAnalytics(db);
  console.log(`✔ ${total} demo responses`);
}
