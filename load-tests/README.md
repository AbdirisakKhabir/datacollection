# Load tests (k6)

Run against **staging** with production-like data (spec Phase 6 §9.5). Never against production.

```sh
brew install k6            # or https://k6.io/docs/get-started/installation/
```

Before running, on staging:

1. Seed the big survey: `SEED_LOAD_TEST=true npm run db:seed` (100,000 responses; Phase 4).
2. Set `RATE_LIMIT_MULTIPLIER=100` in `deploy/.env.production` and restart the app, so one
   k6 machine can act as many respondents. **Set it back to 1 afterwards.**
3. Create a live test survey **without skip logic**, share its link, and note the token.
4. For the field test: `npx tsx load-tests/create-agents.ts` (50 agents + one assignment each).

| Script | Command | Target |
|---|---|---|
| Public survey | `k6 run -e BASE=https://staging… -e TOKEN=AbCd1234 load-tests/public-survey.js` | 200 respondents for 10 min, p95 < 500 ms, no errors, quotas exact |
| Field sync | `k6 run -e BASE=… -e PASSWORD=… load-tests/field-sync.js` | 50 devices × 25 interviews, all saved exactly once, each batch < 5 s |
| Results | `k6 run -e BASE=… -e COOKIE='authjs.session-token=…' -e SURVEY=<id> load-tests/results.js` | 20 users, 100,000 responses, < 2 s |
| Dashboard | `k6 run -e BASE=… -e COOKIE='…' load-tests/dashboard.js` | 50 users, < 2 s |

`COOKIE` is the session cookie of a staging Admin (copy it from the browser's developer tools).
Write the results in `docs/guides/load-test-results.md`.
