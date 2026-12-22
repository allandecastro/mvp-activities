---
name: ms-mvp-export-activities
description: >
  This skill should be used when the user wants a copy of their Microsoft MVP portal activities
  outside the portal. Triggers: "export my MVP activities", "back up my MVP contributions", "my MVP
  activities as Excel or CSV".
metadata:
  version: "0.11.0"
---

# Export MVP activities

## Steps

1. Ask nothing if the request is clear; otherwise default to all activities, CSV.
2. Call `mvp_export_activities` with the format and optional `from` / `to` dates (YYYY-MM-DD):
   - `csv`: opens in Excel (UTF-8 with BOM), one row per activity: date, type, title, primary
     technology, URL, High Impact, id.
   - `json`: complete portal objects, every field; use it as a backup or to reimport.
   - `markdown`: a table to paste in a page or a document.
   The file is written on the user's computer, by default in `~/.mvp-activities/exports/`.
3. Give the path and the count in one line.

## Other outputs

- **Excel workbook with formatting, counts per month or per type**: export `json`, read it, and
  build the workbook with the spreadsheet tools available in the session.
- **Contribution page for a nomination** (as a future MVP would publish it): export `json`, group
  by type, keep title, date, link and one line of impact each, and leave out private descriptions
  and anything under NDA.
- **Last 12 months only**: pass `from` as today's date minus 12 months.

When the `mvp-portal` tools are unavailable, ask the user to paste their "My Activities" list (all
pages) and produce the same output from it.
