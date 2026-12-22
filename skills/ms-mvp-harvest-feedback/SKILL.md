---
name: ms-mvp-harvest-feedback
description: >
  This skill should be used when the user wants to find product feedback they gave Microsoft by
  email and never logged on the MVP portal: threads on NDA distribution lists, PGIs, feedback
  sessions with product teams. Triggers: "find my product feedback in my mailbox", "which feedback
  did I not log", "find my PGIs".
metadata:
  version: "0.11.0"
---

# Harvest product feedback from the mailbox

Paths below that start with `${CLAUDE_PLUGIN_ROOT}` point to this plugin's folder, two levels above this SKILL.md. Where the agent does not replace the variable (GitHub Copilot, for example), use that folder instead.

The goal is product feedback: what the user told Microsoft product teams by email or in sessions,
which the MVP portal counts as Product Feedback. Requires a mail connector (Outlook or Gmail). Read
only: never send, reply, move or label anything.

## 1. Scope

- Mailboxes: the user's MVP mailbox if they have a dedicated one (search it as a shared or delegated
  mailbox when the connector allows it), plus their main mailbox.
- Period: the one the user gives; otherwise the rolling 12 months.
- Get the current portal list with `mvp_list_activities` (or a pasted list) before proposing
  anything, to compare against it.

## 2. Collect

Search, page through all results, and keep the message ids:

- Messages the user **sent** to Microsoft NDA lists (addresses at `mstechdiscussions.com`) or to
  `@microsoft.com` people.
- Threads where the user is a recipient and a Microsoft person answers them by name.
- Teams, when the Microsoft 365 connector can read it: meeting chats of PGIs, AMAs and feedback
  sessions the user took part in (their own messages there are the strongest evidence), and chats
  with product team members. Search by topic and by the user as sender; read the thread only as far
  as needed to date it and say what the feedback was about.
- PGI evidence: calendar invitations the user accepted, PGI recordings or decks sent to them,
  "PGI scheduled" messages in threads they started. Attendance must be confirmed by the user.
  An accepted invitation is not attendance: MVPs often accept both "Option 1" and "Option 2" of
  the same PGI, and accept sessions they then skip. Merge the options into one session, filter
  to the user's product areas, and propose the list as "to confirm", never as entries. Watching
  a recording afterwards is not attending.
- Invitations from product or product marketing teams to feedback sessions, previews or early
  access programs that the user accepted.
- Documentation issues reported to product teams (often logged as Content Feedback and Editing).

Out of scope: answers to other members' questions, MVP program benefits and logistics (licenses,
LinkedIn, event logistics, requests to the MVP program itself), newsletters and announcements, and
"+1" replies with no content of the user's own. Mention the large ones in one line so the user can
pull one back in (for example a long escalation about a partner service).

How to search with the Microsoft 365 connector (what worked):

- Dedicated MVP mailbox: `outlook_email_search` with `mailboxOwnerEmail`, `folderName: "Sent Items"`
  and `afterDateTime`, no `query` (refused with a date in a shared mailbox). Page by 25 until the
  last page; save results to a file and process them with `jq`, not by reading.
- Its calendar: `outlook_calendar_search` with `calendarOwnerEmail` and `query: "PGI"` over the
  period. Keep `calendarOwnerResponse == "accepted"` and not cancelled. Expect hundreds of
  invitations; most were never answered.
- Main mailbox: `sender` set to the user's address with a `query` such as "feedback microsoft.com",
  then read the subjects. Previews and early access programs often run from the main mailbox.
- Read a thread only to date it, count the user's messages and see whether Microsoft answered.

## 3. Group

One entry per topic, not per message:

- Normalize subjects (strip Re:, RE:, TR:, FW:, [EXTERNAL]) and merge threads on the same topic.
- For each topic record: first and last date, messages sent by the user, Microsoft people who
  answered, outcome if visible (PGI scheduled, doc updated, bug acknowledged).
- Drop: logistics, thank-you notes, out-of-office, newsletters, topics where the user only read.

## 4. Classify

