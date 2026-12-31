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
  changes without one. **An exam covers the whole path, from the source to
  what an admin is asked, not only the reading (added Dec 31).** Some of
  its pages are set aside: never fixed against, and run at the end.

**Three rules a source is held to, kept by the site itself every time it
reads one (added Dec 31):**

1. **Nothing vanishes.** Every place a source names ends somewhere that is
   said: in the guide, drafted, or named as left out.
2. **A draft is the place its source means.** Its address or phone is the
   one the source gives, or the admin is asked.
3. **A condition is never dropped.** What a source says against, or limits,
   what it vouches for is on the draft's front.

**The same for a shul's times (added Dec 31):**

1. **No time vanishes.** A prayer's time on the page that no reading gave
   is named to the admin (`unreadLines`, since Dec 23). Not for a PDF or a
   picture, which have no lines of text to hold it against.
2. **The site never guesses morning or afternoon.** A time with no am or
   pm is the half its prayer means (Mincha the afternoon, Shacharis the
   morning). Where the prayer doesn't say, it is kept in the page's words,
   "4:15 (am or pm not said)", and is never counted as a time
   (`bareClock`).
3. **A time in words is never shown as a clock time.** It waits for the
   admin as written.

What changed the design: nine cities the site had never seen, Dec 30 and
31, each found something, and most of it was not the AI misreading. It was
our own code after the reading: rows lost when two readings were joined, a
place taken for another by its name, a guess made where nothing was known.
The design had put its checks on the reading and trusted the rest.

## What we need to do to get there

In order. Each step ends in something measured.

1. **Places, once.** One answer to "which place is this?", replacing the
   several that exist. Done when the Add box, lists and Google all match
   through it, and the mismatches of Dec 24–25 (a mikvah matched to
   another, restaurants called new for a spelling) can't happen.
   **Closed Dec 31 by the owner, with one change to that line:** a name
   an admin types, with no address to hold it to, is still matched by its
   words. The admin sees the name and address found before anything is
   added, and that is the check.
2. **Day 1 on three kinds of place: shuls, where to eat and shop,
   mikvahs.** Done when a second city neither of us has tuned for passes:
   every place given lands right, shuls and mikvahs get the times and
   hours their sites post, a certifier's list comes through with nothing
   wrong, and Philly's desk stays quiet through it. Events, menus and
   eruv are not in Day 1.
   **What "passes" means, set Dec 31.** Twice that night. First the
   owner agreed to "no wrong fact on any draft; a gap is allowed when
   the draft says it is one", because four fresh cities in a row had
   each found a fault and "nothing wrong" would never be met. A fifth
   city, Kansas City, then showed that bar mixes two things, and the
   owner left the bar to Claude ("Whatever bar you think makes sense"):
   - **A fault in the site's own logic closes nothing until it is
     fixed:** the site saying more than its source says (a brewery
     drafted as certified when only its beer is), dropping an answer it
     was given, or taking one place for another. These are few, and
     fixing one is for every city. **Step 2 is done when the
     set-aside lists pass the three rules above with no wrong fact**
     (changed Dec 31 from "when a fresh city shows none": one city can
     come up clean by luck; the owner: "ok add those to the design and
     build it").
   - **A page the AI misread is not judged by the city.** A reader will
     never read every page right, so every new city will have one, and
     fixing each for its own page is patching. It goes into that
     reader's exam and is judged by the exam's score over many saved
     pages; an admin's approval catches the single miss.
   A mikvah's hours that its site doesn't post in words are neither: a
   gap, said on the draft. That was so in all three fresh cities with a
   mikvah's site to read.
   **Closed Dec 31 by the owner.**
3. **Every fact carries its witness and date.** Done when any fact on
   the site can answer "who said so, and when".
   **Closed Dec 31 by the owner:** the site keeps the record. The screen
   that shows it to the site owner (part 3) moves to step 5.
4. **Finding.** Done when a new community's first draft is made by the
   system from the city alone.
5. **Trust earned.** A witness that has been right for long enough
   stops needing approval line by line. Done when the desk holds only
   exceptions. Carries step 3's screen: the site owner looks up any fact
   and sees who said it and when, or "from before the site kept this".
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
count is `scripts/facts-count.mts`). **Part 2 is built on a branch and
held** (`claude/step3-part2`, not to be merged until Day 1 is proven; see
"Part 2 as built" below). Part 3 is not. What was the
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

