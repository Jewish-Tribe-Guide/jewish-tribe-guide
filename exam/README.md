# The exam

The reader is the product: it finds a place, reads its own pages, and keeps
what it read current. The exam is how we know whether a change to the reader
made it better or worse. Until Dec 22, 2026 each fix was checked on the one
place that prompted it.

```bash
npm run exam                 # every kind
npm run exam -- shul-times   # one kind
npm run exam -- --only mekor # one page (part of its id)
npm run exam -- --accept     # keep this run as the one later runs are compared with
```

It needs `OPENAI_API_KEY` (the reader's own key) and reads nothing but the AI
and the calendar's zmanim. It never touches a database or a shul's website.

## What a case is

One page, in `exam/<kind>/cases/<id>.json`:

- **the page as the reader got it** (`source`, `pdf`), saved once, so the
  result doesn't depend on what the shul's site says today;
- **the moment it was saved** (`capturedAt`): the reader is run as of then, so
  "this Shabbos" is the same Shabbos every run;
- **the listing as it was**, which the reader compares the page with;
- **what a person judged** (`judged`): the lines the reader gave that were
  right, the ones that were wrong, and any note of what it missed.

People's emails and phone numbers and the links into WhatsApp groups and Zoom
rooms are taken out when a case is built (`scripts/exam/build.mts`), because
this repository is public. `scripts/exam/cases.test.ts` fails if one is ever
committed.

## How a run is marked

For each page (`scripts/exam/score.ts`):

- **right, read again** / **lost**: of the lines judged right that the reader
  itself gave;
- **gaps, closed or open**: lines judged right that the reader never gave. The
  judging page also showed what two other services' copies of the page read
  as, and those lines were marked too. They are on the page and ours to get,
  but the reader hasn't lost them;
- **wrong, still read**: of the lines judged wrong. One judged wrong with a
  note and read again with another note is only *maybe* still wrong: it may
  have been wrong for the note alone;
- **not judged**: lines the reader gives now that nobody has looked at. They
  count for nothing until someone judges them.

A line is its minyan (which tefillah, which days or date, what time, which
season), not the note in brackets after it: the reader words a note afresh
each time. A right line is compared day by day, so "Mincha Fri" judged right
is still read when the reader gives "Mincha Fri, Sat"; a wrong line is
compared as the line it was. A right line read again with a different note is listed as
"worded differently", not lost.

The AI is asked afresh on every run, the way the nightly watch asks (two
readings that must agree, a third when they don't). So two runs can differ by
a line. A change is worth believing when it shows on more than one run.

## How steady the reader is

```bash
npx tsx scripts/exam/steady.mts shul-times all 4      # every page, four readings each
npx tsx scripts/exam/steady.mts shul-times mekor 6    # one page, six
```

says, for each day-line, how many of the readings gave it. A line some
readings give and others don't is what makes two exam runs differ.

## The accepted run

`exam/<kind>/accepted.json` is the run later runs are compared with: each run
says what is new and what is gone since it. Accept a run (`--accept`) when its
result is the one you mean to keep, and commit the file.

## Adding cases

```bash
npx tsx scripts/exam/build.mts <kind> <judged-trial> [<judged-trial>…]
```

builds cases from trials in `trials/` that saved the page itself
(`items/<id>/ours.json`) and were judged on the judging page (`marks.json`).
Several trials of one capture add their marks together.

## Every judged trial's marks

`exam/judged/<trial>.json` holds what was judged in each trial (the lines
marked right and wrong, and the notes of what was missed), copied from
`trials/`, which git ignores, by `npx tsx scripts/exam/marks.mts`. Where a
trial saved the page itself it can become cases; where it didn't, this is
still the record of what a person said of the reader that day. Run it again
after judging a trial.

## A case is a page as it was handed to the reader, not the site itself

A case saves what the reader was given (the page's words, its calendar's
weeks and services), not the shul's raw page and feed. So a change to how a
page is *fetched and laid out* (`readListingPage`) doesn't show in the exam
unless the cases are rebuilt. `build.mts` does one such rebuild: these pages
were saved an hour before calendars began to be read for this week and next
every day, so it lays out each calendar's missing week from the services
saved with it (`weeksAdded` on the case says so). Saving the raw page and
feed, so the whole of a read can be replayed, is not built.

## What it doesn't cover yet (Dec 22)

- Only shul times, and only Philly's 28 pages. The other judged trials (about
  2,000 lines on some 75 pages of shuls outside Philly) didn't save the page
  itself, so they can't be replayed; those pages need capturing again and
  the lines that differ judging again.
- A page's pictures are fetched from the shul's site at run time, not saved.
- Mikvah hours, sections, certificates, list matching and the finders have
  judged trials and no cases.
- Lines nobody has judged: there is no quick way yet to judge them from a run.

## The set-aside pages

`exam/shul-times-set-aside` holds pages from cities the reader was never
tuned on (Cleveland, Boston, Detroit; Dec 22), judged before the reader was
touched. The reader is never fixed against them: a fault found there is
fixed from another place's page that shows the same thing, and this exam is
run only to measure. Its score is the honest one.

```bash
npm run exam -- shul-times-set-aside
```

## The matching exam

```bash
npx tsx scripts/exam/match.mts build <google-trial>   # cases from a judged kosherGoogle trial
npx tsx scripts/exam/match.mts                        # run them: no Google, no AI, a second
```

Whether a place a kosher list names is the place Google has. The cases
(Google's answers) are git-ignored: its terms don't let us publish them.

## The other readers (Dec 22)

- `npm run exam -- mikvah-hours` and `mikvah-hours-set-aside`: a mikvah's
  hours and notes, on saved pages, marked as the minyan exam is. A
  section's note is compared by its section and how it begins.
- `npx tsx scripts/exam/fields.mts [readings]`: a shul's denomination,
  over the saved words of its site (`exam/denomination/`). Right, silent
  and wrong are counted apart.
- `npx tsx scripts/exam/short.mts [readings]`: a food place's Short
  Description and Meat/Dairy. Its cases hold Google's words, so
  `exam/short-description/` is git-ignored; build them with
  `short.mts build <trial> <set>` from a trial's `truth.json`.

The set-aside sets are measured, never fixed against.

## The events exam

```bash
npx tsx scripts/exam/events.mts                     # every saved page, two readings each
npx tsx scripts/exam/events.mts 3 --only weitzman   # one page, three readings
npx tsx scripts/exam/events.mts --set set-aside     # only the pages the reader wasn't built on
npx tsx scripts/exam/events.mts lines weitzman      # a page's words, to judge its lines against
npx tsx scripts/exam/events.mts save <set> <timezone> <url> …   # save pages as cases
```

Today's events reader (`readEventsSource`, the AI for a page of words,
`eventsToKeep`) over saved events pages (Dec 25). A case holds every address
the reader fetched and what came back, the page as a browser drew it, and
the day, so a run is the reader's work and not the site's. A calendar feed
or a page's own event data is read by code and is the same every run; a
page of words is read by the AI afresh.

A line is `<date> <time or all day> | <title>`. `judged` in a case holds the
lines marked `right` and `wrong`, the events on the page the reader `missed`,
and who judged (`by`: `person` or `claude`). A run says how many right lines
are still read, how many wrong ones still are, how many missed ones are read
now, and how many lines nobody has judged.

Two sets: `tuned`, Philly's own sources, which the reader was built on; and
`set-aside`, pages in cities it had never read (Atlanta, the Five Towns).
A change is judged on the set-aside pages.

The pages are other people's and a calendar can name people (a bar mitzvah,
a shiva), so `exam/events/` is git-ignored, as `exam/kosher-match/` is: the
cases are on the machine that saved them. A saved page's events pass, so a
case is as of the day it was saved.


