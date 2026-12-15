# Admin guide

For Super Admins and Admins of the Telesom Data Collection Tool. It covers
users and roles, regions, settings, privacy tools and the System page. Supervisors' work (surveys, field work, reports) is in the
Supervisor guide.

## Signing in

1. Open the address IT gave you (for example `https://datacollection.telesom.net`).
2. Enter your email and password.

The session ends after the time set in **Settings › Security** (8 hours without
activity by default). Five wrong passwords lock the account for 15
minutes.

## Users

**Administration › Users** lists everyone who can sign in.

- **Add user**: name, email, phone, language (English or Somali), role, region
  access and a password. Choose *Generate a temporary password* to get a
  password that is shown once; the user must change it at first sign-in.
- **Region access**: *All regions*, or *Selected regions*. A user with selected
  regions only sees surveys, responses and results for those regions.
- **Row actions**: edit, reset password, deactivate/activate, unlock, delete.
  Deleting keeps the user's history in the activity log.

There must always be at least one active Super Admin. Nobody can change their
own role or deactivate themselves.

## Roles and permissions

**Administration › Roles & Permissions** shows the permission matrix: one row
per module (Surveys, Responses, Field assignments, Reports, Regions, Settings…)
and one column per action (View, Create, Edit, Delete, Export, Publish,
Approve).

- Ticking any action also ticks **View**. Unticking View removes the others.
- **Super Admin** always has every permission and can't be changed.
- Changes apply at the user's next page load.

| Role (default) | Typical use |
|---|---|
| Super Admin | IT and the system owner |
| Admin | Marketing managers: everything except a few Super Admin settings |
| Survey Manager | Builds and publishes surveys, reads results |
| Field Agent | Collects interviews with the field app |
| Viewer | Reads dashboards and results |

## Regions and districts

**Administration › Regions** manages the places used everywhere in the system.


- **Add region** / **Add district**. Codes are 2–10 capital letters or numbers
  (for example `MRJ`) and can't change once anything uses the place, because
  exports and the map rely on them.
- **Drag** a region (with its districts) or a district to change the order used
  in every dropdown and chart.
- **Deactivate** a place that is no longer used: it can't be chosen for new
  users, surveys, quotas or assignments, but old data keeps it and reports
  still show it.
- **Delete** works only when nothing uses the place. Otherwise the page tells
  you what uses it (“Maroodijeex is used by 14 users and 2,310 responses”).
- Districts are optional and used only by field assignments and the field map.

### Region map

Upload a GeoJSON file of the regions (max 5 MB) under **Region map**. Each area
needs a property `code` that matches a region code. After upload the page shows
“6 of 6 regions matched”, or which regions weren't found. The dashboard's
*Responses by region* card then shows the map. **Remove map file** goes back to
bar charts.

## Settings

**Administration › Settings** has one page per group. Each setting shows where
its value comes from (*From settings*, *From server file* or *Default*) and has
a **Reset to default** link. Changes apply everywhere within a minute and are
written to the activity log with the old and new value.


| Group | What it controls |
|---|---|
| General | Organisation and department name, logo, time zone, default language for new users, date format |
| Public survey page | Privacy note, default consent text, the “survey full / ended / paused…” messages (Somali and English), allowed phone pattern, sites that may embed the survey |
| Data quality | Limits for the automatic checks (too fast, same network, same answer position, GPS, same spot, phone clock, late sync) and which checks are on |
| Scores and reports | NPS and CSAT colour limits, small sample size, how long report files are kept, allowed email domains |
| Email | SMTP server, sender, **Send test email** |
| Field app | Device sign-in days, phones per agent, PIN length, lock time, days to keep sent interviews, sync warning, default GPS |
| Security (Super Admin) | Session timeout, lock-out, password length, hiding phone numbers |
| Data retention (Super Admin) | When phone numbers of closed surveys are removed, when abandoned partial responses are deleted, when notifications are deleted |

Good to know:

- Changing a **data quality** limit doesn't re-check old responses; it applies
  to responses checked afterwards.
- **Secret** settings (the SMTP password) are stored encrypted and never shown
  again. Use **Change** to replace it.
- Lowering a **retention** period asks for confirmation and says how many
  phone numbers or responses will be removed that night.

## Privacy tools

**Administration › Privacy** (needs the *Delete responses* permission).

- **Find a respondent's data**: search a phone number across all surveys.
- **Erase**: select the responses, give a reason and type `DELETE`. The phone
  number, answers, device and location are removed for good; the response stays
  as “Deleted on request”, so counts and history are explained.
- **Automatic clean-up** runs every night with the retention settings. Each run
  writes one activity log entry with the numbers.

The system never stores respondents' IP addresses, only a one-way hash.

## Notifications

The **bell** in the top bar shows unread notifications (checked every minute).
**User menu › Notifications** lets each user choose *In app* and *Email* per
type. *Account security* can't be switched off.

Admins mainly receive: scheduled report failures, survey targets reached,
agents not syncing, field uploads refused and, for Super Admins, **system job
problems**.

## The System page

**Administration › System** shows whether everything works. It refreshes every
30 seconds.


- **App** and **Database**: version, environment, size, number of responses.
- **Scheduled jobs**: last run, result and duration of each job. Red when a job
  hasn't run in time (5 minutes for survey status, 15 for reports) or failed 3
  times in a row; Super Admins also get a notification.
- **Email**: last email sent and last error, with **Send test email**.
- **Storage and queues**: report files, reports waiting, open field upload
  issues, flagged responses waiting.
- **Backups**: date, size and result of the last nightly backup.
- **Errors**: failed jobs in the last 24 hours and a link to the error tracker.

If a job is red, tell IT: usually the server's cron or the database is down.

## Activity log

**Administration › Activity Log** records who did what and when: sign-ins,
changes to users, roles, surveys, settings, regions, exports and privacy
erasures. Filter by user, module, action and date, and
export to CSV.
