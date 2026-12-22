---
name: ms-mvp-snapshot-metrics
description: >
  This skill should be used when the user wants to record the reach of their contributions over time
  (GitHub traffic, package downloads, view counts) so real numbers exist when logging MVP
  activities. Triggers: "snapshot my MVP metrics", "save my GitHub traffic", "set up a weekly
  metrics snapshot".
metadata:
  version: "0.10.0"
---

# Snapshot contribution metrics

Paths below that start with `${CLAUDE_PLUGIN_ROOT}` point to this plugin's folder, two levels above this SKILL.md. Where the agent does not replace the variable (GitHub Copilot, for example), use that folder instead.

The portal asks for observed numbers, and some sources forget them (GitHub keeps 14 days of traffic).
This skill records them in a local CSV so they exist on the day an activity is logged.

## Files

- Sources: `~/.mvp-activities/metrics-sources.json`

  ```json
  {
    "github": ["owner/repo"],
    "nuget": ["Package.Id"],
    "npm": ["package-name"],
    "pages": [{ "name": "My talk replay", "url": "https://www.youtube.com/watch?v=..." }]
  }
  ```

- History: `~/.mvp-activities/metrics/snapshots.csv` with columns
  `date,source,item,metric,value`.

## Steps

1. If the sources file does not exist, build it with the user: propose their public repositories,
   packages and videos found in their MVP activities (`mvp_list_activities`), and ask them to confirm.
2. Run `python3 ${CLAUDE_PLUGIN_ROOT}/skills/ms-mvp-snapshot-metrics/scripts/snapshot.py`. It records:
   - GitHub stars and forks (public API), and views and clones of the last 14 days when a GitHub
     token is available (`GITHUB_TOKEN`, or the `gh` CLI signed in; traffic needs push access);
   - NuGet total downloads and npm downloads of the last month.
3. For `pages` (videos, articles, posts), read the current view count with the available browser or
   fetch tools, then record each one with
   `python3 .../snapshot.py --add "<source>" "<item>" "<metric>" <value>`.
   Record only numbers read on the page or in analytics; skip a page whose number is not visible.
4. Report what was recorded and what failed, in a few lines.

## Schedule

Offer to run this weekly as a scheduled task (GitHub traffic is lost after 14 days, so weekly is
the safe interval). The task must run on the user's computer, since the files are there. Do not
create the scheduled task without the user's go-ahead.

## Using the numbers

When logging an activity, read `snapshots.csv` and use the latest value for that item. For GitHub
traffic, sum the 14-day windows recorded since the activity date and say it is a sum of recorded
windows.