## The list exam, its first part: what a page is

```bash
npx tsx scripts/exam/lists.mts          # every case
npx tsx scripts/exam/lists.mts kcl      # cases whose address has "kcl"
```

Whether the Add box takes a page for a list of places (its own, or one it
links to, a file included) or for one place's own site (`pageIsList.ts`, Dec 25).
`exam/lists/cases.json` holds addresses and the answer a person knows, so
the pages are read live and a site that changes can change a result. It
asks nothing of Google and reads no database. Run it twice: the AI is
asked afresh each time.

## The list exam, its other parts

```bash
npx tsx scripts/exam/listsRead.mts           # the reading: names read, names lacking, names invented
npx tsx scripts/exam/listsRead.mts save      # save Washington's list as a case again
```

`listsRead.mts` is the one to run before changing what the list reader is
asked: today's reader over saved lists, marked against the names each is
known to have, from something other than the reader being marked. For
Keystone-K's, Mekor Habracha's and KCL's that was the parse of the page by
the code once written for each; that code was deleted on Dec 30, so those
three cases are as saved on Dec 27 and can't be made again by code. For
Washington's directory it is the entries its page lays out. The saved
pages are other people's and are git-ignored (`exam/lists/pages/`), so the
cases are on the machine that saved them.

## The list exam's whole path

```bash
npx tsx scripts/exam/listsPath.mts           # the working lists
npx tsx scripts/exam/listsPath.mts --aside   # the set-aside ones: at the end, once
```

runs a certifier's saved page through the site's own code for a list an admin
gives, and holds the drafts against an answer key written from the page before
the first run, by the three rules in `docs/design.md`. Google's answers are
saved the first time. Run it from the folder the code is in: from another
checkout, part of the code comes from there. The cases are in
`exam/lists/path/`, which isn't committed.
