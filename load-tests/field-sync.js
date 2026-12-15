// Field sync: 50 phones each sending 25 interviews at once (spec §9.5).
// Agents loadagent1..50@staging.local are made by load-tests/create-agents.ts.
// k6 run -e BASE=https://staging.example -e PASSWORD=<agents' password> load-tests/field-sync.js
import http from "k6/http";
import { check } from "k6";
import { Counter } from "k6/metrics";
import { uuidv4 } from "https://jslib.k6.io/k6-utils/1.4.0/index.js";

const BASE = __ENV.BASE;
const PASSWORD = __ENV.PASSWORD;
const DEVICES = 50;
const PER_DEVICE = 25;
const accepted = new Counter("interviews_accepted");
const duplicates = new Counter("interviews_duplicate_on_resend");

export const options = {
  scenarios: { phones: { executor: "per-vu-iterations", vus: DEVICES, iterations: 1, maxDuration: "5m" } },
  thresholds: {
    "http_req_duration{name:sync}": ["max<5000"],
    interviews_accepted: [`count==${DEVICES * PER_DEVICE}`],
    interviews_duplicate_on_resend: [`count==${DEVICES * PER_DEVICE}`],
    checks: ["rate==1"],
  },
};

const uuid = () => uuidv4();

function answerFor(q) {
  switch (q.type) {
    case "SINGLE_CHOICE":
      return q.options[0].key;
    case "MULTIPLE_CHOICE":
      return [q.options[0].key];
    case "YES_NO":
      return "yes";
    case "RATING":
      return 4;
    case "NPS":
      return 9;
    case "NUMBER":
      return q.minValue ?? 1;
    default:
      return "Load test";
  }
}

export default function run() {
  const n = __VU;
  const json = { "Content-Type": "application/json" };
  const login = http.post(`${BASE}/api/field/login`, JSON.stringify({ email: `loadagent${n}@staging.local`, password: PASSWORD, deviceName: `k6 phone ${n}`, appVersion: "load" }), { headers: json });
  if (!check(login, { "login 200": (r) => r.status === 200 })) return;
  // The field API answers at the top level: { token, deviceId, assignments, surveys, … }.
  const body = login.json();
  const token = body.token;
  const a = body.assignments[0];
  const survey = body.surveys.find((s) => s.versionId === a.versionId);
  const def = survey.definition;
  const now = Date.now();
  const interviews = [];
  for (let i = 0; i < PER_DEVICE; i++) {
    const startedAt = new Date(now - (PER_DEVICE - i) * 300000).toISOString();
    const completedAt = new Date(now - (PER_DEVICE - i) * 300000 + 240000).toISOString();
    interviews.push({
      clientResponseId: uuid(),
      assignmentId: a.id,
      surveyId: a.surveyId,
      versionId: a.versionId,
      language: def.defaultLanguage,
      consent: true,
      respondent: { regionId: a.regionId },
      answers: def.questions.map((q) => ({ key: q.key, value: answerFor(q), status: "ANSWERED", answeredAt: completedAt })),
      path: def.questions.map((q) => q.key),
      outcome: "COMPLETED",
      gpsStart: a.area ? { lat: a.area.lat, lng: a.area.lng, accuracy: 10 } : { lat: 9.56, lng: 44.06, accuracy: 10 },
      gpsEnd: a.area ? { lat: a.area.lat, lng: a.area.lng, accuracy: 10 } : { lat: 9.56, lng: 44.06, accuracy: 10 },
      startedAt,
      completedAt,
      deviceTimeAtSend: new Date().toISOString(),
      appVersion: "load",
    });
  }
  const headers = { ...json, Authorization: `Bearer ${token}` };
  const send = http.post(`${BASE}/api/field/sync/interviews`, JSON.stringify({ interviews, waitingCount: 0 }), { headers, tags: { name: "sync" } });
  check(send, { "sync 200": (r) => r.status === 200 });
  const results = send.json("results") || [];
  accepted.add(results.filter((r) => r.result === "accepted").length);

  // Exactly once: sending the same batch again saves nothing new.
  const again = http.post(`${BASE}/api/field/sync/interviews`, JSON.stringify({ interviews, waitingCount: 0 }), { headers: { ...json, Authorization: `Bearer ${send.json("token") || token}` }, tags: { name: "sync" } });
  duplicates.add((again.json("results") || []).filter((r) => r.result === "duplicate").length);
}
