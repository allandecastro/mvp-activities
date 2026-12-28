---
name: ms-mvp-wrapped
description: >
  This skill should be used when the user wants a "Wrapped" style recap of their MVP year to post on
  LinkedIn: a carousel (PDF document post) built from the activities logged on the MVP portal.
  Triggers: "make my MVP Wrapped", "LinkedIn carousel of my MVP year", "year in review carousel".
metadata:
  version: "0.15.0"
---

# MVP Wrapped carousel

Paths below that start with `${CLAUDE_PLUGIN_ROOT}` point to this plugin's folder, two levels above this SKILL.md. Where the agent does not replace the variable (GitHub Copilot, for example), use that folder instead.

Build a LinkedIn carousel (one PDF, slides of 1080 x 1350 px, the 4:5 portrait format) that sums up
the user's MVP year in the style of a "Wrapped" recap: one big number or fact per slide.

Every number on a slide comes from the portal or from the user. Never estimate, round up or invent a
figure, an audience size or a view count.

## 1. Settle the scope (one question round)

Ask, in one round, only what the user has not already said:

- **Period**, one of two:
  - **Calendar year** (default: the current year), 1 January to 31 December. The cover says "My year
    in the community".
  - **MVP year**, 1 April to 31 March, the period the annual review counts. The cover says "My MVP
    year 2025-26". Suggest the last one that ended, and take its dates from
    `python3 ${CLAUDE_PLUGIN_ROOT}/skills/ms-mvp-review-activities/scripts/review_period.py previous`
    (or `current`, or `2025-2026`): use its `from` and `to`.

  Do not offer the rolling 12 months: they touch 13 calendar months, so the week by week slide is
  left out. For a year still in progress, say that the recap is partial: every slide stops at
  today. Entries dated later are left out and listed under `after_today` in the script's summary: show
  them to the user, since each one is either planned or logged with a wrong date.
- **Name and category** for the cover: suggest the name from `mvp_status` and their award category.
- **Language** of the slides: `en` or `fr`.
- **MVP brand kit folder**: the "MVP Program Brand Kit" the user downloaded from the MVP program
  (their own copy: never download it, copy it into the plugin or commit it).
  The plugin does not ship it: the logo guide is confidential and the logo is licensed to each MVP.
  Without it, the carousel is built with the same colors and no logo.
- **Cover**: the profile photo (the one on their public MVP profile, saved as a file, or any photo
  they give) and their country (ISO code: FR, PT, BR, IN...) for the small flag next to their name.
  Every country flag is bundled (flag-icons, MIT); `--flag FILE` overrides it.
- **Optional slides**: offer them as a list to pick from, none by default (step 3 has the details):
  the year at a glance, talks with their event and month, guest appearances, a series with its topics,
  most read posts, merged pull requests per project, trips on a map. Suggest first the ones their activities fit.
- **Optional**: a LinkedIn handle, two or three highlights to feature, and figures they know for sure (for example "110 speakers at the conference I co-organize").

## 2. Get the activities

Call `mvp_list_activities` with `from` and `to` set to the period, `limit` 1000 and `details=true`
(without it there is no technology area, and the "Top technology" slide is left out). Save the JSON it
returns to `activities.json` in the working directory. If nothing is logged in the period, say so and
offer `ms-mvp-review-activities` to find what is missing before building a recap.

Before building, point out anything that would make the recap wrong, and offer to fix it on the portal
first (with `ms-mvp-log-activity`, update section); build anyway if the user prefers:

- talks without the event in the title (the talks slide reads the event from a "(EVENT 2026)"
  suffix; until fixed, pass the events in `extra.json`);
- placeholders such as "[X]" in a title or a description (descriptions come with `raw=true`);
- entries the MVP program created (`editable=false`) for an event the user also logged: the script
  counts them once, say so;
- activities that are not what their type says (a booth or hub logged as a talk): ask whether they
  count as talks. If not, and the user does not want to change the portal, remove the `type` of that
  entry in `activities.json`: it stays in the total only.
- open source entries whose title does not start with the project name: the slide shows the start of
  the title.

Pass the user's time zone with `--tz` (for example `Europe/Paris`) when the list holds raw portal
dates, so a 27 May talk does not land on 26 May.

## 3. Write the extras file (what the user gave, and event names read from their titles)

`extra.json`, every key optional:

```json
{
  "highlights": ["Talk or project title", "..."],
  "stats": [{"value": "120", "label": "attendees at the user group I run"}],
  "events": ["Conference A", "Conference B"],
  "thanks": "One line of thanks in the user's words",
  "credit": true,
  "next": "Closing line, e.g. See you in 2027"
}
```

