# User acceptance test (UAT) checklist

Marketing runs these scenarios on **staging** before go-live (spec Phase 6 §9.7).
Mark each one Pass or Fail, with the tester, date and a comment for anything
that didn't work as expected. Staging has the demo data (`SEED_DEMO=true`).

Demo sign-ins on staging: ask IT for the accounts (one per role). Field agents:
`field.agent1@example.com` … `field.agent4@example.com`.

| # | Scenario | Steps | Expected result | Pass/Fail | Tester | Date | Comment |
|---|---|---|---|---|---|---|---|
| 1 | Sign in with each role | Sign in as Super Admin, Admin, Survey Manager, Field Agent and Viewer. Open the menu and a few pages. | Each role sees only its menus and buttons (e.g. Viewer has no Create/Delete; Field Agent has no Reports). | | | | |
| 2 | Lock-out and "Confirm it's you" | Enter a wrong password 5 times; then, signed in, export responses. | The account locks for 15 minutes after 5 wrong passwords; the export asks for your password once, then not again for 10 minutes. | | | | |
| 3 | Users and roles | Create a user with a generated password; sign in as them and change it. Change a role's permissions (e.g. remove Export from Survey Manager) and refresh as a user of that role. | The temporary password works once; the changed permission takes effect after a refresh; both are in the activity log. | | | | |
| 4 | Build a survey | Create a survey with every question type, skip logic, a display condition and Somali + English. Preview on Web and USSD. Publish. | Preview follows the logic; validation shows no errors; the survey is Live with version 1. | | | | |
| 5 | Share and answer on a phone | Copy the link and download the QR code. On a phone, scan it, answer in Somali, close the browser half-way, reopen the link and finish. | “Welcome back” appears and the answers are kept; the response appears under Responses with the right source. | | | | |
| 6 | Quota and response limit | Set a region quota of 2 and a response limit of 3. Answer from that region 3 times. | The 3rd answer from the full region sees “region full”; reaching the limit closes the survey; the creator gets a notification. | | | | |
| 7 | Review flagged responses | Answer very fast (or from the same phone twice). Open Data Quality. Approve one, reject one. | Both are flagged with a reason; the rejected one no longer counts in results or quotas. | | | | |
| 8 | Field assignment and offline interviews | Create an assignment with an area on the map for a field agent. On a phone, install the field app, sign in, set a PIN. Switch on aeroplane mode, do 3 interviews (one refused). Switch it off. | The interviews are sent automatically, saved once, and show on the field map with GPS; an interview outside the area is flagged. | | | | |
| 9 | Dashboard and results | Open the dashboard and a survey's Results; change dates and region; open Cross-tab and Compare. | Numbers match the responses; filters work; charts show. | | | | |
| 10 | Reports | Build a report, add a comment, download the PDF and Excel, schedule it weekly to yourself, then Run now. | The PDF and Excel open; the email arrives (if email is set up); a “report ready” notification appears in the bell. | | | | |
| 11 | Settings apply | Change the “survey paused” message in Settings › Public survey page; pause a survey and open its link. Change a data quality limit and answer again. | The new message shows within a minute; the new limit is used for the next response; both changes are in the activity log. | | | | |
| 12 | Regions | Add a district to a region, use it in a field assignment, try to delete the region, deactivate the district. | Deleting a used region is refused with what uses it; the inactive district can't be chosen for new assignments but stays on the old one. | | | | |
| 13 | Somali dashboard | Switch the language to SO in the user menu. Visit every main page at 1366 px and 768 px width. | All text is Somali, nothing is cut off or overlapping. Note any wording to change. | | | | |
| 14 | Notifications | Check the bell; mark all read; change preferences (turn email off for one type). | Unread count updates; preferences are saved; Account security can't be switched off. | | | | |
| 15 | Privacy | Search a test phone number in Administration › Privacy and erase its responses. | Phone and answers are gone; the responses show “Deleted on request”; counts go down; the action is in the activity log. | | | | |
| 16 | System page | Open Administration › System. | Database, jobs, email and backups are green, or the problem is clear. | | | | |

## Sign-off

UAT passed and the system can go live:

| Name | Role | Signature | Date |
|---|---|---|---|
| Khalid Mohamoud | Marketing Manager | | |
| | IT | | |
