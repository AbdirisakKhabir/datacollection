// Results page: 20 users opening the results of a survey with 100,000 responses (spec §9.5).
// k6 run -e BASE=… -e COOKIE='authjs.session-token=…' -e SURVEY=<survey id> load-tests/results.js
import http from "k6/http";
import { check, sleep } from "k6";

const BASE = __ENV.BASE;
const params = { headers: { Cookie: __ENV.COOKIE } };

export const options = {
  scenarios: { users: { executor: "constant-vus", vus: 20, duration: "5m" } },
  thresholds: { http_req_duration: ["p(95)<2000"], http_req_failed: ["rate<0.001"] },
};

export default function run() {
  const q = `?relativeRange=${["last7", "last30", "", "thisMonth"][Math.floor(Math.random() * 4)]}`;
  const summary = http.get(`${BASE}/api/surveys/${__ENV.SURVEY}/results/summary${q}`, params);
  const questions = http.get(`${BASE}/api/surveys/${__ENV.SURVEY}/results/questions${q}`, params);
  check(summary, { "summary 200": (r) => r.status === 200 });
  check(questions, { "questions 200": (r) => r.status === 200 });
  sleep(3);
}
