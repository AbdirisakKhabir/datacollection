# Load test results

Targets from spec Phase 6 §9.5. Run on **staging** with production-like data
(see `load-tests/README.md`). Fill in after each run; fix anything below target
before go-live.

**Status: not run yet.** k6 and a staging server weren't available on the
development machine. The scripts are ready in `load-tests/`.

Earlier measurement (Phase 4, development MAMP MySQL with a 128 MB buffer pool):
results of a survey with 100,000 responses took about 2.7 s uncached and 0.2 s
cached. The production MySQL in `deploy/docker-compose.prod.yml` uses a 1 GB
buffer pool, which should bring the uncached time under 2 s; the staging run
must confirm it.

| Test | Load | Target | Result | Pass/Fail | Date | Notes |
|---|---|---|---|---|---|---|
| Public survey (`public-survey.js`) | 200 respondents for 10 minutes | 95% of requests < 500 ms, no errors, quotas exact | | | | |
| Field sync (`field-sync.js`) | 50 devices × 25 interviews at once | All saved exactly once, each batch < 5 s | | | | |
| Results (`results.js`) | 20 users, 100,000 responses | < 2 s | | | | |
| Dashboard (`dashboard.js`) | 50 users | < 2 s | | | | |

Server during the run: CPU ____, RAM ____, MySQL version ____, buffer pool ____.