Without `highlights`, the script uses activities flagged High Impact (up to three) or skips the slide.

### Optional slides

Add only the keys of the slides the user picked. Without them, the carousel does not change.

```json
{
  "glance": [{"label": "Webinars", "value": 18}, {"label": "Blog posts", "value": 17}],
  "talk_months": true,
  "appearances": [{"title": "Episode or panel title", "detail": "Show, with whom, month"}],
  "series": [{"label": "episodes of my webinar", "value": 18, "topics": ["Permissions", "Search"]}],
  "posts": {"views": 5200, "top": [{"title": "Post title", "views": 2100}]},
  "pull_requests": [{"project": "Project A", "merged": 12}, {"project": "Project B", "merged": 7}],
  "pull_requests_own": 40,
  "travel": {
    "home": {"city": "Lyon", "country": "FR"},
    "unit": "km",
    "trips": [
      {"city": "Prague", "country": "CZ"},
      {"city": "Portland", "country": "US", "region": "Oregon"},
      {"stops": [{"city": "Oslo", "country": "NO"}, {"city": "Stockholm", "country": "SE"}]}
    ]
  }
}
```

- `glance`: up to six counts, in the user's order, that say what is behind the total. Count them from
  the activities and show them to the user first. Never put product feedback topics in a label.
- `talk_months`: the talks slide lists each event with its month instead of the names only, for up to
  six events. When the titles do not carry the event, give it in `events` as
  `{"name": "Conference A", "month": 4}`. `events` replaces the whole list, so give every event, not
  only the missing one. Before building, check that each talk has its event: a talk without one is
  counted in the total but its event does not show.
- `appearances`: podcasts, panels and videos where the user was a guest, not the host. The number is
  the length of the list, and the first four are shown.
- `series`: one slide per series (webinar, podcast, newsletter) with up to twelve topics, on five
  lines at most: keep them short. Count only the sessions the user took part in.
- `posts`: up to five posts, sorted by views, and the total on top if `views` is set. Take the figures
  from the statistics of the user's blog, for the period, and only if the user gives them or gives you
  access. Leave `views` out if the total covers anything else (the home page, older posts).
