<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
    <img src="assets/logo-light.svg" width="420" alt="mvp-activities">
  </picture>
</h1>

<p align="center">
  <strong>Agent skills and a local MCP server to keep your Microsoft MVP portal activities complete and accurate.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-0.15.0-0078D4?style=for-the-badge" alt="Version">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-2EA043?style=for-the-badge" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/community-not%20affiliated%20with%20Microsoft-6E7781?style=for-the-badge" alt="Community project">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Claude-Code%20%7C%20Desktop%20%7C%20Cowork-D97757?style=for-the-badge" alt="Claude">
  <img src="https://img.shields.io/badge/GitHub%20Copilot-CLI%20%7C%20VS%20Code-000000?style=for-the-badge&logo=githubcopilot&logoColor=white" alt="GitHub Copilot">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-18%2B-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js">
  <img src="https://img.shields.io/badge/MCP-local%20server-5A5A5A?style=for-the-badge" alt="MCP">
  <img src="https://img.shields.io/badge/Agent%20Skills-11-0078D4?style=for-the-badge" alt="Agent Skills">
</p>

<p align="center">
  <a href="#what-it-does">Features</a> &bull;
  <a href="#mvp-wrapped">MVP Wrapped</a> &bull;
  <a href="#install">Install</a> &bull;
  <a href="#first-run">First run</a> &bull;
  <a href="#safeguards">Safeguards</a> &bull;
  <a href="#disclaimer">Disclaimer</a>
</p>

---

Log a contribution from a link, review your last 12 months, find the product feedback you never
logged, export everything, and build a "Wrapped" recap of your year. Every entry is shown to you
before it is sent.

