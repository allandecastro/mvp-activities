---
name: ms-mvp-dashboard
description: >
  This skill should be used when the user wants to see their Microsoft MVP activities visually.
  Triggers: "show my MVP dashboard", "visualize my contributions", "how is my MVP year looking".
metadata:
  version: "0.11.0"
---

# MVP activities dashboard

Paths below that start with `${CLAUDE_PLUGIN_ROOT}` point to this plugin's folder, two levels above this SKILL.md. Where the agent does not replace the variable (GitHub Copilot, for example), use that folder instead.

Render a read-only overview of the activities with the visual tools of the current app. No server
is needed for the rendering; the data comes from `mvp_list_activities` or a pasted list.

## Data

1. Get the activities: `mvp_list_activities` with `details=true` (the list alone has no technology
   areas or URLs; `details` reads each activity, which takes a few seconds), or the user's pasted
   "My Activities" list. Without technology areas, say so rather than showing an empty breakdown.
2. Window: the rolling 12 months ending today, unless the user gives a start date.
3. The widget computes the figures itself. Without the widget, compute with code, not by eye:
   - count per month (every month of the window, zeros included) and per activity type;
   - count per primary technology area;
   - activities leaving the window in the next 30 days;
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
  "activities": [ { "date": "YYYY-MM-DD", "type": "...", "title": "...", "primaryTechnology": "...", "url": "..." } ] }
```
