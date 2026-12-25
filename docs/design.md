# The design

**Agreed Dec 25, 2026.** Proposed by Claude at the owner's request ("What
are we doing and where do we want to go and what do we need to do to get
there. What's the design."), and the owner's answer: "Yes, build to it".
It is the reference for every change: one that doesn't move toward it is
questioned before it is made.

It is written from what the product is for, not from what the code does
today. Where the code differs, the code is what should move.

## What we are doing

Building a guide to a Jewish community that a person can trust without
phoning to check, and that someone can open in a new city without it
becoming their job.

## Where we want to go

Two promises, and the product is done when both hold in a city it has
never seen:

1. **Point it at a community and it builds the guide.** Its shuls, where
   to eat and shop, its mikvahs, what's on. An admin approves; they don't
   assemble.
2. **What it says stays right, and says when it was checked.** A person
   hears from it only when it can't tell.

## The design

The guide is **a set of facts about places, each with a witness and a
date.** Five parts, each existing once.

| Part | Its one job |
| --- | --- |
| **Places** | What makes a place that place: its Google identity, website, phone, address, a certifier's own link for it. One answer to "which place is this?", used by everything. |
| **Witnesses** | Anything that says something about places: a place's own site, a certifier's list, Google, a newsletter, a visitor's photo. Each has what it knows about and how far it has earned trust. |
| **Reading** | Turns what a witness says into plain statements: this place, this fact, this value, in these words. The AI reads; code checks every statement against the witness's own words. |
| **Reconciling** | Compares what witnesses say with what the guide holds: confirm it (the date moves), change it, or flag a disagreement. What a witness's silence means depends on what it covers: a list read whole can say a place left; a newsletter's silence says nothing. |
| **The admin's desk** | Disagreements and what the system isn't sure of. Nothing else. |

Two things run across all five:

- **Finding.** The system looks for a community's places itself. A name
  or a list from an admin is a hint, not the only way in.
- **Measuring.** Every kind of reading has an exam: saved real pages
  with known answers, including cities it wasn't built on. No reader
  changes without one.

## What we need to do to get there

In order. Each step ends in something measured.

1. **Places, once.** One answer to "which place is this?", replacing the
   several that exist. Done when the Add box, lists and Google all match
   through it, and the mismatches of Dec 24–25 (a mikvah matched to
   another, restaurants called new for a spelling) can't happen.
2. **Day 1 on three kinds of place: shuls, where to eat and shop,
   mikvahs.** Done when a second city neither of us has tuned for passes:
   every place given lands right, shuls and mikvahs get the times and
   hours their sites post, a certifier's list comes through with nothing
   wrong, and Philly's desk stays quiet through it. Events, menus and
   eruv are not in Day 1.
3. **Every fact carries its witness and date.** Done when any fact on
   the site can answer "who said so, and when".
4. **Finding.** Done when a new community's first draft is made by the
   system from the city alone.
5. **Trust earned.** A witness that has been right for long enough
   stops needing approval line by line. Done when the desk holds only
   exceptions.
6. **The rest of the readers** (events, menus, eruv), each moved behind
   the same five parts with its exam first.

## How we keep to it

- A change is judged by whether it moves toward this. One that doesn't is
  questioned before it is made.
- No fix without a measure first.
- A rule written by hand (a guess in words, met on some page) is kept
  apart from the path, with what met it and what would replace it.
- This document changes only when a fact changes it, and says which.

## What is uncertain

- How reading is divided up. Reading a week of davening times and a list
  of eighty restaurants are different jobs for the AI. One shape with
  several sets of questions is the working guess; the exams will say.
- How long a witness must be right before it is trusted. Not set.
