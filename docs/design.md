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

## Step 3, agreed Dec 28: who said so, and when

**Proposed by Claude after a count of live, and agreed the same day**
(the owner, asked "Do you agree to step 3 as it's now written": "Yes,
start part 1"). **Part 1 is built** (`src/lib/factWitness.ts`; the
count is `scripts/facts-count.mts`). Parts 2 and 3 are not. What was the
owner's to decide is at the end, with where each stands.

### Where the site is today

Counted on live, read only, by the site's own rules for dating
(`boxDates.ts`): Philly's 171 places hold 1,436 facts. 875 (61%) have a
date; 684 (48%) have a date and a known source.

| Kind of fact | Facts | With a date | Source known | Who, mostly |
| --- | --- | --- | --- | --- |
| Phone | 148 | 148 | 148 | Google |
| Hours | 119 | 119 | 118 | Google |
| Website | 144 | 140 | 134 | Google |
| Hechsher | 71 | 71 | 71 | A certifier's list |
| Davening times | 14 | 14 | 14 | The shul's website |
| Hospital contacts | 12 | 12 | 12 | Refuah |
| Address | 151 | 77 | 37 | Mixed |
| Kind of place, services | 230 | 70 | 33 | A person, when anyone |
| Description and notes | 102 | 48 | 22 | Mixed |
| Other links | 114 | 51 | 36 | Mixed |
| Tags and short text | 169 | 56 | 39 | A person, when anyone |
| Photos | 148 | 67 | 18 | A person, when anyone |

Three things follow.

1. **The facts that go stale are already covered.** What a watch reads
   has a date and a source, nearly all from the last thirty days.
2. **The gap is the facts nothing reads.** Address, kind of place,
   description, tags. About half have a date, and 191 facts have a date
   with nobody known to have given it: a date once put on a whole
   listing, from before the site kept who.
3. **A date belongs to a box, not to a fact.** The site dates "the
   contact box" or "the kosher box". Google's sync is the one exception:
   it keeps a list of which fields it owns on a place. So where one box
   holds a phone Google keeps and an address nobody checks, the box's one
   date speaks for both.

The count is generous where a fact sits in no box: it takes the
listing's own date. It is Philly alone, and leaves out dishes, which are
dated one at a time already.

The table is the first count, by a script. Counted again by the site's
own function once part 1 was built: 1,436 facts, 885 (62%) with a date,
694 (48%) with a date and a known source. The ten more are descriptions
dated under their own field, which the script missed.

### What step 3 is

**One answer to "who said so, and when" for any fact, and every write
recording it.** Three parts, in order.

1. **One function that answers.** Given a place and a fact, it returns
   the witness and the date, or says nobody is known. Today that answer
   is worked out in several places (a box's date, Google's list, the
   listing's own date, a dish's mark), and the count had to stitch them
   together. One function, used by every screen that shows a date or a
   source. No data changes. Measured by the count above coming out of
   the site's own function and not a script's.

2. **Every write records its witness against the facts it touched.**
   A watch already does, for its box. Three writes don't, or not fully:
   - *An admin's or a visitor's edit* dates the whole listing by "an
     edit". It should date the facts that changed, by that person.
   - *An approved card* dates the box it changed by its source, which is
     right, but says nothing of the facts in that box it didn't touch.
   - *A place added from a draft* (the Add box, a list): each fact came
     from somewhere, a list's row, Google, the place's own page, and the
     draft knows which. Approving it should keep that.
   Stored as one small record per fact on the place, beside what is
   there now, so nothing is migrated and nothing already recorded is
   lost. A fact with no record of its own falls back to its box, then to
   the listing, as today.

3. **Say plainly what isn't known.** The 191 facts dated by nobody can't
   be recovered. The answer for them is "from before the site kept
   this", never a guess. A fact with no date at all says so.

**Done when** the count, run again, shows every fact written or
confirmed after the build with both a witness and a date, and the six
kinds a watch reads still at or near all of them.

### What it is not

- **Not a new thing for visitors or admins to read.** A visitor sees
  "Checked <date>" under a box, as now, and an admin's place screen
  stays as it is.
- **Not checking the slow facts.** An address or a description nothing
  reads keeps the date a person gave it and grows old. Whether anything
  should ever ask "still right?" of those is a separate question.
- **Not trust.** Step 5 needs to know how often a witness was later
  contradicted. A record per fact is what would let it be counted, but
  counting it is step 5.

### The owner's to decide

1. **Per fact, or per box?** The proposal records per fact underneath
   and keeps the box as what a visitor sees. The cheaper choice is to
   leave it per box and only fix the writes that record nobody. Claude's
   view: per fact, because the contact box already shows one date for a
   phone Google checked yesterday and an address nobody has.
