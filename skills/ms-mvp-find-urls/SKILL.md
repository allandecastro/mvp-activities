---
name: ms-mvp-find-urls
description: >
  This skill should be used when the user needs a public link or proof for an MVP activity, or when
  an activity to log has no URL. Triggers: "find the URL of my session", "where is the page of my
  talk", "find the Learn link of my article".
metadata:
  version: "0.11.0"
---

# Find URLs for MVP activities

Paths below that start with `${CLAUDE_PLUGIN_ROOT}` point to this plugin's folder, two levels above this SKILL.md. Where the agent does not replace the variable (GitHub Copilot, for example), use that folder instead.

Find the best public URL for each contribution, plus the facts the portal form needs that the page
can confirm (exact title, date, event, co-speakers).

## Order of preference

Pick the first that exists and is public:

1. **Talks**: the official session page in the event programme → the event page on the speaker's
   Sessionize or Run.Events profile → the speaker's own recap post (LinkedIn, blog) → the recording →
   the repository used in the demo.
2. **Learn and documentation**: the published Learn page (for the Architecture Center, the
   "What's new" page links each new article) → the merged pull request. Microsoft Learn announced
   on 23 Sep 2026 that it retires most public product documentation repositories by the end of
   December 2026 (MicrosoftDocs/powerapps-docs already returns 404 signed out); a retired repo shows
   nothing, pull requests and issues included, while personal forks stay public. So use the Learn
   page as the URL, and put the PR or issue number and the fork commit link in the private
   description. To check that a contribution was published, open the live Learn page (not a cached
   copy) and compare its "Last updated" date and text with the commit.
3. **Blog, video, podcast**: the canonical post or episode URL, not a shortener or a social share.
4. **Code**: the repository, or the package page (NuGet, npm) when the package is the deliverable.
5. **Product feedback**: the GitHub issue or discussion; for private sessions with Microsoft, no
   public URL exists: use the related public page and explain in the private description.

## How to search

- Search with the exact title in quotes, then with "<speaker name> <event> <year>".
- Conference catalogues often sit in apps that search engines do not index. When the official page
  cannot be found, say so and use the next option instead of guessing a URL.
- Speaker profiles list past engagements with event, date and venue: read them to confirm the
  exact session title and date (Run.Events "past-speaking-engagements", Sessionize profile).
- For LinkedIn URLs, decode the post date with
  `python3 ${CLAUDE_PLUGIN_ROOT}/skills/ms-mvp-review-activities/scripts/linkedin_date.py <url>`.
- Open every URL you propose to check it loads and names the user. Never build a URL by editing
  another one; never fabricate a session or post id.

## Output

One line per activity: activity, best URL, what the page confirms (title, date, event), and the
fallback used if the official page was not found. Mark anything not confirmed as "to check".
Copy the exact title from the page when it differs from the user's wording, keeping its language.
