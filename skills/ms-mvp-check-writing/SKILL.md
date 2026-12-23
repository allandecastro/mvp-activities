---
name: ms-mvp-check-writing
description: >
  This skill should be used when the user wants a text reviewed before it goes to the MVP program or
  the public (activity description, nomination text, session abstract, blog post), for wording that
  reads as generated or claims that nothing supports. Triggers: "review my nomination text", "check
  this MVP description", "does this read as AI-written".
metadata:
  version: "0.12.0"
---

# Review writing before it is published

Reviewers read many entries, and AI-assisted analysis of contributions is increasingly used. Text
that reads as generated, or that claims more than the facts show, weakens a good contribution.
This skill points out those passages and helps the author make the text plain and specific. It is
a style review, not a detector.

## What to say up front, once

No tool can prove whether a text was written by a person or by AI. Report what reads as generated
and why; never give a verdict, a percentage or a "probability of AI".

## Look for

Read the text and flag passages, quoting them briefly:

1. **Inflated vocabulary**: thrilled, excited to share, cutting-edge, game-changer, seamless,
   leverage, unlock, empower, robust, delve, tapestry, landscape, journey, in today's fast-paced
   world, plays a pivotal role. The same patterns exist in every language: apply these checks in
   the language of the text.
2. **Claims without substance**: "rapidly growing impact", "deep expertise", "high-value", with no
   number, name, date or example behind them.
3. **Mechanical structure**: every paragraph built the same way, lists of exactly three, a summary
   sentence repeating the opening, rhetorical questions, "not only X but also Y".
4. **Typography tells**: long dashes used as separators, title-case headings everywhere, emoji
   bullets, bold on every other phrase.
5. **Missing first-hand detail**: nothing only the author could know (what broke in the demo, the
   number of people in the room, the issue number, what the product team changed afterwards).
6. **Mismatch with the facts**: claims the rest of the material does not support (for example
   "international impact" with one event abroad). Flag them; a careful reviewer will.

## Output

1. A short list of findings, most important first: quote, why it reads as generated, what to do.
2. Questions that would bring out first-hand detail ("How many people attended?", "What did the
   product team answer?").
3. If asked, a rewrite: plain, factual, specific, same language as the original, keeping only claims
   the user confirmed. Do not invent numbers or facts to make it concrete; leave `[to fill]` instead.

For a nomination text written for someone else, add: the nominator should write it in their own
words; offer a factual bullet list of contributions they can draw on rather than a finished text.
