---
name: ms-mvp-update-profile
description: >
  This skill should be used when the user wants to review or update their Microsoft MVP profile:
  headline, biography, job title, employer, contact email, social links, photo.
  Triggers: "update my MVP profile", "refresh my MVP bio", "is my MVP profile up to date".
metadata:
  version: "0.12.0"
---

# Update the MVP profile

The profile is the MVP's public face: the headline, biography, employer and social links show on
the public profile page. Keep it current and in the user's voice.

## 1. Read what is there now

Use, in this order, whatever is available:

1. `mvp_get_profile` (mvp-portal server), which returns the profile record the portal uses.
2. A browser tool on the portal page `https://mvp.microsoft.com/en-us/account/mvp/profile`, where
   the user is already signed in (if a sign-in is needed, the user does it; never type a password).
3. The user pasting their current profile.

The record can hold private details (postal address, phone): do not repeat them in the chat and
never put them in any field that is public.

## 2. Find what is out of date

Compare the profile with what the user has said and with facts you can check (their recent MVP
activities, their blog, their LinkedIn headline if they share it). Typical gaps:

- job title or employer that changed;
- years of experience written as a number that ages ("9 years of experience");
- links to accounts they no longer use, or missing ones (GitHub, blog, Sessionize, Bluesky);
- a biography that does not mention what they are known for now (their main contributions of the
  last 12 months, from `mvp_list_activities`).

List the gaps with the current value and the proposed one. Ask about anything you cannot verify
(a new title, an award) rather than writing it.

## 3. Draft the new text

- Headline: one line, role and focus, no slogan.
- Biography: first person or third person, as the current one is written; a few short sentences
  on what they do, what they share with the community and where to follow them. Prefer "since
  2016" over "10 years", so it does not age.
- Run the draft through `ms-mvp-check-writing` before showing it.

Show a before / after table for every field that changes, and only those.

## 4. Apply, with approval

There is no verified API to update the profile, so the change goes through the portal's Edit
Profile page:

- **With a browser tool**: open the profile page, click Edit Profile, fill only the approved fields,
  then stop and show what is filled. Click Save only after the user approves this exact change in
  the chat. Read the page back after saving and confirm.
- **Without one**: give each field ready to paste, in the order of the form.

Rules:

- Never change the site email address: it is the account the user signs in with. If they ask,
  tell them it changes their sign-in and let them do it themselves.
- A new preferred contact email, or a new photo, is the user's own upload or entry: point them to
  the field, do not pick one for them.
- Change nothing the user did not approve, even a typo you noticed: list it instead.
