// Dashboard: 50 users (spec §9.5).
// k6 run -e BASE=… -e COOKIE='authjs.session-token=…' load-tests/dashboard.js
import http from "k6/http";
import { check, sleep } from "k6";

const BASE = __ENV.BASE;
const params = { headers: { Cookie: __ENV.COOKIE } };

export const options = {
  scenarios: { users: { executor: "constant-vus", vus: 50, duration: "5m" } },
  thresholds: { http_req_duration: ["p(95)<2000"], http_req_failed: ["rate<0.001"] },
};

export default function run() {
  const range = ["today", "last7", "last30", "thisMonth"][Math.floor(Math.random() * 4)];
  for (const part of ["overview", "charts", "live-surveys"]) {
    const r = http.get(`${BASE}/api/dashboard/${part}?range=${range}`, params);
    check(r, { [`${part} 200`]: (x) => x.status === 200 });
  }
  sleep(5);
}
