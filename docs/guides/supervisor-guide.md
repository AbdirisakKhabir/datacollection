# Supervisor guide

For Marketing staff who run surveys: building and publishing them, sharing
links and QR codes, field assignments, monitoring agents, reviewing data
quality, and results and reports.

## Creating a survey

1. **Surveys › New survey**: title (internal), category, default language,
   extra language and channels (Web and Field app today; SMS and USSD later).
2. The **builder** opens. Click a question type to add it: single choice,
   multiple choice, text, number, rating 1–5, NPS 0–10 or Yes/No.
3. For each question, fill in the text in every language, options, and whether
   it's required.
4. **Logic**: on the *Logic* tab, add rules like “If Q3 is *Poor* → go to Q7” or
   “→ End survey”. On the *Display* tab, show a question only if a condition is
   true.
5. Use **Preview** to answer it as a respondent on Web, SMS or USSD. Preview
   answers are never saved.
6. **Validate** lists errors (must fix) and warnings (check).
7. **Settings**: schedule (start/end), target regions, quotas per region, total
   response limit, minimum completion time and the web options (ask region,
   customer type, phone; consent text; bot check).
8. **Publish**. Write what changed. A survey with a start date becomes
   *Scheduled* and goes live on its own.

Changing a live survey creates a **new version**; people who already started
keep the old one. Published versions can't be edited.

## Sharing links and QR codes

On the survey's **Share** tab:

- Copy the **survey link** or download the **QR code** (PNG/SVG) or print the
  poster.
- Make a **tracked link** per channel (WhatsApp group, Facebook post, branch
  poster…) to see where responses come from. A link can preset the region.
- Copy the **invitation message** or send it on WhatsApp.

## Field work

**Field Work** (sidebar) is where you give interviews to field agents.


### New assignment

1. **New assignment**: choose a live or scheduled survey and one or more agents.
2. Set the **target** (split equally between agents, or per agent), the
   **region** and, if you like, a **district**.
3. Click the **map** to set the centre of the **area** and choose a radius.
   Interviews outside it are flagged.
4. Set dates, the **GPS** rule (required, optional, off) and instructions the
   agent sees on the phone.

The agent's phone receives it at its next sync.

### Following the work

- **Assignments**: progress, interviews waiting on phones, flags, last sync,
  overdue badge.
- **Assignment page**: refusals, average time, per-day chart, map of interviews
  and the area, and the interview list.
- **Map**: all field interviews and areas, with filters (survey, agent, region,
  district, dates, flagged only).
- **Agents**: one row per agent: completed today, average time, refusal rate,
  flagged and rejected share, last sync and last location.
- **Devices**: the agents' phones. **Sign out** a phone (it finishes sending
  first) or **Block** a lost or stolen phone (it deletes everything at its next
  connection).
- **Upload issues**: interviews the server refused. **Accept** one into an
  assignment or **Dismiss** it with a reason.

You get a notification when an agent hasn't synced for the set number of days,
when an assignment passes its end date below target, and when an upload is
refused.

## Data quality

**Data Quality** lists responses flagged by the automatic checks: too fast,
same phone or device, many from one network, same answer everywhere, random
text, and for field interviews no GPS, outside the area, moved, same spot,
wrong phone clock, logic mismatch, after close and late sync.

- Open a response to see its answers and the reasons.
- **Approve** keeps it; **Reject** removes it from counts, quotas and results.
- Select several and approve or reject them together, with a reason.

Every morning at 08:00 you get a summary if 10 or more flagged responses wait
in your regions.

## Results

A survey's **Results** tab:

- **Summary**: completed, completion rate, median time, flagged, quotas, NPS
  and CSAT, key findings, charts over time, by region and by source.
- **Questions**: a chart for every question; switch to a table, copy it or
  download the chart as PNG.
- **Cross-tab**: one question against another or a respondent field (region,
  customer type, language, source, channel, agent, month).
- **Compare**: two periods, regions, customer types, sources or versions.
- **Text answers**: search, top words, export.

Filters at the top (dates, region, customer type, language, link, channel,
agent, version, exclude flagged) apply to every tab. **Excel** exports the
results.

## Reports

**Reports** (sidebar) has four pages:

- **Saved reports**: build a report from a survey's results (cover, summary,
  charts, cross-tabs, comparisons, text samples, method note), add comments,
  download it as **PDF** or **Excel**, and **schedule** it by email (daily,
  weekly or monthly). You're notified when a requested file is ready, and when a
  scheduled report fails.
- **Primary analysis**: everything collected in a period across all surveys,
  with filters, charts and tables.
- **Survey report**: one survey over a date range with a chart and a table for
  every question. Print or export.
- **Response report**: every response matching the filters, any status: when,
  where, how and how well.

## Notifications

The bell shows what needs your attention: reports ready, survey targets reached,
quotas full, surveys ending below target, responses waiting for review, agents
not syncing, overdue assignments and refused uploads. Choose *In app* and
*Email* per type under **User menu › Notifications**.
