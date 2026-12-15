# Regular security routine

The Security Center (Administration › Security › Overview › *Security routine*)
shows when each task was last done. Whoever does it clicks **Mark done** and
writes a short note (what was done, the result). Overdue tasks count against
the security checklist score.

| How often | Task | Who | How |
|---|---|---|---|
| Daily | Read the security summary email (08:00); handle High and Critical alerts | System admin | Security › Alerts: set each to *Investigating*, then *Resolved* or *False alarm*, with a note |
| Weekly | Review the ZAP scan | Developer | GitHub › Actions › *zap-weekly*: the report per target; new High findings open an issue |
| Weekly | Review dependency updates | Developer | Dependabot pull requests; security updates the same day |
| Monthly | Restore test | System admin, IT | docs/guides/go-live-runbook.md §5; write the result in the runbook table |
| Monthly | Review Medium alerts | System admin | Security › Alerts › Medium, last 30 days: any pattern? |
| Monthly | Check unused accounts | System admin | Security › Overview › *Unused accounts*; reactivate only if still needed |
| Every 3 months | Access review | Super Admin | Security › Access › *Start a review* (starts on its own too); Keep / Change / Deactivate everyone; complete; keep the PDF |
| Every 3 months | Check who can use the backup encryption key | Super Admin | The gpg key list on the backup server and IT's key holders |
| Every year | Key rotation | IT security | docs/security/incident-response.md §4.6 (without the incident) |
| Every year | Penetration test | IT security or an outside company | Fix the findings, re-test, keep the report |
| Every year | Review the policies and the incident plan | IT security, system admin, Marketing Manager | docs/security/policies/, incident-response.md |
| Every year | Practise one incident playbook | IT security, system admin | Pick one from incident-response.md §4; run it on staging |

## Daily summary

At 08:00 (Somaliland time) the security contacts get one email: every Medium,
High and Critical alert of the last 24 hours, and the latest row and hash of
the activity log chain (an outside copy of the chain head). The nightly backup
status file has the same chain head.