- `pull_requests`: merged pull requests per project. The slide does the sum: with more than six
  projects, it shows the first five and groups the rest. Count them with this script, which only reads:

  ```
  python3 ${CLAUDE_PLUGIN_ROOT}/skills/ms-mvp-wrapped/scripts/github_pull_requests.py --from 2026-01-01 --to 2026-12-31
  ```

  - It uses `GITHUB_TOKEN`, or the `gh` CLI when it is signed in, and counts for that account. Without
    either, add `--user LOGIN`: the public API needs no account, but allows fewer calls. Ask the user
    for their GitHub name; never ask for a token in the chat. When the account is not the user's
    (`user` in the result), run it again with `--user`.
  - Only public repositories are counted, by merge date. The result keeps apart `others` (projects of
    other people) and `own` (the user's account). Ask whether some organizations are theirs too, and add
    `--own ORGANIZATION` for each.
  - Show both lists to the user before building, and ask what they want on the slide. Suggest the
    projects of others in `pull_requests`, with the total of their own in `pull_requests_own` (a line
    under the number). If they only have their own projects, put these in `pull_requests`.
  - If the script stops, say why and offer the same search on GitHub, for the user to read:
    `https://github.com/search?type=pullrequests&q=author:USER+is:pr+is:public+is:merged+merged:2026-01-01..2026-12-31`
    (`-user:USER` leaves their own repositories out). Never estimate the number.
- `travel`: two slides, the distance traveled and a map centered on the user's home city. The portal has
  no city, so propose the list yourself from the events (in-person ones, in the period, up to today),
  then show it to the user as a table of trips, cities and countries, and **wait for their yes before
  building**: they know which events were online, and which ones they made in the same journey.
  - Ask for the home city, and say that its name appears on the slides. A bigger city nearby works too.
  - One entry per journey there and back. Several cities in one journey go in `stops`, in order. A city
    visited twice in the year is listed twice. Leave out the events in the home city.
  - `country` is the two-letter ISO code. The script stops when a city is unknown, or when there are two
    in the country: add `region` (the script lists them), or `lat` and `lon`. Take these from the city's
    page, never from memory. The name on the map is the one you write, so use the language of the slides.
  - `unit` is `km` (default) or `mi`. Distances are straight lines between city centres, rounded, and the
    slide says so. Do not replace them with flight distances.
  - When seven cities or more are close to home and others are far, a third slide zooms in on the close ones. If
    the summary has `map_cities_without_name`, the map had no room for these names: tell the user.

Figures are whole numbers without separators (`2100`, not `"2,100"`): the script stops on anything
else. Long names are cut to fit: shorten them in `extra.json` when the cut reads badly.

### Slides of the user's own figures

`stats` gives one "In numbers" slide of up to six cards. To give a set of figures its own slide, use
`stat_slides`, one slide per group, in order:

```json
"stat_slides": [
  {"label": "Community Summit 2026, which I co-organize", "bg": "b13",
   "hero": [{"value": "110", "label": "speakers"}, {"value": "75", "label": "sessions"}]},
  {"label": "Community", "hero": {"value": "12K", "label": "readers"},
   "stats": [{"value": "40", "label": "posts"}],
   "bars": {"caption": "Posts per month", "values": [3, 8, 4, 10, 13, 24, 18, 12, 20, 14, 11, 3]}}
]
```

The carousel credits the project with a small "Get yours at github.com/allandecastro/mvp-activities"
line at the bottom of every slide, next to the page number, cover included (the logo sits higher
to keep its clear space). It is on by default. Tell the user it is there when you deliver the PDF, and set `"credit": false` in
`extra.json` if they want it removed.

`hero` is one big figure (or two side by side), `stats` up to three smaller cards below it, `bars` a
small monthly chart that highlights the highest value, `bg` one of `bb`, `b13`, `db`. Every figure
still comes from the user, never from an estimate. A group with two figures only reads better as
two heroes than as two cards.

## 4. Build

```bash
python3 ${CLAUDE_PLUGIN_ROOT}/skills/ms-mvp-wrapped/scripts/build_carousel.py activities.json \
  --from 2026-01-01 --to 2026-12-31 --name "First Last" --category "Business Applications" \
  --handle "/in/handle" --extra extra.json --brand-kit "/path/to/MVP Program Brand Kit" --lang en \
  --photo photo.jpg --country FR \
  -o mvp-wrapped-2026.pdf --png slides
```

For an MVP year: `--from 2025-04-01 --to 2026-03-31` and `-o mvp-wrapped-2025-26.pdf`.

It prints a JSON summary (slides kept, paths). Slides without data are left out: no talks, no talks
slide. The "This year, I was" slide names the main kind of contribution (The Speaker, The Builder, The
Writer, The Product Shaper, The Connector) and adds a second one when it weighs too ("The Speaker &
Builder"), with the real counts. Set `"archetype_title"` in `extra.json` to choose the title, or
`"archetype": false` to drop the slide. Product feedback appears as a count only, with a line saying the details stay under NDA: never
add titles, product names or anything from private descriptions to any slide.

If it exits with code 3 (no Chrome, Edge or Chromium where the script runs), send the HTML file it
wrote and tell the user to open it in Chrome or Edge, then Print, Save as PDF, margins None, with
background graphics on.

## Design and logo rules

The slides follow the MVP brand: the MVP blues (Blue 13, Blue, Dark Blue, Blue Black), Off White and
Warm White for light slides, orange only as an accent, thin line art, rounded cards, and Selawik
(Microsoft's open Segoe-compatible font, bundled under the SIL Open Font License).

The MVP logo guide allows the logo in the MVP's own tech-related social posts, with these
conditions, which the script applies and which must not be undone:

- the logo PNG is used exactly as provided (no recolor, crop of the mark, effect or animation), on
  a background of the exact color it was made for (Blue 13 on the cover, Blue Black at the end);
- it sits on the first and last slides only, apart from numbers and other graphics, with its clear
  space, and never below 60 px high;
- the MVP's name is always more prominent than the logo;
- the last slide carries the trademark line "Microsoft is a registered trademark of Microsoft
  Corporation in the United States and/or other countries.";
- no Microsoft corporate logo, and nothing that suggests Microsoft made or endorses the post.
- the flag stays next to the name, away from the logo: the guide forbids adapting the logo to
  suggest a national affiliation.

## 5. Check, then deliver

Look at every PNG before sending (Read the images): text cut off, a label that wraps badly, a slide
that says little. Fix by trimming titles in `extra.json` or dropping a weak highlight, then rebuild.

Send the PDF (and the PNGs if the user wants images). Then draft the post that goes with it: three to
five short lines in the user's voice, no hashtag wall (two or three at most), and run it through
`ms-mvp-check-writing` before showing it. Do not post anything: the user uploads the PDF to LinkedIn
as a document post.
