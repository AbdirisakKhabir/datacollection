// Public survey: 200 respondents answering at the same time for 10 minutes (spec §9.5).
// k6 run -e BASE=https://staging.example -e TOKEN=<share token> load-tests/public-survey.js
import http from "k6/http";
import { check, sleep } from "k6";
import { Counter } from "k6/metrics";

const BASE = __ENV.BASE;
const TOKEN = __ENV.TOKEN;
const completed = new Counter("completed_responses");

export const options = {
  scenarios: {
    respondents: { executor: "constant-vus", vus: 200, duration: "10m" },
  },
  thresholds: {
    http_req_duration: ["p(95)<500"],
    http_req_failed: ["rate<0.001"],
    checks: ["rate>0.999"],
  },
};

/** An answer for any question type (the test survey has no skip logic). */
function answer(q) {
  switch (q.type) {
    case "SINGLE_CHOICE":
      return q.options[Math.floor(Math.random() * q.options.length)].key;
    case "MULTIPLE_CHOICE":
      return [q.options[0].key];
    case "YES_NO":
      return Math.random() < 0.5 ? "yes" : "no";
    case "RATING":
      return 1 + Math.floor(Math.random() * 5);
    case "NPS":
      return Math.floor(Math.random() * 11);
    case "NUMBER":
      return q.minValue ?? 1;
    default:
      return "Load test answer";
  }
}

export default function run() {
  // Each iteration is a new respondent (new cookie jar).
  const jar = http.cookieJar();
  jar.clear(`${BASE}/`);
  const json = { headers: { "Content-Type": "application/json" } };

  const visit = http.get(`${BASE}/api/public/s/${TOKEN}`);
  check(visit, { "visit 200": (r) => r.status === 200 });

  const start = http.post(`${BASE}/api/public/s/${TOKEN}/start`, JSON.stringify({ language: "so", consent: true }), json);
  if (!check(start, { "start 200": (r) => r.status === 200 })) return;
  let step = start.json("data");

  for (let page = 0; page < 30 && step && step.type === "page"; page++) {
    sleep(1 + Math.random() * 2); // reading time
    const values = {};
    // The questions of this page are the ones sent in full (others are stubs without texts).
    for (const q of step.definition.questions) if (Object.keys(q.texts || {}).length) values[q.key] = answer(q);
    const res = http.post(`${BASE}/api/public/s/${TOKEN}/answer`, JSON.stringify({ startKey: step.startKey, values }), json);
    if (!check(res, { "answer 200": (r) => r.status === 200 })) return;
    step = res.json("data");
  }
  if (check(step, { "reached the end": (s) => s && s.type === "end" })) completed.add(1);
}
