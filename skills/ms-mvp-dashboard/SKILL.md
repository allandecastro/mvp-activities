---
name: ms-mvp-dashboard
description: >
  This skill should be used when the user wants to see their Microsoft MVP activities visually.
  Triggers: "show my MVP dashboard", "visualize my contributions", "how is my MVP year looking",
  "show my dashboard for the 2026-2027 MVP contribution period".
metadata:
  version: "0.13.1"
---

# MVP activities dashboard

Paths below that start with `${CLAUDE_PLUGIN_ROOT}` point to this plugin's folder, two levels above this SKILL.md. Where the agent does not replace the variable (GitHub Copilot, for example), use that folder instead.

Render a read-only overview of the activities with the visual tools of the current app. No server
is needed for the rendering; the data comes from `mvp_list_activities` or a pasted list.

## Data

1. Window, first: the rolling 12 months ending today, unless the user gives a start date. For an MVP
   contribution period (1 April to 31 March) or a range with an end date, get the dates from
   `python3 ${CLAUDE_PLUGIN_ROOT}/skills/ms-mvp-review-activities/scripts/review_period.py` (with
   `current`, `previous`, `2026-2027`, or `--from` and `--to`) and pass its `from`, `to` and `today`
   to the widget as `windowStart`, `windowEnd` and `today`. For a period in progress, the counts stop
   at today. If the user names a single year, ask whether they mean the calendar year or an MVP
   contribution period.
2. Get the activities of that window: `mvp_list_activities` with its `from` and `to`, `limit` 1000 and
   `details=true` (the list alone has no technology areas or URLs; `details` reads each activity,
   which takes a few seconds), or the user's pasted "My Activities" list. If `returned` equals the
   limit, raise it: the oldest entries were cut. `total` counts the whole portal, not the window.
   Without technology areas, say so rather than showing an empty breakdown.
3. The widget computes the figures itself. Without the widget, compute with code, not by eye:
   - count per month (every month of the window, zeros included) and per activity type;
   - count per primary technology area;
   - activities leaving the window in the next 30 days (rolling window only: nothing leaves a fixed
     period);
   - the longest run of empty months;
   - if `~/.mvp-activities/metrics/snapshots.csv` exists, the latest value per item.

## Render

- Use the dashboard widget (see "Widget" below): it computes the months, totals, empty months and
  items leaving the window itself from the activity list.
- If no widget or page can be shown, give the same figures as short markdown tables.
- Plain, neutral design. Titles that say what the chart shows ("Activities per month"), no
  marketing words. Show numbers exactly as computed.

## After the dashboard

One or two lines: the main gap and where it comes from. Offer `ms-mvp-review-activities` to find
what is missing, or `ms-mvp-harvest-feedback` if the Product Feedback row is thin.

## Widget

When the app can show inline widgets (HTML rendered in the chat) or HTML pages, render
`${CLAUDE_PLUGIN_ROOT}/widgets/dashboard.html` instead of a long markdown table:

1. Write the data as JSON (shape below) to a temporary file.
2. Run `python3 ${CLAUDE_PLUGIN_ROOT}/widgets/render.py ${CLAUDE_PLUGIN_ROOT}/widgets/dashboard.html data.json`
   for an inline fragment, or add `--page` for a standalone page to open or share. With `--page` the
   script writes the page to `~/.mvp-activities/pages/` (or to `-o <file>.html` when that is not a
   temporary folder) and prints its absolute path: open or give exactly that path, never a `/tmp`
   path, which some apps (the GitHub Copilot app among them) cannot preview.
3. Pass the fragment as is to the inline widget tool, or give the page as a file or HTML page.
   The widget needs no server. Its buttons send the next instruction to the chat when the host
   supports it, and otherwise copy it so the user can paste it.

Without any of these, fall back to the markdown output described above. Never put information in
the widget that is not also true in the data: the widget only displays it.

Data shape:

```json
{ "today": "YYYY-MM-DD", "windowStart": "YYYY-MM-DD (optional)",
  "windowEnd": "YYYY-MM-DD (optional, with windowStart: last day of a fixed period)",
  "activities": [ { "date": "YYYY-MM-DD", "type": "...", "title": "...", "primaryTechnology": "...", "url": "..." } ] }
```