> [!WARNING]
> **Community project, not affiliated with Microsoft.** It is not made, endorsed or supported by
> Microsoft or by the Microsoft MVP program. It uses the internal API of the mvp.microsoft.com
> site, which is undocumented and can change or stop working at any time.
> Please read the [disclaimer](#disclaimer) before you use it.

---

## What it does

| Skill | What it does |
|---|---|
| **ms-mvp-connect** | Connects to the portal: a browser window opens, you sign in yourself, and the session is then renewed silently |
| **ms-mvp-log-activity** | Turns a link (post, session, GitHub repository, release, pull request or issue, Learn article, feedback thread) into a complete portal entry, checks for duplicates, shows it, and sends it only after your OK |
| **ms-mvp-review-activities** | Reviews your activities over the rolling 12 months, an MVP contribution period (1 April to 31 March) or your own dates: what is missing, wrong dates or types, duplicates, dead links. Compares the portal with your public GitHub: repositories, releases, merged pull requests, issues. Also works on a future MVP's contribution list |
| **ms-mvp-harvest-feedback** | Finds the product feedback you gave Microsoft by email (NDA threads, PGIs, feedback sessions) that you never logged, grouped by topic and compared with the portal |
| **ms-mvp-find-urls** | Finds the best public link for an activity and confirms its exact title and date |
| **ms-mvp-check-writing** | Reviews a description, nomination text or abstract for wording that reads as generated or claims nothing supports |
| **ms-mvp-update-profile** | Reviews your MVP profile (headline, biography, links) against what you do now |
| **ms-mvp-wrapped** | Builds a "Wrapped" LinkedIn carousel (PDF) of your year from the activities you logged |
| **ms-mvp-snapshot-metrics** | Records GitHub traffic, package downloads and view counts over time, so you have real numbers when logging |
| **ms-mvp-dashboard** | Shows your activities by month, type and technology, with empty months and what leaves the window soon. Rolling 12 months, an MVP contribution period or your own dates |
| **ms-mvp-export-activities** | Exports your activities to CSV, JSON or Markdown |

The skills also work without the portal connection: they then give you every field ready to paste
into the portal form.

---

## MVP Wrapped

**ms-mvp-wrapped** turns the activities you logged on the portal into a "Wrapped" recap of your year:
a LinkedIn carousel (one PDF, 1080 x 1350 px slides) with one figure or fact per slide. Every figure
comes from the portal or from you: the skill never estimates a number.

<p align="center">
  <img src="docs/wrapped-example/01-cover.png" width="30%" alt="Cover">
  <img src="docs/wrapped-example/02-contributions.png" width="30%" alt="Contributions">
  <img src="docs/wrapped-example/04-weeks.png" width="30%" alt="The year, week by week">
</p>
<p align="center">
  <img src="docs/wrapped-example/05-talks.png" width="30%" alt="Talks">
  <img src="docs/wrapped-example/06-travel.png" width="30%" alt="Distance traveled">
  <img src="docs/wrapped-example/07-map.png" width="30%" alt="Map of the trips">
</p>
<p align="center">
  <img src="docs/wrapped-example/11-open-source.png" width="30%" alt="Open source projects">
  <img src="docs/wrapped-example/12-pull-requests.png" width="30%" alt="Merged pull requests">
  <img src="docs/wrapped-example/17-profile.png" width="30%" alt="This year, I was">
</p>
<p align="center"><sub>The 2026 of Jane Doe, who does not exist: 9 of 19 slides, with <a href="docs/wrapped-example/data">invented data</a> and without the MVP logo. <a href="docs/wrapped-example/mvp-wrapped-2026-example.pdf">See the full carousel (PDF)</a></sub></p>

### Make yours

Ask your agent: *"Make my MVP Wrapped for 2026"*. It asks, in one round:

| Question | Default |
|---|---|
| Period: calendar year (January to December), or your MVP year (1 April to 31 March) | Current calendar year |
| Language of the slides | English (`en`), French (`fr`) also available |
| Your profile photo and your country, for the cover and its flag | No photo, no flag |
| The folder of your *MVP Program Brand Kit*, for the logo | No logo |
| Optional slides (see below) | None |
| Optional: highlights to feature, and figures you know for sure | Taken from your activities |

Before building, the agent points out what would make the recap wrong (a talk without its event in
the title, a placeholder left in a description, an event logged both by you and by the MVP program) and offers to
fix it on the portal first. It then checks every slide and drafts the LinkedIn post that goes with
the carousel. It never posts anything: you upload the PDF to LinkedIn as a document post.

### What is on the slides

Cover, total and monthly average, the year week by week, talks and the events you spoke at, content,
open source projects, product feedback (a count only: the details stay under NDA), community roles,
busiest month, "This year, I was" (your main kind of contribution, with the real counts), highlights,
and a thank-you slide. A slide without data is left out.

You can add these optional slides. The agent offers them, and none is added unless you pick it:

| Slide | Key in `extra.json` |
|---|---|
| The year at a glance: what is behind the total | `glance` |
| Talks with their event and month, instead of the event names only | `talk_months` |
| Guest appearances: podcasts, panels, videos | `appearances` |
| A webinar or podcast series, with its topics | `series` |
| Your most read posts, with their views | `posts` |
| Your trips: the distance traveled, and a map from your home city | `travel` |
| Your merged pull requests, per project, counted on GitHub for you | `pull_requests` |

The distances of the trips are straight lines between city centers. The borders and the list of cities come
from [Natural Earth](https://www.naturalearthdata.com/) (public domain) and ship with the plugin: nothing is
sent to a map service.

### Customize

Ask the agent in your own words, or edit the `extra.json` file it writes. Every key is optional:

| Key | What it does |
|---|---|
| `highlights` | Up to three titles for the Highlights slide (default: activities flagged High Impact) |
| `events` | The events shown on the talks slide, when titles do not carry them |
| `stats` | Figures you know for sure, on one "In numbers" slide |
| `stat_slides` | Extra slides of your own figures, one per group (a big number, cards, bars) |
| `archetype_title` | Your own title for "This year, I was", or `"archetype": false` to drop the slide |
| `thanks`, `next` | The thank-you line and the closing line |
| `credit` | `false` removes the "Get yours at" line |

### Logo and brand kit

**The MVP logo is not included.** It is licensed to each MVP. To have it on your Wrapped, use your
own copy of the *MVP Program Brand Kit* that the MVP program provides, and give the agent the path of
its folder when it asks. It stays on your computer: the plugin downloads nothing, and the kit must
never be added to this repository. Without it, the carousel uses the same colors, with no logo. With
it, the skill follows the logo guide: the logo only on the first and last slides, with its clear
space, and the trademark line on the last slide.

### Credit

Each carousel carries a small credit, "Get yours at github.com/allandecastro/mvp-activities", at the
bottom of every slide. To remove it, ask your agent for a Wrapped without the credit, or put
`"credit": false` in `extra.json`.

---

## How it works

```mermaid
flowchart TB
  you([You])
  agent([Your agent])
  subgraph docker [Docker on this computer]
    server["mvp-portal server<br/>token in mvp-data"]
    subgraph browser [Browser container]
      screen["Screen<br/>Xvfb + VNC"] --- chromium["Chromium<br/>session in browser-profile"]
      relay["Relay :9222"] --> chromium
    end
    server -- "DevTools<br/>browser:9222" --> relay
  end
  you -- "web page :6080<br/>or VNC :5900" --> screen
  agent -- "MCP, stdio" --> server
  agent -. "MCP, stdio" .-> hostserver["mvp-portal server<br/>on your computer"]
  hostserver -. "127.0.0.1:9222<br/>docker-compose.host.yml" .-> relay
  chromium -- "Microsoft sign-in" --> portal[(MVP portal)]
  server -- "portal API, token" --> portal
  hostserver -. "portal API, token" .-> portal
```

- The **skills** tell the agent how to do each job well: which fields the portal expects, how to
  write a title, when to ask you.
- The **mvp-portal server** runs on your computer (Node.js, no dependencies). It is the only part
  that talks to the portal, and it refuses to send anything you have not approved.
- **Your sign-in** happens in a browser window that you control. The agent never sees your password.

---

## Install

### Claude Code

```
/plugin marketplace add allandecastro/mvp-activities
/plugin install mvp-activities@mvp-activities
```

### Claude desktop and Cowork

Zip the content of the repository (the files, not the enclosing folder), name the archive
`mvp-activities.plugin`, and open it in the app:

```
git clone https://github.com/allandecastro/mvp-activities && cd mvp-activities
zip -r ../mvp-activities.plugin . -x ".git/*"
```

### GitHub Copilot CLI

```
copilot plugin marketplace add allandecastro/mvp-activities
copilot plugin install mvp-activities@mvp-activities
```

### VS Code (Copilot agent mode)

Add this repository from **Customize** in the Chat view (Agent Plugins).

> [!NOTE]
> The repository carries one manifest per family of tools: `.claude-plugin/` for Claude, and
> `plugin.json` with `mcp.json` at the root ([Agent Plugins 1.0](https://agent-plugins.org/)) for
> GitHub Copilot. The skills and the server are the same.

### Docker (optional)

The plugin does not need Docker: without it, the sign-in opens in a window of Edge or Chrome on
your computer. Use Docker when the browser cannot run where the server runs (a home server, your
own agent harness). The browser container then shows its screen two ways, both on this computer
only and both behind the same password: a web page, `http://localhost:6080/vnc.html`, or a desktop
VNC client on `localhost:5900` (on a Mac, Finder, Cmd+K, `vnc://localhost:5900` opens Screen
Sharing).

How the pieces connect:

```mermaid
flowchart LR
  you([You]) -- "web page :6080<br/>or VNC :5900" --> screen
  agent([Your agent]) -- "MCP, stdio" --> server
  agent -. "MCP, stdio" .-> hostserver
  subgraph docker [Docker on this computer]
    server["mvp-portal server<br/>token in mvp-data"] -- "DevTools<br/>browser:9222" --> relay
    subgraph browser [Browser container]
      screen["Screen<br/>Xvfb + VNC"] --- chromium
      relay["Relay :9222"] --> chromium["Chromium<br/>session in browser-profile"]
    end
  end
  hostserver["mvp-portal server<br/>on your computer"] -. "127.0.0.1:9222<br/>docker-compose.host.yml" .-> relay
  chromium -- "Microsoft sign-in" --> portal[(MVP portal)]
  server -- "portal API, token" --> portal
  hostserver -. "portal API, token" .-> portal
```

- **The goal**: the browser that holds your Microsoft session runs in a container, so the plugin
  works where no browser window can open, and the session survives restarts in its own volume.
- **The DevTools link** (the relay on port 9222): Chromium only accepts DevTools connections from
  inside its own container, so a relay forwards port 9222 to it. The server uses this link to open
  the sign-in page and read the token once you are signed in, then calls the portal API itself.
  The port stays on Docker's private network, unless `docker-compose.host.yml` publishes it on
  `127.0.0.1` for a server that runs on your computer (dotted lines).
- **The screen** (ports 6080 and 5900): the only place you type anything. Your password and codes go
  to Microsoft in that browser, never through the agent.

The browser image is about 1.5 GB (Chromium and its libraries), built on your computer the first
time. The first sign-in from the container is a new device for Microsoft, so expect a multi-factor
prompt. The container's browser cannot use passkeys, Windows Hello or security keys: when Microsoft
offers one, choose "Other ways to sign in" and use your password with the Authenticator app or a
code, otherwise the sign-in ends on error AADSTS9002313. Pick a password of up to 8 characters for that page (VNC limit), then start the browser
once:

```
MVP_VNC_PASSWORD=... docker compose up -d browser
```

On Windows (PowerShell), set the variable first: `$env:MVP_VNC_PASSWORD = "..."`, then run
`docker compose up -d browser`. Windows has no built-in VNC client: use the web page, or install
one.

**Browser in Docker, server as usual.** Publish the browser's DevTools port on this computer only,
and tell the plugin's server where it is (in the environment your agent starts from):

```
MVP_VNC_PASSWORD=... docker compose -f docker-compose.yml -f docker-compose.host.yml up -d browser
export MVP_BROWSER_CDP_URL=http://127.0.0.1:9222
export MVP_BROWSER_VIEW_URL=http://localhost:6080/vnc.html
```

On Windows, `setx MVP_BROWSER_CDP_URL http://127.0.0.1:9222` (and the same for
`MVP_BROWSER_VIEW_URL`), then restart the app your agent runs in.

**Server in Docker too.** Add the server to your agent's MCP configuration instead of the plugin's
built-in one (keep the plugin's skills):

```json
{
  "mcpServers": {
    "mvp-portal": {
      "type": "stdio",
      "command": "docker",
      "args": ["compose", "-f", "/path/to/mvp-activities/docker-compose.yml", "run", "--rm", "-T", "server"]
    }
  }
}
```

On Windows, write the path with double backslashes (`C:\\Users\\you\\mvp-activities\\docker-compose.yml`).

**Your own browser container.** If you already run a Chromium elsewhere (a sidecar in your own
harness, a browser service), point the server at it instead of using ours:

| `MVP_BROWSER_CDP_URL` | When |
|---|---|
| `http://chromium:9222` | Chromium's DevTools port, or a relay in front of it |
| `http://browser:3000/?token=...` | A browser service: the path and the token are kept, and never shown in messages |
| `ws://chromium:9222/devtools/browser/<id>` | The browser's WebSocket address, used as is |
| `https://...` or `wss://...` | The same behind TLS (`NODE_EXTRA_CA_CERTS` for a private certificate) |

The browser can be shared: the plugin opens its own tab for the sign-in and the refresh, closes it
afterwards, and never reads, uses or closes the tabs that were already open.

Exports land in `./exports` next to the compose file (`MVP_EXPORTS_DIR` to change it). The
session lives in the `mvp-data` and `browser-profile` volumes: never copy them into an image you
publish. The DevTools port gives full control of a browser signed in to your Microsoft account,
which is why it stays on the Docker network, or on `127.0.0.1` with the override file.
`docker compose --profile server down -v` removes everything, sign-in included.

### Requirements

- Node.js 18 or later.
- Microsoft Edge, Google Chrome, Chromium or Brave, for the sign-in window.
- Python 3 for the Wrapped carousel, the widgets, the metrics snapshot and the activity review.

---

## First run

Ask your agent: **"Set up the MVP plugin"** (or call the `mvp_login` tool).

1. A browser window opens on mvp.microsoft.com, with its own profile, separate from your usual
   browser.
2. Sign in with the account of your MVP profile and accept "Stay signed in".
3. When your activities page has loaded, the window closes. You are connected.

When the session expires, the server renews it silently. If Microsoft asks you to sign in again,
run the setup again. To disconnect, delete the `~/.mvp-activities` folder.

<details>
<summary>Manual fallback, if the browser sign-in cannot work on your machine</summary>

Open https://mvp.microsoft.com, go to Activities, open the developer tools (F12), Network, select a
request to `mavenapi-prod.microsoft.com`, copy the `Authorization` value after `Bearer `, save it
alone in `~/.mvp-activities/token`, and put `{ "email": "you@example.com" }` in
`~/.mvp-activities/config.json`.

</details>

---

## Things to ask

- "Log this on the MVP portal: https://..."
- "Review my MVP activities for the last 12 months"
- "Review my 2026-2027 MVP contributions"
- "Which product feedback did I give Microsoft that I never logged?" (needs a mail connector)
- "Find the URL of my session at ..."
- "Update the title of my last talk to include the event"
- "Make my MVP Wrapped for 2026", or "for my 2025-2026 MVP year"
- "Export my MVP activities to CSV"

---

## Safeguards

- **Nothing is sent without your approval.** Every entry is shown first; a dry run returns the
  exact payload.
- **Duplicate check.** The server compares each new entry with your existing ones and refuses one
  that looks the same, unless you confirm it is a different contribution.
- **NDA guard.** The skills pass the confidential terms of each entry to the server, which refuses to
  send if one of them appears in the title, the description or the URL.
- **No deletion.** The plugin cannot delete activities.
- **No invented numbers.** Views, attendees and dates come from you or a source, never from a guess.

---

## Reference

### Tools of the mvp-portal server

| Tool | What it does |
|---|---|
| `mvp_status` | Connection state, token expiry and your profile (never shows the token) |
| `mvp_login` | Opens the sign-in window and captures the session in the background |
| `mvp_configure` | Saves the profile email if it could not be read automatically |
| `mvp_list_activities` | Lists your activities, with filters; `raw=true` returns full portal objects |
| `mvp_get_profile` | Reads your MVP profile record (read only: changes go through the Edit Profile page) |
| `mvp_get_activity` | Reads one activity (undocumented endpoint, may fail) |
| `mvp_create_activity` | Creates an activity, with dry run, duplicate check and NDA guard |
| `mvp_update_activity` | Updates an activity, with the same safeguards |
| `mvp_mark_high_impact` | Flags an activity as High Impact after your approval |
| `mvp_export_activities` | Writes your activities to a CSV, JSON or Markdown file on your computer |

Optional environment variables: `MVP_API_EMAIL`, `MVP_API_TOKEN_FILE`, `MVP_BROWSER_PATH`,
`MVP_CONFIG_DIR`, and for a browser that runs elsewhere `MVP_BROWSER_CDP_URL` (its DevTools
address) and `MVP_BROWSER_VIEW_URL` (the page where you sign in).

### Widgets

`widgets/` holds three self-contained HTML templates that the skills fill with data and show inline
when the app supports it, or as standalone pages. Shown here with sample data:

<p align="center">
  <img src="docs/widgets/dashboard.png" width="32%" alt="Dashboard widget">
  <img src="docs/widgets/activity-preview.png" width="32%" alt="Activity preview widget">
  <img src="docs/widgets/candidates.png" width="32%" alt="Candidates widget">
</p>
<p align="center"><sub>Dashboard &bull; Activity preview before sending &bull; Contributions found by a review or a mailbox harvest</sub></p>


```
python3 widgets/render.py widgets/dashboard.html data.json            # inline fragment
python3 widgets/render.py widgets/dashboard.html data.json --page -o dashboard.html
```

---

## Privacy

- Everything runs on your computer. The server talks only to the MVP portal; there is no telemetry
  and no other service.
- The session token is stored in `~/.mvp-activities/` (readable only by you), or in the `mvp-data`
  Docker volume when you use Docker, and never goes through
  the chat.
- Activity titles, descriptions and URLs can be public on your MVP profile. Keep NDA details in the
  private description.

---

## Troubleshooting

| Symptom | What to do |
|---|---|
| AADSTS9002313 "Invalid request" in the Docker browser | It tried a passkey or security key, which it cannot use: start again and pick "Other ways to sign in", then Authenticator or a code |
| Error after "Not now" on Microsoft's screen to add security, in the Docker browser | The sign-in is already done: type `https://mvp.microsoft.com/en-us/account` in that browser's address bar |
| "The remote browser ... did not answer" | Start the browser container (`docker compose up -d browser`) and check `MVP_BROWSER_CDP_URL` |
| "Not signed in" after signing in | Quit the app completely (Claude, VS Code or Copilot CLI) and reopen it, so the server reloads |
| No window appears | Quit any browser left open on the plugin's profile and run the setup again, or set `MVP_BROWSER_PATH` |
| "url is required" | The portal needs a URL for every activity, product feedback included: use the closest public page |
| An entry looks wrong on the portal | Ask the agent to update it; the plugin reads the full record first and changes only the fields you name |

---

## Contributing

Bug reports, ideas and pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Issues are
public, so never paste a token or anything under NDA. For a security problem, follow
[SECURITY.md](SECURITY.md). Changes are listed in the [changelog](CHANGELOG.md).

---

## Disclaimer

- **Not affiliated with Microsoft.** This is an independent community project. Microsoft, MVP and
  Most Valuable Professional are trademarks of Microsoft Corporation. Nothing here suggests that
  Microsoft made, reviewed or endorses it.
- **Unofficial, undocumented API.** Microsoft retired the public MVP API in 2022. This plugin uses the
  internal API of the mvp.microsoft.com site, which can change or break without notice. The site's
  [terms of use](https://go.microsoft.com/fwlink/?LinkID=206977) and the program's agreements apply
  to you: check that using this tool fits them, and ask the MVP team if in doubt.
- **Code of Conduct.** You remain bound by the
  [MVP Code of Conduct](https://mvp.microsoft.com/en-US/faq?section=mvp), in particular its
  confidentiality rules and its guidance on reasonable use of AI: take responsibility for what you
  share, read and revise it, and keep your own voice.
- **You are responsible for what you log.** The safeguards above are safety nets, not guarantees.
  Review every entry, keep NDA details out of public fields, and check the portal after sending.
- **AI-drafted text.** Titles, descriptions and recap slides are drafted by an AI agent. Read them
  before you approve or publish them.
- **No MVP logo.** The MVP logo and brand kit are licensed to each MVP and are not included. The
  Wrapped skill uses your own copy and follows the logo guide.
- **As is.** Provided under the MIT license, without warranty of any kind. The author is not liable
  for any loss of data, wrong entries or consequences for your MVP status.

---

<p align="center">
  <sub>Crafted with ❤️ and AI by <a href="https://github.com/allandecastro">Allan De Castro</a></sub>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-2EA043?style=flat-square" alt="MIT license"></a>
</p>
