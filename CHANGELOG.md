# Changelog

Changes that users will notice, newest first. Versions before 0.13.0 are not listed.

## Unreleased

### New

- Logging from a GitHub link: a public repository, release, pull request or issue. The agent gets its date, its facts
  and the type to suggest, and tells you what to check, such as a pull request that is not merged.

## 0.15.0 - 2026-12-28

### New

- Wrapped: the merged pull requests are counted on GitHub for you, with the `gh` CLI, a `GITHUB_TOKEN` or
  the public API without an account. Your own projects are counted apart from those of others.
- Reviews: your public repositories, releases, merged pull requests and issues on GitHub are listed and compared
  with the portal, to show what may be missing.

### Fixed

- Wrapped: a long category on the cover no longer runs under the MVP logo.
- Wrapped: with more than six open source projects, the slide says how many are not listed.
- Wrapped: the comma of a big number no longer touches the text below.

## 0.14.0 - 2026-12-28

### New

- Wrapped: optional slides to pick from: the year at a glance, talks with their event and month, guest
  appearances, a series with its topics, most read posts, and merged pull requests per project.
  Contributed by [@sympmarc](https://github.com/sympmarc) in
  [#8](https://github.com/allandecastro/mvp-activities/pull/8).
- Wrapped: your trips of the year, with the distance traveled and a map centered on your home city.
  The agent proposes the cities from your events and you confirm them. Inspired by the "Speaking
  Wrapped" of Lindsay Shelton.
- Dashboard for an MVP contribution period (1 April to 31 March), or for your own dates. A period in
  progress is counted up to today. The rolling 12 months stay the default. Reviews of a fixed period
  now show the dashboard too. Contributed by [@sympmarc](https://github.com/sympmarc) in
  [#7](https://github.com/allandecastro/mvp-activities/pull/7).

### Fixed

- Wrapped: on the busiest month slide, the tallest bars were cut and looked the same height.

## 0.13.1 - 2026-12-27

### Fixed

- Wrapped for a year in progress: entries dated after today no longer count in the totals and slides.
  The agent lists them, in case a date is wrong.
- Wrapped: "today" follows the time zone you give, not the one of the computer.

## 0.13.0 - 2026-12-27

### New

- Reviews by MVP contribution period (1 April to 31 March), or for your own dates. The rolling 12
  months stay the default. Contributed by [@sympmarc](https://github.com/sympmarc) in
  [#1](https://github.com/allandecastro/mvp-activities/pull/1).
- Wrapped for a calendar year or an MVP year. For a year in progress, the averages stop at today.

### Fixed

- The Wrapped left out talks at third-party events, videos and event organizer roles.
- The "Top technology" slide was missing when following the skill.
- Reviews read the whole activity list, so an entry logged with the wrong year is found instead of
  being reported as missing.
