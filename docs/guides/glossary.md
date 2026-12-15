# Somali glossary (dashboard)

The words used in `src/messages/so.json`, so the same word is used everywhere.
**Status: proposed, to be confirmed by Marketing** (spec Phase 6 §5). When a
term changes here, change it in `so.json` too (search for the old word) and run
`npm run i18n:check`.

| English | Somali (proposed) | Notes |
|---|---|---|
| Survey | Sahan (pl. sahamo) | "Sahamada" = the surveys |
| Response | Jawaab (pl. jawaabo) | "Jawaabaha" = the responses |
| Question | Su'aal (pl. su'aalo) | |
| Answer | Jawaab | Same word as response |
| Respondent | Jawaabe (pl. jawaabeyaal) | |
| Region | Gobol (pl. gobollo) | |
| District | Degmo (pl. degmooyin) | |
| Report | Warbixin (pl. warbixinno) | |
| Field agent | Xog-ururiye (pl. xog-ururiyeyaal) | |
| Assignment | Hawl la xilsaaray / hawl | "Hawlaha" in lists |
| Settings | Dejinta | |
| Save | Kaydi | |
| Cancel | Jooji | Also used for "Stop" / "Deactivate" |
| Delete | Tirtir | |
| Dashboard | Dashboard | Kept in English (common use) |
| Draft | Qabyo | |
| Publish | Daabac | |
| Live (survey) | Socda | |
| Paused | La hakiyay | |
| Closed | Xiran | |
| Archive | Kaydi (archive) | Distinguished from Save by "(archive)" where needed |
| Flagged | La calaamadeeyay | |
| Approve / Reject | Ansixi / Diid | |
| Quota | Qoondo (pl. qoondooyin) | |
| Target | Bartilmaameed | |
| Completion rate | Heerka dhammaystirka | |
| Filter | Shaandho | "Nadiifi shaandhada" = Clear filters |
| Export | Dhoofi | |
| Notification | Ogeysiis (pl. ogeysiisyo) | |
| Two-step login | Galitaanka laba-tallaabo | |
| Password | Furaha sirta | |
| Sync (field app) | Isku-dhiib | |
| Phone | Taleefan | |
| Privacy | Asturnaanta | |
| Prepaid / Postpaid | Prepaid / Postpaid | Kept as the products are called |
| NPS / CSAT | NPS / CSAT | Kept as-is |

Server texts (API error messages and activity-log descriptions) are still
written in English: they come from `en.json` through `msg()` and are stored
in the log. Somali versions exist in `so.json` for completeness.
