import bcrypt from "bcryptjs";
import type { PrismaClient } from "../src/generated/prisma/client";

/**
 * Field demo (Phase 5, SEED_DEMO=true): 4 field agents, 6 assignments around
 * Hargeisa, Burao and Borama and about 200 interviews saved through the real
 * recorder (counts, selections, quality checks), some of them flagged.
 * Skipped when it was seeded before.
 */
export async function seedDemoField(db: PrismaClient, adminId: string) {
  if ((await db.response.count({ where: { clientResponseId: { startsWith: "demo-field-" } } })) > 0) {
    console.log("• field demo already seeded, skipped");
    return;
  }
  const survey = await db.survey.findFirst({ where: { status: "LIVE", currentVersionId: { not: null } }, orderBy: { createdAt: "asc" } });
  if (!survey) {
    console.log("• no live survey, field demo skipped");
    return;
  }
  const { firstKey, nextQuestion } = await import("../src/server/survey-engine");
  const { loadDefinition } = await import("../src/server/services/surveys");
  const { recordCompleteResponse } = await import("../src/server/services/response-recorder");
  const { distanceMeters } = await import("../src/shared/geo");
  const { msg } = await import("../src/server/messages");
  type Answers = import("../src/server/survey-engine").Answers;
  type QuestionDef = import("../src/server/survey-engine").QuestionDef;

  const def = await loadDefinition(survey.currentVersionId!);
  const role = await db.role.findFirst({ where: { name: "Field Agent" } });
  if (!role) return;
  const passwordHash = await bcrypt.hash("Demo12345", 12);
  const agentNames = ["Hodan Warsame", "Abdi Farah", "Khadra Jama", "Yusuf Egal"];
  const agents = [];
  for (const [i, name] of agentNames.entries()) {
    const email = `field.agent${i + 1}@example.com`;
    agents.push(
      (await db.user.findUnique({ where: { email } })) ??
        (await db.user.create({ data: { name, email, passwordHash, roleId: role.id, status: "ACTIVE", regionScope: "ALL", mustChangePassword: false, createdById: adminId } })),
    );
  }
  const region = async (code: string) => (await db.region.findUniqueOrThrow({ where: { code } })).id;
  const day = 86_400_000;
  const date = (offset: number) => new Date(`${new Date(Date.now() + offset * day + 3 * 3_600_000).toISOString().slice(0, 10)}T00:00:00Z`);
  const places = [
    { agent: 0, region: "MJ", area: "Waaheen market", lat: 9.5622, lng: 44.0653, radius: 1500, target: 50, n: 44 },
    { agent: 1, region: "MJ", area: "Jigjiga Yar", lat: 9.5385, lng: 44.0485, radius: 2000, target: 40, n: 40 },
    { agent: 2, region: "TG", area: "Burao central market", lat: 9.5221, lng: 45.5336, radius: 2000, target: 40, n: 36 },
    { agent: 3, region: "AW", area: "Borama town", lat: 9.9361, lng: 43.1828, radius: 2500, target: 40, n: 32 },
    { agent: 0, region: "MJ", area: "Hargeisa airport road", lat: 9.5185, lng: 44.0882, radius: 1500, target: 30, n: 26 },
    { agent: 3, region: "AW", area: "Borama university area", lat: 9.9458, lng: 43.1951, radius: 1500, target: 30, n: 22 },
  ];

  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)];
  const jitter = (lat: number, lng: number, metres: number) => {
    const r = metres * Math.sqrt(rand());
    const a = rand() * 2 * Math.PI;
    return { lat: lat + (r * Math.cos(a)) / 111_320, lng: lng + (r * Math.sin(a)) / (111_320 * Math.cos((lat * Math.PI) / 180)) };
  };
  let total = 0;

  for (const [pi, p] of places.entries()) {
    const regionId = await region(p.region);
    const assignment = await db.fieldAssignment.create({
      data: { surveyId: survey.id, agentId: agents[p.agent].id, regionId, areaName: p.area, areaLat: p.lat, areaLng: p.lng, areaRadiusM: p.radius, target: p.target, startDate: date(-6), endDate: date(pi === 4 ? -1 : 7), gpsMode: "REQUIRED", createdById: adminId },
    });
    for (let n = 0; n < p.n; n++) {
      const outcome = rand() < 0.1 ? "REFUSED" : rand() < 0.05 ? "STOPPED" : "COMPLETED";
      const outside = pi === 2 && n % 9 === 4; // a few interviews outside Burao's area
      const at = outside ? jitter(p.lat + 0.04, p.lng, 300) : jitter(p.lat, p.lng, p.radius * 0.8);
      const accuracy = n % 23 === 11 ? 180 : 8 + Math.floor(rand() * 30);
      const startedAt = new Date(Date.now() - (1 + rand() * 5.5) * day);
      const resp = { language: "so", channel: "FIELD" as const, region: p.region, customerType: pick(["prepaid", "prepaid", "postpaid"] as const) };
      const answers: Answers = {};
      const rows: { key: string; value?: unknown; status: "ANSWERED" | "SKIPPED" | "NOT_SHOWN"; answeredAt: Date }[] = [];
      const path: string[] = [];
      const value = (q: QuestionDef) => {
        switch (q.type) {
          case "SINGLE_CHOICE":
            return pick(q.options.filter((o) => !o.isOther)).key;
          case "MULTIPLE_CHOICE": {
            const v = q.options.filter((o) => !o.isOther && rand() < 0.4).map((o) => o.key).slice(0, q.maxSelections ?? q.options.length);
            return v.length >= (q.minSelections ?? 1) ? v : [q.options[0].key];
          }
          case "RATING":
            return 2 + Math.floor(rand() * 4);
          case "NPS":
            return Math.floor(rand() * 11);
          case "NUMBER":
            return Math.max(q.minValue ?? 0, Math.min(q.maxValue ?? 50, Math.floor(rand() * 30)));
          case "YES_NO":
            return pick(["yes", "yes", "no"]);
          case "TEXT":
            return rand() < 0.3 ? pick(["Adeeg fiican", "Shabakadda baadiyaha ha la hagaajiyo", "Mahadsanid"]) : null;
        }
      };
      if (outcome !== "REFUSED") {
        let key = firstKey(def, resp);
        while (key) {
          const q = def.questions.find((x) => x.key === key)!;
          const v = value(q);
          path.push(key);
          if (v == null) {
            answers[key] = { status: "skipped" };
            rows.push({ key, status: "SKIPPED", answeredAt: startedAt });
          } else {
            answers[key] = v;
            rows.push({ key, value: v, status: "ANSWERED", answeredAt: startedAt });
          }
          const next = nextQuestion(def, answers, resp, key);
          for (const s of next.notShown) rows.push({ key: s, status: "NOT_SHOWN", answeredAt: startedAt });
          key = next.type === "question" ? next.key : null;
          if (outcome === "STOPPED" && path.length >= 2) break;
        }
      }
      const seconds = outcome === "COMPLETED" ? 120 + Math.floor(rand() * 400) : 40;
      const flags = [];
      const dist = distanceMeters(at, { lat: p.lat, lng: p.lng });
      if (dist > p.radius) flags.push({ code: "OUTSIDE_AREA", reason: msg("quality.reasons.OUTSIDE_AREA", { distance: `${Math.round(dist - p.radius)} m`, area: p.area }) });
      if (accuracy > 100) flags.push({ code: "LOW_GPS_ACCURACY", reason: msg("quality.reasons.LOW_GPS_ACCURACY", { accuracy }) });
      await recordCompleteResponse({
        surveyId: survey.id,
        versionId: survey.currentVersionId!,
        channel: "FIELD",
        language: "so",
        respondent: { regionId, customerType: resp.customerType },
        answers: rows,
        path,
        outcome,
        stopReason: outcome === "STOPPED" ? "Qofka ayaa tegay" : null,
        startedAt,
        completedAt: new Date(startedAt.getTime() + seconds * 1000),
        clientResponseId: `demo-field-${pi}-${n}`,
        assignmentId: assignment.id,
        collectedById: agents[p.agent].id,
        gpsStart: { ...at, accuracy },
        gpsEnd: outcome === "COMPLETED" ? { ...jitter(at.lat, at.lng, 15), accuracy: 12 } : null,
        clockOffsetSec: 0,
        receivedAt: new Date(startedAt.getTime() + seconds * 1000 + 3_600_000),
        flags,
      });
      total++;
    }
  }
  console.log(`✔ ${agents.length} field agents, ${places.length} assignments, ${total} field interviews`);
}
