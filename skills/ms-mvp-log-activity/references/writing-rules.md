# Writing rules for MVP activities

Reviewers read many entries, and AI-assisted analysis of contributions is increasingly used.
Plain, factual, specific text works best.

## Title (max 100 characters)

- Use the real title of the content or session, as published.
- For talks, add the event in brackets with a consistent spelling across entries:
  "(PPCC 2026)", not sometimes "(PPCC2026)".
- For a talk given at several events, one entry per delivery, each with its own event in the title.
- Before adding the event, confirm it: the URL (an `espc.tech/conference/eppc-2026/...` link is
  EPPC 2026), the private description, or the event dates against the activity date. If none of them
  says it, ask.
- Never send a placeholder ("[X]", "[to fill]", "TBD"): ask for the value, or rewrite the sentence
  without it. The server refuses activities that still hold one.
- Keep the original language of the title (a French session keeps its French title).

## Description (max 1000 characters)

Write in English unless the user asks otherwise. Two to five sentences:

1. What it is and where: "Session at <event> (<city>) on <topic>." / "Blog post on <topic>."
2. What it shows or teaches, concretely: the technologies, the scenario, the demo.
3. What people can reuse: public repo, docs, sample, recording (with URL if useful).
4. Impact only when it is measured: views, attendees, stars, adoption. Never estimate.

Avoid: marketing words ("thrilled", "cutting-edge", "game-changer", "deep dive into the exciting
world of"), claims nobody verified, long dashes, emoji, and lists of buzzwords. Do not restate
the title.

Example (talk):

> Session at the Power Platform Community Conference 2026 in Las Vegas on securing Power Platform
> solutions with Managed Identity and Virtual Network support. I showed how they change
> authentication, data access control and network security for production architectures, so that no
> secrets sit in environment variables and no endpoints are exposed publicly. A public proof of
> concept on GitHub and a companion blog post go with the session.

## Feedback under NDA

Product feedback often happens on NDA distribution lists or in private sessions. The public
description can show on the MVP's public profile: describe the area and the nature of the feedback
in general terms ("Structured feedback to the Dynamics 365 product group on a preview feature,
covering localization and setup issues"), with no feature names, dates or details that are not
public. Anything taken from the user's mailbox is NDA by default, even when it is about public
pages: the public text may repeat only what a public source shows.

Documentation feedback with no public pull request (example, logged Dec 2026): type Content Feedback
and Editing; URL = the main public Learn page concerned; public description = the gap as the Learn
pages show it and what was asked; private description = where it was sent, follow-ups, whether
anyone answered, and the other pages concerned. Target audience "Developer" is accepted by the
portal for this type. Target audience values seen on the portal: "Developer", "IT Pro", "Other". Put the specifics (thread subject, feature names, codenames, product team contacts, dates
of private sessions, what changed) in the private description. When unsure whether something is
public, treat it as NDA.

The title, the description and the URL are public; only the private description is not. Anything
confidential that ends up in the first three is a leak, even if the private description repeats it.

Before the dry run, list the confidential terms of the activity (feature and project names, codenames,
people, figures that were shared under NDA) and pass them as `confidential_terms` to
`mvp_create_activity` or `mvp_update_activity`. The server refuses to send when one of them appears in
a public field; the dry run returns them as `confidentialInPublicFields`. If the user wants a term
public anyway (it was announced since), ask for the public source and drop it from the list.

## Private description (max 1000 characters)

For context only the MVP team should see:

- co-organizer or volunteer roles at the same event,
- the same talk delivered at other events (and that each is logged separately),
- why a metric is 0 (for example: Microsoft Learn does not expose page views to authors),
- links to related entries (repo behind a talk, blog behind a video).

## Technology areas

Pick the area the portal offers that matches the content, not the user's job title. Keep the primary
area consistent across similar entries. Some product names are not areas in the portal (for example
Dataverse): use the user's existing entries to see which area they map such content to.

The portal requires a URL for every activity, Product Feedback included ("url is required"). When
no public page exists (private preview, product marketing session), use the closest public product
documentation home and say so in the private description.