| Situation | Type |
|---|---|
| User raised an issue, a gap or a request to a product group | Product Feedback |
| User attended a PGI, an AMA with product leaders or a feedback session | Product Feedback (one entry per session) |
| User tested a preview or early access feature and sent feedback | Product Feedback |
| User reported or fixed documentation | Content Feedback and Editing |

Date to log: the user's first substantive message on the topic, or the PGI date.

## Granularity

Not every thread deserves its own entry. Propose:

- **One entry each** for substantial feedback: a thread the user started with a clear problem or
  proposal and an answer or action from the product team, a PGI, an AMA, a feedback session.
- **One grouped entry per product area and quarter** for small items (a quick doc question, a
  one-line report): for example "Dataverse developer documentation feedback, Q3 2026 (3 threads)".
- Before proposing a grouped entry, open each thread in it and keep only the user's own feedback.
  A reply that answers another member, or a question about sharing a survey, is not feedback: in
  a real run, two of three threads in a grouped entry were dropped this way and the entry became
  a single-topic one. Do the same check on every entry before the preview.

Show the proposal and let the user change it; never decide alone.

## 5. Deduplicate against the portal

For each topic, compare with existing entries: same product area and a date within about 45 days,
similar title, or an entry that clearly covers the same thread or session. Mark each topic
**new**, **already logged** (name the entry) or **maybe logged** (name the candidate). Never drop a
"maybe" silently: ask.

## 6. Present and confirm

Show one table: topic, dates, proposed type, date to log, evidence (for example "4 messages sent,
answered by the PM"), status. Ask which ones to log. Then log them one at a time with the
`ms-mvp-log-activity` skill, which runs its own duplicate check and asks for approval again.

## Follow-ups on threads without an answer

Only on the user's request. For each thread the user started, check the replies (search the MVP
mailbox by subject with `brief`), and keep only threads with no answer from Microsoft. Before
proposing a bump, check that it still makes sense: open the public page the thread is about and
look at its "Last updated" date and text. If the page now says what the user asked for, the thread
needs a thank-you, not a bump. Skip threads the user already followed up on recently, and threads
covered by a newer message. Write each bump short, in the user's voice, with one new fact that shows
why the question still matters.

The Microsoft 365 connector creates reply drafts only in the signed-in mailbox: a message id from a
delegated or shared mailbox (the MVP mailbox) fails with NOT_FOUND. In that case give the texts to
paste with "Reply all" in that mailbox, and say which thread each one answers. Never send anything
yourself without an explicit yes for that exact message.

## NDA

Treat everything read in the mailbox as NDA by default, even a thread that only discusses public
pages: the exchange itself (the list it went to, who answered, what was promised, follow-ups,
whether anyone answered) is private. Public fields may only carry what a public source shows (a
Learn page, a published blog post, a GitHub issue), and say nothing more than that source does.
Private description: the list or session, dates of follow-ups, Microsoft contacts, outcome.
Never put NDA details in the public description, the title or the URL. When a feature name in the
thread is not on any public page yet, flag it to the user before the preview.

Default `confidential_terms` for any mailbox item: "NDA", "mstechdiscussions", the distribution list
address and display name (for example "Microsoft DL Power Apps"), "distribution list", the names of
the Microsoft people in the thread, plus the thread's own unreleased feature names. Collect the confidential
terms of each thread (feature names, codenames, people) while reading it and hand them to
`ms-mvp-log-activity`, which passes them to the server as `confidential_terms`. When no public URL exists,
use the most relevant public page (product documentation) and say so in the private description.

## Widget

When the app can show inline widgets (HTML rendered in the chat) or HTML pages, render
`${CLAUDE_PLUGIN_ROOT}/widgets/candidates.html` instead of a long markdown table:

1. Write the data as JSON (shape below) to a temporary file.
2. Run `python3 ${CLAUDE_PLUGIN_ROOT}/widgets/render.py ${CLAUDE_PLUGIN_ROOT}/widgets/candidates.html data.json`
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
{ "items": [ { "topic": "...", "type": "...", "dateToLog": "YYYY-MM-DD", "evidence": "...",
  "status": "new | maybe | logged", "existing": "portal entry it may match (optional)" } ] }
```