### Part 2 as built (Dec 28, on a branch)

Smaller than proposed, because most of it was already kept. No new
record per fact and no change to the database: two additions to what a
place already stores.

- **A check that dates a box says which of its fields it read.** Kept
  beside the box's date and source (`ConfirmedFrom.facts`), by the watch
  of a place's own page, by Refuah, and by an approved card from a
  source. The answer then gives a check's date to those fields alone:
  the contact box's, to the phone a page gave and not to the address.
  A date from before says nothing of which and speaks for its box, as it
  did; each night's reads replace those.
- **An admin's approval of what a source or a watch brought is put down
  to the admin** (`confirmedBy: admin`). Until now that date was
  nobody's: every place added from a list's draft got one.

What the proposal listed and this leaves as it is, with why:

- *An edit dates the facts that changed.* It still dates the whole
  listing, by the person. Approving is a person vouching for the place
  (Dec 8), and that is what a visitor's date goes by; changing it would
  change what visitors see.
- *A place added from a draft keeps where each fact came from.* Covered
  by the two above and what was there: what Google keeps is Google's,
  the boxes the source gave are the source's with their fields, its own
  page dates its boxes the first night, and the rest is the admin's who
  approved it.
- *A visitor's "Yes" on a box* is a person vouching for that box, and
  stays the box's.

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

