import { randomUUID } from "node:crypto";
import { POST as login } from "@/app/api/field/login/route";
import { POST as createAssignment } from "@/app/api/field-assignments/route";
import { db } from "@/server/db";
import { actAs, call, makeUser, TEST_PASSWORD } from "./helpers";
import { liveSurvey } from "./live-survey";

/** Hargeisa (Waaheen market) and a point ~3 km north of it. */
export const WAAHEEN = { lat: 9.5624, lng: 44.065 };
export const NORTH_3KM = { lat: 9.5624 + 3000 / 111_195, lng: 44.065 };

/** A live survey, a Field Agent logged in on a phone, and one assignment (target 3, area 2 km). */
export async function fieldSetup(options: { target?: number; surveyId?: string } = {}) {
  const surveyId = options.surveyId ?? (await liveSurvey({ settings: { allowMultipleAnswers: true } }));
  const supervisor = await makeUser("Survey Manager");
  const agent = await makeUser("Field Agent");
  const region = await db.region.findFirstOrThrow({ where: { code: "MJ" } });
  await actAs(supervisor);
  const today = new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
  const later = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
  const created = await call(createAssignment, {
    method: "POST",
    body: { surveyId, agentIds: [agent.id], target: options.target ?? 3, regionId: region.id, areaName: "Waaheen market", areaLat: WAAHEEN.lat, areaLng: WAAHEEN.lng, areaRadiusM: 2000, startDate: today, endDate: later, gpsMode: "REQUIRED" },
  });
  if (created.status !== 201) throw new Error(JSON.stringify(created.body));
  const assignmentId = created.body.data.ids[0] as string;
  const res = await call(login, { method: "POST", body: { email: agent.email, password: TEST_PASSWORD, deviceName: "Samsung A14 – Chrome", appVersion: "1.0.0" }, headers: { "x-forwarded-for": `10.9.${Math.floor(Math.random() * 250)}.1` } });
  if (res.status !== 200) throw new Error(JSON.stringify(res.body));
  const survey = await db.survey.findUniqueOrThrow({ where: { id: surveyId } });
  return { surveyId, versionId: survey.currentVersionId!, agent, supervisor, region, assignmentId, token: res.body.token as string, deviceId: res.body.deviceId as string, boot: res.body };
}

const VALUES = { q_network: "opt_good", q_services: ["opt_zaad"], q_age: 30, q_rating: 4, q_nps: 9, q_again: "yes" } as const;

/** An interview as the phone sends it (all questions of the sample survey). */
export function interview(s: { assignmentId: string; surveyId: string; versionId: string; region: { id: string } }, over: Record<string, unknown> = {}) {
  const started = new Date(Date.now() - 10 * 60_000);
  const keys = ["q_network", "q_services", "q_comment", "q_age", "q_rating", "q_nps", "q_again"];
  return {
    clientResponseId: randomUUID(),
    assignmentId: s.assignmentId,
    surveyId: s.surveyId,
    versionId: s.versionId,
    language: "so",
    consent: true,
    respondent: { regionId: s.region.id, customerType: "prepaid" },
    answers: keys.map((key) =>
      key === "q_comment"
        ? { key, status: "SKIPPED" as const, answeredAt: started.toISOString() }
        : { key, value: VALUES[key as keyof typeof VALUES], status: "ANSWERED" as const, answeredAt: started.toISOString() },
    ),
    path: keys,
    outcome: "COMPLETED",
    gpsStart: { ...WAAHEEN, accuracy: 12, at: started.toISOString() },
    gpsEnd: { ...WAAHEEN, accuracy: 10, at: new Date().toISOString() },
    startedAt: started.toISOString(),
    completedAt: new Date(Date.now() - 60_000).toISOString(),
    deviceTimeAtSend: new Date().toISOString(),
    appVersion: "1.0.0",
    ...over,
  };
}