2. **Which date does a box show when its facts differ?** Today, the
   newest check of anything in it. That is honest about the check and
   quiet about what wasn't checked. Claude's view: leave it; an admin
   sees each fact's own.
3. **Who sees it.** Not a community's admin. Drawn on an admin's place
   screen the same day and set aside (the owner: "what things are
   necessary for an admin and what should just be for superadmin"). An
   admin needs what changes what they do, and today's screen already says
   the one thing that does: that Google keeps a field. The record is the
   site owner's to look up, on a screen of its own, later. So with
   Claude's views on 1 and 2, nothing a visitor or an admin sees changes.
4. **When.** Not before Day 1 is proven: a clean second night for
   Keystone-K's list, and Mekor's and KCL's lists moved. Part 1 changes
   no data and could go first.

## Step 4, proposed Dec 28: finding

**Proposed by Claude, not agreed.** The owner asked for it ("Write the
proposal") after a first look at where finding stands. Nothing here is
built. The owner's decisions are at the end.

### Where the site is today

Philly's 171 places, and what could have found each (live, read only,
Dec 28; the shuls' figure is the Dec 22 trial's):

| Page | Places | What could find them | How well |
| --- | --- | --- | --- |
| Food | 74 | A certifier's list | 70 are on a list we read |
| Synagogues | 14 | Google's "synagogue" places | 13 of 14, and 77 more to sift |
| Hospitals | 15 | Refuah's directory | Already files suggestions |
| Mikvahs | 4 | mikvah.org | Not measured for Philly; 1 of 4 is on Google |
| Grocery | 23 | A list, for a kosher store | 5; the rest are ordinary stores |
| The rest | 41 | Nothing | A person added each |

So where a source exists, it finds nearly everything. Three things are
missing, and they are the step:

1. **Nobody told a new city its sources.** Philly's lists were given by
   name. A new city's certifiers have to be found first.
2. **Google finds too much.** 77 "synagogues" the guide doesn't have,
   churches and offices among them.
3. **The finders for shuls and mikvahs are trial scripts.** The list
   reader is part of the site; they are not.

### What a finder would rest on (surveyed Dec 28)

The owner, before any city is tried: "think and plan what it would mean
to have a finder. what we can do now, what we can find on the internet.
what's reliable, what isn't." Three surveys of public pages, by agents
Claude briefed; the figures marked *checked* Claude then read off the
page itself. The rest is the agents' report and not yet checked.

Three kinds of source, not two (the owner, the same day: the OU "is
probably a primary source, not an aggregator ... we'll want to check the
shul website, but that's reliable"):

- **A place's own site.** The only source for its times and hours.
- **An authority speaking for its own.** A certifier about what it
  certifies, the OU about its shuls, a state's register. Reliable that
  the place exists and belongs; nothing more.
- **An aggregator.** A lead that something may exist. Never proof.

**Kosher certifiers.**
- No one complete register exists. Three published lists overlap enough
  to build one: the Association of Kashrus Organizations' members
  (about 110 names, *the page checked*), kashrut.com's list of agencies
  with city and website (*the page checked*), and New York State's.
- **New York State keeps a register of every kosher establishment with
  who certifies it** (*checked*): 1,290 places, 338 certifiers named.
  The owner's "only so many certifications" holds for agencies and not
  for individuals: 244 of the 338 certify one place each, most of them a
  single rabbi. The 100 largest cover 82% of the places.
- Of 17 agencies sampled across the country, 10 publish a list that
  reads plainly, 13 to 120 places each, most with addresses. The largest
  national agencies were the worst: no list found for two, and two more
  refused the request.
- No list marks a place that has lost its certification. Leaving the
  list is the only sign, which is what the list reader already watches.

**Shuls.**
- Four directories give a name, street address and website to a plain
  request: the OU's, the Conservative movement's (516), the Reform
  movement's (799) and Young Israel's (111). The OU's also holds
  mikvahs and schools, and people's names, phones and emails beside
  each shul (*checked*: those fields are there), which a reader must
  drop.
- Each speaks only for its own members. Between them they cover the
  organised movements, and miss what belongs to none: independent
  minyanim, most Chabad houses, most Sephardic and chassidish shuls.
- Chabad's directory refused the request. GoDaven lists the most (9,868
  pages worldwide) and its data refused too; it is a lead only (Dec 22).
- The Reform movement's rules file turns away AI readers by name,
  Claude's among them. Claude doesn't read it; whether the site's own
  reader may is the owner's question.

**Mikvahs.**
- mikvah.org is the one national directory: 522 mikvahs in 344 cities
  (*checked*). Chabad's "find a mikvah" sends people to it. It reads
  plainly and its rules allow it.
- It is an aggregator, and looks like one: no date on an entry, many
  untouched since 2010, no women's, men's or keilim, a website on about
  half. A lead to the mikvah's own site, where there is one.

**Hospitals.**
- Refuah is the only directory by hospital with wide reach, and the site
  already reads it. The one other readable list covers New York and New
  Jersey alone (30 hospitals).

**What this changes.** For food, a register of agencies plus each one's
list is real and can be gathered ahead of any city, as the owner
proposed; New York's register is a second authority there. For shuls,
Google finds and the directories confirm, with a known blind spot.
For mikvahs there is one lead and no authority, so the mikvah's own site
decides. Nothing here has been tried on a city.

### What finding is

**A finder is a witness that lists places.** That is all it is in this
design: Google asked for the synagogues around a point, mikvah.org's
directory for a state, a certifier's list. Each says "these places
exist, here", and nothing else. What happens next is already built: a
place the guide lacks becomes a draft through Places (one answer to
"which place is this?"), its own site is read for its times or hours,
and an admin approves it in To do. So finding adds witnesses of one
kind. It adds no new path to the guide.

Three parts, in order, each measured before it is built.

1. **Sources that are the same in every city are known, not searched
   for.** For shuls: Google's places of that type, and the national
   directories that answer a plain request. For mikvahs: mikvah.org.
   For hospitals: Refuah's directory, where it covers the city. Given a
   city's centre, each is asked. This is the trial scripts made part of
   the site, as the list reader was, with the same exams.
   *Measure:* each finder over Philly and the three rehearsal cities,
   beside the guide and what an admin gave by hand.
   Shuls open and close, so no register holds them; Google is the
   finder, with the directories that list many (the OU's, 2,662 with
   their websites; Young Israel's) as second witnesses.

2. **The certifiers are gathered once, for every city.** Changed the
   day it was proposed, on a fact from the owner: "there are probably
   only so many certifications in america ... find them all upfront so
   when a new community is started we just read from the certifiers that
   exist. like refuah." The first version searched for each new city's
   vaad; that is the same hard search done over for every city. A
   register is done once: each agency, where it certifies, and the
   address of the page that lists what it certifies. A new city is then
   handed the agencies that cover it, and the list reader reads them. The
   register is the site owner's to keep, not a community's admin's. Ten
   agencies' lists were already read in the Dec 21 trial.
   *Measure:* gather a first register from the published lists of
   agencies (to be found and checked; none is taken on memory), then
   for five cities whose certifiers we know (Philly, Memphis, Washington,
   the Five Towns, Baltimore): is each one's certifier in it, with a
   list that reads?

3. **What a finder lists is sifted before anyone sees it.** The rule
   agreed Dec 22 for shuls, made general: a place from one finder alone
   is not drafted. It is drafted when a second witness agrees, or when
   its own site says what it is (davening times on a shul's, hours on a
   mikvah's). The rest wait, unseen, for a second witness.
   *Measure:* Philly's 77 extra "synagogues". How many pass, and of
   those, how many a person would call a shul.

**Done when** a city neither of us has tuned for gets a first draft
from its name alone, and against a key made by hand it finds most of
the shuls, places to eat and mikvahs, with few an admin would turn down.
The numbers for "most" and "few" come from the measures above; they
aren't guessed here.

### What it is not

- **Not adding places on its own.** Everything found is a draft in To
  do. Trust is step 5.
- **Not the quarter of the guide no source names.** Hotels, schools,
  childcare, groups: a person adds those, and that stays.
- **Not a new city's whole setup.** Pages, fields and the look are
  already ready-made. This is only its places.

### The owner's to decide

1. **Which kinds.** Claude's view: the Day 1 three (shuls, where to eat
   and shop, mikvahs), and hospitals since Refuah already works.
2. **Sources that turn a plain request away.** Chabad's, USCJ's and
   URJ's directories answer one with a refusal, though their robots
   files allow it. Claude's view: leave them out. Google already finds
   13 of 14. The limit here is Claude's own, not a rule of the owner's
   (the first version said it was): Claude doesn't build a way past a
   site's check for automated visitors. Where such a directory offers
   an address its robots file names for the purpose and that answers
   plainly, that is fine to use.
3. **How a new city's first drafts arrive.** A list files ten a night
   today. A new city would have a hundred or more. All at once in
   setup, or a few a night? Claude's view: all at once, on a screen of
   its own for setting a city up, so To do isn't buried. That is an
   admin screen and wants a drawing.
4. **GoDaven.** Decided Dec 22: a lead only. It can say a minyan may
   exist; it never puts one on the guide. Unchanged here.
5. **When.** After Day 1 is proven and step 3's second part is merged.
   The first measure (part 2's five cities) reads the web only and
   could be run sooner.