**Proposed by Claude; its five decisions made by the owner the same
day** ("go with your picks except that I think the site's own reading
can try for number 2"). Written, then rewritten around what a day of
measuring found (the owner: "Rewrite it"). Nothing here is built, and
by decision 5 nothing is to be until Day 1 is proven and step 3's
second part is merged. The decisions are at the end, as made.

### The idea

**Finding is several nets, and nothing goes on the guide from one net
alone.** The information is out there (the owner: "It feels like it's
out there, just hard to put altogether"). No one source has it all, and
none needs to. Each net catches what the others miss, and where two
agree, or a place's own site says what it is, there is a draft.

Everything after the draft already exists: Places says which place it
is, its own site is read for its times or hours, and an admin approves
it in To do. Finding adds leads. It adds no new path to the guide.

### Three kinds of source

- **A place's own site.** The only source for its times and hours.
- **An authority speaking for its own.** A certifier about what it
  certifies, the OU about its shuls (the owner: "that's reliable"), a
  state's register. Reliable that the place exists and belongs; nothing
  more.
- **A lead.** An aggregator, a web search, what an AI remembers. It may
  point at a place. It is never proof, and never puts one on the guide.

### What was measured, Dec 28

All read only. *Checked* means Claude read the figure off the page
itself; the rest is the report of agents Claude briefed.

| Net | Measured on | Result |
| --- | --- | --- |
| A certifier's list | Philly's food | 70 of 74 places are on a list we read |
| A web search for a city's shuls | Philly, twice | 119 each time, 114 the same; all 14 of the guide's; 46 that Google's places didn't have, most of them independent minyanim, Chabad houses and Sephardic shuls |
| Google's "synagogue" places | Philly, Dec 22 | 13 of the guide's 14; 90 places, about 20 of them not shuls |
| Shuls' own sites, followed to what they link | Four cities | The local certifier was linked in 3 of 4, twice from one shul's site; a mikvah in 1 of 8 |
| Directories that speak for their members | The web | Four read plainly with an address and a website (the OU's; the Conservative movement's, 516; Young Israel's, 111; the Reform movement's, which turns away AI readers by name) |
| Published lists of certifying agencies | The web | No complete one; three that overlap (an association's members, about 110, *checked*; kashrut.com's; New York State's) |
| New York State's register | Its page, *checked* | 1,290 kosher places, each with its certifier; 338 certifiers, 244 of them certifying one place |
| mikvah.org | Its page, *checked* | 522 mikvahs in 344 cities; no dates, about half with a website |

Two things Claude said that day and the measures corrected: that a
search answers differently each time (the two agreed on 114 of 119,
though they are one model given the same words), and that the Friday
re-read job reads pages that haven't changed (it doesn't).

### The plan, kind by kind

**Shuls.**
1. *Leads:* Google's "synagogue" places around the city, and the
   directories that speak for their members (the OU's, Young Israel's,
   Chabad's), asked once when the city is set up.
2. *Told apart* by the one answer to "which place is this?".
3. *The gate:* the shul's own site gives davening times (agreed for
   shuls Dec 22). Then it is a draft.
A shul only Google has, with no site of its own, waits unseen.
**Changed Dec 31 (Claude's decision):** one a directory vouches for with no
website, or one whose website won't open, is shown with a question and
starts unticked, since dropping it silently left out the largest Reform
congregation in Indianapolis.

**A real shul that posts no times is still a draft, its times blank**
(Dec 31, the owner: "Yes, include it"), when a directory that speaks for
its members or its own site shows it is a shul. This changes the gate
agreed Dec 22: Providence's Beth Sholom posts none that were found, and
anyone there would notice it missing.

**The web search is left out for now (Dec 31; the owner left it to Claude:
"you can decide what's best practice").** It was
first here because of Dec 28's measure, which was two agents working seven
minutes each. The search the site can do takes ten seconds and was the
weakest net in Portland, then in Austin, Omaha and Providence: of 38 shuls
on those cities' own lists Google and the directories had 35, the search
22, none of them new. Keeping it would do little harm, since the gate stops
most of what it gets wrong; it is left out because it would have to be built
and has found nothing needed yet. What would bring a search back: a real shul with
times on its own site that the others missed, or a new city's draft that
looks thin; then the slow, deep kind, not this one. What dropping it costs
is small minyanim with no building, which people add.

**Where to eat and shop.**
1. *The city's certifiers,* found two ways: from a register of
   agencies gathered once for every city (the owner's idea: "find them
   all upfront ... like refuah"), and from the city's own shuls, whose
   sites link to the local one. Either is offered to an admin as a hint
   ("Found: Vaad of X's list. Add it?"), never added on its own: a
   wrong list is forty wrong drafts.
2. *Their lists,* read by the list reader as today. A list is an
   authority, so a place on it is a draft once Places has found it.
3. *The tail:* a rabbi who certifies one bakery is in no register.
   Those come from people.

**Measured Dec 31 on Omaha, Austin and Providence.** The way in is the
city's own shuls: a link that says kosher on an Orthodox shul's site led to
the city's kosher page in all three. Asking Google for kosher places gave
ordinary delis; asking it for certifiers found both of Providence's. Two
things it showed:
- **Two certifiers can disagree.** Lighthouse lists about a dozen
  restaurants in Rhode Island; Rhode Island Kosher's page says none is
  reliably certified. So a list is always offered and a person chooses,
  never added by itself.
- **A community's page is not a certifier's list.** It names certified
  places beside shops that only sell some kosher food. The list reader was
  built for certifiers' lists and drafts both. Not fixed yet: until a shop
  a page says is not certified, or only carries kosher items, is left out,
  these pages are not ready to be read into drafts.

**Mikvahs.** The weakest. One national lead (mikvah.org) and no
authority, and shuls mostly don't link to theirs.
1. *Leads:* mikvah.org for the area, and each shul's own site searched
   for a mikvah page, as the trial did.
2. *The gate:* the mikvah's own site, or the site of the shul it is in,
   says it is one. Half have no site listed; those wait for a person.

**Measured Dec 31:** mikvah.org had three of the four on the three cities'
own pages, and two more real ones near Providence. It had Omaha's street
number wrong, where the shul's own page had it right: mikvah.org is a lead,
and the shul's page is the source.

**Hospitals.** Refuah, as today. Nothing new.

**Everything else** (hotels, schools, childcare, groups, a quarter of
Philly's guide): no source names them. A person adds them, and that
stays.

### What can be gathered ahead of any city

The owner: "new cities can read from some sources we already have
ready." A shelf, kept by the site owner and never shown to a
community's admin: the register of certifiers and each one's list,
the directories of shuls, mikvah.org. A new city takes what falls
inside its area. What can't be gathered ahead is what is asked around
a point: Google's places.

From a directory only a place's name, address, website and movement are
kept, never a person's details. The OU's data holds those beside each
shul (*checked*).

### How to know how much is missing

- **Overlap between nets.** Where two nets find mostly the same places,
  little is missing; where they barely overlap, a lot is.
- **An aggregator as a yardstick** (the owner's idea). What it has that
  the finder missed is worth a look; what it has that nothing confirms
  is not a miss. Shtetly's rules file names Claude's readers and says
  no, so the owner looks there by hand and gives Claude what they see.

### Done when

A city neither of us has tuned for gets a first draft from its name
alone, and against a key made by hand it has most of the shuls, places
to eat and mikvahs, with few an admin would turn down. On Philly's
shuls the search found all 14; "most" and "few" for a new city are for
the first real try to set, not guessed here.

**Set Dec 31, with the owner:** the draft is a good starting point, not a
count of everything. It is done when the established places are there, what
is there is right, an admin has little to do, and people add the rest. A
wrong fact counts against it more than a missing place.

### What it is not

- **Not adding places on its own.** Everything found is a draft in
  set-up's "Add places", not in To do (Dec 31). Trust is step 5.
- **Not a nightly job.** A web search took about seven minutes and 160
  page reads a city. It is for setting a city up, and perhaps a few
  times a year after.
- **Not a census.** A tail no source lists will always arrive through
  people.

### Order to build in

Each part measured before it is built, as the readers were.
1. The shul finder: Google's places, the directories, the gate. Tried on
   cities not yet seen, against each city's own published list.
2. The register of certifiers, gathered and kept; a new city handed
   the ones that cover it.
3. The shelf for the rest (directories, mikvah.org).
4. A screen for setting a city up, where its first drafts arrive.

### The owner's decisions, Dec 28

1. **Which kinds.** Shuls, where to eat and shop, mikvahs, and
   hospitals as they are (Claude's pick, taken).
2. **Sources that turn automated readers away.** The owner's own, not
   Claude's pick: **the site's reader may try a directory whose rules
   file allows it though its server refused a plain request** (Chabad's:
   its rules file names an address for its centers as allowed). The owner, the
   same day: "whatever we do for minyanim with the reader to get around
   websites we can do for the other websites." What that reader does,
   read from the code (`menuReader.ts`, `renderPage.ts`): it asks
   plainly; a page that turns it away (401, 403, 429) it opens in a
   real browser, as many sites turn away anything that isn't one, and
   reads what is drawn; a "prove you're a person" page it gives up on
   and never answers. The same reader, with the same stops, reads a
   directory. Nothing is added to it for this. Claude does not build a
   way through such a check; that limit is Claude's and is unchanged.
   A site whose rules file says no to AI readers by name (the Reform
   movement's, Shtetly's) is not read at all.
3. **How a new city's first drafts arrive.** A screen of its own for
   setting a city up, drawn for the owner before it is built (Claude's
   pick, taken).
4. **GoDaven.** A lead only, as decided Dec 22. Unchanged.
5. **When.** After Day 1 is proven and step 3's second part is merged
   (Claude's pick, taken).
