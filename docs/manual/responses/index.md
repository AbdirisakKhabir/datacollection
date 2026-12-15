---
title: Responses
description: Finding, reading and exporting responses.
audience: supervisors
---

# Responses

**Responses** lists every response you may see (your regions, your surveys).

## Filter and search

Filter by survey, status, quality, channel, region, link, agent and dates. Search finds a response number (`R-000123`), a **full phone number** in any format (`063 4000 123`), or the **last 4 digits** of a number.

> **Note:** Phone numbers are stored encrypted, so partial searches other than the last 4 digits aren't possible. People without the export permission see them masked: `+252 63 ••• 0123`.

## A response

Open a response to see its answers, the path the respondent took, device and timing, quality flags, field details (agent, GPS, map) and internal notes.

## Export

**Export** (needs *Responses › Export*) gives Excel or CSV for one survey. Excel always shows each answer as written in the survey (for example "Bilaa sabab", not the option number); the CSV has the option values.

- **Excel** looks like a Google Forms response sheet: one sheet, "Form responses 1", with **Timestamp** (when the person answered) and the questions as the first row on a blue background, then one row per respondent on banded rows. Skipped questions and questions not shown are empty. Checkboxes are in one cell (`ZAAD; Data`), an "Other" answer shows the typed text, and each grid row gets its own column.
- **CSV** is the full technical file for analysts: response number, status, quality, channel, region, phone, device, dates and flags, then one column per question key (plus 0/1 columns per checkbox option).

1. You're asked to confirm it's you (if you haven't in the last 10 minutes). Enter your password.
2. Very large exports (over 50,000 rows) ask for a reason.
3. If your organisation requires it, CSV exports (they contain phone numbers) need a second person's approval: you'll be asked to request it.

The file is watermarked ("Exported by … – Telesom Confidential": the CSV's first line, the Excel's file properties), is logged, and its download link works **once, for 10 minutes**.
