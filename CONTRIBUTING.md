# Contributing

Ideas, bug reports and pull requests are welcome. For a larger change, open an issue first so we can
agree on the approach before you spend time on it.

Taking part means following the [Code of Conduct](CODE_OF_CONDUCT.md). For a security problem, do not
open an issue: see [SECURITY.md](SECURITY.md).

## Keep private data out

Everything here is public, including issues, screenshots and test data. Never share:

- a token, a cookie or the content of your `~/.mvp-activities` folder;
- anything under NDA: product feedback, private previews, names of people at Microsoft;
- other people's activities or email addresses;
- the MVP logo or the *MVP Program Brand Kit*.

Use invented activities in tests and examples.

## What is where

| Folder | Content |
|---|---|
| `skills/` | One folder per skill: `SKILL.md`, with its references and scripts |
| `servers/` | The local MCP server and the browser sign-in (Node.js) |
| `widgets/` | The HTML previews and the script that fills them |
| `docker/` | The optional containers |
| `tests/` | The automated tests |

## Run the tests

You need Node.js 20 or later and Python 3, nothing to install:

```
node --test tests/*.test.mjs
```

The tests use a stand-in for the portal, so they need no account and send nothing. GitHub runs them on
Linux, macOS and Windows for every pull request.

To try your changes in Claude Code, start it with your copy of the plugin:

```
claude --plugin-dir /path/to/mvp-activities
```

To build the Wrapped example of the README again (invented data, in `docs/wrapped-example/data/`), from the root of the repository:

```
python3 skills/ms-mvp-wrapped/scripts/build_carousel.py docs/wrapped-example/data/activities.json \
  --from 2026-01-01 --to 2026-12-31 --name "Jane Doe" --category "Power Apps" --handle "/in/jane-doe-example" \
  --country FR --extra docs/wrapped-example/data/extra.json -o wrapped-example.pdf --png wrapped-example
```

The pictures of the README are these slides at half size (540 x 675).

## Rules for a change

- **No dependencies.** The server uses Node.js only, the scripts use the Python standard library only.
- **Nothing is sent without the user's approval.** A change must not weaken the preview, the duplicate
  check or the confidential terms check.
- **Plain, factual wording**, in English. Texts written for the portal follow the
  [writing rules](skills/ms-mvp-log-activity/references/writing-rules.md).
- **Add a test** when you change a script or the server. For a change in a `SKILL.md`, say in the pull
  request what you asked the agent and what it did.
- **Changelog**: add a line under `Unreleased` in [CHANGELOG.md](CHANGELOG.md) when users will notice
  the change. Leave the version number alone, it changes at release time.

Pull requests are merged with a rebase: your commits keep your name.
