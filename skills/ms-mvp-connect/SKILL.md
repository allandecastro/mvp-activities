---
name: ms-mvp-connect
description: >
  This skill should be used to connect the plugin to the Microsoft MVP portal the first time, and to
  reconnect when an mvp-portal tool reports that the sign-in is missing or expired.
  Triggers: "set up the MVP plugin", "connect to the MVP portal", "sign in again", "my MVP session expired".
metadata:
  version: "0.12.0"
---

# Connect to the MVP portal

The `mvp-portal` server signs in through a dedicated browser profile on the user's computer. The
user types their credentials themselves in that browser window; the server captures the session
token the portal web app uses and stores it in a local file (`~/.mvp-activities/token`, readable by
the user only). Neither the password nor the token ever goes through the chat.

The same steps serve for the first connection and for reconnecting. Day to day there is nothing to
do: the server renews the token silently with the saved browser profile when it expires. This skill
is needed again only when that silent renewal fails (the Microsoft sign-in itself expired, a new MFA
prompt, a password change).

## Steps

1. **Check.** Call `mvp_status`.
   - Signed in with a profile: say so in one line (with the email) and stop.
   - `browser` is "not found": tell the user to install Microsoft Edge or Google Chrome, or to set
     `MVP_BROWSER_PATH` to a Chromium-based browser, and stop.

2. **Email.** If `mvp_status` shows no saved email, ask the user for the email of their MVP profile
   (the account they use to sign in to mvp.microsoft.com), then save it with `mvp_configure`. When
   an email is already saved, do not ask again.

3. **Sign in.** Call `mvp_login`. It returns immediately and opens a browser window on the portal.
   Tell the user, in one or two sentences:
   - sign in with that account in the window that just opened,
   - accept "Stay signed in" if Microsoft asks: that is what lets later renewals happen without a
     window,
   - wait until their MVP activities page has loaded; the window closes by itself.
   Then wait for the user to say they are done.

   When `mvp_login` returns `remoteBrowser` (the browser runs in a container, see "Docker (optional)"
   in the README), no window opens on the user's computer. Give them the page its `next` names
   (for example `http://localhost:6080/vnc.html`): they open it in their usual browser, or open
   `vnc://localhost:5900` in a desktop VNC client, enter the password they chose for the
   container, and sign in in the browser shown there. Never ask for
   that page password either. That browser cannot use passkeys, Windows Hello or security keys:
   tell them to pick "Other ways to sign in" and use the Authenticator app or a code. If Microsoft
   then asks to add security (a passkey) and "Not now" ends on an error, the sign-in is already
   done: tell them to type `https://mvp.microsoft.com/en-us/account` in that browser's address bar.

4. **Confirm.** Call `mvp_status` again.
   - `signIn.state` "waiting": the sign-in is not finished; ask the user to complete it in the window.
   - "signed_in" with a profile: confirm in one line that the token is saved and renewals are
     automatic. If the email read from the portal differs from the one the user gave, say so: the
     server keeps the one the portal returned.
   - "failed": report the error in plain words and offer to start again at step 3.

## When it does not work

- **No window appears and the state is "failed"**: read `signIn.error`. A browser left open on the
  plugin profile (on a Mac, closing the window does not quit the app) is handled by the server: it
  reuses that browser in a new tab, clears a stale lock, or signs in with a fresh profile. If it still
  fails, ask the user to quit that browser (Cmd+Q) and call `mvp_login` again.
- **"Not signed in" right after the user signed in, with no `signIn` details**: the computer still
  runs an older server. After installing a new version of the plugin, the user must quit the app
  (Claude, VS Code, Copilot CLI) completely and reopen it; the server only reloads then.
- **"The remote browser ... did not answer"**: the browser container is not running or
  `MVP_BROWSER_CDP_URL` points to the wrong place. Ask the user to start it
  (`docker compose up -d browser` in the plugin folder) and call `mvp_status` again.
- **The browser used** is the first found among Edge, Chrome, Chromium and Brave, with its own
  profile, separate from the user's everyday browser. `MVP_BROWSER_PATH` chooses another one.

## Rules

- Never ask for or accept a password, code or token in the chat. If the user pastes one, tell them
  not to and do not repeat it.
- Do not type into the browser window: the user signs in themselves.
- Everything lives in `~/.mvp-activities` on the user's computer (email, token, browser profile).
  To disconnect, the user deletes that folder. With Docker, it lives in the `mvp-data` and
  `browser-profile` volumes instead; `docker compose --profile server down -v` removes them.

## Optional: MVP logo for the Wrapped

When the setup is done, tell the user in one line that the Wrapped carousel can show the MVP logo if
they give the folder of their own *MVP Program Brand Kit* (provided by the MVP program; the plugin
never downloads it and does not ship it). It is only needed for the Wrapped and can be given later.
