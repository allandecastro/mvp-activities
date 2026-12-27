# Security policy

## Supported versions

Fixes go into the latest release only. Please update and check that the problem is still there before
you report it.

## Reporting a vulnerability

**Do not open a public issue or pull request for a security vulnerability.**

Report it privately: open the **Security** tab of the repository and choose
[**Report a vulnerability**](https://github.com/allandecastro/mvp-activities/security/advisories/new).
Only the maintainer can read the report until an advisory is published.

Please include, as far as you can:

- the version, your operating system and the agent you use (Claude Code, Copilot, Docker...);
- what an attacker can do, and under which conditions;
- the steps to reproduce it.

**Never include a token, a cookie, a password, the content of your `~/.mvp-activities` folder or
anything under NDA**, even in a private report.

What matters most here:

- the portal token or the browser session being readable by someone else, logged or sent elsewhere;
- an activity being sent to the portal without the user's approval;
- confidential terms ending up in a public field;
- the browser container (DevTools port, VNC screen) being reachable from another computer.

## If you shared a token by mistake

Delete the message, sign out of all sessions from your Microsoft account's security page, and delete
the saved session:

- without Docker: delete the `~/.mvp-activities` folder;
- with Docker: run `docker compose --profile server down -v` in the plugin's folder, which deletes the
  containers and their volumes. If only the browser runs in Docker, do both.

A token already copied can keep working until it expires. Run the setup again to reconnect.

## What to expect

The project is maintained by one person in their free time, so there is no guaranteed response time.
Fixes are listed in the [changelog](CHANGELOG.md), with credit to you unless you prefer otherwise.

Problems in the MVP portal itself or in Microsoft sign-in are not vulnerabilities of this project:
report them to the [Microsoft Security Response Center](https://msrc.microsoft.com/).
