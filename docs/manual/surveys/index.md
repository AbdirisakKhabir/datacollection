---
title: Create a survey
description: From a blank survey to a draft ready to publish.
audience: supervisors
---

# Create a survey

## Start a survey

1. **Surveys › New survey**.
2. Give it a title (only staff see it), a **category** and the **channels** (Web, Field app).
3. The **builder** opens with an empty draft.

## Add questions

A survey has one language: write the intro, questions and options in the language you want respondents to see (Somali, English or another). The fixed texts around them (buttons, error messages, SMS/USSD instructions) are in English.


The builder works like Google Forms: one column of cards, and you edit each question right on its card.

- The top card holds the survey **title** and the **intro message**.
- Click **+ Add a question** in the bar beside the cards. The new question comes after the selected one, with the same type.
- Click a card to edit it. Type the question, then choose its **type** in the box at the top right:

The types are grouped like in Google Forms:

| Type | Use it for |
|---|---|
| Short answer | A name, a short comment |
| Paragraph | Longer comments (up to 1,000 characters by default) |
| Number | Age, counts |
| Multiple choice | One answer from a list |
| Checkboxes | Several answers from a list |
| Drop-down | One answer from a long list (shown as a menu on screen) |
| Yes / No | Simple questions |
| File upload | A photo (JPG, PNG, WebP) or PDF, up to 5 files |
| Linear scale | A scale you choose, from 0 or 1 up to 2–10, with optional end labels |
| Rating | Satisfaction 1–5 (CSAT) |
| NPS | Likelihood to recommend, 0–10 |
| Multiple-choice grid | One answer per row (for example, rate speed, price and coverage) |
| Tick box grid | Several answers per row |
| Date | A day (SMS replies like 05/03/2026) |
| Time | A time of day (SMS replies like 14:30) |

- **Options:** type in the option line, press **Enter** for the next one, and drag to reorder. On Multiple choice and Checkboxes, click **add "Other"** to add an "Other (please say)" option.
- **Grids:** fill in the **Rows** (the things being rated) and the **Columns** (the answers). When the question is required, every row must be answered.
- **File upload** and the **grids** work on the web form and the field app only. **Check** shows an error if the survey also uses SMS, USSD, IVR or WhatsApp. Files are kept private on the server; open them from the response. The largest file size is a setting (**Settings → Public survey**, 10 MB at most).
- **Bottom of the card:** **Duplicate**, **Delete** and the **Required** switch.
- **⋮ menu:**
  - **Description** adds help text.
  - **Skip logic** and **Show only if…** open the question's rules.
  - **Start a new page here** splits the web survey into pages.
  - **Advanced settings** holds the question key, icons, export values and the SMS length.
- **Add a page** in the side bar adds a question on a new page.
- To move a card, drag the handle at its top, or use **Move up/down** in the ⋮ menu.

> **Tip:** The builder saves on its own. **Undo/Redo** work for every change.

## Check before publishing

- **Preview** shows the survey as a respondent sees it on the web, by SMS or USSD. Preview answers are never saved.
- **Validate** lists errors (must fix) and warnings (check).
