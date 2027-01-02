# Where things stand

The running list of what's outstanding, kept in the repo so it survives a
change of Claude account (artifacts and Claude's own notes stay with the old
account). Update it in the same commit as the work that changes it. How
the user likes to work is in `docs/how-we-work.md`.

Last updated: Jan 2, 2027.

Finished work moved out on Nov 21: every "Done …" section is in
`docs/history.md`, in the order it was here. On Nov 22 the long sections
behind the open list followed it, so this file is the open list and what's
decided. Look there for why something
was built the way it was; this file is what's open.

## Which design step we are on (checked Dec 31, 2026)

**Steps 1, 2 and 3 are closed (the owner, Dec 31: "ok close steps 1, 2 and
3"). Step 4 is built and waits to be merged.**

The first version of this table called step 2 "proven" and step 3 "done"
because the gate the design sets for starting step 4 was met. The owner,
the same night: "we're on step 4 but actually haven't finished any step".
That was right: a step is done by its own "Done when" line in
`docs/design.md`, not by whether the next may start. It also listed
Refuah's hospital matching as holding step 1 open, from a note in the
code; step 1's finish line doesn't name hospitals, and that matching (by
map position and a telling word of the name, measured on 24 hospitals
Dec 23) stays as it is. Each row now says how it was checked.

| Step | Its finish line | Done? | How it was checked, Dec 30 |
| --- | --- | --- | --- |
| 1. Places, once | The Add box, lists and Google all match through one answer, and the Dec 24 to 25 mismatches can't happen | **Closed Dec 31.** A typed name is still matched by its words; the admin seeing what was found is the check | The first check (Dec 30) called this done and was wrong: which place the guide has was asked the one way (`samePlace`), but which of Google's places a name means was not. On the matching exam's 178 judged rows the Add box's own way took a place on 28 where waiting for a person was right. Now a list's row takes Google's place only when `samePlace` says it is that place. A name typed by an admin still goes by its words alone (`nameCarries`); they see the name and address it found at once. |
| 2. Day 1 on shuls, food and mikvahs | Set-aside lists pass the three rules with no wrong fact (`docs/design.md`, changed Dec 31; the owner: "ok add those to the design and build it"); shuls and mikvahs get the times and hours their sites post | **Closed Dec 31,** on Claude's own marks | Lists: third set-aside run, Dec 31 (two London certifiers and Montreal, 68 places, on code committed before the answers were run): nothing lost, no wrong place, nothing wrong. Shuls: fourteen never read before, Dec 31: 139 lines, none wrong ("Shul times, the same treatment", below). Mikvahs: the two set-aside exams, Dec 31: 57 of 63 and 62 of 69 right lines read, 1 of 14 known wrong still read. That one, every lost line and every unjudged one is a note in the site's own words, picked differently; no opening hour was lost or wrong. Every mark is Claude's; no person has checked them. |
| 3. Every fact carries who said so, and when | The count, run again, shows every fact written or confirmed after the build with a witness and a date, and the six kinds a watch reads at or near all | **Closed Dec 31.** The site owner's screen of it moved to step 5 | Counted on live after the Dec 31 night (07:07 UTC, read only, `scripts/facts-count.mts --since=2026-12-30T17:09:00Z`): 172 facts given or confirmed since part 2 reached live, all 172 say who, none "nobody". The six kinds a watch reads: phone 148 of 148, hours 116 of 119, website 134 of 144, hechsher 72 of 72, davening times 14 of 14, hospital contacts 12 of 12. Facts with any date went from 886 to 855 of 1,437 that night: a check now dates only the fields it read (`factWitness.ts`), so an address or a website that had borrowed its box's date lost it. Addresses (70 of 151), descriptions, tags and photos are still mostly undated, as step 3 left them: nothing reads those. |
| 4. Finding | A new city's first draft made from its name alone: the established places there, what is there right, little for an admin to do, people add the rest | **Built and merged Dec 31 (PR 572);** migration 139 on dev and live; the owner's to close after Memphis on live ("Setting up a city", below) | Run whole on two cities never tuned for, Indianapolis and Memphis, Dec 31, on a local copy. See "Setting up a city" below. |
| 5. Trust earned | The desk holds only exceptions | Not started | Nothing built. Has step 3's screen to draw: the site owner looks up any fact and sees who said it and when. The admin's version (stickers on each row, drawn Dec 28, canvas "Who said so, on a place") is not planned. |
| 6. The other readers | Each behind the same five parts, its exam first | Not started | Events has an exam (Dec 25). Menus are off for Philly on live. |

**Setting up a city, built Dec 31 (`claude/set-up-a-city`).** The owner, on
boards W1 to W5: "Yeah I think that makes sense if you think it does".
Making a community starts the finder by itself; it works in the background
for four to over ten minutes, in stretches (`/api/cron/find-places`), and
the morning run takes up one that was cut off. Set-up has "Choose your
categories" and "Add places": a row for each kind, its places ticked, the
admin unticks the wrong ones and adds the rest in one go. Found places are
**not in To do**, its count or the morning email. A place with a question
starts unticked. **Nothing changes until migration 139 has run** (dev, then
live with the owner's OK).

Whole runs, local copy, Dec 31 (`exam/finding/`):

| | Shuls | Food | Mikvah | Hospitals |
| --- | --- | --- | --- | --- |
| Indianapolis | 5 of 8; the other three had no website or turned readers away, and are shown with a question since (`a8c358aa`; not run again there) | none, and no certified restaurant was found by hand | 1 of 1 | 2 |
| Memphis | 6 of the 7 on the Federation's old guide (Or Chadash is the other) | the 6 certified addresses on Baron Hirsch's page, and one Kroger with a question | Baron Hirsch's, as its own; Beth Sholom's found too | 2 |

St. Louis (read before, so not a test of finding) was run for its
certifier's own list: OV Kosher's nine places had the hechsher filled in,
its name a choice by itself. Stopped after ten minutes, still opening the
other kosher leads. One wrong shul row: "Religious School at Shaare Emeth",
beside Shaare Emeth itself at the same address.

Beth Sholom of Memphis's usual times match its own page line for line. A
shul whose website won't open, and one a directory vouches for with no
website, is shown with a question (Claude's decision, Dec 31; dropped
silently before). A shul whose site is slow gets a second, longer turn.

**The first run on live: Memphis, made by the owner, hidden, Dec 31.** Done
in four minutes: 6 shuls (Baron Hirsch, Beth Sholom and Temple Israel with
times; Chabad's site didn't open there), 8 food rows, one grocery, 2 hospitals,
**no mikvah**. Two causes, both fixed on `claude/setup-own-category`:
mikvah.org answered live's plain request 403 and wasn't then opened as the
reader opens other pages (that step had no browser on live until Jan 2's
fix, `browserRoutes.ts`); and Beth Sholom's mikvah was found and taken for Beth
Sholom itself, the shul it is in. From the owner trying it:
- **Built (the owner: "build Make your own category"):** that line under
  Choose your categories opens Site's own screen; Back and Create return.
- **Built (drawn first; the owner: "rest of the drawing looks great"):** Add
  places opens with a box that says it is finding places, or has finished
  and how many; each kind says Finished, Looking now, Next or None found.
  To do's row says the same and turns while it works, and asks again every
  20 seconds. Choose your categories says "6 categories on", not their
  names and "are ready", which read as the search being done. Grey words,
  no green ones.
- **A found shul's dated times show when it's opened (built Jan 1):** Baron
  Hirsch of Memphis had a week of times saved and its opened place showed
  only the usual times, "Not found" (the owner: "This makes me think that
  the reader didn't find davening times"). "This week's schedule" and
  "Next week's schedule" are there now, for any new place in To do or
  set-up, and the usual times of a shul with dated ones are under "Not on
  the listing yet". Usual times stay as fields (the owner asked, Jan 1;
  "I hear that"): every one of Philly's 14 shuls has them, and for 6 they
  are all there is.
- **Editing a week kept in two parts could lose its Friday morning (fixed
  Jan 1).** Found on Baron Hirsch's times, and true of any shul whose
  weekdays and Shabbos are read as two posts with the Friday in both: Edit
  didn't list Friday's Shacharis, and changing anything else in that week
  took it off. Visitors' pages were right until someone edited. Edit uses
  the page's own rule now (`weekPostOf`). Whether an edit already lost one
  on a live shul wasn't looked for; a week's times are gone after the week.
- **A found logo is the place's photo (built Jan 1):** copied into the
  guide's storage as the place is filed (`draftPhoto.ts`), whole on a white
  square, for the admin to change or take off in its first row. Tried on
  Memphis's eight: five right (Kroger's is its real logo, which was first
  written here as a wrong one), one a stock photo (ruled out since), two
  that don't load. Places found before this have none.

**Left as it is (the owner, Dec 31, shown a sketch: "I think I'm ok with
how it is now I think"):** when a kosher page never says who certifies its
places (Memphis's is a shul's page), each has that question and starts
unticked, and the admin opens each to choose the certifier. Ticked and added
without opening, a place goes on with no certifier. The idea not built: one
box over the list, "Who certifies the 3 ticked?". A certifier's own list
doesn't have this: its name becomes a choice by itself.

Seen, not fixed:
- Times posted only as a picture or a PDF aren't read (B'nai Torah of
  Indianapolis's monthly PDFs; Young Israel of Memphis's).
- A shul's this-week times can hold one minyan twice, once as "other"
  (Beth Sholom of Memphis, 6:00 pm).
- The OU's directory vouches for a shul but its denomination stays blank.
- Walking distances fail on the local copy: OpenRouteService answers 410,
  "Deprecated HeiGIT API URL". Live not checked.

**Design step 4, three new cities (Dec 31).** Austin, Omaha and Providence,
never read before, each from its name alone, against its own community's
pages written down first (`exam/finding/`). Test scripts only
(`scripts/trial/shulFinder.mts`, `kosherFinder.mts`, `mikvahFinder.mts`).

| | Found | What came of it |
| --- | --- | --- |
| Shuls | 35 of 38 by Google and the directories (hand-checked) | 31 of 41 websites gave times; of the first run's 203 lines four were wrong (a family program as Shacharis, an online minyan run from New York, two morning services labelled Mussaf) |
| Food | The city's kosher page, in all three, through an Orthodox shul's site | Certified places drafted, but so were shops that only sell some kosher food |
| Mikvahs | mikvah.org 3 of 4, and two more | One wrong street number on mikvah.org |

Open from it:
1. **Fixed Dec 31: a shop a page says is not certified got the certifier.**
   The list reader is now asked of each place whether the page says it only
   stocks some kosher goods (`only_carries`, `placeListRead.ts`), and leaves
   it out only when the page has those words. The admin is told the names;
   a chain's branch left out while another is kept is told by its address.
   A store with a kosher bakery or deli stays. (Correction: of the eight on
   Rhode Island Kosher's page only one was called uncertified; the other
   seven are "Store Bakeries", now read as the bakery only.) Run twice on
   the final wording: Omaha 4 of 4 left out both times; Austin 0 and 1 of 1;
   South Austin 2 and 3 of 4 (some of the misses are one name written two
   ways, some a shop kept by one reading, which is drafted with the
   question); no certified place left out. Twelve certifiers' lists to
   drafts, twice: 0 wrong places, 0 conditions dropped; the one marked lost
   (Falafelim) is drafted and mismarked, the same on the old code. **Seen,
   not fixed, older than this:** Center City Soft Pretzel is taken for a
   maker with no shop by about one reading in three, old code and new.
2. **Fixed Dec 31: a name split by a page's own styling is read whole**
   (`MID_WORD`, `menuReader.ts`): "Garde" + "n Grille", "H" + "anukkah".
   Joined only where one side is a single letter and the next is a small
   one; joining as a browser does would have made "Mincha4:30". On 742
   saved pages it changes 13 and gets two words wrong, in text no reader
   uses. The exam pages it changes were read before and after: the same.
   Still split: "Barre tt's Garden" (two letters each side).
3. **An established shul with no times posted is left off.** The gate asks
   for davening times; Providence's Beth Sholom (Orthodox) posts none on the
   pages read, and Touro's site didn't open. **Decided Dec 31 (the owner: "Yes,
   include it"):** it is a draft with its times blank when a directory or
   its own site shows it is a shul. Built Dec 31.
4. **Reading many shuls at once makes sites fail to open** (six of seven
   failures, all fine when read three at a time). The set-up run must pace.

**The whole Providence draft, put together for the owner (Dec 31):** 27
shuls (17 with times), 13 places for food, 3 mikvahs. What it shows:
5. **Fixed Dec 31: a place was given the page owner's name as its certifier
   when the page doesn't say who certifies it** (`listGuide.ts`). Rhode
   Island Kosher's page recommends Life's A Bagel, Zayde's Market and
   Crescent Ridge and names no certifier. After a list is read, its page is
   now asked whether it is its owner's own list or a guide to the area too.
   It is a guide only by words copied from the page, and only when two
   readings agree; then a place it doesn't say its owner certifies is
   drafted with no certifier and the admin is asked, and the nightly watch
   neither confirms it, gives it the certifier, nor calls it gone. Asking
   for the words that say "we certify these" was tried first and dropped:
   St. Louis's own list never says it. Measured on 24 saved lists (the
   set-aside ones not run): no certifier's own list lost its certifier in
   any run; Cape Town's page is caught too (two ice cream counters it says
   are not under supervision). Providence run twice: right both times.
   Seen, not fixed: the Stop & Shop that page calls not certified is
   sometimes drafted, with that question on it, in place of its certified
   bakery; two of Lighthouse's packaged foods (Anchor Toffee, Popette of
   Pendulum) were drafted as places in one run.
6. **Fixed Dec 31: certified places nearby not matched on Google.** NAVAD
   Bakers (the list adds "(formerly Buns Bakery)") and Wildflour (the list
   adds "Vegan") are drafted now: words in brackets aren't the name, and
   "vegan" is left off as "kosher" is. Over 1,036 saved pairs of names it
   makes five new matches, all right; the 12 lists of the whole-path exam
   have no wrong place. "Root on Broadway" is not a miss: Google's only
   Root is on Broadway in Newport.
   Greenline Apothecary in Providence has closed for good, so it is rightly
   left out.
7. **Fixed Dec 31: Chabad of Barrington's records are joined**
   (`joinFound.ts`). The search gave a street, Chabad's directory a point
   on the map; the street is now asked for its point. A bare point joins
   the nearest place, and two different street addresses are never joined
   by nearness, which also parts Portland's Kesser Israel and Ahavath
   Achim, wrongly one shul until now. Replayed on 11 saved runs of four
   cities: every change right. A fresh Providence run: 21 of the 24 shuls
   on the key go on (20 before); the three missed are Fall River and
   Newport.
   **Barrington is still not a full draft.** Its street comes only from the
   web search, which the design leaves out for now; from Chabad's directory
   alone it is a name, a town and a map point, with no website to read.
   With the search, the website it gave was chabad.org's page for
   Providence, not Barrington's own, and chabadri.org doesn't open.
8. **Too many questions on food:** 32 on 13 places, about 24 not worth
   asking ("Ave" against "Avenue", "Baked fresh daily" as a condition, "Is
   this the place?" on a name that matches, Food Type blank on 12).
   **Left for now (the owner, Dec 31: "I'm fine with it for now but maybe
   that will change"). Open to raise again.**
9. **Sites that don't open for the reader:** Beth Sholom, Touro,
   chabadri.org (three Chabads). They are drafted with times blank.

**Three newsletters still show as quiet (looked into Dec 31): left over
from item 122, not a new fault.** Resend was not delivering from Dec 10 to
28. Mail reaches the guide again: Society Hill's on Dec 29, Kol Tzedek's on
Dec 30. The Shtiebel's, Mekor Habracha's and BZBI's last ones came on a
Thursday or Friday (Dec 3, 4 and 10), so their next are due Dec 31 or Jan
1. All three shuls' times were checked against their own websites on the
Dec 31 night. **BZBI's came Dec 31. If either of the other two is still quiet on Jan 2,** look for its
email in Resend: an email whose read fails isn't read again.

**The gate for starting step 4, as the design words it** ("a clean second
night for Keystone-K's list, and Mekor's and KCL's lists moved", and step
3's second part merged) **is met**, checked on live and on GitHub. That
allowed step 4 to start. It does not make step 2 or 3 done.

**The three lists on live, night by night** (the `watch` and `job_run`
tables, read only):

- **Keystone-K's.** Its one full read on the one reader was Dec 28,
  17:32 UTC: 45 rows read, 36 of the guide's places confirmed, one card
  filed (House of Kosher, to add Keystone-K; since approved), six rows
  left out as not places to go, one not found on Google (Kosher Crops).
  Since then its page has not changed, so it has not been read again and
  has filed nothing: Dec 29 07:00 (a run that did not finish, though this
  list's part did), three runs by hand on Dec 29, and Dec 30 07:00, the
  first night that finished. That is the clean second night.
- **Mekor's (kept as "IKC").** Moved Dec 29. Read that day at 15:15 UTC:
  76 rows, 25 of the guide's places confirmed, nothing filed. Dec 30's
  night: page unchanged, no error, nothing filed.
- **KCL's.** Moved Dec 29. Read at 15:15 UTC: 206 names, 4 of the guide's
  places confirmed, one row left out (a school's kitchen), nothing filed.
  Dec 30's night: unchanged, no error, nothing filed.
- **Dec 31's night, all three (read from live, Dec 31).** The run finished
  in under two minutes: 64 of 64 checked, 3 not working at the time. Each list was read
  again from scratch, the first time without anyone pressing a button:
  Keystone-K's 45 rows, 37 confirmed; Mekor's 76, 25 confirmed; KCL's 206,
  4 confirmed. No differences, no cards. Nothing in it reopens step 2 or 3.
  PR 570 (shul times) was merged after the run, so its first night is Jan 1.
- **Also from that night.** BZBI's newsletter arrived Dec 31, 13:03 UTC, was
  read, and filed a card. **The card has one wrong line:** the email says
  the New Year's Day minyan is at 9:00 on Zoom, and the card has that and
  the usual 7:45 too. A one-day change should replace the usual time that
  day. Seen, not fixed (the owner
  took the 7:45 off when approving). **Mikveh Israel disagrees with itself** about
  Friday, Jan 1: its homepage says 4:25, its calendar 4:30. The site shows
  4:25 and nothing tells an admin the two differ. Seen, not fixed.
  The look-again job's one try, the Elkins Park eruv's website, failed;
  its link was a dead page (404 since Dec 24 at least); the owner changed it
  to the shul's homepage the same day. No page says that eruv's status; the
  shul announces it by email, and its sender is still unknown.
- **Philly's desk through it:** seven cards since Dec 28, six from shul
  pages and one from Keystone-K's list. Two were wrong and turned down
  (Mekor Habracha's summer times, on Dec 28's morning run); none filed
  after that run was turned down.

**The owner, Dec 30: "Yes, close them"** (steps 2 and 3 before anything
more on step 4); Dec 31, "Yes, fix them" of what Kansas City found, then
"are these all patches or do you think these are the right things to
do?", then "would be really nice if you could ask these questions
instead of me", and of the bar, "Whatever bar you think makes sense".
**Next:** step 4, finding (built; "Setting up a city", above). PRs 568, 569 and 570 (shul times) are
merged.

**Shul times, the same treatment (Dec 31, on `claude/time-rules`; the
owner: "Yes, do it").** A Baltimore shul's sheet showed 4:15 and 4:40 AM
on Shabbos. The AI had read "4:15" as the sheet has it; the site then took
a time with no am or pm for the morning. Of every line in the exam runs
saved so far, the only impossible hours were 8, all from that one sheet.
Now such a time stays in the page's words and is asked (`bareClock` in
`scheduleReader.ts`, used for a page and for a pasted message; the rules
are in `docs/design.md`). No separate limit on hours was built: after the
fix, no run gave an impossible one.

| Shul exam | Right lines read, before | After (last two run twice) | Known wrong still read, before | After |
| --- | --- | --- | --- | --- |
| shul-times | not run | 272 of 274 | not run | 0 of 12 |
| set-aside | not run | 225 of 234 | not run | 1 of 42 |
| set-aside-2 | not run | 296 of 315 | not run | 1 of 10 |
| set-aside-3 | 215 of 229 | 222, 216 | 2 of 27 | 1, 1 |
| set-aside-4 | 145 of 157 | 150, 145 | 0 of 9 | 0, 0 |

The scores move by a few lines from run to run on the same code; the
change is that no 4 AM is given. Those runs also held a bare Selichos time
as unsaid; that was put back to the morning after, and no page in them has
one.
**Fourteen shuls never read before** (Columbus, Cincinnati, Nashville,
Louisville, Minneapolis, Phoenix), read once: 12 gave times, 139 lines on
22 pages, each checked by Claude against its page, **none wrong**. Two gave
none: Golf Manor's page only links to its calendar, and Kenesseth Israel's
times are in a bulletin PDF that couldn't be fetched. Seen missed: Keneseth
Israel's events page has a dated Friday night and Shabbos morning that
weren't read (its services page gives both).
**Seen, not fixed:** a page that says "Morning Minyan" with no prayer named
is sometimes "Other" and not Shacharis (Keneseth Israel, Louisville).

**Three rules, and an exam of the whole path (Dec 31, on
`claude/list-path-exam`, on top of PR 568; the owner: "is there a better
way to do this", then "ok add those to the design and build it").** Every
list is held to three rules (`docs/design.md`; `src/lib/listRules.ts`):
nothing on it vanishes, a draft is the place it means or the admin is
asked, a condition is never dropped. The site keeps them on every read: a
row nothing accounts for shows on the list's screen and is reported.
`scripts/exam/listsPath.mts` runs saved lists through the site's own code
and marks the drafts against answers written before the first run.

| Run | Lists | Places | Lost | Wrong place | Conditions dropped |
| --- | --- | --- | --- | --- | --- |
| Working lists, first run | 5 | 60 | 1 | 0 | 0 of 11 |
| Set aside, 1st | Cleveland, Seattle, Queens | 175 | 1 | 0 | 0 of 2 |
| Set aside, 2nd | St. Louis, Cape Town, Bergen County, South Florida | 235 | 2 | 0 | 0 of 21 |
| All twelve, after the fixes, twice | 12 | 472 | 0 | 0 | 0 of 35, 0 of 33 |
| **Set aside, 3rd** | London (KLBD, KF), Montreal | 68 | **0** | **0** | none on them drafted |

The counts are after each mark was checked against its page. Of the 16
marks on set-aside lists, 11 were Claude's answer key or marking, 2 were
right places at an address the list has differently, and 3 were losses. The answers are Claude's, from the pages; no person has checked
them. A set-aside list that was fixed against became an ordinary one, so
the third run was on lists nothing was fixed for.
**What it found and is fixed:** "Southwest" not read as SW; a row folded
into another place's draft and not said, by three ways; the self-check
asking the same loose question as the step it checks; a list and Google
giving one phone and two addresses, not said; a Council of Rabbis, a Va'ad
with a straight apostrophe, and a list's own symbol not taken for the
certifier; a failed lookup counted and not named.
**Seen, not fixed:** a certifier known by one word (KLBD) isn't taken for
one, so each of its drafts asks; "6900 Bd Décarie" and "6900 Decarie" are
read as two addresses, which asks needlessly; about one place in six is
named as not found (caterers with no shop, mostly); a bagged-vegetable
company is drafted on some readings.

**The pass through the draft (Dec 31; the owner: "great let's do it").**
Every fact the draft code states (`placeDraftRun.ts`, `placeListDraft.ts`),
asked one thing: did the source say it, or is the site guessing? What
Google, a place's own site and the quote-checked readers give was in
order. Found and fixed, each with a test seen to fail on the old code:
1. *Google's place taken for a list's row on words of its name* (Columbus:
   a kosher food truck drafted as the restaurant that owns it, which sells
   ham). Asked of `samePlace` now; on the matching exam it keeps 92 of 97
   right matches, and the other five read "not found".
2. *Nothing said when the list gave only a name, or another phone than
   Google's.* The draft asks "Is this the place?".
3. *What a list says over several places was dropped* by the check built
   earlier that night. Words on the page that can't be tied to one place
   go to the admin as a question.
4. *A place under two rows kept only the first's word* (Cincinnati: a meat
   kitchen and a dairy one, drafted as Meat). Both now.
5. *The list's own entry never reached the admin* ("Renewal on hold. The
   linked LOC expired December 31, 2024"). It is beside the certifier when
   that row is opened. It is not a question on the draft's front, so a
   lapsed certificate can still be approved by someone who doesn't open it.
6. *The admin's screen said "Google Maps: Not found"* over a place that was
   found and only in doubt. Seen in a browser, fixed.
**Tried and taken out:** widening the reader's "is all of it certified?" to
cover "only at times". It pinned a page's general disclaimer to some 200
places. As it stands the reader flags 16 and 11 of 16 part-certified rows
on two runs (`listsCaveat.mts`): the exam's to judge.
**A list of bare names drafts its places now (built Dec 31; the owner:
"yes, build it").** Nashville's 15 places had been read, none drafted and
nobody told. When an admin gives such a list, each name is looked for on
Google inside the community's own area (30 miles, `SUGGEST_MILES`), must
be a place that sells food by Google's kind, and is drafted with "Is this
the place?". No web search for a site: nothing would check it. At night
its names still aren't looked for, and the list's screen names what
wasn't added. **Measured on KCL's names from Philly** (52 of 207, nothing
saved): 4 taken, three of them a barber, a daycare and an investment
firm; with the food check, 1. **Nashville again:** five drafts, the right
places and the right branches; the rest named, a Vanderbilt dining hall
and Woodlands (Google has it under a longer name) among them.
**What a list says of a place's status is on the draft's front ("Its list
adds: ...").** Louisville's Bristol Catering, kosher only on request, was
drafted as certified with those words behind a row. The reader's yes or no
on it wavers (14, 16 and 11 of 16 on three runs); its note is there for
16, 16 and 15. The cost: a list that says "Pas Yisroel" of each place puts
a line on each draft. Seen in a browser. **Louisville** has four rows, so
it says little about a list. **Seen, not fixed:** a chain's row "White
Bridge Road location only" fills "What isn't kosher" with those words,
though that branch is wholly certified. None of the times of Nashville's
or Louisville's shuls were checked against their sites.
**Minneapolis, Phoenix and Houston (Dec 31, late).** Every place drafted
was the right one. Four faults of the site's own, fixed:
1. *Two branches a list writes alike were one row* (`mergeListReads` went
   by name alone): Minneapolis's 22 rows, in every reading, became 20.
   Kansas City's bagel shop's second branch was this too; it had been put
   down as one page's misread and left, wrongly. Philly's three lists don't
   change by it (measured). The list reader's version is not raised.
2. *A web search's page for another branch was taken without asking which
   place it is* (a mall's second Cinnabon, lost unsaid). Both ways to a
   place are asked now.
3. *The certifier's own page was taken for a shop's website* (Phoenix's
   butcher; 1 of 93 list drafts).
4. *A list's heading became its certifier* ("Kosher in Houston", on
   fourteen places). The reader is shown the page's title (nine lists of
   nine named right, twice over), and when it can't tell, no certifier is
   made of the heading and each draft asks.
Seen, not fixed: where the address agrees, a list's phone that differs from
Google's isn't mentioned (Phoenix, three); a duplicate row can remain when
two readings name a branch two ways (counts only, not drafts). The shuls'
times weren't checked against their sites.
**A correction:** an entry below says the Add box and the nightly run treat
a list in two ways. They don't; both are one path.
**Cincinnati** (hidden `cincinnati-rehearsal`, and `cincinnati-two` after
fixes 4 and 5): 21 rows, 17 drafts, 3 left out as makers, 3 not found and
named; no place taken for another; Kroger's kosher deli asks about the
store. Zichron Eliezer's seven usual lines match its davening page.
Sha'arei Torah's and Golf Manor's weren't checked against their sites.

**A draft no longer says a certified shop is a "Kosher Store" (BUILT Dec
31, a change to what was built Dec 24 to 26).** A page of shops shows a
place's certifier only once "Kosher Store" is answered, and since Dec 24
a draft answered it for any shop given a certifier. No list says that:
certifiers list ordinary supermarkets for a kosher deli, a bakery or a
fish counter beside the kosher grocers (Kansas City's Hen House; by
Claude's reading of the saved lists, eight such rows on five lists, seven
of them on Philly's own two). Now the certifier is kept and the admin is
asked, first: "<certifier> certifies it; all of the store, or a part of
it?" (`placeDraftRun.ts`). **The cost, said plainly:** a real kosher
grocer on a list is asked the same question, where it used to arrive
answered. **Tried first and taken back out:** asking the list reader
which part is certified. On its first measure it got 5 of 8, missed the
supermarket that prompted it, and made the reader call three other rows
part-certified by mistake; tuning it further would have been fitting the
question to these lists. The new test fails on the old code (1 failed);
two older tests that held the old answer are changed. Not seen in a
browser. No reader's question changed by this.

**The shul reader's exam has a Kansas City page (Dec 31,
`exam/shul-times-set-aside-5`).** Beth Israel Abraham and Voliner's
Minyan Times page, saved as the reader got it; marks are Claude's, from
the page read in a browser. 15 of 15 right lines read; 0 of 2 gaps
closed (weekday Shacharis, Monday and Thursday 6:30, the other days
6:45, laid out in a table beside "Week of Dec 21 only"). Not fixed, on
purpose: one page's layout is the exam's to count, not a thing to nudge
the reader for. The same goes for Meshuggah Bagels' second branch, one
row in about 430.

**Columbus, the sixth city (run Dec 31 on dev, hidden community
`columbus-rehearsal`, with both fixes; nothing on live).** Untouched
before. Given one at a time: four shuls, "Columbus Community Mikvah",
buckeyekosher.org. The answer key is Claude's reading of the list.
- **Both fixes held on a city they weren't built on.** Graeter's arrived
  with "Sundaes that contain baked goods such as brownie or cake are not
  certified kosher" in its box, and a caterer with "All dairy production
  is not certified…", each the list's own words.
- **A fault of the site's logic: a place taken for another by its name
  alone.** The list is names only, no address or phone. "Smoked on Chai
  BBQ" was drafted as Google's "Smoked On High BBQ" at 755 S High St,
  certified, with nothing to look at. That restaurant's own site (read)
  sells a holiday ham and names Smoked on Chai as its kosher food truck,
  at another address. So the certifier was put on a restaurant that
  isn't kosher. The name rule that let it through (`nameCarries`, most
  of a name's words and the word it begins with) was itself added on Dec
  26 for the same kind of miss in Memphis. **Fixed the same night** ("The pass through the draft", above). (This
  entry first said the Add box and the nightly run treat a list in two
  ways; they are one path.)
- **A fault of the site's logic: five caterers drafted as certified**
  that the list heads "occasionally under Vaad Supervision by customer's
  request", certified only when a table card or label says so (Alibabka,
  Arie Catering, Cameron Mitchell, Premier Events, Simply Special
  Catering). Whether the reader said so and the new check dropped it
  (the words stand above the names, and the check looks under each), or
  the reader didn't say, isn't established.
- Also seen, none of them said as fact by a draft without a question:
  Krispy Kreme asks about "KOA" as a certifier; three places not on
  Google carry a website found by web search that may be another
  business's (each marked "found by its own website"); the university's
  Hillel asks whether it is open to the public.
- **Shuls:** four right places. Torat Emet this week's times only, said;
  Ahavas Sholom two usual lines and this week's; Tifereth Israel four
  usual lines, two of them filed as "other"; Beth Jacob none found. None
  checked against its site line by line. **The mikvah:** not found on
  Google, said so, nothing drafted.
- 18 drafts are left waiting on dev in the hidden community.

**What a list says isn't certified reaches the draft (BUILT Dec 31, on
`claude/design-step-4-gate`).** The list reader was already asked whether
everything at a place is under the supervision, and its answer went
nowhere. Now it also copies the page's own words for it
(`not_kosher_quote`), code keeps them only when they are on the page with
the place's name and before the next place (`listCaveat`,
`kosherListFood.ts`), and the draft's "what isn't kosher" box is filled
with them, marked as the list's; a page with no such box puts them to the
admin. **Measured** (`scripts/exam/listsCaveat.mts`, the list exam's
fourth part; five saved lists, Pittsburgh's added; marks are Claude's):
part-certified rows given the page's words, **0 of 9 before, 9 of 9 on
both runs after**. One more row was given words and marked a mistake,
Washington's Keany Produce ("The Vaad does not certify vegetables that
require checking"): it is on the page under its name, Claude's marks had
missed it, and they are corrected, so 10 of 10 and none by mistake. **The
reading itself, since its question changed** (`listsRead.mts`): 389 and
386 of 399 names before, 389 and 390 after; not places to go left out 9
and 9 of 11 before, 9 and 8 after; real places left out by mistake 0 and
2 before, 0 and 0 after. The new test fails on the old drafting code (1
failed). Unit 9,824, types, lint, knip. **Not done by this:** a place
already on the guide whose list says part isn't certified gets no card;
the nightly comparison wasn't touched. Not seen in a browser.

**Kansas City, the fifth city (run Dec 31 on dev, hidden community
`kc-rehearsal`, with the fix above; nothing on live).** Untouched but for
its mikvah, which is a set-aside case in the mikvah exam. Given one at a
time, each after the one before had its draft: four shuls, "Kansas City
Community Mikvah", and vaadkc.org. The answer key is Claude's reading of
the Vaad's pages.
- **The right page was taken for the list:** its "Eat" page, the eight
  places it certifies, and not "Shop", which lists ordinary supermarkets
  it doesn't certify. 8 of 8 rows read and drafted, the certifier named
  right; two asked "Open to the public?" or "A place to go?" (a seniors'
  lunch programme, a school's café), rightly.
- **Wrong: Hen House Market is drafted as a "Kosher Store".** The page
  says its kosher delicatessen and its bakery department are kosher; it
  is an ordinary supermarket. The draft's rule that a certified shop is a
  kosher store is right for a kosher supermarket (Washington's two) and
  wrong here. Not fixed.
- **A gap the draft doesn't say: Meshuggah Bagels' second branch.** The
  page gives two addresses under one name; one draft, the first.
- **Beth Israel Abraham and Voliner:** right place. Its eight usual lines
  and this week's two agree with its Minyan Times page, read in a browser
  (Friday 7:00 in summer, Shabbos Mincha 30 minutes before sunset, 4:50
  this week). **A gap the draft doesn't say: weekday Shacharis** (Monday
  and Thursday 6:30, the other days 6:45), which that page gives in a
  table laid out beside "Week of Dec 21 only".
- **Kehilath Israel:** right place, "No times found on its site". Its
  Services page has the heading "Upcoming service times" and no words
  under it; its calendar wasn't looked at. **Beth Shalom:** right place,
  one usual line, four dated parts, Conservative; not checked line by
  line. **The Chabad House and the mikvah:** the box asked which page
  each is for and drafted nothing.
- **A correction to Pittsburgh's entry below:** the two lines at Shaare
  Torah whose time is the word "daily" are not a fault. The reader keeps
  a minyan a page names with no time, with the page's words where a time
  would go (its own rule since Dec 20, `scheduleReader.ts`), and the page
  says "a daily minyan". Claude called it wrong before reading that rule.
- The 11 drafts are left waiting on dev in the hidden community.

**Pittsburgh, the fourth city (run Dec 31 on dev, a hidden community
`pittsburgh-rehearsal`; nothing on live).** Chosen because no trial, exam
or tracker entry names it. Given through the Add box, all at once: four
shuls by name, "Pittsburgh mikvah", and the certifier's home page
(vaadpgh.org). Every draft was read, and each doubt checked against the
place's own site in a browser. The answer key for the list is Claude's own
reading of the Vaad's page: 21 places.
- **The list was found behind its link and read whole:** 21 of 21 rows,
  the certifier named right ("Vaad Harabanim of Pittsburgh"). 18 drafted,
  each on the place the list means as far as checked (14 by the list's own
  phone or address; Giant Eagle's bakery, The Pop Cakery, Tahini and Manna
  by name only). The kosher grocery went to Grocery as a Kosher Store.
  Three inside Carnegie Mellon aren't on Google (Sweet Plantain, Fire &
  Stone, The Edge): named on the list's screen, not drafted, as built.
  Four more inside a college or a centre arrive asking "Open to the
  public?" or "A place to go?".
- **Wrong: Mondays Brewery is drafted as certified.** The list says only
  the beer of its own brand is certified and no food or other beer served
  there is. The draft has the certifier and nothing else. The page has
  fields for this (a part-certified switch and a note) and the reader
  filled neither. Not fixed.
- **Shaare Torah: nothing read the first time** ("Its pages couldn't be
  read"), when six things were given at once. Its site posts times, and
  the site's own finder, run alone, found its Minyanim page in 41
  seconds. Given again alone, it was read. Why the first failed isn't
  established; six at once is Claude's doing, not what an admin does.
  **Wrong in what was then read:** its page says there is "a daily
  minyan" and gives no time, and the draft has two usual lines whose time
  is the word "daily". Its monthly Sephardi minyan (9:15, with a
  condition) wasn't read. Its two Shabbos times and today's are right.
  Not fixed.
- **Poale Zedeck:** right place, this week's times in four dated parts and
  no usual ones, said so; the two of today's checked against its home page
  agree. **Beth Shalom:** right place, seven usual lines and this
  Shabbos's; not checked against its site line by line. **Young Israel:**
  right place, no times, rightly: its "Davening Times" link leads back to
  its home page, which has none.
- **The mikvah:** the right place from the words "Pittsburgh mikvah". Its
  site posts no hours in words; it is by appointment through a booking
  calendar. The draft's hours are Google's, marked as Google's, and the
  reader took one thin note from the site. So for the third fresh city in
  three, a mikvah's hours are not something its site posts plainly
  (Memphis an app, Washington a nightly sheet, Pittsburgh a booking
  calendar).
- Not checked: how Meat kept as a list of one and Dairy kept as a word
  show on a place's page (the field takes several); the night after
  (upkeep); Google's hours for anyone.
- The rehearsal's 23 drafts are left waiting on dev in the hidden
  community. Claude's scratch scripts are in `.pwtmp/pgh*`.

## Start here (written Dec 25, at the end of a very long session)

Read `docs/design.md` first: it is the agreed design, and every change is
judged by whether it moves toward it. Claude leads; the owner is asked
only for writes to live, what visitors see, and whether Claude's judging
of a reader is right. No fix without a measure first.

- **Open:** PR 536 (`claude/day1-next`), the night's work. Don't push to
  it. New work goes on `claude/day1-lists`, branched from its tip.
- **Next, in order:**
  1. **Mekor's list on the general list reader: DONE on dev, Dec 25** (`claude/day1-lists`). Its row is marked for the general reader, as "IKC". What it took:
     - **A list that names a certifier for each place** (`rowCerts`): whole about its own (a place on it under another certifier only gets a card to take the IKC off), a mention of the others (added, never taken off), and silent about one with a list of its own here (`ownListsOf`: Keystone-K, KCL), the place itself included (`anothersToSay`).
     - **A row with no certifier read, on such a list, says nothing.** Found by the real run on dev, not by the comparison: one reading left a Keystone-K bakery's blank and it was to be given the IKC. Fixed with a test that fails the old way; the wrong card and a duplicate draft that run made in dev's To do were turned down by Claude.
     - **The run asks how a row is marked before its address** (`watchRunner.ts`): Mekor's reader was chosen by the list's address, so marking the row would have changed nothing.
     - **The one identity knows one spot numbered two ways** (a few doors off, a digit mistyped; `placeMatch.ts`'s comparisons), names that begin with the same word at one spot, and a name a letter apart at one phone. A counter inside a shop stays its own place.
     - Tried and taken back out: giving each row every link in its part of the page. It tied two places the list itself has wrong and mistied five others.
     **Measured** (`scripts/exam/listsNightMekor.mts`, dev's data beside `compareMekor`, two runs alike): nothing to take a hechsher off, nothing to add, no new place. Mekor's own reader finds two the general one doesn't: places the guide has archived, which it would bring back and the general reader leaves alone (an admin took them off). **A real run on dev through the site:** 76 read, 24 confirmed, nothing filed. **Against live, read only:** the move would file nothing. Keystone-K's comparison is unchanged (9 of 11, 3 alone). Unit 9,861.
     **To move live's:** this branch merged and deployed after PR 536, then the row marked, with the owner's word.
  2. **KCL's list on the general list reader: DONE on dev, Dec 26.** Its row is marked for the general reader, as "KCL". What it took: the run reads a list's words from where they are (the page, the page a link leads to, or a file: the reader says which link, checked, and a PDF's text is read by code, `listBehind`); a new edition of the file is a change though the page's words are the same (its address is part of what is compared); and **a list of bare names only confirms** (`bareNames`: no place drafted from a name, none given the certifier from one; one that says the certifier and that no name could be still gets its card). **Measured** (`scripts/exam/listsNightKcl.mts`, beside KCL's own reader on dev's data): 206 of its 207 names read, the same four places confirmed, none to take KCL off. **A real run on dev through the site:** 206 read, 4 confirmed, nothing filed. **Against live, read only:** the same; the move would file nothing.
     **Keystone-K's list is on the one list reader ON LIVE since Dec 26, about 23:00 UTC** (the owner: "deploy finished, move keystone on live"): after PR 536 was merged and its deployment seen to succeed, with the dry run shown first; one row, by `scripts/move-list-to-one-reader.mjs`, read back after. Its first run there is the next morning's (07:00 UTC): it should confirm about 39 places and file two cards (Kosher Crops as new; House of Kosher to add Keystone-K). **To look at after that run.** Mekor's and KCL's on live still run on the readers written for them. **PR 537 merged Dec 26, 23:20 UTC.** Both moves were dry-run against live after it (one row each, no place and no suggestion changed; each would file nothing). **The owner, Dec 26: "Wait for tomorrow"**: Keystone-K's first run on the one reader is seen alone first, so that anything off is known to be its; then these two are moved, with the owner's word again at that time, once PR 537's deployment is seen to have succeeded (the run asks a row's mark before its address only from that code).
    **Dec 28's run, read from live (read-only): Keystone-K's fix has not run yet.** Its row still says 1 of 48 confirmed, nothing filed, the same as Dec 27. Not the fix failing: a list whose page has the same words as its last reading is not read again (`runPlaceListWatch`, `last === hash`), and Keystone-K's page did not change, so Dec 27's wrong reading stands until the page changes or an admin presses Check now on the list (a full read, which would confirm about 38 and file two cards). **So this is not clean night one of two.** **Dec 28, with the owner's go-ahead ("Yes, clear it"): the saved fingerprint on Keystone-K's list row on live was set to nothing** (one field on one row, dry run shown first, read back after), so Dec 29's run reads the list with the fix; that run is the one to look at. There is no Check now on a list's screen in Places (only Remove): Claude had said there was. **The owner ran the watches job by hand in Vercel at 17:32 UTC that day ("ran it, check what it did"), and Keystone-K's fix held.** Read from live after, read only: the run finished in two minutes, no error. Keystone-K's list: 45 read, **36 of the guide's places confirmed** (1 the morning before), **one card filed, House of Kosher to add Keystone-K**, six rows taken as not places to go (a wholesaler, a food programme, a shul's kitchen and three makers), and its fingerprint kept. **Kosher Crops was not drafted:** the row was read and not found on Google this time, so it is named on the list's screen and not in To do; Claude had expected a draft (it has been drafted on some readings and not others, a produce distributor). **This counts as the list's one right read; the night of Dec 29 is the quiet night after it.** Mekor's and KCL's ran on their own readers, nothing new. **The shul pages, first run with PR 545:** the five usual-times pages whose checks didn't agree (Mekor Habracha's davening page among them) changed over to their words-only fingerprint without being read, their checks as they were, and nothing was filed for Mekor. One page was really read: Mikveh Israel's home page, whose heading now says January's services, and it filed one card for Jan 1 to 2, which looks real. The gap it shows, not fixed: a reading made wrong by our own code is kept for as long as the page's words stay the same, whatever is fixed after. Mekor's and KCL's ran as usual on their own readers (Mekor's 59 of 76, nothing new filed; KCL's 4 of 207). **The shul pages:** 22 pages, all 22 read again once with the new fingerprint, none failing, 4 cards (the night before: 3 cards, 10 pages changed), so no wave. Two look real (Lower Merion's and Mikveh Israel's next week posted). **Two are wrong: Mekor Habracha's "No longer there" for its two summer Mincha and Maariv lines, which are still on its page** (read Dec 28): the reading dropped them. **Why (read from the watch's own record, Dec 28):** the page was asked three times; one reading gave the two summer lines and two left them out, so the agreed reading had none, and the watch's note says so itself ("Seen on one reading only"). The comparison then took the agreed reading as the whole page and filed the guide's summer lines as no longer there. So a line one reading in three still sees is filed as gone, on a page that didn't change. A reading with the summer lines is kept on the watch; why it didn't stand for these words (`sameWords`) is not yet known. Not fixed; nothing was changed. The count was 24 pages on Dec 27 and 22 now; why is not looked into either.
    **Dec 29's run, read from live (read-only): the run did not finish, so this is not a clean night.** It started at 07:00:22 UTC, checked 111 of Philly's 121 watches by 07:02:43, and then its record has no finish, no error and no summary: it was cut off at its five-minute limit with something still being read. **Not reached: all five shul newsletters, four menus (Luhv, Center City Pretzel, Shlomo's, Mike's Chicken) and BZBI's worship page.** Which of those ten hung is not known: the run logs each start and end to Vercel's logs, which Claude can't read from here. The newsletters carry the newest code (PR 554's look for a missed email, which asks Resend and then reads with the AI, neither with a time limit of its own), so they are the first suspect, not a finding; the same code finished in two minutes in the owner's run at 17:32 on Dec 28. Runs with no finish happened before 554 too: Dec 3, 4, 10 and 17. What did run was quiet, as hoped: Keystone-K's page was unchanged, so it was not read again and nothing was filed or asked twice (36 confirmed and House of Kosher stand from Dec 28's 17:32 read, since approved); Mekor's list 59 of 76 with nothing new filed, KCL's agrees; 21 of 22 shul pages checked, six read or carried, none failing, none filed, and Mekor's davening page filed nothing (PR 545 was merged Dec 28 15:05 UTC, before the run). No card was filed for Philly overnight, and no newsletter card either, since none was reached. The later jobs (menus, walks, look again, the morning email) all finished. **The list moves and step 3's second part wait for a night that finishes.** The owner looked: Vercel's log for the run stops at 07:02:32, eleven seconds before the last watch was saved, so it had dropped the last lines and can't name what hung; Resend's log shows every call the newsletters made answered. **Built Dec 29 (`claude/dec29-morning-check`, not merged): the run stops waiting for any one watch 270 seconds in** (`WAIT_FOR_NO_WATCH_AFTER_MS`, `runAndRecord`'s `giveUpAt`). That watch is recorded as not working, "Took too long to read", so the morning email names it, and the run finishes with its record. It does not fix whatever hangs: the next night it happens names it, and that is the thing to fix then. Two tests, both red against the old wait.
    **Dec 29, 14:36 UTC: the owner ran the watches job by hand with the time limit in (PR 559), and it named what hangs: all five shul newsletters.** The run finished at 270 seconds with its record ("Checked 53 of 64 · 5 not working", 11 left for the next night); each newsletter says "Took too long to read"; BZBI's worship page was not read again, because it waits behind BZBI's newsletter (one site at a time). Keystone-K quiet again, nothing filed. **The cause is PR 554's nightly catch-up** (a newsletter's check read the sender's latest email when the guide hadn't): every sender had an unread email from the two weeks the webhook was off, a newsletter's read takes minutes, five ran at once inside the shared run, and none finished, so each night would have tried again. Claude had said that code finished in two minutes in Dec 28's 17:32 run: wrong, 554 was merged at 23:39 UTC, after it; both runs with the code hung. Where in the read the minutes go is not measured (no key here can read received mail). **Built Dec 29 (`claude/newsletter-catchup-out`, not merged): the nightly check reads no email.** It still fails every newsletter while Resend's webhook is off, which is what would have caught Dec 14. `readMissedEmail` is deleted (it is in PR 554's history). **Left open by this: an email whose read fails after the route has answered Resend is not read again**; the sender's next email is the next read. **The owner's idea (Dec 29), to come back to: is one nightly job for every watch the right shape?** Claude's view: fine for one city, wrong as the site grows; the standard is a queue, each watch a job of its own with its own time limit, log and retry; the middle step is a call per kind, as the run already makes a call per community. A missed email's read is the first thing that needs it. Menus are off for Philly on live since 14:13 UTC (the owner's switch on the site owner's console).
    **Both built Dec 28, on `claude/dec28-morning` (the owner: "Build both"), not merged.** *Why the saved reading wasn't used:* it was the answer to the week before's question (its key is the one for Dec 20 to Jan 2, worked out from the page; Dec 27's change looks only under "the same words", which this page had never been given). The Dec 28 read kept nothing at all, so a third reading likely failed, and the old one was carried on. Nothing to fix there once the page isn't read. *A new week reads only a page that could give a time by date* (`givesDates`, `pageDates.ts`): a calendar, a file, pictures, or words naming a day still to come (a month and day, a month and year, a day in figures; a date with no year is the one nearest today, so last summer's fast is gone by). A page of usual times is read when its words change. **Counted on live, read-only: of the 17 shul pages that open without a browser, 7 are such pages, and no reading of any of the 7 had given a date**; 5 more need a browser and weren't counted. A page whose fingerprint was kept with this week on it and whose words are the same isn't read on the change-over, **if this is deployed and a night runs before Sunday Jan 3**; after that each of those pages is read once more. *A minyan the listing has that one reading still gave is no longer proposed gone* (`shulPageRead.ts`); the note still says "Seen on one reading only". Tests fail on the old code: 1 and 2. **Not done by this:** Mekor's watch still says it differs until its page changes or an admin presses Check now on it; the owner is to turn down its two cards. What a page gives only in a Hebrew date isn't seen as a date.
     **All three of Philly's certifier lists now run on the general reader on dev.** On live all three still run on the readers written for them: Keystone-K's can move once PR 536 is deployed (it would file two cards); Mekor's and KCL's need `claude/day1-lists` merged and deployed too (each would file nothing). Each is one row, with the owner's word. Then the three readers written by hand, and what only they use, can be deleted.
     **Dec 30: the three nightly readers written by hand are deleted (`claude/list-readers-out`, the owner: "Yes, start both"), and the parsers are not, yet.** After the first unattended night on the one reader read all three lists right. Gone: the nightly run of each (`runKeystoneWatch`, `runMekorWatch`, `runKclWatch`, the run they shared, their tests), Keystone-K's run from code alone before migration 070, and the two places that sent a newly given Keystone-K, Mekor or KCL address to those readers (Add's box, and Lists' add): every list given now goes to the one reader, named for its certifier. A row still marked the old way (none on live or dev; the test seed has three) is recorded as not working, and is not read as a plain page. **Found while cutting, not fixed, and the reason the parsers stay:** the admin's Kosher certification page (the Kosher box on a place in Places, `/api/admin/watches/kosher`) and Add's "is it on a list" still read the three lists with the parsers written for them. On live since the lists moved, that page no longer finds Keystone-K's list at all (it looked for it by a kind the moved row no longer has), and it fetches Mekor's page and KCL's PDF afresh every time it loads, since the one reader keeps no copy for it; Add's "is it on a list" has no copy to look in, so it can find nothing. Not looked at in a browser. The fix is to have both read the one reader's record, after which `keystoneWatch.ts`, `mekorWatch.ts`, `kclWatch.ts`, `kosherJob.ts`'s three-list comparison and the exam's hand-read baseline can go; it changes what an admin's Kosher box says, so it is its own piece of work. **Looked at on dev, Dec 30 (`claude/kosher-box-one-reader`, nothing built; dev's three lists moved the same way on Dec 25).** The page's answer, read in a browser signed in as an admin: Keystone-K's list is not found at all; Mekor's page and KCL's PDF are fetched and parsed on every load (1.6s); 60 of 93 food places come back as "on Mekor Habracha's list", since the old comparison counts every place on Mekor's page whoever certifies it; and 12 places come back as new on a list, four of them marked "suggested after tomorrow morning's read", a promise of the old readers that nothing keeps now (they are rows the one reader leaves out on purpose: an institution's dining hall, a supermarket's bakery). A food place's page in Places showed no list under its Kosher box either way (Cherry Grill: "Not checked" on dev). **It is four screens, not one box:** (1) To do's handling of a list's card (`waitingGroups.ts`: what a card would make the Kosher box, Remove the listing, "It's … now", Bring it back), which knows a list's card by three signatures only ("Keystone-K list (automated)", "Mekor Habracha list (automated)", "KCL list (automated)", `watchFindings.ts`), so a card from Mekor's list under its new name ("IKC list (automated)"), or from any other city's list, is not taken as a list's card there; not looked at how such a card is drawn; (2) a place's Kosher box in Places (`openedPlaceBoxes.ts`); (3) Add's "is it on a list" (`readNow.ts`), which needs each list's last read kept, and the one reader keeps only counts; (4) the site owner's Kosher lists rows. **Claude's plan, not started:** the one reader keeps the places of its last read on its watch (the same slot the old readers used); a list's card is known by its watch being a list, not by three names; the page answers from that record for any community, with no "tomorrow's read"; then `keystoneWatch.ts`, `mekorWatch.ts`, `kclWatch.ts`, the three `*Run.ts` reads and `kosherJob.ts`'s three-list comparison are deleted, and the list exam keeps its saved answer keys as files. About two days with the admin suite, and each screen photographed before and after. **BUILT Dec 30, the same day (`claude/kosher-box-one-reader`; the owner: "Kosher page now").** The one reader keeps the places of its last read on its watch; a list's card is known by how its watch signs ("… list (automated)"), not by three names; the page and Add's check answer from that record for any community; the three parsers, their read files, the exam scripts that compared a night against them and the old three-list comparison are deleted (about 3,400 lines out). **Looked at on the local test database, with that morning's real readings of the three lists put on their watches** (the reader itself can't be run outside the app, and the app's own Check now would have asked Google about new places): the page answered in a quarter of a second with nothing fetched (1.6s before); Keystone-K's list found, 31 places on it; IKC's 24 (the old page said 60 were "on Mekor Habracha's list"); KCL's 4; a place on Keystone-K's list says "Checked nightly" on its Kosher box in Places; Add's check found A La Karte on Keystone-K's list with Keystone-K and Meat to fill in, and said "Not found on Keystone-K, IKC or KCL’s list" for a made-up name. **Went with the old comparison, since nothing can make them now:** places "new on a list" worked out by the page itself, "Suggested after tomorrow morning's read", Bring it back (the old Mekor reader matched a list's new place to an archived listing; the one reader takes an archived place as known and says nothing of it; **counted on live the same day, read only, and not built:** Philly has 13 archived places, the lists' readings that morning name six of them, and none would get a card: two have a live listing the same row matches (New York Bagel Bakery, PLNT Burger), and three are rows of Mekor's page under Keystone-K, which Keystone-K's own list no longer has (Magical Sweet Shop, Nothing Bundt Cakes in Springfield, Rita's at Roosevelt Mall), so they are Keystone-K's to say and it says nothing. The owner had said to build the card "if you think we should"; with no case in Philly, Claude's view is not yet. What a card would need, written down for when a case turns up: not where a live listing matches the row, not a row that is another list's to say, asked once, and an answer that restores the listing, which the page no longer has), and the Keystone-K page link an admin could give a place. **Also general now, found on the way:** a hechsher field's "Watched" box and wording named Philadelphia's three lists for every community; the nightly email said "From a watch" for any list but those three; the Kosher certification page's own explanation still said three lists have readers written for them. **The list reader's version is 3:** each list is read once more after this deploys, to keep its places; until that read, a place shows on no list. **The list exam's three answer keys** (Keystone-K's, Mekor's, KCL's names, from the deleted parsers) are files on this machine only, git-ignored with the saved pages, and can't be made again by code. **Not done:** the same screens on live after deploy; how To do draws a card from a list that isn't one of the old three (now the same path as Keystone-K's, by the unit tests; not seen in a browser, since no such card was waiting).
     **The Add box keeps such a page as a list now (Dec 26, `claude/day1-second-city`):** the page given is what is kept, since the file's address changes with each edition, and the run reads the file from it. The answer "Its list is a file. The guide can't read that here yet" is gone. The list exam's ten real addresses: 10 of 10, KCL's now a list. **Still by address in the Add box:** KCL's and Mekor's own addresses go to the readers written for them (`isKosherListWatch`), until those are deleted.
  3. **The rehearsal's reading gaps: there were none (Dec 26).** Both were Claude's misreport, from a summary script that looked under the wrong field names; the drafts themselves are right (see the third rehearsal's entry). A report of what a draft lacks is to be read from the draft, not from a count.
  4. **The second city nobody tuned for: Memphis, run Dec 26** (a hidden community `memphis-rehearsal` on dev, on `claude/day1-lists`'s code; only its mikvah had ever been in a trial, as a set-aside). It has **no certifier's list online**, so this tests a city where an admin can only give names. Given: four shuls, a mikvah, four food places (one made up), and vaad.org. **Every draft read itself, and each doubt checked against the place's own site:**
     - **Baron Hirsch:** right place; this week's times read (two dated parts) and no usual ones, with the new note saying so.
     - **Chabad Lubavitch of Tennessee:** right place; no times, rightly: none of its pages the finder reaches has a davening time.
     - **Young Israel of Memphis:** right place; no times. Its home page has none; its "Calendar" link is a file. **Looked at Dec 26: not a reader's miss.** The file is a 28-page, 25 MB calendar of pictures with no words in it.
     - **Anshei Sphard-Beth El Emeth:** "Google says it has closed for good". Right: it merged into Baron Hirsch.
     - **Memphis Mikvah:** the right page (found by web search; it isn't on Maps). **Fault, FIXED:** its page is one of an app for many mikvahs, which then calls its own address "/home"; the draft kept that, which opened afresh is nobody's. The address searched for is kept now (`keptAddress`). **Its address is read now** (it was on the page, "400 S. Yates Road Memphis , TN 38120", after a welcome and with a space before the comma; `addressOnPage`). **Its hours are not, and the draft now says why:** the app (MikvahRSVP, which other mikvahs use too: 3 of the ~120 in the mikvah set-asides) keeps which mikvah you came for in the browser, so its Hours screen opened on its own is nobody's. The draft said "No hours found on its site"; it says the hours are on a screen that only opens from inside the site. **To build, in a fresh session, with the mikvah exam's three such cases as the measure:** a page opened after another in the same browser visit (`renderPage.ts`), used when a site's app has rewritten its page's address (`keptAddress`), by the finder, by the reading, and by the nightly watch, which must open the place's own page first each night. Known since the Dec 22 trial ("Not built: the mikvahrsvp reader").
     - **Ricki's Cookie Corner, Nosh-A-Rye:** right places, hours and a short description; no certifier, rightly said: neither site names one, and the city has no list to say it.
     - **"Zayde's NYC Deli Memphis": the worst fault, FIXED.** Google's "NYC Deli & Market", a corner shop, was drafted for it with nothing to say it might be wrong: it has two of the name's three words. A name must now be matched by the word it begins with (`nameCarries`). Given again: "Not found on Google Maps".
     - **A made-up place:** not found, rightly.
     - **vaad.org:** a directory of certifiers, taken for a list and kept as a source; its run read no places and filed nothing. **FIXED Dec 26:** a page taken for a list whose first reading gives no place at all isn't kept, and the certifier's choice added for it is taken back (the new route test fails on the old route).
     **The third city, with a certifier's list: Washington, run Dec 26** (hidden community `dc-rehearsal` on dev; the Vaad HaRabanim of Greater Washington's site had been in no trial). Given: three shuls, a mikvah, and the certifier's home page, whose list is behind a link. Run four times, each from empty, each draft read. **The shuls:** all the right place; Ohev Sholom with six usual times and dated parts, Young Israel Shomrai Emunah and Kesher Israel with this week's (their sites post no usual schedule). **The mikvah:** the right place, women's and men's notes; its hours are on a calendar it links, not read (looked at Dec 27: its Hours page links a public Google Sheet with a month of hours night by night, opening by nightfall; the guide's hours are a weekly table and notes, so a mikvah's hours by date would be a new thing to hold, not a reading fault; in the ideas list, not built); one note is the site's housekeeping ("refresh the webpage…"), not a fact about the mikvah: **fixed for the exam's case, NOT for this one (corrected Dec 27, after the upkeep run below: Washington's mikvah was drafted again with "…refresh the webpage or clear your browser's cache… call 301-681-3737 and listen to the recording which lists the current month's hours". That is one line of its page, and it holds a real fact, who to call for the hours, so the reader keeps the whole line.)** Measured on the mikvah exam (its AJU case has the same fault: "Mikvah hours will be changing… stay tuned"). The reader that picks a note's lines (`sectionNotes.ts`) is told a note never takes a line about the website, or an announcement that hours will change without the new hours. Exam, twice, the same both times: wrong lines still read 1 of 4 → 0 of 4; right lines the reader had never read 1 of 2 → 2 of 2; right lines 29 of 31 before and after. One of the two "lost" is new: New Rochelle's note no longer opens with a sentence about its preparation rooms (which a note was never meant to take) and now opens with walk-in visits; Claude takes that for better, and the marks are Claude's, so it isn't accepted as the new baseline. (A first try changed the wrong prompt, the old any-field reader's, and did nothing in four runs; undone.) **The list, as first read, was not clean. Seven faults, six FIXED on `claude/day1-second-city`, each with a test that fails on the old code:**
     - **Its certifier was named "Kashrus"**, the page's title, put on 28 places and added to the guide's choices. The reader now says whose list it is, kept only when the page says it in those words (`readListOwner`): "Vaad HaRabanim of Greater Washington". And one word that only says what such a body does is never a certifier's name.
     - **Two supermarkets were filed under Food.** The list names one business by its counters (a supermarket, its bakery, its caterer); they are one place on Maps and one draft, and the bakery row came first. A place Google calls a supermarket is filed as one whichever row names it, and shop rows are taken first.
     - **Five places at the very address the list gives weren't matched to Maps**, the list writing the name out ("Holy Chow Kosher Chinese Takeout") where Maps has it short ("Holy Chow!"). A place at the address given, whose name begins the same, is that place (`carriesAt`).
     - **"The" counted as the word a name begins with** (the rule added that morning): "The Pit Barrel Poultry Company". Fixed.
     - **A place not on Maps was named with its address run on** ("Signature Catering, 5412 Randolph Road"). Named as the list names it.
     - **Two false doubts, "Its site gives another address"**, for the same address written "1370B Lamberton Dr." and "2801 N Street, NW". A letter after the number is part of it, and a street named by one letter is its name.
     - **The list was never read "whole": FIXED.** Its page says "46 establishments" and lists two of them twice, under two kinds: 44 places. The reading was complete, and the count never agreed, so nothing could ever be said to have left the list. The page's count is compared with the rows read as well as the places; two fresh readings, whole both times.
     - **A produce distributor and a camp drafted as places to eat: FIXED, by asking the reader and taking the rule in words out (Dec 26).** The rule (`notSomewhereToGo`: words for a maker, a bottler, a wholesaler) was measured on the list exam against rows Claude marked as not somewhere to go (a maker, a bottler, a wholesaler, a distributor, a camp, a home for the aged, a hotel's kosher events programme, a shul's kitchen). **Before:** 6 of 11 left out, and 3 real places left out by mistake, all three by the rule, for "Factory" in their names (a pretzel shop, a bistro). **After**, the rule gone and the reader asked a fuller question of each row (`own_people_only`): **10 and 11 of 11 on two runs, and 0 and 1 real places left out by mistake.** Since that is a judgement and can be wrong, **a guide place the list still names is never said to have left it**, whatever the reader made of it (`namedNotToGo`): that test fails the old way.
     - A university's or a Hillel's dining hall, or a community centre's café, is drafted with a question for the admin (see the ideas list above, built Dec 26).
     - **Runs 5 to 7, from empty, after the three changes above (Dec 26): 31 drafts, the same set twice running.** The two hotels and the home for the aged are left out; the university's Hillel arrives asking "Open to the public?". Reading each draft against run 4 found three more faults, fixed with tests that fail on the old code:
       - **A real bakery was lost as a duplicate.** A list's rows found at once were told apart by a rule of their own (same website, same place), so a charity's bakery and its café, each on Maps at its own address, were one draft. That rule is gone: `draftList` asks `samePlace`, as everything else does. A chain's second branch came back the same way.
       - **A place not on Maps was drafted with no address or phone, with both on the list's page.** The list is a witness to them: they are filed as its word (source: the list), only when the page writes them as the reading gave them.
       - **Two readings that disagree on whether a row is a place to go** used to keep it as any restaurant. It is kept and leads with "A place to go?".
       - **Google's own word is a second witness (Dec 26).** A draft for a page of places to eat or shop, on Maps, that Google gives no food kind and no shop kind leads with "A place to go? Google Maps doesn't call it a place that sells food, or a shop". Measured first on every such draft in the three rehearsal cities (115 places): two had neither kind, the summer camp and a cooking school in the Five Towns, both rightly asked about, and nothing else. It can't speak for a distributor: Google gives one "food" and no more, exactly as it gives a caterer.
       - **Open, said plainly:** the produce distributor is (and, before the line above, the camp was) still drafted as places to eat on nights both readings keep them (runs 6 and 7: the camp both times, the distributor once, with the question on run 6). The exam has the reader leaving each out most runs, not all. A mobile doughnut stand and a home bakery that takes orders online, neither with an address, aren't found and aren't drafted; counted, not shown.
     **The reading itself has an exam now** (`scripts/exam/listsRead.mts`, the list exam's third part): four real lists saved with answer keys that don't come from the reader being marked (Keystone-K's, Mekor's and KCL's own readers' parse of the page, by code; Washington's entries as its page lays them out). **First score: 375 of 378 names read (99%), none the keys don't have, 4 of 4 read whole.** The three lacking are on Keystone-K's and are left out on purpose or in doubt: a wholesaler, a food programme, and a shul's kitchen the reader takes to be for its own people.
     **The fourth run:** 33 drafts, every one with the right certifier, 17 with Meat, Dairy or Parve, 27 on Maps, both supermarkets on Grocery as Kosher Stores, 17 with nothing left to look at. The six not on Maps: a place in another city under the same name, a brand Google has as "Dunkin'", three with no pin, one caterer.
     **Against the Day 1 bar:** every place given landed on the right page, or was rightly refused, once the deli fault was fixed. Shuls got the times their sites post, with one unread file in doubt. The mikvah was found and its hours were not read. A certifier's list could not be tested here. **So: the bar is not yet passed on mikvah hours, and the list part needs a city that has one.** Fixes on `claude/day1-second-city` (branched from `claude/day1-lists`, whose PR 537 is open); each new test fails on the old code.
- **Waiting on the owner:** PR 536 merged and deployed, then their word to
  move Keystone-K's list on live (one row; it would file two cards, counted
  read-only by `.pwtmp/keystoneLive.mts`). Menus off on the owner's console.
  A look at the rehearsal's 86 drafts at `/fivetowns/admin` on a preview.
- **On dev now:** Keystone-K's list runs on the general reader. The hidden
  `fivetowns` community holds the third rehearsal's drafts.

## The main product: one box (the scoreboard, kept current)

The user, Dec 24: "are we actually going to get the main product
working? that we can just add a place or list or calendar or newsletter
and it'll just work?" An admin gives one thing in Places, Add, and it
arrives in To do filled in. Update this table as each row closes.

| You give | Today (Dec 24) | Left |
|---|---|---|
| A place (name, website, Maps link) | Works in the box; tried on real places | Nothing |
| A list | **Works in the box** (Dec 24). A list the nightly job knows is added for it; any other is read once and each place drafted, its certifier added to the page's choices. Tried on Dallas Kosher's list with nothing saved: 7 of 8 drafted in 41s, 3 with nothing to look at | Watching a list's places land in To do through the screen; rereading an unknown list nightly |
| A calendar | **In the box** (Dec 24), known by its address; added to the events the site reads | Trying it on a real calendar |
| A newsletter | Outside the box: sign the guide's address up; To do asks which place the first email is from, with a guess | Built Dec 24, in a pull request: it links itself when the sender's address is at the place's own website, an eruv's too; else To do asks as before |

The two stopgap buttons came off Lists the same day, once the box took a list and a calendar.

## Pages without a map get the home's right column (Dec 24, built, not pushed)

On branch `claude/pages-with-rail`, started after PR 525 (merged Dec 24).
On a computer 1,280 wide or more, You, Zmanim, Feedback, About and Privacy
sit in the home's middle column with the rail beside them and no bar
across the top. From the user's look at the first pass:

- About and Privacy: Set location, Tell us and "On this page", nothing
  else ("a weird mix of this page and all pages").
- Zmanim: Right now, no Coming up ("looks funny that we have zmanim on
  the right when we're already there").
- You and Feedback: Right now, Coming up, Your places. You's cards are
  two across; Feedback's other cards sit under its form.
- A page that hasn't the community's places loads them for Right now,
  on a computer only.

Right now not showing minyanim or events (the user, Dec 24): the user
fixed it themselves the same day, in the admin.

Noticed by the user, Dec 24 (an idea, not a decision): "I'm finding
myself wanting to tell you to add these reader things rather than me
doing them on the website". Worth asking each time what made telling
easier than the box, since that gap is what the admin still lacks.

Also on this branch (Dec 24, the user: "Just the board", then "You can
do this too"):

- **The Minyan board says "Checked <date>" on every row**, on a quiet
  line of its own, as a place's row does; the green "this week's times"
  is gone. A festival's own schedule still says its name. The search
  screen's and a hotel's walk list's minyan rows too.
- **The Feedback page is gone.** A note about the site goes through Tell
  us, which already put it on To do under Feedback (tracker 115). Its
  address sends a saved link home; a saved tab or header link to it is
  dropped when read. The admin's Forms list has no Feedback row. Left as
  they are: the three `feedback_*` columns (unread), the `feedback`
  screen name in a few address helpers, and Tell us has no Privacy link
  of its own (the page's form had one).

- **Live shows rows on a category page, not cards** (the user, Dec 24:
  "Yes live should do rows instead of cards"; it had been Cards since
  Dec 11). Previews and local dev keep the switch.

Found by the suites on Dec 24, showing only at some hours of the day,
neither from this branch's own changes:

- The home feed's "51 more open in Food" links each loaded a whole
  category page on every visit to the home. They load on a tap now
  (`intent-prefetch.spec.ts` failed 3 of 3 before, passes 5 of 5).
- `board-minyan-sheet.spec.ts` took "the next minyan" and "its shul",
  which change while it runs around the time a minyan starts: it failed
  9 runs in 10 at 3 to 4:30pm. A test fault, not the site's (the box
  reopened after a reload 8 times in 8 when watched): it takes
  tomorrow's first minyan now, and a shul with a day that opens.

A second fast follow, on `claude/phone-fast-follow` (from PR 527's
branch; built Dec 24, the user: "have these branch off for another fast
follow"):

- The home feed's end says "All 53 open in Food", the whole count: "50
  more open in Food" read as fifty open. "All minyanim today" likewise.
- A listing's "Checked <date>" has the rows' tick and colour.
- "Save to contacts" is off the phone row: it didn't save on a phone and
  the user found it "too extra" (`vcard.ts` deleted;
  `docs/what-the-site-is.md` job 8 says so).
- A phone sheet opens full when you type in it, and stays full
  (MobileSheet, every sheet): Tell us went from 432 to 588 of 664 on a
  tap in its box. Add to You already opened full. Set location is a
  panel under the header, not a sheet, so the keyboard never covered
  it: left as it is. Not seen on a real phone with a keyboard up.

Still to do from that hour:

- **Drawn Dec 24 ("Yes, draw both"), neither built, for the user to
  react to:** on the canvas, page "Adding - the admin page and Add to
  You" (https://claude.ai/artifact/Kpmi2x8UcuZEKg4ZzSnS62).
  - The admin's Add page (M0 today; M1 to M4): the box first, three
    cards saying what it takes, one green line saying what a thing was
    taken for before it's sent, "Anything we should know?", what was
    added today, and by hand as one row at the foot with its own page.
    M5 is the other way, picking the kind first. My pick is M1.
    The user's idea, Dec 24, asked as a question, not decided: a first
    screen choosing "add by hand" or "have the guide add it", then M5
    for the guide's way. My answer: no chooser screen; M1 with by hand
    as its foot row, and M5's kinds as M1's three cards.
    Their second idea, same day, also a question: the chooser screen,
    then only M2 and M3, the kind worked out from what was typed (no
    M5). My answer: the second half is M1's flow already; in place of
    the chooser, by hand as a second card on the box's page.
    Both drawn Dec 24 ("Draw both"), neither built: N1 (the box, with
    "Fill it in yourself" as a card under it; my pick) and N2 then N3
    (a choosing screen, then the box alone). Both drop M5.
    The user, Dec 24: "I like N2, but I don't like N3", which should be
    "a regular adding page. Like a form, guiding through the add with a
    submit". My answer: agreed, and that page is M2 (what is it, the
    green line, anything we should know, Add it), then M3. So the
    user's pick is N2, then M2 and M3, with M4 for by hand. **BUILT
    Dec 24** on `claude/add-pages` ("agreed with the N2 M2 M3 thing"):
    Add opens the two ways; the guide's form says what a thing is taken
    for before it's sent (a website is opened to tell a list from a
    place; Google is asked nothing) and keeps "Anything we should
    know?" with the draft for To do (no reader is given it); by hand
    lists the pages with their counts. Each screen has its address
    (`?add=`, `&how=guide`, `&how=hand`).
    Asked after, not decided: whether "Added today" belongs on the
    guide's form, with Add it as a button across and its line under it.
  - Add to You on a phone (Y0 today; Y1 to Y3): opens full with shuls
    near you and places opened lately, results as plain rows in the
    sheet, the bookmark fills and the sheet stays. "Opened lately"
    needs the phone to remember what was opened, which it doesn't today.
    **BUILT Dec 24** on `claude/add-pages` ("I think so"), but for
    "Opened lately", left out as my call: the user was unsure of it, and
    it needs the phone to keep what was opened. A phone's sheet opens
    full with the keyboard down, so the picks show. The boards were
    drawn dark; the sheet is the site's own white.
  - Set location, asked Dec 24 ("Keep or change"), not decided. My
    answer: keep the panel under the pin; inside it, addresses found as
    rows in the panel (AddressInput's `inlineSuggestions`), not a list
    floating over it; "Use my location" for "Share my live location";
    the question heading goes; maybe addresses used before. **Drawn
    Dec 24** ("I'm fine drawing"), boards S0 (today) to S3 on the same
    canvas page; not built. "Used before" is the part I'm least sure of.
    Seen while photographing S0: the addresses found for "1500 Walnut"
    include Coatesville, Voorhees and Wilmington, so they aren't kept
    near the community.
    The user asked what the standard pattern is. My answer, from memory
    of delivery, maps and travel apps, not measured: one list, "current
    location" first, then saved or recent places, then what's found as
    rows in that same list; the place set is said in words where
    distances show. S1 to S3 are that list. So "Used before" is the
    standard, and I'd now keep it.
    The user, Dec 24: DoorDash's "comes from the bottom… feels like a
    very different experience from S1-S3". My answer: they're right, and
    I'd change my pick: on a phone a sheet from the bottom, as Tell us
    and Add to You are, with the same list in it; a computer keeps the
    panel under the pill. My reason for the panel (the keyboard never
    covered it) went when sheets began growing to full on typing. This
    would change "Set location … stay as they are" (settled earlier the
    same day). Not decided, not drawn as a sheet.
    The user: "should we just copy door dash?" My answer: copy what it
    does (the sheet, the box, current location, used before, matches as
    rows), not its look, and not its delivery steps (Home and Work
    labels, apartment and drop-off details, confirming a pin on a map).
    To draw from the real thing I need a screenshot of it from them.
    They sent one. **Drawn from it Dec 24**, boards T1 to T3 (same
    canvas page), not built: a sheet from the bottom, the search box
    first, Nearby with Use current location, then Used before, the one
    in use tinted and ticked; rows measured from the screenshot. Left
    out: its pencil, Home and Work, the X (ours says Done). The
    screenshot shows the user's own addresses, so it is not on the
    canvas or in the repo.
    They then sent DoorDash's computer screen: a window in the middle
    of the page, not a panel under the control. My answer: it matters,
    and I was wrong to call the panel the standard there; a computer
    should get the same list in a window, as Add to You is on a
    computer (ActionDialog), so one list serves both. Not decided.
    The user: DoorDash "also shows the address on mobile idk if we
    should do that or not". My answer: yes, but only once a place is
    set, as short words in the pin's own button (a computer's pill does
    this already), never "central Philadelphia" for nothing set, which
    was taken off on purpose. Whether a phone's header has room on
    pages with a title is unchecked: draw it first. Not decided.
    **Set location BUILT Dec 24** ("Build and draw") on
    `claude/add-pages`: T1 to T3's list in a sheet on a phone and a
    window on a computer, with Used before. Three changes to earlier
    decisions, for the user to weigh on the preview:
    (1) a phone's sheet was taken back on Dec 11 ("still janky… put it
    back to how it was before where it came from up top": an iPhone's
    keyboard came up over it). This one opens at full height with the
    keyboard down. Not seen on a real iPhone; if it's janky again, the
    panel is one revert away.
    (2) "Share my live location", a blue button kept on Dec 12, is the
    row "Use current location", in ink.
    (3) Board T3 drew the place in use blue; it's grey, as what's chosen
    on the public site is never blue.
    Added beyond the board: a "Central <region>" row under Nearby, in use
    when nothing is set (Dec 11's "it should be real"), and the way back
    to nothing set. Address matches were already asked to lean near the
    community (50km, Google's most); Coatesville second is Google's
    order within that. Typing no longer clears the place in use.
    On a phone the admin's "Add it" spans the width, its line under it.
    **Drawn, not built:** the place in words in a phone's header, boards
    H0 (today) to H4. My pick: a pill on the home (H1, H2), the filled
    pin alone on pages with a title (H4).
- Schools: take out Hours. A field on that page, changed in the admin.
  Waiting on the user's word for live. Read from live Dec 24 (read key,
  nothing changed): the School page's fields are Hours, Website, Photo,
  Denomination; 3 of its 6 schools have hours filled (Barrack, Kellman
  Brown, the Mesivta), kept by Google. Removing the field in the admin
  asks first and then wipes those hours. Unchecked: whether Google's
  nightly check goes on asking for a school's hours once the field is gone.
- The admin's Add screen "isn't so great": an idea, not a command, for a
  guided page (what are you doing, anything more, send), with a path for
  filling it in by hand. To draw first.
- First tap on the phone home's search sometimes does nothing: not
  reproduced yet.

Asked in the same talk and settled: two searches on a phone (You's add,
Set location's address) and Tell us stay as they are, sheets and a
panel, not search screens of their own; a sheet grows to full when
typed in (above).

## The plan after shipping (agreed in talk, Dec 24)

The user: "Get this out there and then let's beef up the information we
offer?" Claude: yes, in this order.

1. Ship: merge PR 525 once its checks are green.
2. Check the reader on live before adding anything. The first night,
   Philly's To do fills with what the new reader proposes (about 20
   across 9 shuls in the Dec 23 dry run). The user goes through them as
   the admin; keep a tally, per kind of place, of right, wrong and
   missed, for the first week.
3. Fill the gaps from the site's own list of them: "Not checked" in
   Places is every fact nothing reads. By kind: shuls and minyanim,
   restaurants, mikvahs, eruv, events.
4. More places: certifiers' lists and calendars through the box; the
   newsletter linking itself (built Dec 24, in a pull request).

Held to: no new screens or redesigns until step 2 is done.

**What to be strong in** (the user, Dec 24): "a robust minyanim/shul,
restaurant, mikvah, eruv, and events presence… and hospitals": the six
with a source to read. The others (schools, childcare, grocery, hotels,
cemetery, networking, WhatsApp groups) "don't really have great lists out
there"; a grocery's or hotel's kosher side is "just impossible" to keep
current; "I'm considering if I should take those down… but I may leave it
for now since it's just philly." Claude's view, not decided: leave
Philly's up (Google keeps their ordinary facts, and the rest say when
they were checked); start a new community with the six; decide the rest
from what Reports shows people open.

## Dec 24: everything raised, and where each stands

The user: "I feel so nervous that something is going to drop and I'm
going to forget about something because I'm throwing like 100 things at
you." One list, so nothing rests on memory. Keep it current; move a line
when its state changes.

**Built, on the branch:** the Add box for a place; the draft screen in
To do; the watches' switches on the owner's console; Places without Watch
and Source, with Not checked; Lists in Places (certifiers' lists and
calendars) with Remove and Undo; Watches out of the admin's menu;
Settings' three lines; and from the night before, Checked on every row,
the home feed, the Events row in Right now.

**Also built that evening:** a list in the box (each place drafted, its
certifier added to the page's choices); a calendar in the box.

**Wanted, not built:** a newsletter through the box; a photo or flyer in
the box; adding a first batch of drafts at once; the found logo put on
the listing; a shul's calendar shown on the shul (board L5); removing the
old Watches pages, which still open by address; "one reading of two saw
it" with Keep it / Leave it off (board E3).

**Waiting on the user:** how a post in the home feed looks; the
visitor's Add box; switching the Events row on for Philly; shipping (the
pull request). Green tick beside a green "Open", to judge on a preview.

**Held back by the user:** the eruv post in the feed.

**Dropped:** the tab as categories.

**From the user's look at the preview, Dec 24 evening** (PR 525 open):
1. The computer home's middle "looks very listy and robotic with
   information"; not really like a post, "passable". The feed post's look
   is still the open design question; not being changed now.
2. On a computer, Set location and Tell us don't reach the right edge of
   Right now. Fixed.
3. You and Zmanim "still have old header picture thing. privacy and about
   too". Fixed: a plain title and no picture on those, What changed and
   Feedback, as the category pages have had since Dec 16.
4. On a category page with the map beside the list, a search that
   finds nothing "pushed the whole map down": its message sat in the
   bar above both columns. Fixed: it's in the list's column. And one
   letter ("t") no longer counts as a search ("maybe that's true too").
5. The green tick on a row's Checked line is "getting in the way of
   the open color"; make it quiet, as Shtetly's is. Done: the tick and its
   words one cool blue-grey, a little smaller than the neutral facts
   (measured off the user's Shtetly screenshot: tick and words are the
   same colour there, #6b7a8c, and the facts #9c9ca3).

8. "Instead of saying 'not checked since' in scary color should just
   have them all as the check and just say an older date? Like should we
   just be honest but in a non alarmist way?" Done: every dated row says
   "Checked <date>" the same quiet way; a place nothing dates has no
   line. What isn't checked stays loud for the admin, in Places.
6. Two "Say you're coming" stacked at the foot of a day with two
   sign-up minyanim, nothing saying whose ("should we do say you're
   coming under the minyan it belongs to?"). Fixed: each is under its own
   minyan; one shared sign-up stays one button at the foot.
7. "About and privacy seem really crunched. Should we put stuff on right
   to make it better or widen it or keep it?" and "should you still have
   the right now and general right hand stuff there from home page on
   desktop?" (the user, later the same evening; this is what "looks
   weird on desktop" was). Claude's view, not decided: the home's three
   columns on every page without a map (You, Zmanim, About, Privacy,
   What changed, Feedback): the text in the middle column, the rail at
   the right with Set location and Tell us at its top and "On this page"
   above Right now, and no bar across the top. Not on category pages,
   where the map has the right. To show on screen before pushing.

**PR 525 is open** (Dec 24), Auto-fix on. Its first runs found: lint
warnings and two unused-code finds (fixed); then one end-to-end test,
the map 15px past its row in a 1,100px window where a scrollbar takes
room (Windows, Linux; never a Mac). Fixed: the map's column gives way.
Then two more, on the next push: (a) clicking a shul's name on the
minyan board sometimes left the shul's page under the board's address,
or with a stray "?item=": the page being left wrote its own address
over the new one 15ms after Next pushed it (recorded in a scratch test,
Dec 24). Fixed where the address is written: a page that has been left
writes nothing (`FindResourcesConnected`), and a linked listing's first
opening never writes its id onto its own address (`rowExpanded`). Both
board tests 10 of 10 after; 1 in 10 and 3 in 10 failing before. (b) A
phone test of "Back returns the list where it was" had been scrolling a
one-screen list by 0 or 1px, and tapped a row off screen; it uses the
longest list and a row on screen now, and really tests the scroll.

**Checked, Dec 24 evening, after the last code change:** every suite
once. Unit 9,696 of 9,697 (the one failure is `envExample`, from
untracked scratch scripts that aren't in the repo, so CI won't see it);
e2e 563 of 563; integration 31 of 31; cache 6 of 6; form 1 of 1;
admin-write 72 of 72. `sentry:check`: the same two issues from Dec 19
(a scanner's probe; fixed on the branch, not live), nothing new.

**Seen on live, Dec 24 (read-only), when the user asked which certifiers to call:** none; Keystone-K's, Mekor Habracha's and KCL's lists all read that day (dev's "Not loading" for Keystone-K was a moment their site didn't answer). The one check failing on live: Elkins Park Eruv's website, 404; its status page has likely moved.

**Claude's loose ends:** two test drafts in dev's To do (Young Israel of
Cherry Hill, The Kibitz Room); the three shul exams not rerun since
`clockText`; a calendar not yet tried in the box on a real one; the
canvas still holds superseded boards.

**The path to shipping, agreed in talk:** finish the list and calendar in
the box; one real list on dev; every suite once; open the pull request
and fix what CI finds (its first sight of the branch); the user merges.
A newsletter through the box is left out of this ship.

## What the site is (the user, Dec 15)

`docs/what-the-site-is.md`: the user's definition of the site, the jobs
it does, and a draft model app for each job. It is where the whole-site
pass (phone only) starts, in place of the September brief. Design tweaks
that pass would decide wait for it; real bugs are still fixed as found.

Its "decided, not built" group is built (Dec 16, `claude/dark-mode`, not
in a PR yet): Save to contacts (job 8), pick a time on the minyan board
(13), "New" labels with the public feed gone (15), a place's link preview
with its answer and, on a phone, a place opening from a list as its page
(18), and "Pick your shul" with saved shuls first (20).

A shul's page: "Minyanim · next 7 days" (job 14, the user, Dec 16:
"Merge"; then "build the checked only version", board "Next 7 days,
Checked only", same branch). On every shul with times, a week posted
or not (the user: "Yes, always show it"); one with no times keeps its
"No davening times listed yet". One plain list from today, no band and no
"This week's times" or "Usual times" labels, with one line under it:
"Checked <date>" and Edit, the date the oldest of the parts' dates.
A row has grey "Sign-up" and "Online" marks, never its note; a row with
more to say has a › that opens that day as a sheet in the address
(`?sheet=day/<date>`): each time with its full note, the join link and
"Say you're coming". The usual weekly schedule is folded below, the
weekdays then Shabbos (Oct 26's Shabbos-first order went: the list from
today does that job). Not
decided: whether the sign-up boxes under the list move into the day
sheet. Not built, the user's call: marking a changed time with the usual
one struck through. Dev's Mekor Habracha has Shabbos Shacharis at
9:15 PM, likely a misread.

**A minyan tapped on the board opens a sheet** (Dec 16, board "Tapping a
minyan on the board", https://claude.ai/artifact/Cnnd6SKuQvgmZkuy9z9Rxu;
the user: "Build it"). Built: the sheet is the shul page's day sheet with
the shul's name (opening its page), distance and area, Directions and
"Checked <date>", the tapped time shaded. Every board row opens one, rows
carry the grey "Sign-up" and "Online" marks, and the last one tapped
stays lightly shaded. On a computer it takes the map's place beside the
board; ✕ brings the map back. It is in the address
(`?sheet=minyan/<shul>_<minyan>_<date>`), so Back, Forward and a reload
work. A shul's own day sheet gained "Checked <date>". This replaces Oct
16's "opens its place on that minyan": the tapped-minyan box on top of a
shul's page is gone. My call: a minyan in search results or a hotel's
walk list still opens the shul's page, now plainly, with no box.
Then BUILT Dec 17 (the user: "Build it"): on a computer, a small box
beside the tapped row (`RowPopover`; same board, "Computer, take two")
replaces the panel in the map's place. The user, Dec 16: the panel makes
you move your gaze and mouse across to read and close it, "when I see
something I feel like I have to close it". The box points at its row
over the map; nothing dims; outside click, Esc or Back closes it;
another row moves it there. A shul page's day uses the same box instead
of its centred dialog, headed by the date (the page beside it has the
name). Where there's no room beside the row (a narrow window), the
centred dialog still shows. Phone unchanged. One change from the
drawing, my call: scrolling moves the box with its row rather than
closing it, as Google Calendar's does. Clicking the open row again
closes it, as a menu's button does (the user, Dec 17: closing meant
moving the mouse to empty space). Esc in the box no longer also
sends a shul's page back to the list (found while building).

**"Checked" and a date, site-wide** (the user, Dec 16: "Yes,
site-wide"). Every visitor's date line is "Checked <date>" (or "Times
checked <date>", "Not checked yet"); never who checked it or how
("Confirmed by", "Checked with Google", "on their website"). As a
visitor the user would blame the site for a wrong time, not its source,
and Shtetly's plain "Checked" earns their trust. Admins still see each
date's source. What changed and Activity say "updated" for Google's
updates too (Dec 17; the admin's What changed still says "from Google").
"Description from Google" under a quoted description stays: Google's
terms ask for its text to be credited.

Fixed on the way (Dec 16): on a computer, Back from a sheet over a
listing opened at its own address (Edit, a day, Tell us) closed the
listing and changed the address to the category's
(`GenericDirectory.tsx`; `e2e/filters-back.spec.ts`).

The minyan board's second row (boards F7 and F12, approved Dec 16, same
branch): day tabs as plain words, one for each day ahead with minyanim,
over one list in time order across the week (a tab jumps there, the
underline follows the scroll; a minyan that began in the last 10
minutes stays, "started N min ago"). Friday night is on the Friday
tab and Shabbos is Shabbos day (the user, Dec 16); a shul's own page
keeps its whole Shabbos box, Friday night to Havdalah.
"From now ˅" opens Go to (a sheet on a phone, a drop-down on a
computer): Now / Morning / Afternoon / Evening turn a wheel of hour,
minute and am/pm, and Go moves the list to that time. The day and time
are in the address (`day=`, `at=`). The Filters' day picker went.
On a phone Go to is a sheet as high as what it holds, with no handle:
it pulls down to close and never up (`MobileSheet`'s `hug`; Dec 16, the
user: "the whole thing only takes up the half"). The double slide on the
first tap was the dev server only; `e2e/go-to-sheet.spec.ts` holds both.

A row with badges (food's hechsher and Meat, Dairy or Parve, a shul's
denomination) shows them on line two again, after open or closed (the
user, Dec 16: most people never open a place). The place's own words go
on a line under them; a food place with none names its first three
dishes there, whole, with "+N" after the last (`WholeNamesLine`; a
store's items stay a count). Google's description is never on a row.
This reverses Dec 12's "badges are the listing's" and Oct 10's "no
dishes on rows". Same branch.

The home's numbers ("159 places", checked today) are gone (the user,
Dec 16): they answered nothing a visitor came for, and trust shows on
each place. All places (`/all`), which the count opened, went with it.

## The reader is the product (the user, Dec 21)

"I want to build the worlds best jewish community reader we can…
Ideally to have it cheap and fast, but that's definitely secondary to
accuracy and scope of what we watch." Accuracy first, then scope (every
field we show, found and kept by a watch), then cost and speed. How
its findings are shown waits ("sprinkles after").

**The product, in the user's words** (Dec 22): "reliably find, read,
and keep up to date jewish resources reliably. That's the product.
We're starting with shuls/minyanim, then restaurants. Then mikvah and
eruv. If we can do that much I think we have a product that is one of
one in this space." Three jobs for each kind of place (find it, read
it, keep it current), in that order of kinds.

The user, later the same day: "I just want to make sure we're building
things the right way, because if this is the product I want to make
sure it's done right. Took me a while to realize that the product is
actually not the website." What exists, said plainly to them: finding
places is new and lives in trial scripts run by hand; reading is the
live watches' own reader, improved on this branch; keeping current is
the live watches, unchanged. Named as not yet right: no fixed set of
saved pages with the user's judged answers that every change is rerun
against; the judged marks are in `trials/`, which git ignores, on one
laptop; the reader's changes share a 480-commit branch with design
work; one city.

**The exam** (Dec 22, the user: "Yes, build it"; `exam/README.md`).
`npm run exam` runs today's reader over saved, judged pages and marks
it. 28 cases so far: Philly's shul pages as saved Dec 20 (words,
calendar and all), the clock held at that moment, with the 123 lines
the user judged over three rounds. A line is matched on its minyan
(tefillah, days or date, time, season), not its note. Three kinds of
judged line: right and given by our own reader (97: kept or lost);
right but only ever read off another service's copy of the page, which
the judging page also showed (10: "gaps", never ours to lose); wrong
(16: still read, gone, or maybe still wrong when it was judged with a
note and is read again with another). Score, the accepted run (after the fixes below): 97 of
97 right lines read, 2 of 16 wrong still read, 5 of 10 gaps closed,
about 55 lines nobody has judged. Two runs differ by about
three lines (one run lost all five of Chabad of the Main Line's lines),
so a difference smaller than that between two runs means nothing.
All 19 judged trials' marks (5,474 lines) are in `exam/judged/`, no
longer only in `trials/` on one laptop. Emails, phones and group links
are taken out of everything saved; a test fails if one is committed.

What the exam found (the user: "Yes, look into them"):
- My own two mistakes in building it, fixed: a case kept a page's
  words and dropped its calendar, and counted as "lost" lines our
  reader had never given.
- One real fault, fixed (`scheduleReader.ts`): read on the same day as
  one of its minyanim, the AI sometimes took today for over and left
  that minyan out (Beth Zion-Beth Israel's Sunday 9:00, read at 2 PM:
  one reading in two). The reader is now told today isn't over; 8 of 8.
  Not from any Dec 22 change. The wording is in every shul page's
  instructions, so each page's kept reading is asked afresh once.
- For the user to judge again: Mekor's "Sunday and holidays 8:30" was
  marked wrong, and its page says "Major secular holidays: 8:30 AM";
  Sons of Israel's weekday Mincha/Maariv was marked wrong both as
  Mon–Thu and as Sun–Thu (the page says only "Weekdays").
- The Jan 1–2 gaps on three calendar pages were the saved pages', not
  the reader's (the user: "Yes, start there"). The pages were saved at
  2:02 PM on Dec 20; the change that made a calendar read this week and
  next every day landed at 2:59 PM. So each case held one week. Each
  had saved its calendar's services two months on, and `build.mts` now
  lays the missing week out from those, by the code that lays out a
  week when a page is saved (7 cases gained their second week). With
  that, both runs close all four of those gaps: run 1, 97 of 97 right
  lines read, 2 of 16 wrong still read, 5 of 10 gaps closed (the
  accepted run now); run 2, 93 of 97, 4 of 16, 5 of 10.
- The run-to-run difference, measured (the user: "Yes, start there";
  `scripts/exam/steady.mts` reads a case several times and says how
  many readings gave each day-line). Each of the 28 pages read four
  times: 196 of 214 day-lines in every reading (91%), 23 pages wholly
  steady. Two causes. (1) The exam's own: it compared whole lines, and
  Chabad of the Main Line's Friday Mincha came back as "Fri, Sat" once
  the reader began to read Shabbos's too. Right lines are now compared
  day by day (`daysOf`); wrong ones still as lines. (2) The reader's:
  with no two of its three readings alike it used the first and kept
  none, so a page whose readings each differed by a line was asked
  again nightly. Now each time two of the three give is kept
  (`readingOfMost`, `scheduleReader.ts`), unless they give one minyan
  three ways. Measured again: 201 of 208 (96%), 25 pages wholly steady.
  Left: B'nai Abraham's Friday Mincha (judged right, now read one time
  in four then; four in four since the quote fix below), Chabad of the
  Main Line's Shabbos Mincha at candle lighting, and what Mikveh
  Israel's Friday 4:15 is called.
- Still open: five gaps (Beth Zion-Beth Israel's usual Shabbos, Yom
  Tov and federal-holiday times; Mekor's plain Sunday 8:30; a Sons of
  Israel Mincha).
Not covered yet: shuls outside Philly (their judged trials didn't save
the page, so they need capturing again and the changed lines judging),
mikvahs, certificates, matching, and a quick way to judge a run's
unjudged lines.

**A "Some weeks" mark for a minyan not held every week** (Dec 22; BUILT
the same day, same branch). The user, of the reader's rule that left
such a service out: "should we remove this rule?", then "do you think we
should add a tag for minyanim that aren't all the time? Like I know we
have a tag of sorts for sefardi minyanim and online", and, after first
saying to leave it noted, "I think we should do it". Kol Tzedek's page
says "We hold two hybrid Friday night services per month"; the reader
gave it in half its readings. Now: the reader keeps such a service on
its weekday with a note that says how often, in the page's words (or
"Some weeks" when the words were only on the page's line), and a minyan
whose note says so (`isSomeWeeks`, `davening.ts`: "twice a month", "two
… per month", "every other Shabbos", "the first Friday of the month",
"some weeks") has a grey Some weeks mark on a shul's next-7-days row
and on the minyan board, as Sign-up and Online have. Read from the
note, as the Sephardi mark is, so there is no new field on a minyan and
a note a person types marks it too; the day's sheet shows the note.
A date beats the mark: when the page names the dates a service is held
on, those are its times and no usual one is kept beside them; a dated
time from the shul's calendar carries no such note. Only a named
prayer: a monthly young-families service or a class is still left out.
One difference from the other marks, said to the user: Online and
Sephardi are true whenever the row shows, and this one says the row
may be wrong for that day. Not seen in a browser yet: no shul on dev
has such a note (unit and component tests only). Not done: the editor
has no switch for it (typing the note is the way). Two things Kol
Tzedek's page showed once it was read with the mark, both fixed the same
day: "a date beats the mark" is only for a once-a-month service (its two
Friday nights a month were dropped for the dates of one monthly Shabbat
Zimra), and a children's service held some weeks (Tot Shabbat, "1st and
3rd Saturdays") is a program, not a second Shacharis. Its page really
says two hybrid and two online-only Friday nights a month, all at 6:30:
so every Friday, read as two rows, each marked Some weeks.

**The reader threw out a line whose quote spelled the tefillah its own
way** (Dec 22, found measuring steadiness; older than that day's work).
Mekor's page has "Shacharit", "6:45 AM" and "Mon / Thu / Rosh Chodesh /
Fast days" on a line each. The AI quoted it as "Shacharis 6:45 AM" in
two readings of three, the quote check called that words not on the
page, and both weekday morning lines were dropped: about a third of
readings, and one exam run in two. `quotedIn` now reads Shacharit /
Shacharis, Ma'ariv / Maariv, Kabbalat / Kabbalas and Shabbat / Shabbos
as one spelling, and takes the days on the line under the time. The time
and days must still be the page's ("Shacharis 6:55 AM" there is still
refused). After it and the Kol Tzedek fixes, each of the 28 pages read
four times: 206 of 209 day-lines in every reading (98%; 96% before),
26 pages wholly steady. Left: Chabad of the Main Line's Shabbos Mincha
at candle lighting (3 of 4) and one Lower Merion line (1 of 4).

**Claude judges first; the user agrees or overrules** (Dec 22, the user:
"I'm ok with you giving a first go at the judging"). Claude's marks go
in `trials/<name>/marks-claude.json`, never in `marks.json`, which stays
what a person marked or agreed to; the exam takes only `marks.json`. The
judging page shows Claude's mark and reason on each line, its missed
times and notes, "Agree with Claude on this page", and on the list
"Agree with Claude on the N not judged" (a page agreed that way is
marked `firstPass`). First done for the new shuls' times, 29 pages
(ports 4341 to 4343): 249 lines right, 2 wrong, 7 times missed.
What it found: Young Israel of the Main Line's 7:45 Hashkama read as
"Shabbos Mussaf" in one of two readings of the same calendar; the Cherry
Hill Kollel's Friday Mincha (1:45 and 18 minutes before sunset) not
read; Young Israel of Elkins Park's Dec 26 Hashkama not read; B'nai
Jacob's weekday Mincha column not read; Chabad of Montgomery County's
second-Friday Kabbalat Shabbat (left out under the old rule). For the
user to decide: B'nai Shalom's "learner service" and the Kollel's 6:15
(minyan or program); Chabad of Penn Wynne's "Sat 6:45am Morning
Services", on the page but likely the site's mistake; and weekly
bulletins (Ahavas Torah, B'nai Israel-Ohev Zedek) whose this-week
Mincha is read as a usual time. The other seven waiting trials got Claude's first pass later the same
day (ports 4334 to 4340), about 740 lines. What it found, for the user
to check:
- Mikvah hours and notes (32 lines, 3 wrong): Chabad of New Orleans'
  note is cut in the middle of an email address ("by reservation only.
  com or text or Whatsapp…"), a reader fault; B'nai Sephardim's men's
  hours given as Mon–Fri when Friday has its own; AJU's community
  mikvah filed under Women's.
- Denomination and nusach (28 lines, 1 wrong): B'nai Abraham's "an
  Orthodox congregation" thrown out for not being a choice word for word.
- Certificates (210 lines, 1 wrong): Roling's turned away for 7878
  against our 7848 Montgomery Ave, though Slices and Rolls was taken at
  370 against 368. Joy Cafe's certificate says Pareve (opened and
  checked); our listing says Dairy. Several "not for this place" are
  pages that aren't certificates at all (a menu, a 404, Facebook).
  Listings whose link looks wrong: Daniel Israel, Diane's, Mike's Chicken,
  Insomnia Cookies.
- Restaurant matches (149 lines, none wrong): three waits that are the
  place (Jerusalem's Domino's under its Hebrew name; Southside; Bagels &
  Co on the same corner), and Kosher Catering Philadelphia matched to
  Deluxe next door, which Keystone-K lists apart.
- mikvah.org (130 lines, none wrong): two waits that are the place
  (Miami Valley 605 against 600; Mayim Chaim 11000 against 11024).
  Claude judged the Google decision, not the details copied from
  mikvah.org.
- Shul sources (155 lines, 5 wrong): of the 49 only Google has, four are
  not synagogues (a church, a camp office, "TEENCHAT INC", another
  church) and a few more are doubtful; a one-time event from GoDaven;
  four pairs that may be two things at one address joined (Adath Israel
  with Sha'arei Orah, Vilna with the mikvah, Sephardic Torah Center
  with "Kol Torah", Dibrot Eliyahu with a kollel). A private home's
  minyan from GoDaven: not to be listed.
- Confirmed shuls (34 lines, none wrong).
How Claude checked: the two PDFs, a bulletin picture and two
certificates against the documents; the rest against the text the
reader was given or the line's own name and address. It did not open
every certificate or every shul's site.

**A Shabbos Shacharis at the weekdays' time is flagged for a person**
(Dec 22; BUILT). Chabad of Penn Wynne's site lists "Morning Services
6:45am" on Tuesday to Friday and on Saturday too, beside "Shabbat
Services 10:00 AM". The user judged both right as the page has them
("not sure what to do about that"), then: "build the flag for Penn
Wynne". The reader still gives both, changing nothing; the reading's
note to the admin now says "Looks off: Shacharis on Shabbos Dec 26 at
6:45 AM, the weekdays' time, beside 10:00 AM."
(`weekdayTimeOnShabbos`, `timesParts.ts`, joined to the note in
`shulPageRead.ts` where "Friday Mincha not found." is.) Only among one
page's own dated times: the time must be on two or more of that week's
weekdays, with another Shacharis that Shabbos an hour or more away. So
a date is still never held up against the usual times (Nov 19); Claude
had first described it as "contradicts the usual time", and built the
narrower thing. Tried on the page itself, re-saved the same day. Not
checked: where an admin sees a note when the reading changes nothing.

**The exam has 51 pages of 31 shuls** (Dec 22; was 28 of 14). The 23
re-saved pages of the new shuls that the user's marks carried to (by
address) are cases now. Two runs with the day's fixes: 271 of 273 right
lines read, 4 of 16 wrong still read, 9 of 14 gaps closed (accepted);
then 237 of 273, where one page (Young Israel of Elkins Park, 35 lines)
failed on an AI call that timed out and one other line was lost. A
timed-out page is a page not read that night, not a misreading, but the
exam counts it and so should we. 111 lines nobody has judged, 49 of
them new on the re-saved pages.

**A second set-aside batch, fresh** (Dec 23; the user: "Yes, run it").
The first batch had been looked at many times, so new places nobody had
read: 24 shuls of Chicago, Miami and St. Louis (`BATCH=2`,
`setAside.mts`); mikvah.org's 55 mikvahs in IL, OH, MI, MA and WA, 34
with a site of their own; Kosher Miami's and Cleveland Kosher's lists.
Every line judged by Claude before any reader was touched, and these
pages are never fixed against.

| Reader | First batch | Second batch |
| --- | --- | --- |
| Minyan times | 242 of 279 right (87%) | 315 of 325 (97%), 3 times missed |
| Mikvah hours by day | 7 of 7 | 16 of 16 |
| Mikvah hours and notes | 42 of 47 (89%) | 63 of 70 (90%) |
| Short description | 26 right, 2 no draft, 0 wrong | 21 right, 2 in doubt, 1 no draft, 0 wrong |
| Meat/dairy from the site | 2 right, 26 silent | 6 right, 18 silent, 0 wrong |
| List read | every name on the page | 165 and 19 places, every name on the page |
| Restaurant to Google | 39 of 40, none wrong taken | 39 of 39 (25 taken, all right) |
| Mikvah to Google | 41 of 41 | 54 right, 1 in doubt (55), none wrong taken |
| Denomination | 35 right, 16 silent, 1 wrong | 10 right, 13 silent, 1 wrong |

Frozen as `exam/shul-times-set-aside-2` (43 pages) and
`exam/mikvah-hours-set-aside-2` (46 pages); a second reading of the
saved pages kept 299 of the 315 right minyan lines (95%) and 59 of the
63 right mikvah lines (94%). 20 of 24 shuls gave times (the four: a
kashrus agency Google calls a synagogue, two kollels, one site that
couldn't be fetched); 25 of 34 mikvah sites gave something.
The faults, to fix from other pages or as rules, never from these:
- minyan: usual times written as dated lines the page doesn't give
  (Anshe Emet's livestream page, 4 lines); a line with no time, filed
  on Saturday when it is Friday night's (Bais Abraham, 3 pages);
  Friday's Mincha called Mincha & Maariv (2); a site's "tomorrow" a day
  off when read at midnight (Young Israel of Skokie);
- mikvah notes: button and menu labels read as notes (5: "Quick & Easy
  online reservations", "Keilim Mikvah Usage Fee"), a general
  explanation of the laws, a bare "$20"; the page's main booking line
  missed where another note was taken (Anshe Sholom);
- matching: five waits a person would take (a counter inside a store
  Google names whole; a mikvah Google has one door down).

**Denomination: removing the silence** (Dec 23; the user: "I'd love to
remove the silence if possible", then "Yes, that order"). Built
(`movementRead.ts`): the movement a shul's name says (Young Israel,
Chabad, Reform, Reconstructionist; not Agudath Israel, a name old
Conservative shuls carry), a link from its site to one movement's own
body, a Chabad house's rite, three readings joined by what most say,
never "Other" (both batches' one wrong answer), Sephardic as a rite and
not a movement. Measured on the frozen shuls it adds little: tuned 14
and 15 of 26 right (before 19 and 23 of 39), set aside 25 and 25 of 34
(before 34 and 37 of 51), none wrong but the Boston church. A link to a
movement turned up only on sites whose words already say it. The silent
shuls' sites don't state a movement, so what would fill them is the
movements' own lists of member shuls: a trial, next. Not done: guessing
from practice.

**Denomination after the rules, and the movements' own lists** (Dec 23).
All 61 shuls of the three judged sets were read again from their live
sites with the rules above (`2026-12-23-nusach-links-*`):

| Set | Right | Silent | Wrong |
| --- | --- | --- | --- |
| The guide's own (14) | 8 | 5 | 0 |
| Set-aside 1 (23) | 13 | 4 | 0 (the church now rightly silent) |
| Set-aside 2 (24) | 17 | 4 | 0 (first read: 10, 13 and 1) |

On the fresh batch the name gave 3, a link 1, and three readings the
rest. Frozen as `exam/denomination/cases-set-aside-2.json`.
The lists trial (`scripts/trial/movementLists.mts`): the Reform and
Conservative directories answer with a bot check, which we don't go
around; a Young Israel says so in its name; so one list was read, the
Orthodox Union's Synagogue Finder, by the keyless request its own page
makes, keeping a shul's name, street, town, website and movement and
never the people it names. 285 shuls in seven states; 20 of our 61 are
on it. Judged by Claude:
- matched by website, 13: all the right shul. Five were silent shuls
  whose movement the judge knows, all five Orthodox (Mikveh Israel,
  Dovid ben Nuchim, Agudas Israel, Edmond J. Safra, U City Shul).
- matched by name alone, 7: three are another town's shul (Kesher
  Israel of Harrisburg for Philadelphia's, Sons of Israel of Allentown,
  another Chicago kollel). A name needs its town, as a restaurant's does.
With the list by website the three sets would stand at 43 right, 8
silent, 0 wrong of the 51 the judge knows (38, 13, 0 without it). The
8: two Reform temples (the blocked directory would have them), and
shuls no movement lists. NOT BUILT into the reader: where the list is
read and kept is a new source, the user's call.

**The second batch's faults fixed as rules, the OU list and Meat/Dairy
built** (Dec 23; the user, of the order fixes, OU list, meat or dairy,
a third batch, their spot check, then Philly as proposals: "Yes, that
order"; of the OU list: "I think so"). Every rule is written from the
fault and tested on a made-up page, never on the set-aside page; each
test fails without its rule (5 in `scheduleReader.test.ts`, 6 in
`sectionNotes.test.ts`, 3 in `movementRead.test.ts`).
- Minyan (`scheduleReader.ts`): a line takes its name from the page line
  that is its quote before a longer one that holds it (Friday's "4:10pm
  Mincha" under "4:10pm Mincha/Maariv"); Kabbalas Shabbos is filed on the
  Friday whatever day it came back on; a time in words on a date that
  has that minyan at a time is left out; a usual time written again as a
  dated line, on a date the page doesn't write out, is left out
  (`withoutUsualAsDated`). The "tomorrow" a day off was the trial's own
  clock, taken once at the start and ten minutes old by midnight:
  `fresh.mts` now takes each page's clock as it is fetched. The watch
  always did.
- A first, wider form of the dated rule (any date the page doesn't write)
  lost about 30 right lines on the exams: a month's grid writes most
  dates as a bare number. The exam caught it before anything was kept.
- Mikvah notes (`sectionNotes.ts`): a label ("View Hours", "Men's
  Membership & Usage Fee"), a short pointer ("…please click here") and
  the laws of mikvah in general can't be a note; a price standing alone
  is joined to the fee named above it (`noteLines`), and otherwise
  stands only under a chosen line. Not fixed: a page's main booking line
  missed, which no code rule can find.
- The exams, accepted run then two runs after: minyan right lines 272,
  then 272 and 272 of 273; 226, then 228 and 229 of 234; 299, then 290
  and 296 of 315 (four of those a page the readings flip on with the old
  reader too). Wrong minyan lines still read on the second batch: 4,
  then 1 and 1 of 10. Mikvah right lines 29, then 29 and 29 of 31; 40,
  then 36 and 35 of 42 (notes that lost a heading or a label line count
  as lost); 60, then 60 and 59 of 63. Wrong mikvah notes still read on
  the second batch: 5, then 0 and 0 of 7.
- The OU list (`movementLists.ts`): read a state at a time, a shul
  matched by its website's host only, never by name, never on a host
  many places share. It fills a silence; against the site's words or the
  name it says nothing and the reason is kept. All 61 shuls read again
  live with it (`2026-12-23-nusach-lists-*`): **42 right, 11 silent, 0
  wrong** (38, 13, 0 without). It filled Mikveh Israel, Dovid ben
  Nuchim, Agudas Israel, Edmond J. Safra and U City Shul, all rightly.
- Meat, Dairy or Parve from a kosher list (`kosherListFood.ts`): the
  AI's answer is kept only when the page's own words for the place say
  it (what the list calls it, else what it says of it, else a line under
  its name), and a place whose words name two says nothing. On the saved
  readings, with no AI asked again: the second batch's lists 116 said,
  116 kept, 114 right and 2 in doubt by Claude's marks (a grocery with a
  butcher that the list calls Dairy, and one it calls Pareve), none
  wrong; the cRC 45 of 45; Keystone-K 20 of 24, Mekor 9 of 12, Star-K 12
  of 16, the rest places that are two kinds at once. For the second
  batch's 24 new food places the list and the site together fill 19 (the
  site alone 6, agreeing with the list on all 6).
- Still trial scripts, not watches: none of this files anything.

**A third set-aside batch, fresh, after those rules** (Dec 23; the user:
"Yes, that order"). 24 shuls of Baltimore, Los Angeles and Atlanta
(`BATCH=3`), 33 mikvah sites from mikvah.org in thirteen states no trial
had read, and Pittsburgh's kosher list. Every line judged by Claude
before any rule was touched.

| Reader | Second batch | Third batch |
| --- | --- | --- |
| Minyan times | 315 of 325 (97%), 3 missed | **229 of 256 (89%)**, 7 missed, 18 of 24 shuls gave times |
| Mikvah hours by day | 16 of 16 | 7 of 10 |
| Mikvah notes | 47 of 54 | 62 of 66 (94%) |
| Denomination | 17 right, 4 silent, 0 wrong (with the rules) | 15 right, 8 silent, 0 wrong; the OU list gave 3 |
| Meat/Dairy from the list | 116 said, none wrong | Pittsburgh 7 of 21 said, 4 right and 3 in doubt (caterers), none wrong |

None of the second batch's faults came back: Friday's Mincha was named
right on a calendar of "Minha/Arbit", no label, law or lone price was a
note, "by appointment" hours stayed notes. The 27 wrong minyan lines are
other kinds:
- 10: "Minẖah/Ma'ariv", with its ches marked, named Maariv alone (one
  shul's two pages);
- 7: an old bulletin's "next week" written on the week after it, and its
  Friday Mincha on Shabbos too (a PDF);
- 4: Tot Shabbat, a children's program, read as Shacharis (three shuls);
- 3: a half-year sheet's columns crossed (a PDF: the Sunday column's time
  on Friday and on the wrong week, a zman as a Maariv);
- 2: a Friday evening "Shabbat Service" named Other; 1: a weekly service
  written on a date the calendar doesn't have it.
The 7 wrong mikvah lines: men's hours given for summer and for winter
both filed as Friday's (3), two sentences that only send the reader
round the site, a women's booking line under Men's, and one more pointer.
A Buddhist temple Google lists as a synagogue gave no line and no
denomination. The Atlanta list's address was the wrong page and gave
nothing: not a reading.
Frozen as `exam/shul-times-set-aside-3` (32 pages) and
`exam/mikvah-hours-set-aside-3` (46 pages).

Rules written from these, on made-up pages, each test failing without
its rule (5): a marked ches ("Minḥah") is read as Mincha; a service for
tots is left out whenever it is held (a youth minyan stays); a Friday
evening's "Shabbat Service" is Kabbalas Shabbos; hours a sentence gives
for a season are a note, not the week's hours (`forASeason`); a sentence
that only sends the reader round the site can't be a note. Not fixed,
with no words for code to check: the two PDFs' faults.
All eight exams, the run before then two after: minyan right lines 272,
then 272 and 271 of 273; 229, then 226 and 227 of 234; 296, then 295 and
296 of 315; third batch 222, then 222 and 223 of 229, its wrong lines
still read 17, then 8 and 8 of 27. Mikvah 29, then 28 and 29 of 31; 35,
then 39 and 38 of 42; 59, then 59 and 59 of 63; third batch 60, then 57
and 61 of 69, its wrong lines still read 7, then 1 and 1 of 7. The third
batch's own pages show only that each rule does what it says; whether
they hold is for the next fresh batch.

**The user's spot check of the third batch** (Dec 23: "did most I
think. The tot shabbat thing seems to be inconsistent"). 31 lines on 14
pages judged by the user; 28 as Claude had them. The three:
- "Maariv Sun–Thu 6:00 PM" from a page that says "evening services",
  where the shul's calendar says Minhah/Ma'ariv: wrong ("if calendar
  calls it mincha/maariv then we should do that too, no?"). Each page is
  read alone; taking the calendar's name when a shul's pages are joined
  is NOT BUILT, and is the chooser's to do.
- "Kabbalas Shabbos Fri Jan 1 6:00 PM", the page's "Kabbalat Shabbat &
  Ma'ariv": marked wrong, "not sure if that matters". DECIDED Dec 23,
  the user: "Name both". A change to Dec 18's "Maariv after Kabbalas
  Shabbos goes without saying". BUILT: a new name, Kabbalas Shabbos &
  Maariv (`kabbalas_shabbos_maariv`), given where a line names both and
  no Mincha; it counts as Kabbalas Shabbos and as Maariv in search, the
  Minyanim filters, Right now and the editor's Shabbos box. And a line
  that names Mincha too (DECIDED Dec 23, the user: "name all three"):
  Mincha, Kabbalas Shabbos & Maariv (`mincha_kabbalas_shabbos_maariv`),
  BUILT the same way; a line of Mincha and Kabbalas Shabbos alone stays
  Mincha & Kabbalas Shabbos. Listings keep the names they have until
  their page is next read. Unit suite passes; e2e not run (the user's
  dev server holds port 3000) and no exam (the AI account's limit).
- Or VeShalom's "Shacharis Sat Jan 2 8:46 AM": "is there a schedule I'm
  not seeing?" It is from the site's calendar feed, which the judging
  page's picture doesn't show: a gap in the judging page, to fix.
What they said besides, and what was done:
- Tot Shabbat was inconsistent in Claude's marks: wrong on three pages,
  left in with a doubt on Chizuk Amuno's ("I'm ok with it being out or
  in, but if in I think we need to be clear what it is"). The rule built
  the same day leaves a tots' service out everywhere.
- A family service that stays in should say so: BUILT (`namedService`:
  the name from its line or the heading above begins its note).
- "(see above monthly schedule)" shouldn't be in a note: BUILT
  (`withoutPagePointers`).
- A Friday night "Shabbat Service" is fairly Kabbalas Shabbos: the rule
  already built.
Two tests fail without the two new rules. The exams have NOT been run
on them: the OpenAI spend limit was reached the same afternoon.

**A PDF's own words, and a bulletin's own date** (Dec 23; the user, of a
stronger model for PDFs: "is the more expensive model a cop out of work
we can do or genuinely the right move?", then "Yes, build both").
A page reaches the minyan reader as words and code checks each answer
against them; a PDF reached it as a file, so nothing said of one was
checked. BUILT (`pdfWords.ts`):
- a PDF that has words gives them beside the file; the AI still reads
  the file, and the words are what code checks against (a line names its
  prayer, the date and tots rules apply). A quote the words don't hold
  is still kept, as before, so nothing a PDF gave can be lost by this;
- a bulletin's heading date, when before today and within two weeks, is
  the day it is read from (`sentOn`, as a newsletter's is), and no time
  later than the Shabbos after the one it was written for is taken.
Six tests, one failing without the reader's change. Tried on the two
saved PDFs for the mechanics only: the bulletin gives 2,453 characters
of words, its date Dec 18, covering to Dec 26, so the six lines written
on the week after would be left out by code whatever the AI says; the
half-year sheet has words and no heading date, and its fault (columns
crossed) is not touched by this. NOT RUN: the exams, with the AI
account's limit reached. The filter in `readShulPage` has no test of
its own yet.

**The exams on that work, and what they caught** (Dec 23, once the user
raised the AI account's limit to $50: "we now have $18 more to spend").
The first run of all eight was down on the minyan exams (266 of 273,
221 of 234, 298 of 315, 208 of 229). Every lost line was looked at:
- 17 were the same Friday minyan under its fuller name. Each was checked
  against its page's line and re-marked (Claude's marks, on Sons of
  Israel and Elkins Park too, which the user had judged under the old
  name).
- The bulletin's cut-off didn't hold: a PDF with dated times is read
  again in pieces, from today, and the pieces gave the week after back
  (7 of 7 wrong lines still read). FIXED: the pieces are read as of the
  bulletin's day and cut at the same Shabbos. Reread, 4 of 4 right and 0
  of 7 wrong. `shulPageRead.bulletin.test.ts`, on a made-up bulletin,
  fails without it.
- A PDF's words, given to every rule, turned on the one that drops a
  usual time written again as a dated one, and a month's grid in a PDF
  writes its dates as bare numbers. FIXED: a PDF's words name a line's
  prayer and note, and nothing else (`onThePage`). Test on a made-up
  grid, failing without it.
- The AI, with the fuller names to choose from, gave "& Maariv" to lines
  that name neither ("Friday night services…", a calendar's "Shabbat
  service") on some runs. BUILT: `maarivOnlyWhereSaid`, a name with
  Maariv in it stands only where the page's line or the heading just
  above says Maariv. Three tests on made-up lines.
- The rest is the AI differing run to run, checked by rereading ten
  pages and saving its raw answers: a line read on one pass in three
  and dropped by two-must-agree (Anshe Emet's "Friday Evening Service at
  6PM" in a menu), a page read as usual times on one run and dated on
  the next (Park Synagogue, Young Israel of the Main Line), "Mincha for
  the week: 5:25" in a grid's Sunday box given to Sunday alone.
The second run, on the fixed code: minyan 268 of 273, 227 of 234, 298 of
315, 225 of 229, and of the third batch's 27 wrong lines 2 still read (8
before). Mikvah, one run, unchanged code: 30 of 31, 38 of 42, 59 of 63,
59 of 69. Not accepted as the new runs to compare with. NOT DONE: the
stronger model's clean run, and what the spend came to in dollars (the
runs above were about 9M tokens in, 2.5M out, on the cheap model).

**The stronger model, a clean run** (Dec 23; the user, asked whether to
go ahead: "I think we're good"). gpt-6-sol on the four minyan exams, one
at a time, no refusals, on the same fixed code:

| Exam | gpt-6-luna | gpt-6-sol |
|---|---|---|
| Frozen pages | 268 of 273, wrong still read 4 of 16 | 265, 5 of 16 |
| Batch 1 | 227 of 234, 2 of 42 | 224, 1 of 42 |
| Batch 2 | 298 of 315, 1 of 10 | 298, 1 of 10 |
| Batch 3 | 225 of 229, 2 of 27 | 222, 1 of 27 |

The same within a run's noise. The morning's gap (0 of 27 wrong against
8) was the bulletin and the names, which code now settles for either
model. It misses the same kinds the cheap one does (a page read as
dated on one run and usual on the next, "Mincha for the week" given to
Sunday alone), and read the half-year sheet no better (18 of 20 against
20). It gives more lines nobody has judged (163 against 123). 2.85M
tokens in, 0.49M out. Claude's view: stay on the cheap model; a
stronger one doesn't buy accuracy here. Not tried: a stronger model
only as the check where two readings disagree.

**The steady wrong lines, gone through one by one** (Dec 23; the user:
"Yes, go through them", then "fix the stale marks").
- BUILT: a Mincha at candle lighting that came back on the Shabbos goes
  on the Friday (a bulletin's "Next Shabbos … Minchah, Candle Lighting
  4:30 pm"); a time a month's grid gives "for the week" in one day's box
  is each weekday's to Thursday where the day has none of its own, never
  Friday (`forTheWeek`; Young Israel of Greater Miami's Mincha, 2 of 6
  on four runs, 6 of 6 after). Tests on made-up pages, failing without.
- The exam counted "6:15p" and "6:15 PM" as two minyanim. Fixed in
  `score.ts`, with a test.
- Stale marks, changed at the user's word (Claude's marks now): Sons of
  Israel's two "9:00 AM (Main Sanctuary Minyan)" lines and its Teen
  Minyan's Mincha are right as read today; Mekor's "Holiday 8:30 AM" is
  on the page ("Major secular holidays: 8:30 AM").
- Left: Sons of Israel's "Mincha & Maariv Sun–Thu 15 min before sunset"
  (both day ranges were judged wrong; needs its calendar beside it), the
  half-year sheet's Maariv at 6:02 (crossed columns), Young Israel of
  Skokie's "Tomorrow" on a page saved at midnight (Claude's own mark may
  be the mistake). A bulletin gives "Maariv Wed Dec 23 8:45 PM" twice,
  not chased.
On those rules: minyan 272 of 273, 228 of 234, 296 of 315, 219 of 229;
wrong lines still read 1 of 12 (with the marks fixed), 2 of 42, 1 of 10,
1 of 27.

**Two flags for what is missed** (Dec 23; the user: "build the one
reading saw this flag", then of what's missed when it's on the page:
"anything to do about those", "in a reliable and responsible way").
Both go on the note an admin already sees on the place ("Friday Mincha
not found" rides there), are never filed, and no visitor sees them.
- **Seen on one reading only** (`seenByOne`, scheduleReader.ts). The
  watch reads words two or three times and keeps what two agree on; a
  minyan only one gave was dropped unheard. The other readings are now
  kept beside the agreed one (in the memo too), and a minyan of theirs
  at a weekday and time the agreed reading has nothing at is said. Not a
  reading that names it differently or gives other days; not a line the
  page doesn't say; only a time with a number or a zman's rule. On the
  four minyan exams it named about 37 lines and 7 of the 40 lost were
  among them; on a run where one reading covered a week the others
  didn't, 10 of 21.
- **On the page, not read** (`unreadLines.ts`). Code alone: a line of
  the page's text giving a prayer one clock time that no read of the
  page gave anywhere. Skips days that have passed, zmanim, classes,
  tots, parts of a service, lines with two times. Text pages only.
  Measured on the 157 saved pages before it was wired: 39 lines at
  first, tightened to about 8 on 6 pages, steady over five saved runs,
  each a real line (Mikveh Israel's Friday night and Shabbos morning and
  the Little Shul's first Saturday, both of which the user had noted as
  missed; Brookline's 10 PM Maariv).
Tests on made-up pages for each, failing without. The exam prints both
and counts the lost lines the first one named. NOT DONE: looking at
either on an admin's screen; the cross-page check; a check that asks
"does the page say exactly this?" of a line about to be filed.

**A fourth set-aside batch, fresh** (Dec 23; the user: "start the fresh
batch"). 24 shuls of Houston, Seattle and Minneapolis (`BATCH=4`), read
once, every line judged by Claude against its page before any change
(trial `2026-12-23-set-aside-4`, exam `shul-times-set-aside-4`, 32
cases, 166 judged lines, accepted).
- 16 of 24 gave times. **157 right, 9 wrong of 166 (95%)**, 6 in doubt,
  9 missed that Claude found. The batches before any fix: 87%, 97%,
  89%, 95%.
- The 9 wrong are four kinds, two of them new: an old year's schedule
  page still on the site, taken as the usual times (Bikur Cholim's
  "Shabbos Times Nov. 19, 2021 – Jan 6, 2022", 5 lines); a page whose
  times hadn't loaded, its "Maariv (Sun-Thu): After Mincha" written
  onto two dates (2). Two seen before: "Friday Night Services" named
  Other (1); "Friday night" given as a time (1). None of the earlier
  batches' fixed kinds came back.
- Missed, new: a secular holiday that falls this week. Two shuls give
  a later Shacharis "on federal holidays … Christmas Day", and New
  Year's Day was read while Dec 25 wasn't. Also a page's usual times
  left unread beside its calendar (Beth Israel: the two differ by 10 to
  15 minutes), a Shabbos table of a row a week, a time in words.
- Another page of the same shul says otherwise, the cross-check's
  question: 3 of the 166 (Beth Yeshurun's Friday 5:00 is "Shabbat
  Evening Service" on one page and "Afternoon Service" on its
  calendar; its Shabbos 5:00 is Mincha on one and Mincha/Ma'ariv on
  another; Bikur Cholim's newsletter says Mincha 4:05 for a day its
  schedule gives 4:10). All three are in doubt, none plainly wrong.
- 8 shuls gave nothing: one site couldn't be fetched; Sephardic Bikur
  Holim's "tefillah times" page and Kenesseth Israel's "schedule" were
  opened and read as nothing; the rest not gone through. NOT DONE.
- The baseline run (the AI asked afresh): 142 of 157, 7 of 9 wrong
  still read. The flags on pages nobody tuned for: seen on one reading,
  5 lines, among them the Shabbos table's Friday and Shabbos Mincha
  that Claude had marked missed; on the page not read, 6 lines, of
  which at least 3 are a past week's on Chabad of Uptown's page (a
  day's heading in a form the check doesn't know). To tighten.

**The fourth batch's faults as rules** (Dec 23; the user, of the old
year's page: "we can fix this right? and if we can fix the other issues
there that would be great"). BUILT, each tested on a made-up page and
failing against the old code:
- a page headed for a season that ended over six weeks ago isn't read,
  and the AI isn't asked (`pastSeason.ts`; the admin's note says "Not
  read: this page is an old schedule, for …");
- a time that leans on a minyan the page gives no time for ("After
  Mincha", no Mincha) is dropped; beside its minyan it stays;
- a calendar's "Friday Night Services", named on the line above its
  time, is Kabbalas Shabbos; "6:15p" is read as a time there;
- "Friday night" and the like are no time;
- a line naming several fixed holidays gives its time to each that
  falls in the days read (`forNamedHolidays`);
- the unread check knows a bulletin's day headings, leaves a day beyond
  the watch's reach, and a clock that only bounds a time in words.
Exams, one run: batch 4, 152 of 157 with 0 of its 9 wrong lines read
(142 and 7 before); the others 273 of 274, 224 of 234, 300 of 315, 219
of 229, in their usual range. NOT FIXED: usual times left unread beside
a calendar; a Shabbos table of a row a week; the 8 shuls that gave
nothing. The batch is no longer fresh.

**The eight shuls of the fourth batch that gave nothing, sorted** (Dec
23; the user: "you can go"). Each one's pages fetched as the watch
fetches them, and the text read.
- Not shuls with services, 3: Chabad Outreach of Houston (a prison
  outreach), Masa Seattle (a community group), Or Emet (a humanistic
  congregation; monthly programmes). Google's "synagogue" kind is
  loose.
- The site's doing, 3: Temple De Hirsch Sinai refuses the reader;
  Ezra Bessaroth's partly does, and its calendar came back a blank
  form; Sephardic Bikur Holim's "Tefillah and Class Schedule" says "No
  events at the moment".
- Ours, 2: Kenesseth Israel's bulletin is a PDF behind "Open PDF", at
  an address with no ".pdf" on it, passed over for two files from 2022
  that no longer open; Meyerland Minyan's "Schedule" is a menu button
  with no address, and its site is drawn by a program.
So of 21 shuls with services, 16 gave times, 3 couldn't for reasons on
their side, 2 we missed. FIXED for the first: the finder leaves out a
file named for a day long past (`datedLongAgo`) and puts a link that
says "latest", "current" or "this week's" first; on the real site this
week's bulletin is now fifth of the six pages read, with the 2022 file
gone. Tests on a made-up page, failing without. NOT DONE: that PDF read
end to end (a 3.8 MB file; not spent on), and Meyerland's button.
Agreed order from here (the user, Dec 23: "Yes, that order"): a review
of the day's reader rules for fewer and simpler; restaurants' finding
and matching; mikvahs gathered from several sources; back to shuls
after the user's spot check. A fifth shul batch waits for after the
review.

**The day's reader rules, reviewed for fewer and simpler** (Dec 23;
Claude: "about twenty, most written from one or two examples"; the
user: "true"). First pass, nothing a rule does changed (the 9,524 unit
tests pass as before):
- "6:15p" is read by the one clock reader (`clockMinutes`), so a
  listing's time written that way sorts and counts as a time
  everywhere; the reader's own workaround for it is gone. Two others
  (the exam's scoring, the unread-lines check) scan a whole line and
  keep theirs.
- How a line says Mincha, Kabbalas Shabbos and Maariv is written once
  (`SAYS`), Friday night's four names once (`FRIDAY_NIGHT`), and "the
  line above a time" once (`lineAbove`), where each was spelled out in
  two or three rules.
What the review found and did NOT do:
- `tidyRegularReading` is 261 lines: one loop that, for each time, runs
  about fifteen rules in a fixed order, then eleven passes over the
  list. The order matters and is nowhere stated. The honest fix is to
  make it a named list of steps, each a function with its test, so a
  new rule is a new step and its place is a choice someone made. That
  is a day's careful work with the exams run before and after, and
  wants doing before the reader takes many more rules.
- Three checks each know what "not a minyan to come to" is (tots,
  classes, candle lighting): the reader, the unread-lines check and the
  section notes. They should share one list.
- Dates are added to and compared as text in five files, each with its
  own two lines of arithmetic.

**Restaurants: the phone as a second thing to match on** (Dec 23; the
user: "I like the phone idea"). BUILT in `placeMatch.ts`, not yet
measured on real places:
- Before a line waits for a person, the one place of Google's with the
  list's phone is taken, when it is plainly the same place besides: its
  name shares a word with the list's, or it is at the list's street
  number; in the list's area; and passing what every taken place must
  (not closed, a food place, not a counter in a store). A phone alone is
  never enough: a caterer and its hall can share one, and a chain its
  line.
- The list's phone is read by code from the list's own text
  (`phoneBeside`): by the place's name, one entry even when a page says
  the name four times, never across two branches listed together. It is
  used to match and not kept.
Seven tests on made-up places, four failing without the rule. The
matching exam is unchanged (148 of 148, 39 of 39, 41 of 41): its saved
places have no phones, so it shows only that nothing was broken.
**What waits, counted, and a correction.** Claude had said about a
quarter of a list waits for a person. That was the set-aside lists (8
of 40). On the tuned lists it is 74 of 149, half. By reason: no place
of that name in its town or state 15, none of Google's at the list's
street number 11, another name at that number 7, not somewhere to buy
food 10, no place with the website the list links 6, part of a store
5, Google couldn't find it 5, several of one name 4, closed 3, others
8. About 18 of the 74 are right to wait.
NOT DONE, and each needs Google asked again: Google's phone for the
places it offers (a details lookup each, a few hundred for the saved
lists); and asking Google for the list's phone itself, which is the one
thing that could find a place its name and address didn't. On the saved
list pages `phoneBeside` finds a phone for 7 of the 28 that wait, so
how much this settles isn't known yet.

**DECIDED: which of a kosher list's places the food page shows** (Dec
23; the user, asked "do we want to show counters inside places and
wholesale and institutions?" and given Claude's view: "Yes, that way").
The test is whether a visitor can get food from it.
- Shown: a counter inside a supermarket; a stand or café inside a shul
  or Chabad house that sells to the public; a caterer or events
  company, as a service (no shopfront to visit).
- Left off: wholesale and manufacturers (the certification is on
  products); institutions not open to the public.
- Waits for a person: a university's or Hillel's dining hall, with
  "is it open to the public?" as the question.
A counter is listed as its own place at its host's address, said to be
inside the host, taking only the address and the pin from Google's
record of the host (Claude's recommendation, the user's "Yes"; the
drawing of that listing, and of a caterer with no hours, comes before
it is built). The reader sorts by the list's own words where it labels
a kind; it doesn't decide what a listing is. Earlier the same day the
user asked whether the reader should decide this: no, the reader says
what it sees and the decision is the user's.
Also corrected the same day: of the 74 that wait on the tuned lists,
KCL's 21 have no address on the list at all, and Mekor Habracha's 13
all have one and wait because most are counters inside other places.
Claude had said both lists gave names without addresses.
**Changed a little later: dining halls are left off too** (the user:
"i say we leave dining halls off for now. if we need to add them later
we can"). So no question is put to an admin; the 8 on the tuned lists
join the 7 left off, 15 in all. The lines below say "waits with the
question" as first built.
BUILT the same day, the sorting only (`listKind`, `leftOff` in
`placeMatch.ts`): a line the list calls wholesale or an institution is
left off before Google's places are weighed; a university's or
Hillel's dining waits with "is it open to the public?"; a caterer is
matched as any place is. Two tests on made-up lines. The tuned lists'
149 lines under it: 74 taken, 7 left off, 8 dining halls waiting with
the question (one of them, Drexel's café, was taken before), and 60
still waiting: 34 with no address on the list, 12 inside another place
or under another name there, 3 closed, 11 other. NOT BUILT: the
listing of a counter inside its host, and of a caterer as a service,
which are drawn first; an address for a place whose list gives none.

**A place's address from its own website, by code** (Dec 23; the user,
of lists with no addresses: "what would a human do if they were looking
online?", then "Yes, build it"). `ownSiteAddress.ts`: the address in a
site's structured data or written in its words (number, street, town,
state), the one its pages give in the list's area; several is a chain
and none is picked; an address elsewhere is a head office and left out.
No AI. Six tests on made-up sites. Tried on the 21 saved places whose
list links their site (`scripts/trial/ownAddress.mts`): where Google's
place was already taken, the site's address **agrees with Google's 10
times of 10**; 2 are chains with several; 7 gave none (5 sites refuse
or don't open, 2 write none); and of the waiting ones **none was
settled** (the one address read was from a site the list links to the
wrong place).
**A correction, Claude's.** Claude told the user the watch doesn't open
a place's own site for its address. It does: the Dec 21 links step
(`kosherLinks.mts`) follows a list's link to the place's page, its
certificate or its site and reads the address there with the AI, and
the saved cases already carry those addresses. So this is a second,
cheaper way to do a thing that existed, and it found nothing new for
the places still waiting.
**What the check of the lists themselves showed.** KCL's site and its
"complete listing" PDF are about 200 names and nothing else: no
address, phone or link. It is Lakewood's agency, on the tuned set as a
list to practise on, not one Philly's page would use. Many of its names
that Google has no place for read as order-only businesses run from a
home ("Babka Bites", "Cake Platter", "Byte Custom Cookies"). Lighthouse
gives names, each linked to the place's site. So for a list like KCL's
there is nothing more to read: such a place is listed as an order-only
service if how to order can be found, or waits. NOT DECIDED.

**Every waiting restaurant, walked through one by one** (Dec 23; the
user: "yes you could walk through"). The 82 that wait on the saved
lists (74 tuned, 8 set-aside), each read with Google's candidates
beside it, and sorted by what would settle it. Claude's sorting, by
eye; the counts are close, not exact.
- **Nowhere to pin, by nature: about 26.** Caterers working from a
  commissary or a home (11), food trucks (2), order-only bakers and
  makers (about 13, most of KCL's). Settled by a listing with no pin,
  the same thing decided for mikvahs, once it is drawn. One of KCL's is
  a person's own name: a private home is never listed.
- **Left off by the decision already built: 15** (wholesale,
  institutions, dining halls, by the list's own words).
- **A counter inside a host: about 10** (ShopRite's and Whole Foods'
  counters, Kosher Experience twice, GIANT's and Market Maven's
  bakeries, a café in a Hillel). Settled by the counter's listing, once
  drawn.
- **Needs a person, or a phone: about 18.** The list's link is dead, or
  Google gave another branch, or two of Google's names fit one line, or
  it is under a Hebrew name.
- **Fixable by a matching rule: about 7.** Two digits swapped in a
  street number with the same name on the same street (Cambridge
  Farms); a street in the name ("Bagel Boys on Central", Google's
  "Bagel Boys" on Central Ave); one exact name among two; a list's link
  to the wrong site, where the one place of that name should still be
  taken (Navad Bakers); and a chain the list says is certified at every
  branch (below).
- **An institution the list doesn't label but Google's kind shows: 4**
  (a nursing home, a hotel, a yeshiva). **Closed, per Google: 3.**
So the two listings the user has decided in principle (no pin; a
counter in its host) would settle about 36 of the 82, the left-off
rules 22, matching rules 7. The phone and better matching, where the
day's effort went, are the small part.
Two things asked the same day, checked:
- "don't we get around refused usually?" A plain request turned away
  is drawn in a browser, as the watch does; a bot check is never got
  round. Here the five sites weren't refusing: the list's links are
  dead. Three are pages that no longer exist on a restaurant group's
  site, one is "page not found", and one says "Website Expired". A dead
  link on a list is itself worth telling an admin (the place may have
  closed).
- "for chains do we not have any indication of which one?" Yes, on the
  list itself: Lighthouse writes "an asterisk denotes that all
  locations are certified kosher", so "Spicy Moon*" is every branch,
  and "Greenline Apothecary (Providence Location)" is that one. The
  reader waited on Spicy Moon as "4 branches share the website"; by
  the list's own note each branch is a place to list. NOT BUILT.

**DRAWN, NOT BUILT: a place with no pin, and a counter inside its host**
(Dec 23; the user: "Yes, draw them"). Canvas
https://claude.ai/artifact/CbA386nzpQNCdR8Wwf7bNW, four phone boards in
today's look (the food list and a listing were opened on dev first):
1. The food list: a counter's row has a third line, "Inside ShopRite of
   Evesham Road", and its distance; caterers and food trucks sit under
   a heading at the foot, "Order ahead · no shop to visit", with no
   distance.
2. A counter's listing: its own name, hours and certification; a box
   headed "Inside <host>" with the host's address, the map link, and
   "The kosher counter is certified. The rest of the store is not."
3. A caterer's listing: no Directions, no map box, no distance; "How to
   order" with its phone and site.
4. A mikvah not on Google Maps: "To book" with its number first; its
   address as its shul gives it, and a pin placed from that address.
Changes to earlier decisions the boards make, each for the user to
say yes or no to: a row with no distance (the rule is distance on
every row); a heading inside the food list; a third line on a row; a
pin placed from an address and not from Google's place. Google Maps'
"Located in" and its address-less service businesses are the model,
from memory, not from a screenshot measured.
The user, on seeing them (Dec 23): "I assume a food truck has a
location somewhat, but I also feel like having the info out there is
more important than getting pinpoint location maybe idk". A remark, not
a decision. Claude's reading: a place is shown with what is known of
where it is, however rough (a truck's usual spot, a town), and being
listed doesn't wait on an exact pin; so the group with no distance
shrinks to places with no address at all.

**DECIDED: narrow to the middle, and run Philly to find out** (Dec 23;
the user, after a day of gaps opening on gaps: "I'm a bit deflated on
whether we can ever truly get this all working reliably. Like is this
just an impossible battle?", then, to Claude's proposal: "Yes, narrow
it"). The finish line is not every place found and kept on its own. It
is the middle done well, with a person approving and "Checked" on every
fact, and run for real to see what the upkeep costs.
- **In:** shuls, as proposals to Philly's admin; restaurants that have
  an address, from a list that gives one; mikvahs with a site to read.
- **Out for now**, left to an admin's hand and to "Still right?":
  counters inside a host, caterers and order-only places, places with
  no address, a list of bare names (KCL), mikvahs with nothing to read,
  the cross-page check, the reader's restructure.
- **The measure:** a few weeks of Philly as proposals, counting an
  admin's minutes a week and the wrong things that get through.
Parked by this, each recorded above and none lost: the drawing of a
place with no pin and a counter in its host (drawn, not built); the
"says it has closed" check (the user said "Yes, build it" an hour
before; Claude had read the weekly link watch and written nothing);
the phone rule's measuring; mikvahs gathered from several lists.
Claude's part in the drift, said to the user: at each edge it offered
to build for the edge, when the question was whether the edge was
worth it.
**The fourth batch's marks stand as Claude's, unchecked** (Dec 23; the
user, offered the judging page and asked whether they could just trust
Claude: "I think I'm just good to trust you honestly"). So its 95% is
Claude's figure, likely a few points kind. What was asked in return:
that the first week of Philly's proposals is looked at closely, since
those are the ones that reach the real site. The taste calls in the
batch stay Claude's guesses: a children's "Mini Minyan" left in as
doubtful, a service inside one event's announcement, a page two of a
shul's pages name differently.

**Bikur cholim, the first expansion: looked at, then tried on fresh
cities** (Dec 23; the user: "Yes, start it").
- **What it is today, checked.** The Refuah watch asks Refuah's own
  data service for each hospital once a day (structured records, no
  AI), compares what a visitor acts on (is the entry there; its phones,
  email, website) and files what differs "From Refuah" for an admin. On
  the live site Philly's hospital page already has the one "Bikur
  cholim help" field (the six older fields are folded), and all seven
  hospitals have a Refuah watch, each added by hand in October. So
  little of "the old way" is left there: only that the watches were
  given by hand, where the run can now match a hospital on its own.
- **The fresh test** (`scripts/trial/refuahFresh.mts`; Google, one
  search a city; Refuah's public data; no AI). 24 hospitals of
  Baltimore, Chicago and Los Angeles, the largest eight Google gives
  for each, matched to Refuah by map position as the watch does. 10
  matched, **2 of them wrong**: Hollywood Presbyterian was given
  Children's Hospital Los Angeles across the street, and UChicago
  Medicine the children's hospital on its campus. Position alone works
  in Philly because every neighbour there is on Refuah too.
- **FIXED:** a match also needs the names to be one hospital's
  (`sameHospitalName`): a shared word that says which it is, or one
  being the other's initials ("CHOP", "HUP"); the town's name doesn't
  count. One that is near under another name waits, and its line says
  to give the Refuah page by hand if it is the same hospital. Tests on
  made-up positions, failing without. After it: 8 matched, all right;
  3 wait; 13 are not on Refuah. Philly's seven, read from the live
  site, all still match.
- **What the test also showed:** only 8 of 24 big hospitals in those
  cities are on Refuah at all, so its cover outside the cities it
  knows is thin; and one matched record (Cook County) holds nothing.
NOT DONE: what a matched hospital's entries read like against Refuah's
own page (the comparing was checked on Philly in October, not here);
anything live.
**Decided the same day: Refuah is the source** (the user, asked what
a bikur cholim watch is for, and whether Refuah is good enough to be
it: "I think refuah can be the source"). So it is not checked against
each local organisation's own pages, and the watch stays as it is: on
the hospital's page, from Refuah, a person approving. What Claude said
it would want from the watch, for the record: the right help on the
right hospital, nothing missing that exists, kept current, silent where
nothing is known, little work for the admin.
**DECIDED: hospitals come from Refuah, not the other way round** (Dec
23; the user: "I think I'm just confused why it isn't that we go to
refuah and essentially put what it has onto our website and we find
hospitals from that, from google", then, to Claude's "should I build it
that way?": "I think so. yeah that's exactly what I was worried about.
doing something one way just because that's how it was when it doesn't
make sense to do that anymore"). The watch asks Refuah which hospitals
near the community it has; each one not in the guide is proposed to the
admin with what Refuah has for it, and found on Google for its address,
phone and pin; Refuah is checked daily as now. A hospital Refuah lacks
can still be added by hand. It was the other way only because Philly's
hospitals were typed in before the watch existed (Oct 6, then Oct 17).
BUILT the same day (`refuahToSuggest` in refuahMatch.ts;
`refuahSuggestRun.ts`; a step of the nightly run): Refuah's hospitals
within 30 miles of the community's centre that the guide doesn't have
(not matched to one of its hospitals, not given a Refuah page by hand,
not suggested before) go to the moderation queue as new hospitals, a
few a night, each with Refuah's entries in "Bikur cholim help",
Refuah's position, and Google's place when Google's name for it is
the same; one Google says has closed for good isn't sent; one Refuah
has nothing for is sent and says so; one right beside a hospital of
the guide's under another name says so too. Approved, the daily match
gives it its watch. Tests with Refuah and Google stood in for, and on
made-up hospitals for the rule.
**The dry run on Philly's live data** (`scripts/trial/refuahSuggest.mts`,
read-only, nothing filed): the guide's seven are left out, and eight
would be suggested: Cooper (Camden), Lankenau, Jefferson Cherry Hill,
Jefferson Abington, Jefferson Stratford, Virtua Voorhees (nothing on
Refuah yet), CHOP King of Prussia, Nemours in Wilmington (24 miles).
NOT DONE: the card an admin sees for one of these, looked at on
screen; the store-level and admin suites on it; anything live. The
first night after it ships, Philly's admin gets those eight.

**Philly's shuls as proposals, the dry run** (Dec 23; the user: "Yes,
run it"). `scripts/trial/phillyProposals.mts`: every Philly shul on the
live site (read with the read-only key), the pages the times watch
would read, each read by today's reader against the listing as it is,
and what it would propose. Nothing filed. 14 shuls, 13 gave times; 32
pages read; 17 agree with the listing or give nothing, 15 would propose
something. 1.1M tokens in, 0.29M out.
- **What an admin would get, the first time:** about 20 things to look
  at across 9 shuls. Most are a shul's schedule for this week or next
  (Rodeph Shalom, the Little Shul, Sons of Israel, Mikveh Israel, Kol
  Tzedek, Lower Merion, the Shtiebel). Five are changes to usual times.
  Five shuls agree with their listings throughout (Society Hill, BZBI,
  Mekor but for one new line).
- **Held back rightly:** Mekor's and BZBI's home and events pages say
  "their newsletter usually gives the week, so what this page says of
  it waits for it"; a page leaves the usual times to the shul's page
  that speaks for them.
- **Three faults, each real, none yet fixed:**
  1. Chabad of the Main Line's schedule is one page at two addresses
     (`…/aid/1628794/jewish/Schedule.htm` and `article.asp?aid=1628794`).
     Both were read, each proposed the same things, and each left the
     usual times to the other, so neither would file them.
  2. The same page's "Mincha Fri 7:00 PM · Summer" was proposed for
     Friday, December 25, as "(Summer only)": a summer time on a winter
     week.
  3. Kesher Israel: "Changed: shacharis · Shabbos · 9:30am, was 9:30am".
     What changed is the note ("Ends at 11:30am"); the line doesn't say
     so, and reads as nothing.
- **A shul whose own pages disagree:** Mikveh Israel's home page says
  Mincha Monday to Thursday at 2:00, its calendar 1:30 on every one of
  those days. The reader proposes each day "at another time, usually
  2:00". An admin has to say which is right. The cross-page case, on a
  real shul.
- **Also seen:** a Friday 4:30 PM on Mikveh Israel's calendar named
  Other; Leyv Ha-Ir, no page with times found; the "seen on one
  reading" flag spoke on 3 pages.
- **On upkeep:** a shul with a calendar gives a new week's schedule
  every week, so the steady load is about one approval a week for each
  of those seven or eight shuls, beside the rare change to usual times.
Claude's marks are not on these: nothing here was judged line by line
against its page.
**The three faults FIXED the same day**, each with a test failing
against the old code:
1. One page at two addresses is watched once: the page search leaves
   out a page whose words are an earlier page's over again
   (`sameWordsAsEarlier`, hoursJobRun.ts).
2. A box's time for the other season isn't weighed as this week's
   (`boxAsWeek` takes the date's season).
3. A change that is only a note says the note: "Changed: shacharis ·
   Shabbos · 9:30am, now “Ends at 11:30am”".
Chabad of the Main Line, run again: one schedule page, agreeing with
the listing, nothing proposed (6 lines before, 3 of them twice). NOT
RUN on these: the exams (they score what is read, which none of the
three changes), nor the rest of Philly again.

**Finding one city's kosher lists properly: Atlanta** (Dec 23; the
user, of the expansion order: "I think we can continue with this path").
Looked for the way a person would, by hand.
- **The agencies.** Searches for the city's certification name one
  local agency, the Atlanta Kashruth Commission (also written Atlanta
  Kosher Commission), and no second one for restaurants. Its old
  address, kosheratlanta.org, lands on akckosher.org.
- **Its list.** "Local Info" has a heading, "Local Establishments",
  and nothing under it in the page's own words: the list is a table
  kept in another service and shown in a frame. That is why the third
  batch's list trial read nothing here and called it the wrong page;
  it was the right page.
- **FIXED, in the list reader:** a page's embedded frames are read
  with it (`embeddedFrames.ts`: a frame that may hold content, late
  loaded ones too; never a map, a video, a tracker, a sign-in box or
  a hidden one). Tests on a made-up agency page.
- **Read:** 35 places, where it was none. The table gives each one's
  kind, address, phone, website, what is and isn't certified, Meat,
  Dairy or Pareve, its neighbourhood and its certificate. The three
  names the trial's own check couldn't find on the page are right:
  one entry, "Krispy Kreme - Evans St, Ponce, Riverdale, Roswell",
  with four addresses, read as its four shops. Looked over against
  the table by Claude, not judged line by line. One place has no
  street on the list (Kroger City Walk: a phone and a link only).
- **What the 35 are:** 9 restaurants and cafés, about 9 caterers, 12
  shops of three bakery chains, 4 supermarket counters, a butcher, a
  grocery, a retreat centre.
**How a city's lists are found, as done here:** search the city with
"kosher certification", "vaad" and "kashruth"; open each agency's
site and look for what it says to the people who eat, not to the
companies it certifies ("local", "consumers", "establishments"); where
that page has a heading with nothing under it, look for a frame or a
linked file; search once more for a second agency; write down what
each list gives beside a name.
**Matched to Google** (the user: "Yes, match them"; 35 lookups a
run, twice). First run: 22 taken, 13 waiting. Four of the 13 were the
right place and waited for a rule's fault, each now fixed with a test
on a made-up place:
- a store under its own name was called a part of itself, because the
  list gives its trade ("Kosher Gourmet", a caterer; "TipTop Kosher
  Market Atlanta", a restaurant). Only the very name counts, so a
  bakery in a GIANT is still the bakery (the exam caught the first,
  looser form taking the whole GIANT);
- a name whose own word is two letters shared no word ("EB Catering
  Co" and Google's "EB Catering Co. | Kosher Catering | Atlanta GA");
- a numbered road written two ways ("6689 Highway 85", "6689 GA-85").
Second run: **26 taken, 9 waiting.** The 26, looked over by Claude:
each is at the list's street number under a name that is plainly the
same, but for one in doubt (Avenue K Catering taken as "Avenue
Catering Concepts" at its address). The 9 are all kinds the narrowing
left out: four supermarket counters, three caterers or a café working
from someone else's kitchen or building, a hotel's kosher catering
department, a retreat centre. The matching exam after it: 147 of 148
(the one is Drexel's café, left off by decision), 39 of 39, 41 of 41.
NOT DONE: a second city; the same frame-following in the live watch's
page reader; the 26 judged line by line.

**Events in a city never read: Atlanta** (Dec 23; the user: "I'd
rather do events first"). The events watch, built on Philly's
sources, run on thirteen Atlanta sites: ten shuls, the JCC, the
Federation, a community calendar (`scripts/trial/eventsFresh.mts`:
the home page and its two best events or calendar links, each read as
the watch reads a source). Two didn't open. Of the eleven read, nine
gave events: about 60 kept, the Federation's events page (15) and the
JCC's calendar (12) the richest, as a city's shared calendars would
be. Three ways a source was read: a calendar feed (2 sites), event
data in the page (the JCC), words read by the AI (the rest).
Looked over by Claude, not checked line by line against each page.
Faults by kind, the first three FIXED as rules with tests on made-up
entries (3 of 3 fail on the old code):
- **A time written without am or pm was filed as morning**: the
  Federation's "7:30" as 7:30 am, "1:30" as 1:30 am. Now it takes the
  end time's half of the day when the end says it, and is no time at
  all otherwise (`saidTimes`).
- **An all-day calendar entry was an event at midnight** ("12:00 AM").
  Now a date with no time.
- **What a calendar notes about a day was kept as an event**: the
  week's parsha, Rosh Chodesh, Shabbat Mevarchim, Christmas Day, a
  school's Winter Break and "Classes resume", "Abridged Hours". Now
  left out; a name with more to it stays ("Rosh Chodesh Women's
  Circle").
- **A person's own occasion is left off** (the user, Dec 23: "Yes,
  leave off"): a named child's bar or bat mitzvah, an aufruf, a bris,
  a baby naming, a shiva, whose haftorah it is (`isPersonsOccasion`).
  A class or group with no name stays ("Adult B'nei Mitzvah").
- NOT FIXED: classes several times a week that aren't told as weekly
  from one page of twelve ("Aikido"); camps listed once a day
  ("School's Out Camp - 12/28", "- 12/29"); a stray backslash in a
  name from the JCC's page data; a committee meeting worded "Va'ad
  Meeting" that the members-only rule doesn't know.
NOT DONE: each kept event checked against its page; which place hosts
each event (the watch's host rule, not tried here); a shared calendar
and a shul's own page giving the same event twice; a second city.

**A whole listing from one thing given: the first measure** (Dec 23;
the user: "Yes, run it"). Ten Atlanta places: the first five shuls of
this morning's batch, the first four restaurants the list calls a
restaurant, and the community mikvah. Each piece was run by its own
trial script and the results laid side by side; nothing runs them as
one yet. 48 fields in all: **35 right, 10 blank, 3 wrong** (Claude's
judging; descriptions judged as plausible for the place, not checked
by a visit).
- **Google** (`scripts/trial/wholeGoogle.mts`): all ten found, each
  with address and phone, eight with opening hours; a place given
  with a website was taken only when Google's website is the same
  site.
- **Shuls**: minyan times for three of five, all 25 lines right
  (this morning's marks), two blank (one site wouldn't open, one gave
  none); denomination for four of five, each with the site's own
  words quoted; nusach for none (no site says).
- **Restaurants**: certification and Meat/Dairy for all four, from the
  agency's list; a short description for all four ("Burger & Grill",
  "Breakfast & Lunch Café"), drafted from the site's own words.
- **Mikvah**: WRONG. No hours (it is by appointment), and its notes
  came back as the page's menu words ("404-… Schedule a Visit Support
  MACoM"), filed under Men's, Women's and Keilim though the site has
  no such sections.
- **Logos**: six right, two blank, two WRONG, both another body's
  logo: The Temple's page marks its education centre's, and a café
  inside a conference centre got the centre's (Google's website for
  the café is the centre's site).
So the draft is mostly there for shuls and restaurants, and its
blanks are honest. The three wrongs are two kinds to fix as rules: a
logo that names another body, and a note that is only a page's menu.
NOT DONE: one thing that runs the pieces together; an admin screen;
the fixes; restaurants found from a website alone, without a list
(certification and Meat/Dairy came from the list here).

**The whole listing, as one script, and the three wrongs fixed** (Dec
23; the user: "I think this makes sense").
`scripts/trial/wholeListing.mts` takes places (a kind, a name, where,
and a website or not) and gives one draft per place: it runs the
pieces' own trial scripts and lays their answers out together
(draft.txt). It is the pieces run in turn, not yet one piece of the
site. Fixed first, each with a test on made-up examples that fails on
the old code:
- a site's top bar (its phone, then its buttons' labels) is no note
  (`isMenuBar`, sectionNotes.ts);
- a logo outside the header that names another body is left blank
  (`namesAnother`), and a place whose website is a page inside
  another's site gets no logo from it (`isHostsPage`), both only when
  the place's name is given to `findLogo`.
New: **who certifies a food place, as its own site says**
(`supervisionSaid.ts`, code, quoting the sentence; the user: "are we
not able to take the [place] from the website and find the
certification and then find that list?"). Going from the agency's
name to its list is still done by hand.
The ten Atlanta places again, through the one script:
- the mikvah's notes are now sentences from its page, no menu words.
  Still doubtful: one mikvah's words are filed under both Men's and
  Women's, because the category has those sections and this mikvah
  doesn't;
- logos: the café in a host's site is blank (was the host's); the
  burger place's is its real logo (seen); The Temple's is now its
  site's phone icon, NOT SEEN (the picture wouldn't load here);
- certification from the site: 2 of 4 restaurants name the Atlanta
  Kashruth Commission in a sentence, 2 say nothing;
- two readings of the same shuls disagree with this morning's in two
  places, NOT settled: Bet Haverim's Thursday evening (8:00 this
  morning, 6:00 now), and Or VeShalom's denomination (Orthodox from
  the OU's list this morning, "the site doesn't say" now);
- The Temple's Friday service is listed twice, written "6:00p" and
  "6:00 PM": the same time from two pages, not joined.
**Ahavath Achim "wouldn't open"**: its site answers this computer
with 403 in a fraction of a second, to a plain request and to the
browser, and opens normally from another network (its home page gives
its minyan times). A refusal of this network, not a bot check and not
the reader. The live watches read from the host's network. Claude
doesn't route round a refusal; a trial's reads belong where the live
site runs. **The shul-times trial never ended**: fresh.mts saved its
result and sat (22 minutes here, all day this morning); it now exits.
The 28 leftover background commands (old judging pages, finished
scripts that never ended) were stopped at the user's word.
**The two disagreements, looked into** (the user: "Yes, look into
them"):
- Bet Haverim's Thursday: **the shul changed its page.** The copy
  saved in the morning says Thursday 8:00 pm, the evening's says 6:00
  pm, on its week list and its calendar both (Thursday is Dec 24).
  Both reads were right when made; live, the evening's would have
  gone to the admin as a changed time.
- Or VeShalom's denomination: the new script's fault. It didn't pass
  where each shul is, so the OU's list was never asked. It passes
  Google's address now, and the reread says Orthodox, from the OU's
  list, as the morning's did.
- The Temple's doubled Friday service: FIXED in the reader. A time is
  written one way however the page writes it (`clockText`: "6:00p",
  "6:00 p.m." and "18:00" are "6:00 PM"), so two pages giving one
  service give it once. Test fails on the old code. The exam after
  it, the fourth set-aside batch: 150 of 157 right, 0 of 9 wrong
  still read (152 at the accepted run; the lines lost are morning
  services no short-form time is in, the spread between two runs).
NOT DONE: an agency's name to its list; any admin screen; the other
three exams on the time-writing change.

**The whole listing in a second city: Dallas** (Dec 23; the user:
"Yes, run it"). Ten places in Google's own order
(`scripts/trial/wholePick.mts`): five "synagogues", four "kosher
restaurants" with no kosher list behind them, one mikvah. Judged by
Claude against each place's own site; minyan lines NOT checked one by
one.
- **Google**: all ten, with address and phone.
- **Shuls**: times for three of the four real shuls (Ohr HaTorah 59
  lines, Shearith Israel 13, Temple Emanu-El 4); Tiferet Israel blank,
  rightly: its site is suspended by its host. Denomination for all
  four, each quoted or from the OU's list. Nusach for none.
- **A Messianic congregation came through as a shul** (Google files
  it under synagogue): a Shabbat time, a logo, denomination blank.
  Nothing in the draft says it isn't a Jewish shul. A GAP, and the
  user's call what the guide does with one.
- **Restaurants, with no list**: a short description for all four;
  Meat/Dairy for none (no site says it in words); the certifier for
  one of four at first read. Olive and Fig's site says "proudly
  kosher under Dallas Kosher supervision", which the new reader
  missed (the agency ahead of the word): FIXED, with a test that
  fails on the old code. The other three don't name it in words:
  Meat Point links a certificate, Aderet shows its certifier as a
  picture, SHIYA (Meat Point's sister, next door) says nothing.
  By a hand search, Dallas Kosher's own listings do cover Meat
  Point, SHIYA and Aderet: one restaurant's site named the agency,
  and the agency's list would have given the other three. Not done
  by the script.
- **Mikvah**: its keilim hours and its booking rule, both from its
  page and both sensible.
- **Logos**: six, four blank, none seen to be wrong (looked at by
  their addresses, not all by eye).
Against Atlanta: the same shape. What a list gave Atlanta's
restaurants (certifier, Meat/Dairy), Dallas's lacked.
**A place that calls itself Messianic is flagged and not filed as a
shul** (the user, Dec 23: "Yes, flag it"). `saysMessianic.ts`, by
code: its name, or a phrase on its site that says what it is ("a
Messianic Jewish congregation", "Messiah Yeshua"), quoted. A shul's
site that only uses the word (a class, the Messianic era) is not
flagged. Run over the 799 shul pages saved in this week's trials:
one place flagged, the Dallas one, and no real shul. The whole-listing
draft now says so at the top and drafts nothing of a shul's for it.
It is in the trial script only: no live watch or admin screen uses it
yet.
NOT DONE: an agency's name to its list, in code; reading a
certificate a site links or shows as a picture (the certificate
reader exists, for Philly's listings); the Messianic flag where a
shul is added on the live site.

**Drawn, not built: the admin's "Add a place or a source"** (Dec 24;
the user: "Yeah let's start drawing"). Canvas
https://claude.ai/artifact/Kpmi2x8UcuZEKg4ZzSnS62 (slug
98700149-b6f9-4d51-b73f-0c61d7c0b05f). Today's three screens were
photographed on the local site first (pick a kind, find it on Google,
an empty form with "Needed" rows) and sit above the boards. Six phone
boards, each measured from a real render:
- A1, one box: "A place: its website, a Maps link, or its name";
  under it "Many at once": a list of places, an email we get; and
  "Fill it in yourself" as a link.
- A2, reading it: each piece ticks as it comes; "It will be in To do
  when it's read".
- A3, a shul drafted: the listing's top marked "Draft · not on the
  guide yet", then each row with where it came from (Google keeps it;
  59 times from 3 pages of its site; its site's own words quoted), a
  blank as a blank with Add, "2 seen on one reading only", and Add to
  the guide.
- A4, a restaurant drafted: its certifier with the site's sentence and
  "on Dallas Kosher's list", Meat or dairy blank, and "Dallas Kosher
  lists 19 more places".
- A5, a list read: Ready 26, Needs you 9, "Draft the 26".
- A6, "Not a shul": it calls itself Messianic; Leave it off.
What it would change from today, named on the canvas: no "What are
you adding?" first (board U2, Nov 26); step 3 is a draft to check, not
an empty form; a list and an email are ways in from the same screen
(today under Watches); nothing goes live until Add to the guide
(today Add goes live at once). Example values on the boards (a
restaurant's hours) are stand-ins. NOT DRAWN: the computer's screens;
an email as a source; a place the reader can't open. Not built until
the user says so.
Revised the same day as a third row, B1–B5, after the user's four
questions ("Yes, revise them"); the first row is kept to compare:
- B1: one box takes a place or a list; an email stays its own row.
- B2: no reading screen. Back on Places, one line: "Reading … It will
  be in To do".
- B3: the box says what it found ("A list of 35 places"), with "It's
  one place" to correct it.
- B4: the shul's draft with Phone and Office hours as rows of their
  own, each "Google keeps it" (the number and hours are stand-ins).
- B5: the visitor's side, in Tell us: they send a link and a line and
  get "Thanks, sent. We check it before it shows." They never see a
  draft. The Tell us sheet is a sketch, not copied from today's.
Claude's answers that the revision rests on, not yet the user's
decisions: the first screen belongs on the main site too, through
Tell us; one box for a place or a list; no waiting.
A third take the same day, row C1–C5, after the user liked B5 ("I
like B5 a lot. Should B1 be like that?"). Today's Tell us was
photographed first: a sheet with one message box, Photo, Send and "Add
a place yourself". So the admin's Add is drawn as that same box:
- C1: "Add to the guide · A website, a Maps link, a name, a list, a
  photo", the box, and Fill it in yourself. Replaces B1–B3.
- C2: what you sent stays under the box, each with where it is:
  Ready to check, Reading, Reading a list of 35 places, Couldn't tell
  what it's for.
- C3: tap one being read to see it read, as a sheet (the user: "can we
  click on reading that website and see the breakdown").
- C4: it doesn't chat. A question sent is told "This box can't answer
  questions", with a link to search for it.
- C5: the visitor's side in today's Tell us sheet: what they sent,
  "Sent. We check it before it shows.", and Your updates. Replaces
  B5's bubbles.
No email row: an email is about a place that exists, so it goes on
that place. The drafts stand as drawn (B4, A4, A5, A6). Still drawn
only.
The mix, row D1–D3 (the user asked "is this text screen better than
what you drew before?"; Claude: the idea yes, the big box no, since it
asks an admin pasting a link for a message, and an explaining line
stood in for the examples; "Yes, draw it"):
- D1: one line ("A place or a list") with a Photo button and Send,
  the three examples under it, Fill it in yourself. No explaining
  line.
- D2: what you sent under it, each with where it is (from C2).
- D3: typing; the examples step aside.
Replaces C1 and C2. C3 (tap to see it read), C4 (a question) and C5
(the visitor's side) stand, and the drafts. Still drawn only.
**The draft, drawn on a page of its own** ("The draft", same canvas;
the user zoomed out: "what are we trying to show", then "Yes, draw the
draft"). What the drawings are for: an admin gives one thing and gets
a finished listing to approve; the box is the easy part and got four
rounds, the draft is where trust is won and had one. Today's new place
in To do was photographed first: a few boxes to type in, Approve and
Reject, "109 of 196". The draft is drawn as that screen:
- E1: the top line says whether there is anything to look at:
  "Nothing to look at · 9 facts · from its site and Google", then
  Approve.
- E2: "3 to look at" first, each with its reason in a few words (One
  reading of two saw it; Not on its site; Its page marks none); "The
  other 8" folded.
- E3: one reading of two: the page's own line quoted, See it on the
  page, Keep it or Leave it off.
- E4: fixing a line: the page's words beside the choices.
- E5: a blank: fill it, or Leave blank.
Named as changes: a new place in To do becomes the whole listing
filled in; "seen on one reading only" becomes "One reading of two saw
it". Stand-ins: E3's quoted line and the counts. NOT DRAWN: a draft
whose site couldn't be opened; the computer's version; what Approve
says after. The Add box's question (the mix, D1–D3) is parked, not
decided. Drawn only.
**Decided (the user, Dec 24: "Fold them"):** on a draft, the facts
with nothing to look at are folded behind one row ("The other 8"),
and what needs a look comes first, as E2 draws it. Claude had put the
other way too: all shown, the flagged ones marked. The rest of the
draft boards have not been said yes to.

**BUILT Dec 24, on the branch, not live** (the user: "Yes, build
them"). Four things, each with tests, each looked at on the local site
with the clock set to a weekday afternoon:
1. **Events is a row an admin can put in Right now** (`5b124f0c`). A
   page with a When field answers "events": "Tonight · 3 this week";
   with none this week, "Next Tue, Jan 5"; with none ahead, "None
   posted". It stays either way, so nothing under it moves. **It is the
   admin's to turn on**, on the Right now screen, as Food, Grocery and
   the minyan are their picks: Philly's settings don't have it yet, on
   dev or live.
2. **No Place of the day** (in `ed59b2b6`): gone with the feed's
   rebuild.
3. **"Checked <date>" under every row of a page of places, after a
   green tick** (`0af2f424`, board H2). Older than 60 days, or no date:
   said in the site's orange with no tick. Not on a page with a Status
   field or of dated things. The line is drawn before the page knows
   the time, so a row never changes height.
4. **The computer home's middle is the feed** (`ed59b2b6`, board K3):
   posts of what's happening now, mixed, each one thing: up to three
   events this week, the three nearest open places, the next two
   minyanim today, one new place. An event is titled with its name,
   its host under it. It ends "That's it for now".
Seen on dev: the feed drew three open places and two minyanim, mixed
(dev has no approved events this week and no new place); every Food
row said "✓ Checked Dec 23".
**The row's date is its main fact's** (the user, Dec 24: "Yes, use main
fact"; `rowChecked.ts`). By the page's field types: a place with minyan
times, its times (the weekday, Shabbos and this-week boxes); a place
with a hechsher, its certification; a place with hours of its own kinds
(a mikvah), the sections it offers; any other place, the latest of
anything, Google's included. Checked first, as asked: a watch that reads
its source and finds it agrees does move those boxes' dates
(`sourceConfirm.ts`, since Oct 19), so "looked at and unchanged" counts.
On dev's lists, a weekday afternoon: Food 66 checked, 4 not lately, 2
never; Synagogues 5, 7, 4; Mikvahs 1, 1, 2; Grocery 4, 17, 0; Hotels 0,
10, 0. Dev's watches and Google's nightly check are off, so its amber
rows mostly say that. On live (read key, Dec 24): Food's hechsher field
is given by 71 of 74 places and 70 of those are dated by a list;
**Grocery has no hechsher field on live** (Claude had said groceries
have one, as the reason dev's were amber; not checked, and wrong: they
fall to the latest of anything, which Google keeps weekly on live).
Unit 9,600 of 9,601 (the one known); e2e 563 of 563.
**The feed, longer, and its open places from Right now's pages** (the
user, Dec 24, on seeing five posts on dev: "should it be everything?";
then "Yes, raise them" and "Yes, only those"). Up to six open places,
four minyanim, five events and two new places, still mixed. Not
everything: 74 places open at a weekday lunchtime on dev would be a
list of open places. Under "That's it for now" it says what each kind
left out, as links: "50 more open in Food" (the three pages with the
most), "N more minyanim today", "All events". Open places, and those
links, come only from the pages Right now counts as open (the admin's
picks, or the ready-made two): any page with hours had counted, so a
hospital, a school or the mikvah could be an "Open now" post. One
setting now feeds the rail's counts and the feed's posts. Seen on dev:
ten posts, open places and minyanim by turns. Unit 9,603 of 9,604 (the
one known); e2e 563 of 563.
**Found by building, before that change:**
- **Every Google-matched place said it was checked yesterday.** The
  row's date is the place's latest of anything, and Google refreshes
  each place nightly. That is true of its hours and address, and says
  nothing of its hechsher or its minyan times. The row's "Checked"
  may need to be the date of the row's main fact (the hechsher, the
  times), as a place's own boxes already date theirs. The user's call.
- **"Open until 10 PM" on a row is green** (Claude told the user on
  Dec 24 that Open and Closed were plain; that was a list seen at
  night, all closed). So the green tick sits two lines under green
  words. To look at on a preview.
- The feed's eruv post (drawn on K3) isn't built: its status loads
  after the page, and a post arriving late would move the ones under
  it.
  **Held back, by the user** (Dec 24: "fine with me", then "wait I
  mean that I'm fine holding back"). Claude read the first as a
  go-ahead, built it with its room held, and took it out again before
  committing anything. Not built.
- The counts in the feed (3, 3, 2, 1) and the 60 days are Claude's.
- The commit for the Checked line says 3 of 3 new screen tests fail on
  the old row; it is 2 of 3 (the third checks there is no line on a
  page of dated things, true before and after).
**Every suite after the build** (`npm run test:everything`, Dec 24,
about 1:40 AM): unit 9,596 of 9,597 (the one known), e2e 562 of 563,
integration, cache-roundtrip 6 of 6, form-roundtrip and admin-write
70 of 70 all passing. The one e2e failure wasn't the build's:
`search-screen.spec`'s first test ran on the real clock and looked
for Right now on the search screen, which has nothing to say when
nothing is open and no minyan is left. It passed the evening before
and failed at 1:40 in the morning. Pinned to a weekday lunchtime
(`onDay`), as the file's other day-dependent test is; 14 of 14.

**Drawn, not built: events on the home** (Dec 24; the user: "Yes,
draw it"; he wasn't sure whether the computer's middle should be
events only or all the Right now things, nor whether the phone should
change or just gain events in Right now). Same canvas, page "Events on
the home". Today's computer home was photographed first: the middle is
the search and two Place of the day posts, then empty; Right now and
Coming up are in the right rail.
- J1: the middle is this week's events by day, each with its time and
  where, Place of the day under it; the rail as today.
- J2: the middle is everything happening: Right now first, then this
  week's events; the rail keeps Coming up and takes Place of the day.
  It moves Right now out of the rail (boards T5/T6, Dec 16; where it
  sits was parked that day).
- J3: the phone as it is, with one more row in Right now ("Events ·
  Tonight · 3 this week").
To settle: a thin week (one event or none) shouldn't show a near-empty
list; not drawn. The events shown are ones waiting on dev's To do, as
examples; the counts and times are stand-ins. Drawn only.
The user's own idea, drawn as a second row (K1, K2): keep today's
frame, "modeled after twitter and algorithm type scroll type stuff,
but the content will be the current things" ("Yes, draw it"). Posts
down the middle as today, Right now and Coming up still in the rail;
each post says why it shows now where today's says "Place of the day"
(Tonight, Tomorrow, This Shabbos, Tuesday, New this week); in time
order, no ranking; it ends with "That's this week". K2 is a thin week:
two posts and the end line, still a page, since Place of the day is
always there. Named against Dec 16's "a New label, not a feed" (the
public feed of every update went): this is a feed of what's on, and an
edit never appears in it. Claude's three conditions, his not the
user's: a reason on every post, time order, an end. Drawn only.
**Time order dropped; the mix drawn as K3** (the user, Dec 24: "the
idea behind these social media things is that we don't want to look
at lists on a homepage", "the whole website is lists. this is the one
place to not have that", "yeah let's get the mix"). Posts of different
kinds and shapes, no two of a kind together: an event with its
picture, what's open now, a new place, this Shabbos (the candles
card), a popular place, another event; a few picked for today, "All
events" for the rest; each still says why it's there; it ends with
ways onward. A recipe, not a ranking: most timely first, kinds
alternating, near and soon preferred, one or two discoveries.
**No "Place of the day"** (the user, as K3 went up: "I don't think we
need 'place of the day'. that feels corny and clearly not based on
anything"). K3 has none; it is on the live home today, so taking it
off is a change to the site, not built. It also means every post
needs a real reason behind it: "Popular" from what people open, "New"
from when a place was added. K2's thin week leaned on Place of the
day and needs another always-true post (open now, this Shabbos).
**"Just a mixture of what's happening now"** (the user, Dec 24, on
K3). So nothing in the feed is a pick or a favourite: the popular
place came out of K3, and the next minyan and the eruv's status for
Shabbos went in. Every post is something true today: an event tonight,
what's open, a new place, candles and the eruv, the next minyan, an
event this week.
**The rail counts, the feed shows single things** (the user, Dec 24:
"Give me a place that's open now. not all of food… Idk if we want one
thing that has everything like that. that's what the right now section
is for"). That settles the repeat: Right now and Coming up keep the
totals (12 open, 4 more minyanim today, candle lighting); a post is
one place that's open, the one next minyan, one eruv, one event. K3
redrawn so: The Shtiebel · Tonight; HipCityVeg · Open now; Mikveh
Israel · Mincha at 4:45 PM; Goldie · New this week; Center City Eruv ·
Up for this Shabbos; Society Hill Synagogue · Tuesday. The candles
card is out of the feed (it is in Coming up).
**The user's three answers on the feed** (Dec 24, asked outright
after "are we on the same page with this? if you feel confused you can
ask"; Claude had drawn one open place, he meant several):
- several open places, each its own post;
- the same for minyanim and events: several of each, as separate
  posts, mixed;
- the small logo only: no large pictures ("I don't think we're going
  to have place's pictures the way we have it today").
K3 redrawn so: ten posts, three open places, two minyanim, three
events, the eruv, a new place, no two of a kind together, words and a
small logo each. The rail counts, the feed shows the things.
An event's post is titled with the event's name, its host on the line
under it (the user, Dec 24: "for events, the title should be the name
of the event, no?"); K3 had the host as the title. Redrawn.
**K4, beside K3** (the user on K3, Dec 24: "solid, but it looks a bit
too listy and not enough like a feed. Like it's so structured that it
seems like another list"). K3's posts were all one shape. K4 gives
each kind its own: an event has a sentence in the host's own words
and a small card with its date; an open place a sentence and its
facts as small tags; a minyan its time, large; an eruv its status
with a dot; and at the right of every post the one thing about when
(7:30 PM, until 9 PM, in 35 min). Posts differ in height and in what
the eye lands on; still no large pictures. The event sentences are
stand-ins: a real one is the host's own words from its event page, or
none (the AI supplies no fact). Drawn only.
**Not settled** (the user on K4, Dec 24: "idk man, not really but
whatever. maybe we can just do K3 idk"). K4 isn't the feed he
pictures; K3 is a maybe, not a decision. Claude's read: a drawing with
stand-in words can't show whether a feed feels alive; that comes from
real content, and best judged on a preview with the real events and
places. What is settled about the feed stands: a mixture of what's
happening now, several of each kind as separate posts, logos only, an
event titled by its name, no Place of the day, the rail for counts.
How a post looks is open.
**Decided (the user, Dec 24): Events is a row in Right now**, "like
how we have food grocery and minyan". On the phone (board J3: "Events
· Tonight · 3 this week") and in the computer's rail; the feed boards'
rails had lacked it and now show it. It was noted "for later" on Dec
16. Not built: it needs approved events, and what the row says when
there are none (most likely no row, as the others do).
To settle: how many of each kind and which (drawn: the three nearest
open, the next two minyanim, three events; it must rest on something
real, since nothing here is a pick); the phone (J3 stands: one more
row in Right now). Drawn only.

**Drawn, not built: "checked" on a list's rows, three ways** (Dec 24;
the user: "Yes, draw them"; his reason for wanting it: to assure
people from the start that something is up to date, not leave them
wondering at each row). Same canvas, page "Checked on rows". Today's
Food list was photographed first: its rows say nothing about being
checked; a place says it on its own page (on dev, mostly "Not checked
yet").
- F1: a date on every row. Decided against on Dec 16 ("on a row it
  read as a warning"); drawn again to compare.
- F2: nothing on a row checked lately, a line only on one that
  wasn't ("Not checked since Oct 14").
- F3: one line for the whole list before its rows ("71 of 74 checked
  this week"), and the exceptions marked. Claude's pick: the
  reassurance comes first and once.
- F4: tapping that line says who checks what and how often.
To settle before any of it could be built: what counts as checked
this week (the watch read its source and it agreed, or it changed and
an admin approved; not defined in code); how old before a row is
marked (drawn as about two months, a guess). The numbers, dates and
"Google, daily" are stand-ins. F3 would read badly until the watches
have run: most places on dev say "Not checked yet". Drawn only.
The user's lean (Dec 24, with a screenshot of Shtetly's rows: a small
tick and "Checked Oct 11" on a line of its own, in a quieter
blue-grey): "i think number 1 makes the most sense. but maybe we can
differentiate it more." Not Claude's pick (F3), and it reverses Dec
16's "not on every row"; a lean, not yet a decision. Drawn as a
second row, a date on every row set apart: G1 a tick and a date in its
own colour, one not checked lately in amber with no tick; G2 the same
in words (today, yesterday); G3 at the right under the distance, tick
and date only, so a row keeps three lines. Taken from Shtetly: the
tick and the separate colour. Not taken: its dates run months old
under the same tick. Drawn only.
The user on G3 (the date under the distance): "sort of confuses my
brain… I'd wonder if we should move distance to the second line. Or
go with G1/2 but… some way for that to distinguish. Like I think
Shtetly has a different color." Drawn side by side as a third row:
H1, the date alone at the top right with a green tick, where a message
list puts "when", and distance leading line two ("0.3 mi · Open ·
Parve · IKC"), three lines a row; it would move distance off the
right, where Dec 12 put it. H2, "Checked Dec 22" on its own line with
a green tick and grey words, distance where it is, four lines a row.
Not blue: blue is for Send, main buttons and links in a sentence (Dec
13). Green isn't on today's Food rows; not checked on every other
list. Claude's lean: H1. Drawn only.
**Decided (the user, Dec 24):** H1, on Claude's judgement that it
isn't too distracting ("H1 feels like the neater answer but part of
me worries it's too distracting for the eye. If you don't think it is
then I'd do that one. If not then H2 works"; and "I could rely on
feedback for it"). So: a checked date with a tick at the top right of
every row, distance leading the second line, an old date amber with
no tick. This replaces Dec 16's "the checked date beside the fact on
the place, not on every row" and Dec 12's distance at the right.
**The tick is grey** (the user, Dec 24: "should we not make it green
anymore?", then "Yes, grey tick"): the calm version to start from, the
amber date the only colour in that column, and no clash if Open is
ever green. If people miss the ticks, green is the first thing to try;
H2 is the fallback. Board H1 is redrawn with it.
**Changed to H2 the same hour** (the user, Dec 24, on H1's bare "✓
Dec 22": "H1 also has shorthand. will people know what that means or
is that friction"; Claude: some friction, and the fix would be a line
above the list, "71 of 74 checked this week"; the user: "I feel like
I'd rather put it under the rows than have a 71 out of 74"). So, as
Claude read it: **"✓ Checked Dec 22" spelled out on a line of its own
under each row**, grey tick and grey words, an old one amber with no
tick, **distance staying at the right** (Dec 12 stands after all). A
row is four lines. No line above the list, no count. H1 is marked not
chosen on the canvas. Still replaces Dec 16's "not on every row".
**And its tick is green, its words grey** (the user: "should we do H2
with green then or gray", then "Yes, green tick"). Under the grey
facts line the tick's colour is what sets "Checked" apart; at H1's
corner the place did that, which is why grey was right there. Grey is
the first thing to try if a long list feels busy. Not built: it waits on what counts
as checked, how old is old, and the watches having run.

**Readiness pass: every suite run on this branch** (Dec 23; the user
stopped the dev server for it: "Yes, stop it"). `npm run
test:everything`, on the local seed: unit 9,580 of 9,581 (the one
known: untracked scratch probes in `envExample.test.ts`), e2e 561 of
563, integration, form-roundtrip and all 70 of admin-write passing,
cache-roundtrip 5 of 6. Four faults behind the failures, none in the
readers' work of Dec 21–23:
- **A real jump on the Friday home page, on a first load.** The eruv
  line in the candles card was held at 46px and drawn at 66px (its
  words wrap to two lines on a phone), so the tiles rose 20px and
  dropped again. Seen only on the first load after a start; after
  that the eruv's status comes at once and nothing is held. FIXED:
  the line and its placeholder are one height (`FridayEruv.tsx`). A
  one-line eruv row now sits in the taller box: a small change to
  what a visitor sees. Claude's first guess (the Shabbos shopping
  card's distance line) was wrong and was taken back; the test now
  says each part's height in its failure, which is what named it.
- **A test left behind by the one 7-day list** (`one-sheet.spec`):
  Edit sits near the top now, so "returns to where it was scrolled"
  was checked against the top of the page. It scrolls on purpose.
- **A test clicking a hidden copy** (`cache-roundtrip.spec`): the
  home holds the phone's tiles and the computer's; it clicks the one
  on screen.
- **Stale saved reads on this machine** (`events.spec`, second full
  run only): a build keeps the site's saved reads of the database
  (`.next/cache/fetch-cache`), and the seed's fixture rows get new
  ids each load, so an event the API listed had no page. Loading the
  seed now forgets them (`scripts/test-db.mjs`;
  `testDbSeed.test.ts`). CI builds clean and never had it.
After the fixes: layout-shift 10 of 10 from two fresh starts,
one-sheet 5 of 5, cache-roundtrip 6 of 6, events 9 of 9 twice running.
NOT DONE: one more whole run of every suite after the last fix (each
fix was rerun on its own suite).
**Sentry's two issues of Dec 19–20, looked into** (the user: "Yes,
look into them"). Read from Sentry: both are one thing. A request for
a community that doesn't exist (a scanner's probe: one "user", in two
bursts of a few seconds, Dec 19 and Dec 20) had its page read site
settings and votes with the bad address as the community; Supabase's
firewall answered with a Cloudflare "Attention Required!" block page,
and that went to Sentry as "Failed to load site settings" and "Failed
to load votes". No real visitor's page failed. **It is the fault
already found on Dec 10 and fixed on this branch on Dec 12**
(`knownParams`, `abf3e5ca`: a page reads nothing for a community that
doesn't exist; its test and e2e's unknown-community tests pass, and
every community page uses it). The live site is main as of Dec 11,
without the fix, so it will keep happening there, a few events at a
time, until this branch ships. Nothing to change here.

**A restaurant traced to its certifier's list** (Dec 23; the user:
"any place that has a certification should be able to be traced back
to that place's certification website", and "Yes, start it"). Three
steps, the first two by code:
1. the place's own site names its certifier (`supervisionSaid.ts`);
2. that name is matched to an agency and its list
   (`kosherAgencies.ts`: the twelve agencies whose lists the trials
   have read, each address one that opened; and `listLinksOn`, which
   finds the list page on an agency's own site by what the site calls
   it, tried on Dallas Kosher's real home page: its Restaurants page
   came first);
3. the list is read once by the general list reader, and every food
   place of the trial is looked for on it by name and street number
   (`scripts/trial/kosherChain.mts`).
**Both cities, eight restaurants: all eight found on their agency's
list.** Dallas: one site named Dallas Kosher, and its list (20 places
read) had all four, Meat for two. Atlanta: two sites named the AKC,
and its list (34 read) had all four, with Meat or Dairy for each. The
five whose own sites named no one were found because another place's
site did. One was taken on its name alone, the list giving it no
address ("SHI-YA").
NOT DONE: an agency not among the twelve (its site would be looked for
by name; not built); reading a certificate a site links or shows as a
picture (left, as the chain covered every restaurant without it); a
city where no restaurant's site names its certifier; the chain inside
wholeListing.mts (it is run after it).

**Drawing the eruv in other cities** (Dec 23; the user: "let's go back
to drawing the eruv"). Fourteen eruv sites never read, each searched
for its map as Add a place searches it and the map read as the map
watch reads it (`scripts/trial/eruvMapFresh.mts`; code only).
**Seven of fourteen draw**: Denver, Boston, Fairfax, Highland Park,
Berkeley straight away, and two after fixes, each with a test on a
made-up map or site (2 of 3 fail on the old code):
- **Los Angeles**: its Google My Maps map has an old kind of id whose
  file answers 404. The map's own page sends on to the id it has now,
  and the reader follows it (`readLineFile`).
- **West Hartford**: a shul's site that turns a plain request away
  (406). The admin's search now draws such a page in a browser, as the
  watches do (`findOnWebsite`'s `render`, given by the admin route).
Each drawn map sits over its own city and is a few km across (centre
and height checked by code). NOT compared by eye with the eruv's own
map, line by line. All seven keep their map in Google My Maps.
The seven that don't draw: Teaneck (its boundary is written into its
own page's map code), Maplewood and Cincinnati (a PDF), Toronto,
Rockland, Syracuse and La Jolla (no My Maps link found on the page,
drawn or not; a picture or another tool, not looked into further).
Their maps have many lines (Boston 35, Denver 11, one named
"Directions from …"): an admin still chooses which lines show, as in
Philly. NOT DONE: a boundary read out of a page's own map code
(Teaneck's kind); a PDF or picture map; `test:admin-write` on the
route change (needs Docker).

**Eruv status in other cities** (Dec 23; the user: "Yes, eruv"). The
status reader (code only, no AI) tried on ten eruv sites it had never
read (`scripts/trial/eruvFresh.mts`). How each posts its status:
- **A sentence on a page, read right:** Denver ("The Eruv is up!",
  with its date).
- **A list of weekly posts, newest first:** Los Angeles (its site's
  Status posts), Berkeley and Highland Park (a Mastodon feed set into
  the page). The reader said "up" with no date, so last week's post
  would have shown as "Up for this Shabbos" until Friday's came, and
  one week down in the list would have made it unclear for weeks.
  FIXED in `readStatus`: each post's own date is read (right after
  its sentence, a two-day "December 18-19, 2026" included, or above
  it), and the newest post is the status. Tests on made-up pages (3 of
  5 fail on the old code). Los Angeles and Berkeley now read "up,
  posted Dec 18", which the site shows as "Up last Shabbos".
- **Last week's only, until Friday:** Fairfax ("Last week, the eruv
  was up"). The reader rightly says nothing. Its Friday wording is
  not seen yet.
- **No status on the web:** Boston and Teaneck (a phone line),
  Rockland (texts), Dallas (a donation page), Silver Spring (its page
  didn't open).
So of ten, four post a status a page can be read for, and all four
now read right. NOT DONE: Berkeley's and Highland Park's status sits
in a frame, and the live eruv watch doesn't follow frames (the
admin would give the feed's address as the status page); finding an
eruv's status page from its site in a new city; the boundary map.
**A lead, the user's call:** EruvStatus (eruvstat.us) is a service
many eruvs post their status through (Skokie, West Rogers Park and
more), with a documented public list and status feed "for websites,
apps, and other integrations". It answered Claude with a person
check, and its robots file turns AI readers away, so Claude stopped
there. Asking them for access would be the way in.

**Mikvah finding, one city: Atlanta** (Dec 23; the user: "Yes, mikvah
finding"). Gathered the way a person would, with no AI
(`scripts/trial/mikvahGather.mts` for the first two).
- **mikvah.org:** six in the Atlanta area (Beth Jacob's, Mei Shifra at
  Beth Tefillah, the Dunwoody Mikvah at Congregation Ariel, Chabad's in
  Alpharetta and Marietta, Beit Yitzchak's in Norcross), each inside a
  shul or Chabad house, all by appointment. It gives the host's
  website for five of the six. (The first run showed five: mikvah.org
  writes a state as "/ga/" in some links and "/georgia/" in others,
  and Claude's filter knew one. Found by the hand search below.)
- **A hand search:** one more, which mikvah.org doesn't have. MACoM,
  the Metro Atlanta Community Mikvah, is independent and for every
  denomination, with its own site. So mikvah.org is a list of
  Orthodox mikvahs, and a city's community mikvah is missed by it.
  A second list covers those: the Rising Tide Open Waters network's
  members page (Mayyim Hayyim), by state. Not read yet.
- **The city's shuls' own sites:** the eight Atlanta shuls of the
  third batch were searched for a mikvah page. None hosts one (the
  hosts aren't among those eight), and one false find, an event
  called "Havdalah Sound Mikvah". As a finder this adds nothing where
  mikvah.org already names the host; it is the host's site that
  matters.
- **A primary page for each:** the live watch's own search, run on
  each host's site, found a mikvah page on five of six tried: Beth
  Tefillah's "Women's Mikvah", Ariel's "Mikvah", Chabad of North
  Fulton's, Beit Yitzchak's, MACoM's "Schedule a Visit". Beth Jacob's
  site couldn't be reached. Marietta's has no website on mikvah.org.
So of seven mikvahs, five have a page of their own to read, by what is
already built: a list names the mikvah and its host, and the host's
site is the source. **The gap is the second list**, for community
mikvahs. NOT DONE: reading hours and notes from those five pages (the
mikvah reader has had three fresh batches; not run here); the Rising
Tide list read; a second city.

**Mikvahs with nothing to read, looked for by name** (Dec 23; the user:
"is google the only option here? Like is there a way to find the
website?", then "do it"). By hand, a web search by name and town for 11
of the 39 (the 14 rows outside Lakewood, less 3 not reached; Lakewood's
25 are neighbourhood mikvahs, not tried).
- A site for the place it sits in, for about half: Young Israel of
  Elkins Park (a shul already on our own list), Chabad of Western
  Monmouth County for Matawan, the Rabbinical College for Morristown,
  the Chai Center for Short Hills, Degel Israel for Lancaster, whose
  own page gives the mikvah's booking. None yet confirmed in code as
  having a mikvah page with hours.
- Nothing for Tomer Devorah (Elizabeth), Eltingville, Mikvah Esther
  (Great Neck), Ocean City.
- What the searching showed about mikvah.org itself: Short Hills'
  address looks like the Chai Center's old one; Scranton's mikvah is
  run by its own association, not the shul named; no other source has
  a mikvah at Ocean City's address; phones differ between sources. So
  a second source matters for more than a website.
The user, the same day, of the rule on what is taken from directories:
"I don't want us to be locked into old rules if they don't make sense
anymore". Not changed. Claude's view: the reason for it holds for a
person's details; for a mikvah, the number to book on is the service's
own and a listing without it is no use, so that is where the rule
should give. The user's call.

**Where the readers stand** (Dec 23, Claude's marks throughout). Three
fresh batches of minyan times: 87%, 97%, 89% of lines right. Each batch's
wrong lines were kinds the batch before didn't have, and each kind fixed
stayed fixed on the next. So the count of kinds is still growing, about
five new ones a batch, and a fresh shul in five has a wrong line. Not
ready to write on its own; ready to file proposals for an admin. Next,
in the agreed order: the user's spot check of a batch's marks, then
Philly as proposals for some weeks.

**The set-aside shuls, judged before any reader change** (Dec 22). 24
shuls from Cleveland, Boston and Detroit, eight each, as Google's
"synagogue" list gave them and no trial had read (`setAside.mts`): 18
gave times, on 35 pages. Claude judged all 279 lines against the pages
(the text the reader was given; four pages checked for what was missed):
**242 right (87%), 37 wrong, 4 times missed on those pages, 20 right
with a doubt.** The exam on Philly-tuned pages says 99 to 100%.
- 30 of the 37 wrong are one page: Young Israel of Brookline's
  "community minyanim", a table of eight places' minyanim, all filed as
  Young Israel's own. Without it: 235 right of 242 (97%).
- The other 7: two lines with no time ("Not given", from a banner; "Times
  change weekly"); a Friday 7:00 PM service called Shacharis; a Shabbos
  Mincha called Mincha & Maariv one week and Mincha the week before; an
  "early start" 8:45 given as the Shabbos service for the page's 9:00; a
  footnote about the first Friday cut so the line says "there is no 7:00
  pm service"; one more unnamed line.
- Doubts: an evening minyan named Maariv on one page, Other on another
  and Mincha & Maariv on a third (Temple Israel, B'nai Jeshurun); a
  Shabbos block with no date that may be last week's (Young Israel of
  Brookline); "most months" not taken as some weeks.
- Of the 6 shuls that gave nothing, 4 rightly (a church Google calls a
  synagogue, a yeshiva campus, a site with only past holiday times, a
  site that is nearly empty), 1 is a real miss (Central Reform Temple:
  "Shabbat Evening service twice monthly on Friday evenings at 6:30pm",
  read as nothing), 1 unknown (Beis Chabad of North Oak Park's schedule
  page has no times in its own words).
These pages are `exam/shul-times-set-aside` (every mark labelled
Claude's). THE RULE: the reader is never fixed against these pages. A
fault found here is fixed from another shul's page that shows the same
thing, or written as a rule from the fault itself, and this exam is run
only to measure. To be fixed that way: one shul's page carrying other
shuls' minyanim; a line with no time; an unnamed or misnamed evening
service; a footnote cut into a note.

**Denomination and nusach on the set-aside shuls** (Dec 22; the first
listing field with a set-aside check). The 24 shuls of Cleveland, Boston
and Detroit, each site's home, About and services pages
(`SHULS=<trial>`, `shulNusach.mts`): **12 denominations given, all 12
right**, each with the site's own words (Conservative ×3, Reform ×5,
Orthodox ×3 with one from a Chabad house's name, Reconstructionist ×2…
as the sites say). None wrong. For 9 real shuls the pages read don't
say, among them Temple Israel of Boston and Kehillath Israel, whose
sites surely do somewhere: coverage about 55%, the gap being which
pages are read, not how. The church gave nothing, rightly. Nusach: two
given, both Ari from a Chabad name, one of them a yeshiva campus on the
words "Chabad Mitzvah Mobiles": weak.

**All movements stay** (DECIDED Dec 22). The user asked whether the
reading is hard because of non-Orthodox shuls and whether to use only
Orthodox ones; shown the set-aside marks split by movement, "Keep all
movements". The split: Orthodox 132 right and 36 wrong, 30 of them one
neighbourhood table; the others 117 and 6. The kinds differ: pages that
describe services in words ("Shabbat service", "Evening Minyan") give
naming faults; daily timetables give more to get wrong on a page.
Claude's thought, not decided: daily timetables as the first kind of
page allowed to update a listing unasked.

**Frozen exams for the other readers** (Dec 22, step 1 of the order the
user agreed: exams, then the mikvah sites that gave nothing, then hours
by day rebuilt). Saved pages, so a score can be repeated. All marks
Claude's. Denomination (`scripts/exam/fields.mts`, 3 readings a shul):
the guide's shuls 24 right, 15 silent, 0 wrong; set-aside 35 right, 16
silent, 1 wrong ("Other" for a church). Mikvah hours and notes
(`npm run exam -- mikvah-hours`, `mikvah-hours-set-aside`): 30 of 31
and 36 of 42 right lines read. Today's instruction patch to the hours
reader is out: without it two runs gave 30 and 29 of 31, and 41 and 39
of 42, the same as two runs differ, and B'nai Sephardim's "Weekdays"
came back Monday to Friday on one run of two. That page is what the
rebuild has to get right every time. Short description
(`scripts/exam/short.mts`, 2 readings a place; a draft is right when it
names the kind of place Claude wrote down for it, a loose bar): the
guide's 62 places 123 right, 1 wrong ("Vegan Restaurant" for Joy Cafe);
14 set-aside 26 right, 2 no draft (the withheld "Vegan Cafe"), 0 wrong.
Meat/Dairy from a site is never wrong and nearly always silent (17 of
118, 2 of 28): the list has to fill it. Its cases hold Google's words,
so they stay off the repository.

**Hours by day, rebuilt** (Dec 22, step 3; `src/lib/sectionHours.ts`).
The notes reader's design: the AI says which of the page's numbered
lines give a section's hours and the times it sees; code checks the
times are on that line, reads the days from the line's own words (each
range on a line its own days), gives "Weekdays" and "Daily" every day
but one with a line of its own, and keeps a line most of three readings
gave. The any-field reader is left only for a page with no words (a
PDF). Hours lines alone, two runs each: old reader 10 and 9 of 10 right
with B'nai Sephardim wrong on one; rebuilt 10 and 10, none wrong. Set
aside: 7 of 7 before and after, none wrong. DECIDED Dec 23 (the user:
"Note only"): times a line gives "by appointment" (Natick's keilim, "by
appointment Monday through Friday from 9 to 3pm") are a note, never
hours, since hours read "Open now". A code rule (`byAppointment` in
`sectionHours.ts`), by the range's own sentence, so Scarsdale's Friday
and AJU's regular hours stay. Exams after it, two runs each: 29 and 29
of 31, 40 and 40 of 42, no hours line changed. It also covers "open
nightly 8 to 10 by appointment only": no saved page says that yet. Notes still differ from run
to run on the exam (29 of 31, then 36 and 40 of 42 lines overall): the
exam reads without the watch's memory of each line, which is what holds
them still on a watch.

**The 11 set-aside mikvah sites that gave nothing** (Dec 22, step 2).
Five say nothing a listing could use (two are still being built, and
say so). Two have a broken security certificate and one refuses every
reader: can't be read. One (mikvahrsvp.com) keeps which mikvah you
picked in the browser, so its Hours page read on its own is empty: it
would need a reader that opens the mikvah's page first, then Hours.
Two are Chabad houses where the finder read the zmanim, candle lighting
and "Life & Times" ahead of the mikvah's pages; the earlier mikvahs
(Natick, Tucson) had the same fault, fixed from those, and El Paso then
gave two lines. Not built: the mikvahrsvp reader; "under construction"
as a sign a place isn't open.

## An admin without Watches (built Dec 24, on the branch)

Decided in talk with the user that afternoon, built the same day.

**What a community's admin has now:** To do, Places, Site, Reports, and
Settings. No Watches in the menu. The user: "watches should just be
something that works and isn't something an admin should be particularly
concerned with at all."

- **Places** has three filters: On the site, Category, and Not checked
  (one tap; on a phone, in the Filters sheet). The Watch and Source menus
  are gone, and a row no longer says which watch checks it.
- **Lists**, a row at the top of Places: the lists added to the site.
  A certifier's list says what it is a list of and how many of the
  guide's places are on it; a calendar says "Events". Add a list, Add a
  calendar. One list is its places, "See the list", and Remove, which
  asks "Remove this list?". Nothing says when it was read (the user:
  "it's all places for them").
- **Settings, "How it stays current":** three lines, no switches.
- **The switches** are the site owner's, at `/admin`, under each
  community. A community's own route refuses to switch a watch.
- A late or failed run is not said on an admin's screens.

**Still there, by address only:** every old Watches page
(`/<community>/admin/watches…`), lit as part of Places. Nothing links to
them from the menu. They can be removed once nothing needs them.

**Drawn and not built:** a shul's calendar as a row on the shul (board
L5). A calendar is in Lists instead: it belongs to no place in the data.
Boards L3 and L4 still show "Read last night" and "Stop reading"; the
build follows the user's later wording, not those boards.

**Talked through and dropped:** the tab as categories (the user: "this is
nonsense. let's keep going on the main things").

**Not checked on real data:** how many places each certifier's list
shows. Dev's kosher reading is off, so each says "0 places" there; the
count is covered by tests on made-up data.

## A place drafts itself (built Dec 24, on the branch)

The user, asked whether to build the draft's look first: "I think I'd
want to have that full functionality since that really is the product."

**What an admin does now.** Places, Add: a box over the old steps takes
a website, a Maps link or a name (several, a line each). It answers in
a few seconds (found, already in the guide, already waiting, not on
Google Maps, which page?) and the place arrives in To do in about half
a minute, filled in: address, phone, hours and website from Google; a
shul's times and denomination, a mikvah's hours, a food place's short
description, Meat/Dairy and certifier from its own site. Nothing goes
on the guide until a person taps "Add to the guide".

**In To do** (boards E1, E2, E4): "Nothing to look at · 9 facts" or
"3 to look at" first; each thing to look at with why ("Its site doesn't
say"), a tap from its row; the rest folded under "The other 8".

**Rules it keeps.** A fact is written only where a reader found it. A
hechsher is written only if it is one of the page's own choices, and
counts as checked only when the agency's own list names the place;
otherwise it is something to look at. A place that calls itself
Messianic is flagged and nothing of a shul's is drafted. Google's place
is taken only when its website is the one given, or leads to it, or the
site gives Google's address.

**Where it is:** `placeDraft.ts` (shape, what to look at),
`placeDraftGiven.ts` (what was given, by code), `placeDraftRun.ts`
(find and fill), `/api/admin/drafts`, `DraftLook.tsx`, `AddGiven.tsx`.

**Tried for real on dev, Dec 24:** a shul by name (Young Israel of
Cherry Hill): found, read and in To do in 33 seconds, weekday and
Shabbos times read, denomination left blank ("Its site doesn't say").
A shul the guide has (Mekor Habracha, by website): "Already in the
guide". That try found two faults, both fixed: Google files it as a
church, and has it under another web address.

**Not built, said plainly:**
- A list given (an agency's page of 35 places) is not read into drafts.
  The kosher-list watches still do that for the lists they know.
- A photo or a flyer in the box.
- "One reading of two saw it" with Keep it / Leave it off (E3): the
  readers give the draft only what their readings agreed on.
- The logo is found and shown on the draft; it is not put on the
  listing (that needs the picture copied into the guide's own storage).
- The certifier's list is looked through for the place's name by code,
  on the 12 agencies' lists known in `kosherAgencies.ts` only.
- The box is for admins. A visitor's Tell us is unchanged.

**Yours to decide:** the box's look (Claude's pick of boards D1 and D2;
the Add box was parked); the buttons say "Add to the guide" and "Leave
it" as the rest of To do does, where the board said Approve and Reject.

## For your one review (Dec 22, the end of the fixer-and-judge push)

Where each reader stands on places it was never tuned on, every mark
Claude's, each measured at least twice. Nothing is live or merged.

| Reader | Set-aside | Result |
| --- | --- | --- |
| Minyan times | 24 shuls, Cleveland, Boston, Detroit; 35 pages | 229 and 231 of 234 right lines read (98–99%); 1 of 42 wrong still read; started at 87% on one reading |
| Restaurants, matching to Google | 40 places, Five Towns and Los Angeles | 40 of 40 after one fix; no wrong place taken |
| Restaurants, reading a list | the same two lists | 104 and 104 places; what is left out is rightly out |
| Mikvahs, matching | 41, TX GA CO MO CT | 41 of 41; no wrong place taken; 30 are in a building Google has |
| Mikvahs, hours and notes | their 24 sites | 41 right, 1 wrong of 42; hours by day right on the last reading, wrong on the one before |
| Denomination | the 24 shuls | 12 given, 12 right; then 11 and a church's "Other" |
| Short description | 14 Los Angeles places | 13 right; the wrong one now withheld |
| Logo | the 24 shuls | 16 found and loading, all the site's own |

DECIDED Dec 22, the user: "I like all seven of these", so each recommendation in brackets below stands. On 6 they asked whether another source is needed or whether Google's website, read as a shul's, counts; Claude's answer, and the user's "Yes, that rule" the same day: **a shul is added from Google when its own site gives davening times (the minyan reader reads them from it), or when a directory names it (OU, Young Israel, Chabad, Reconstructing Judaism). Google's "synagogue" label alone, or a denomination read from the site alone, is not enough; anything else waits for a person in To do.** A real shul whose site posts no times and no directory lists is left for a person to add: the side to err on.

Yours to decide (Claude's recommendation after each):
1. Is a "learner service" or a "morning blessings" a minyan? (Leave out:
   a program.)
2. Office, school and private-home minyanim from GoDaven. (Offices and
   schools as a kind of their own, later; never a private home.)
3. Listings whose own data looks wrong: Joy Cafe is Dairy on the guide,
   Pareve on its certificate; four certificate links that don't lead to
   the place's certificate (Daniel Israel, Diane's, Mike's Chicken,
   Insomnia Cookies). (Fix on the guide; a production write, yours.)
4. Meat/dairy: the kosher list says it for every place, the place's own
   site almost never. (Fill it from the list.)
5. Logos: whether and how a listing shows one. (Yes, where the site marks
   one and it loads; nothing where it doesn't.)
6. A church Google calls a synagogue, and the like. (A shul from Google
   alone is never added: a second source or its own site must agree.)
7. The finders (shuls, restaurants from lists, mikvahs from mikvah.org)
   are trial scripts, not watches. Making them watches puts new rows in
   the admin's To do: a design to draw first.

Known limits, written down and not fixed:
- Mikvah hours by day: steadied by an instruction, not by code, and it
  has gone wrong and right on successive readings.
- Mikvah coverage: 11 of 24 set-aside mikvahs with a site gave nothing;
  three in four have no Google place of their own.
- Denomination coverage about half: only the home, About and services
  pages are read. Nusach is rarely said.
- A weekly bulletin's this-week Mincha read as a usual time; a footnote
  cut into a note; an "early start" taken as the service time; one
  unnamed evening time named three ways.
- A place Google names in another alphabet; a certificate page that
  isn't one reported as "for another place".
- Logos for restaurants and mikvahs; a logo where the site marks none.
- The restaurant list reader's fields (address, type of place) judged
  only by the names being on the page and the matches that followed.
- Every score here rests on Claude's marks. The one place a person
  checked, the new Philly shuls, agreed 26 of 26.

**The second readings on set-aside places** (Dec 22; the bar was twice).
- Denomination: 40 of 46 lines the same. Kehillath Israel gained its
  Conservative (right). Two were lost to wording, the AI answering with
  the movement's body ("USCJ" for Shaarey Zedek, "Chabad-Lubavitch" for
  a Chabad house): `oneOf` now takes a movement's own body as the
  movement, where the field has that choice. One new wrong: "Other" for
  Emmanuel Church, the church Google lists as a synagogue. So 12 given
  and 12 right, then 12 given, 11 right and one a church's.
- Short description: the same or the same in other words on all 14
  ("Burger Joint" and "Burger Shop"); Melrose Burgers now has none, the
  draft withheld by the new rule.
- Mikvah hours and notes: 41 lines against 42, the notes steady. The
  hours are not: East Denver's Shabbos was joined to the weekdays' noon
  again, and Bess Israel's "Monday – Friday mornings" lost its Friday to
  the new instruction about a day with a line of its own. The
  instruction is reworded (the word "Weekdays" alone beside a Friday
  line; a line that names Friday keeps it). Re-read: every hours line right
  on three earlier mikvahs and on the set-aside ones (East Denver's
  Shabbos apart, Bess Israel's Monday to Friday whole). One right
  reading after a wrong one: not steady yet.

**A logo finder** (Dec 22; `findLogo`, `src/lib/logoFinder.ts`; the
user, Dec 21: "let's also do finding logo photos for the listing", and
Dec 22, "logo"). Code, no AI: the picture a place's own page marks as its
logo (called a logo in the header; one that links home; the
organization's logo in its structured data; the home-screen icon; last a
share picture, marked unsure). A picture that links to another site is
that site's. It finds the address only: nothing is downloaded, stored or
shown, and whether and how a listing shows a logo is the user's to
decide. Tried by eye from a sheet of the pictures (`logos.mts`):
- 24 Philly-area shuls (where its rules were worked out): 17 marked, 13
  the right logo and loading, 4 that don't load from outside the site
  (ShulCloud's home-screen icon answers 406 off its own pages).
- The 24 set-aside shuls, run once and judged after: **16 found and
  loading, all 16 the site's own logo** (one, a drawing of a building,
  probably); 1 that doesn't load; 6 with none marked; 1 site that
  wouldn't open. No wrong picture. About two shuls in three.
Not done: the picture as it is drawn in the header, for sites that mark
none; food places and mikvahs.

**Short description and meat/dairy on set-aside places** (Dec 22). 18
eating places picked at random from the Los Angeles list; 14 were found
on Google by name and street number and each one's own site read
(`LISTS=… NEW_ONLY=1`, `foodSites.mts`).
- Short description: **13 of 14 right** ("Thai Restaurant", "Vegan
  Gluten-Free Bakery", "Israeli Grill & Falafel"), all within 27
  characters. The wrong one: "Vegan Cafe", from Google's summary, for
  Melrose Burgers 'N Fries Glatt Kosher Grill. A draft from Google's
  summary that the place's own name or the list's Meat contradicts
  should not stand: fixed in code (`contradicted`, `quoteCheck.ts`), a
  meatless draft against a list's Meat or a name only a meat place has
  ("Glatt", a steakhouse), a meat word against a list's Dairy or Parve.
  The draft is left for a person and the line says why.
- Meat/dairy from the site: said for 1 of 14 (Continental Kosher Bakery,
  "All products are kosher pareve", which is right) and "the site
  doesn't say" for 13. Nothing wrong, almost nothing found. The list
  itself says it for all 14. So this field is the list's to fill, the
  site's only to confirm: the reader isn't the gap, the source is.

**The list reader on the set-aside lists** (Dec 22). Read, not only
matched: every name read is in the page's words, and what was left out
was judged. Los Angeles: 20 left out, all rightly (a fish wholesaler,
senior care and hospital kitchens, industrial bakeries with no address).
The Five Towns: 9 left out, 3 rightly (a memory care home, a yeshiva's
kitchen, a nursing home) and 6 wrongly: its kosher supermarkets (Gourmet
Glatt's two, Seasons, Kolsave, Rockaway Kosher, Bingo Wholesale), all
called "Supermarket" on the list and all read as serving only their own
people. Telling the reader so in its instructions changed nothing (a
measuring re-read left the same six out), so it is code now:
`ownPeopleOnly` (`listPieces.ts`) takes the AI's answer unless the
list's own word for the place is a shop's, and a wholesale or industrial
place stays out whatever else it is called. On Keystone-K's and Star-K's
lists (not set-aside) everything left out is rightly out and no shop is
among them. Re-read after the code rule, to measure: the Five Towns' list gives 104
places and leaves out 3, all rightly (a memory care home, a yeshiva's
kitchen, a nursing home); the six supermarkets are kept. Los Angeles:
104 and 15, all rightly out. Two yeshivas the reading before left out
are kept this time: the AI's answer for a yeshiva's kitchen comes and
goes.

**The mikvah set-aside** (Dec 22). mikvah.org's mikvahs in Texas,
Georgia, Colorado, Missouri and Connecticut, states no trial read whole
(`GROUPS=TX,GA,CO,MO,CT`, `mikvahOrg.mts`, which now keeps Google's
answers too). Judged by Claude before any rule was touched.
- Matching, 41 mikvahs: **41 of 41 right, no wrong place taken.** 11
  have a Google place of their own (one is the pin for the mikvah's
  parking); 30 are inside a shul or Chabad house Google lists only as the
  building, so no place is taken and the building is named. Three in
  four with no Google place of their own: for mikvahs the list's address
  and the mikvah's own site carry more than Google. The exam replays it
  (`match.mts`, set `mikvah-set-aside`).
- Their own sites, 24 with one (two left out as already used): 13 gave
  hours or notes, on 26 pages, 47 lines: **42 right, 5 wrong, 3 times
  missed, 10 right with a doubt.** The wrong: a note copied into the
  Men's or Keilim section of a mikvah whose page shows no such section
  (4, at two mikvahs); and East Denver's men's hours, where Shabbos
  (5am to 10am) was joined to the weekdays' noon and Friday (to an hour
  before sunset) left out. Missed too: Bess Israel's Erev Shabbat hours.
  Doubts: notes that open with a welcome or the rooms; a price table run
  together; "Call Email" left after the contacts were taken out.
- 11 of the 24 gave nothing. Not all looked into: most are a Chabad
  house's general site with no mikvah page; one, mikvahrsvp.com, has
  pages named hours, men's and keilim that the fetch couldn't get.
Fixed from the faults, not these pages (Dec 22):
- A note every section shares stays with the first section; another
  keeps it only where most readings point at a line that shows the place
  has it (a line of its own, or one that names it), or the listing
  already has a note there (`buildNotes`). The first cut of the rule
  dropped Scarsdale's men's note ("by appointment only for Men and
  Women"), found by re-reading the earlier mikvahs and comparing; a line
  that names the section now counts.
- A day with a line of its own never takes its neighbours' hours; when
  its line ends at a zman it goes in the section's note (the hours
  reader's instructions).
The shared-note rule then broke something, found by the measuring
re-read: asked inside each note where a line shows the section, the AI
gave no lines at all for a page that only says how to book (three
made-up pages: the booking note four times in four before the rule,
nothing four times in four after), and four set-aside pages lost their
note. The three mikvahs it was first checked on all name their sections,
which is why the check missed it. The question is its own answer beside
the notes now. Measured again, both ways:
- the 16 earlier pages: all 29 right lines still read, B'nai Sephardim's
  wrong hours fixed;
- the set-aside mikvahs: all 5 wrong lines gone; 39 of the 42 right
  lines still read (3 notes lost, two of them a page that gave nothing
  this time); 3 new lines, two right (East Denver's hours, Shabbos on
  its own line) and one wrong (a men's note at a Fort Worth mikvah
  whose page shows no men's section). So 41 right and 1 wrong of 42
  given, against 42 and 5 of 47.
Checked on three earlier mikvahs, not set-aside ones: B'nai Sephardim's
men's hours are Monday to Thursday with Friday in the note (was Monday
to Friday), Scarsdale's men's note is back, Tucson's are unchanged; and
across the 16 earlier pages nothing else changed. Not yet measured again
on the set-aside mikvahs. Not fixed: hours that end at a zman given as
their own line (Bess Israel's Erev Shabbat); the 11 mikvahs that gave
nothing.

**The matching exam, for restaurants** (Dec 22; `scripts/exam/match.mts`).
Choosing Google's place for a list's line is code, not AI, so with
Google's answers saved it is run again in a second with no Google and
no cost. `kosherGoogle.mts` now keeps each question as Google answered
it (`cases.json`); the run was made once more for that (163 Google
calls) and Claude's marks carried to it: 148 of 149 choices were the
same. The one that changed, Google now offering "Lederman Caterers" at
Temple Israel of Great Neck for Star-K's "Carltun on the Bay Glatt
Kosher Caterers", was judged wrong, and fixed ("caterers" and "glatt"
are words every caterer has, not a shared name): the exam then showed
148 of 148 right choices made again and the wrong one gone. Every mark
is Claude's. The cases are Google's names and addresses, which its
terms don't let us publish, so `exam/kosher-match` is git-ignored and
lives on this machine; the runner and the rules are in the repository.
The set-aside for restaurants (Dec 22): the Vaad of the Five Towns'
list (a name and a town, no street) and the RCC of Los Angeles'
(addresses), neither read by any trial. The list reader read 98 and 99
places, every name found in the page's own words. 20 of each were asked
of Google (40 calls) and Claude judged every choice before any rule was
touched: **39 of 40 right, and no wrong place taken.** 31 were taken,
all the right place (14 at the street number, 1 a few doors off, 17 by
name as the only one, each in the list's town); 9 were left for a
person, 5 rightly, 3 that are the place (a name with its street in it,
"Bagel Boys on Central"; two digits swapped, 12341 and 12431; three of
one name), and 1 wrongly: Brami's Pizza at "17736 1/2 Sherman Way",
where the half was read as the street. Fixed from a made-up address
("204 1/2 Main St"): the exam then shows it taken, and nothing lost in
either set (148 of 148 tuned, 39 of 39 set-aside). Atlanta's,
Washington's and Denver's agencies were looked for first; their sites
didn't answer or showed no list page.

**After the set-aside judging: four rules, and both exams** (Dec 22).
Rules written from the faults, on made-up pages, never the set-aside
ones: a line whose time says there is none is dropped; a Friday service
from 4:00 PM called Shacharis is Kabbalas Shabbos and an "Evening
Minyan" called Other is Maariv; a page of several places' minyanim gives
only this shul's row (the prompt), and a quote of a row's name and one
cell is the page's. Read as the watch reads (up to three readings that
must agree; the trial's 87% was one reading):

| | before the rules | after |
| --- | --- | --- |
| Philly-tuned, 51 pages | 273 and 272 of 273 right; 4 and 2 of 16 wrong | 273 and 273; 2 and 4 of 16 |
| Set-aside, 35 pages | 225 and 232 of 242 right; the table's 30 wrong lines still read | 228 and 226 of 234 right (97%); 1 and 6 of 42 wrong |

Claude then judged the 20 lines that were new on the set-aside pages:
three of the first judging's faults now read right (Beachwood's Jan 2
Mincha, Temple Shalom's Dec 26 minyan, Temple Emanu-El's Friday night),
and five are a new wrong (Young Israel of Brookline's home page heads
its Shabbos block "12/19/26", and it is read onto Dec 25 and 26 in some
runs). Eight "Other … 6:15 PM" lines first judged right were taken out
as superseded by the Maariv rule, which is why "right" is 234 and not
242: said here so the change of count isn't hidden. What still wobbles
there: one unnamed 6:00 PM at B'nai Jeshurun named three ways; the Park
Synagogue's Shabbos given as dated one run and usual the next. Known
limits, not fixed: a footnote cut into a note; an "early start" taken as
the service time; a dated block with last week's date.
Also fixed: `npm run exam -- --from <run> --accept` printed the score
and kept nothing, so "the accepted run" was the morning's until now.

**Four faults from Claude's first pass, fixed** (Dec 22, the first work
under the arrangement below; none of these are set-aside pages).
- A mikvah's note cut at the dot inside an email address: a long
  paragraph is cut into sentences, and the cut dropped everything before
  ".com" (Chabad of New Orleans: "by reservation only. com or text…").
  `pageLines`, `sectionNotes.ts`.
- "An Orthodox congregation" thrown out for not being the choice word
  for word (B'nai Abraham). `oneOf` takes the one choice an answer names,
  the longest when one holds another, never one it says no to
  ("non-Orthodox") or two at once.
- A mikvah left for a person though Google has the one mikvah of that
  name on that street at another number (Miami Valley, 605 and 600;
  Mayim Chaim, 11000 and 11024). `chooseMikvah`.
- A certificate turned away for a number one digit from ours on our
  street (Roling's, 7878 and 7848), when it is the certificate's only
  address. `oneDigitOff`. A branch further along is still turned away.
Known limits, not fixed: a place Google names in another alphabet
(Jerusalem's Domino's); B'nai Sephardim's Friday hours read as the
weekdays'; a community mikvah filed under Women's (AJU); a weekly
bulletin's this-week Mincha read as usual; a certificate page that is
not a certificate at all reported as "for another place"; Google alone
returning churches and offices as synagogues.

**Claude is fixer and judge until the readers are at the end goal**
(DECIDED Dec 22). The user: "Is it crazy if I say to just keep going
until you feel like we're in a good place to be at our end goal? … I
feel like you can both be the fixer and the judge given that we have a
pretty clear vision", then, to Claude's guardrails, "I think so. If you
think it's a bad idea we won't, but I think it makes sense. Like you
have the grades and you've been very reliable so far." The guardrails:
- Nothing ships. It is all on the branch; a production write, a merge
  or a ship is the user's, asked each time, as ever.
- A set-aside city the reader was never tuned on: its pages are judged
  before the reader is touched and never fixed against. That score is
  the honest one, and it is the user's own bar for ready.
- Claude's marks stay labelled Claude's, and the exam shows lines a
  person checked apart from lines only Claude judged.
- Still the user's: product and design calls, anything a visitor sees,
  and unusual spending (Claude says so before a large AI or Google run).
- "A good place": each reader (minyan times, restaurants, mikvahs, the
  listing fields) scores well on set-aside pages twice in a row, with
  the misreads found either fixed or written down as known limits. Then
  the user reviews the exceptions, not everything.
Scope (the user, Dec 22): the minyan, restaurant and mikvah watches,
finding and reading, with the listing fields that hang off them. "To me
eruv is number 4. Should we lump that in or do it after": Claude's
recommendation is after, not decided. Exam after the day's fixes, two
runs: 273 of 273 and 272 of 273 right lines read (119 of them judged by
a person, 154 by Claude alone), 4 and 2 of 16 wrong still read.
The danger named: one who fixes and grades the same work drifts toward
grading it kindly, or tunes the reader to its own judging.

**The timed-out page and B'nai Abraham's Friday Mincha, looked into**
(Dec 22, the user: "look into the timeout and B'nai Abraham's Friday
Mincha"). The timeout: Young Israel of Elkins Park's two weeks are a
long answer, 27 to 42 seconds a call (measured, 11 calls) against a
45-second limit. The limit is 75 seconds now (`READER_TIMEOUT_MS`), and
a call the service fails (a 5xx, a 429, the connection) is asked once
more; a timeout isn't, since three readings each waited out twice would
outlast the 300-second job. B'nai Abraham: nothing on the listing was
ever wrong. The AI names "Friday night services" Kabbalas Shabbos in
some readings; the listing has that time as Mincha & Maariv, and the
reader rightly takes them as one minyan (`alreadyListed`). But on a page
that isn't the whole schedule the listed row stayed "kept" and not
"same", so the line dropped out of what the page was said to give: 4
readings in 10. It is "same" now. Seen on the way and not looked into:
the same reading proposes turning off B'nai Abraham's Shabbos Mincha &
Maariv (10 min before sunset), which its page doesn't mention.

**From the user's judging of the new shuls' times** (Dec 22; they
marked 26 lines and agreed with Claude on all 26, the other 193 taking
Claude's marks). Fixed: a Hashkama minyan the AI called Shabbos Mussaf
is Shacharis (Young Israel of the Main Line); Friday's Mincha at the
weekdays' time on its own line is kept (the Cherry Hill Kollel: it was
joined with the weekdays' row, which then lost Friday); "second Friday
night of the month" counts as not every week (Chabad of Montgomery
County). Not fixed: a weekly bulletin's this-week Mincha read as a
usual time (B'nai Israel-Ohev Zedek, Ahavas Torah); B'nai Jacob's
weekday Mincha column. `fresh.mts` now saves each page as the reader
got it, so a judged fresh trial can become exam cases; the first trial
hadn't, and its shuls were re-saved as `2026-12-22-shul-new-times-6`.

**The user checks Claude's exceptions and a sample, not every line**
(Dec 22; the user: "judging everything every time feels like a lot. Even
judging everything once just might not be realistic", then "Yes, set it
up"). BUILT in `scripts/trial/judge.mts`. Where a trial has Claude's
first pass, the list shows only the pages with something for a person: a
line Claude marked wrong or doubted, a time it thinks was missed, or one
of 20 lines picked at random from what it marked plainly right (a fifth
of a small trial; the same lines each time). On a page those lines are
shown, a sampled one without Claude's mark, and the rest folded as "N
more lines Claude marked right". Saving takes Claude's mark for the lines
left alone and lists them in `byClaude`; Score has "Your marks against
Claude's" for the sample and the exceptions. Once the pages are checked,
"Finish" takes Claude's marks for the others. The new shuls' times: 13
of 25 pages to open, about 30 lines. A change, said to the user: the
exam now counts lines only Claude marked as judged; the sample is what
says whether that is safe, and reader and judge are both AI, so a shared
blind spot (a site's own mistake) is the risk it has to catch.
Exam after the day's fixes, two runs: 95 of 97 right lines both times
(2 and 3 of 16 wrong still read, 6 of 10 gaps closed). The two lost
differ between the runs (B'nai Abraham's Friday Mincha in one; Chabad
of the Main Line's Friday Mincha and a Teen Minyan's name in the other).

**Perfect it on the branch, then ship it together** (the user, Dec 22:
"the watch we're working on now is new and not in the live site yet.
we're trying to perfect this product and then we're going to ship it
live"). The nightly watches on the live site are the earlier ones and
stay as they are. Everything since Dec 20 (finding places from lists,
Google matching, certificates, descriptions, denomination, mikvah
sections, hours and notes) stays on `claude/dark-mode` until the user
says it is ready. Agreed bar for ready: each reader judged by the user
on a second city's places, its misreads fixed and rerun clean. Agreed
order after the review: mikvahs from mikvah.org, a list for shuls, the
kosher standards field, photos and logos, a grocery's items (small,
last); anything writing on its own comes after all of that, and only
where code can prove the answer.

**The readers, reviewed before any writes on its own (Dec 22).** A
review of the trial readers found what would put something wrong on the
site. Fixed the same day, in tested code the watch can use
(`src/lib/placeMatch.ts`, `src/lib/listPieces.ts`), trial
`2026-12-22-kosher-google-8` (judging page :4334; it replaces runs 3–7):

- Google's place is taken at the list's street number only on the same
  street, in the list's area, with a name that shares a word with the
  list's. Another name there waits, saying what is there (Seed + Mill
  was "The Little One"; Kosher Experience was its ShopRite).
- A counter or bakery inside a store waits ("it looks like part of
  Whole Foods Market"): a listing for a part of a store isn't designed.
- A chain's branches that share the list's website wait (Spicy Moon); a
  match on the name alone needs the list to say the town or state.
- A place Google says has closed for good waits (Kilwins, Z Candy Bar,
  Gots Coffee). "Somewhere to buy food" is Google's whole kinds (a
  barber shop and a book store passed before).
- "Route 9", a suite, a floor and a ZIP are not street numbers.
- A long list read in pieces carries the heading in force and the last
  lines across each cut; a place shown twice with its address written
  two ways is one (IKC's grid and table); a reading with a failed piece,
  or a count that differs from the page's own, isn't the whole list and
  can't say a place has left it.

Run 8 took 74 of 149 where run 7 took 89: the 15 fewer are the ones
above, each now waiting with its reason. Domino's in Jerusalem waits
too (Google's name is in Hebrew).

Then, the same day (the user: "Yes, go on"; "fix the notes so they're
stable between runs"):

- Every reader's quote is looked for on the page it was shown, and an
  answer must be one of the field's choices (`src/lib/quoteCheck.ts`):
  the certificate, food-site, shul and address readers, as the mikvah
  sections reader did. A quote read off a picture can't be checked and
  says so. A "not offered" needs words that say no.
- The certificate reader's rules are tested code
  (`src/lib/certificateRead.ts`): Meat, Dairy and Parve each on its own
  words (Lipkin's is Meat and Parve), "Cholov Yisroel: on request"
  where the words say so, nothing kept from a certificate that is
  another place's or gives another address (Insomnia: 3417 Spruce, ours
  3730), and whether it has run out. Trial `2026-12-22-food-certs-2`:
  52 agree with ours, 2 differ (Joy Cafe: an expired certificate says
  Parve, ours Dairy), 11 are not this place's, 14 have run out. The AI
  no longer compares addresses: told to, it refused 17 over 370 and 368
  on one street; code compares them.
- A mikvah's notes are built from the page's own lines
  (`src/lib/sectionNotes.ts`): the AI says which numbered lines belong
  to which section, five times, and code keeps the lines most readings
  chose, in the page's order. Each line's answer is kept on the watch
  with its readings (`readingMemo.ts`, now for hours pages too), so a
  line that hasn't changed is decided once and never again; a line the
  listing's note already holds stays. Only what a visitor needs to use
  the section counts: booking, times a table can't hold, getting in,
  cost. A section the page says the place doesn't have gets no note
  (Scarsdale's "We do not allow Toiveling"). Before, two readings of
  one page chose different sentences (B'nai Sephardim's men's note).
  Measured on five pages: fresh readings with nothing kept agree on 12
  of 15 notes over six runs (a line the readings split on, like "CLICK
  HERE TO SCHEDULE AN APPOINTMENT", still came and went); read as one
  watch would, with its lines kept, 15 of 15 over five. Five more AI
  calls each time a mikvah's page changes. A trial run starts with
  nothing kept, so two trial runs can still differ by such a line.
- The mikvah hours rule by address was rerun on the 11 trial mikvahs
  (`2026-12-22-mikvah-hours-2`): Oakland's community mikvah page gives
  the listing its men's and keilim notes, as decided.
- Shuls, trial `2026-12-22-shul-nusach-2`: the nusach is the rite of
  the main services; a side minyan ("Sephardic Minyan") or a line of
  history doesn't say it. Society Hill no longer reads as Conservative.

**mikvah.org as the list mikvahs are found from, tried** (Dec 22, the
user: "yes start on mikvah.org"; `src/lib/mikvahOrg.ts`,
`scripts/trial/mikvahOrg.mts`, trial `2026-12-22-mikvah-org`). Read by
code, no AI: its US directory has 521 mikvahs, and each one's page
gives its address, phones, contact, schedule, shul, supervision,
website, access and map point. Tried on 130: all of Pennsylvania (21),
New Jersey (69) and Maryland (15), and 25 from elsewhere; 129 pages
read. All four of Philly's are on it, and nine within 30 miles of Center
City that we don't have: Mayim Chaim, the NE Branch, Wynnewood-Overbrook,
two at 7715 Montgomery Ave in Elkins Park, Mei Sara (Fort Washington),
Bucks County (Bensalem), Newtown, and Mei Shifra (Cherry Hill). On
Google: 45 have a place of their own (34 at the street number, 11 the
only mikvah at the address under another name); 47 are in a building
Google has under the shul's name, and are listed from mikvah.org's own
address; 37 have nothing at the address. A place is taken only when its
own name says mikvah, never the shul it is in. Seen: mikvah.org lists
some mikvahs twice (Elkins Park, Scranton, Linden: two entries, one
Google place), so two entries at one address must become one place;
Mayim Chaim is 11000 Rennard on mikvah.org and 11024 on Google, and
waits. Not done yet: the third layer (each one's own website read for
sections, hours and notes), and schedule words like "Open By
Appointment. 48 Hours Notice Preferred." put into notes.

Still open from the review, before any reader writes on its own:
- Mikvah sections: a "yes" quote on the page isn't a quote that proves
  it (Natick's women's is the one word "Women's"). A "no" now needs
  words that say no.
- A shul answer not worded as one of the choices is dropped ("an
  Orthodox congregation" for Orthodox): right, but it loses a right
  answer. "Glatt Kosher" alone now reads as Meat (A La Karte, Cherry
  Grill, Savvati, the Brazilian BBQ: all agree with ours).
- "Serves only its own people" changes between runs of the same list
  (Keystone-K: 0, 5, 2 and 4 left out).
- Google's answers lean to Philadelphia (Rhode Island's "Clover" got
  Philly places): a new city needs the search pointed at it.
- A short description is only for a listing with none (The Kosher
  Grill's "Inside the arena · game or event ticket needed" would have
  been replaced).
- OU's list read as 9 places: surely not all of it.
- Thin evidence: 146 places, 14 shuls, 15 mikvahs.

Found on live along the way, for the user: Insomnia Cookies' certificate
link is for 3417 Spruce and we list 3730 Spruce; 12 IKC certificates we
link have run out (14 by the rerun's count); Keystone-K gives
Roling's Bakery as 7878 Montgomery, ours 7848.


**Keystone-K's first night on the one list reader, on live (Dec 27, 07:00 UTC): it ran, and did almost nothing. Cause found and fixed on `claude/day1-second-city`; NOT on live until that branch merges and deploys.** Read with the read-only key: no error; 48 places read; **1 of the guide's places confirmed (about 39 predicted); nothing filed (2 predicted: Kosher Crops as new, House of Kosher to add Keystone-K)**; none of the six earlier refusals asked again. Nothing wrong was written: 38 places only went without their check that night. **Cause:** `namesCertifiers` took a list for one that names a certifier per place when any one row had one, and a row with none is then given nothing (the Dec 25 rule that stopped a wrong IKC card). One reading in four of Keystone-K's page gives a single row a certifier, its own ("Rita's Water Ice – Grant Ave. [Keystone-K]"; four readings of the saved page, Dec 27), which silenced the other 47. **Fix:** a list names certifiers when most of its rows do. Tests fail on the old rule; Mekor's comparison, a list that does name them, is unchanged. **Mekor's and KCL's lists stay on their own readers** (both ran normally that night) until Keystone-K has had a clean night with the fix deployed. Claude's prediction was from one reading; the thing that varies between readings is what it missed. **The owner, Dec 27, a fact:** Mekor's is probably the exception. Most certifiers list only what they certify; Mekor's is a shul's community page, kept by the rabbi who is the IKC, so it is far more current than IKC's own site, and it also names places under other certifiers. So a list is its certifier's own by default, and one that names a certifier per place is the rare case: "most rows" errs the right way. Not built, Claude's view: which kind a list is could be settled once when it is added and kept, not worked out afresh each night; worth it if a second mixed list ever appears, or one sits near half.


**The 8 hospitals waiting on live without their Refuah link: the link is on them now (Dec 27, the owner: "Yes, run it").** `scripts/refuah-links-on-suggestions.mjs --community=philly --prod --apply` wrote each one's Refuah page, from its card's note, into the Refuah Link field of its waiting suggestion: 8 of 8, read back with the read key, and a second dry run finds nothing left. The field is required, so they couldn't be approved before; the watch never suggests a hospital twice, so turning them down would have lost them. Nothing else of them changed and no place did. Two names carry Refuah's own typos ("Deleware", "Universty"), for the owner to fix on approving. The script is on `claude/refuah-links`.

**A hospital suggested from Refuah is named as Google names it (Dec 27, the owner: "how is that possible if it's connected to google", then "Yes, use Google's name").** The watch took the name from Refuah's own record and asked Google only whether the place was open, so Refuah's typos ("Deleware", "Universty") went into the guide. It now files the suggestion under Google's name for the place it is tied to, as a place added in Add's box is named; Refuah's name stands when Google doesn't find it or finds a place of another name. So that one filed under Google's name isn't suggested again under Refuah's, an earlier suggestion is also known by its Refuah page. Tests fail on the old code. On `claude/refuah-links`, not on live until it merges. **Read from live, what Google calls the eight:** six the same; "Nemours Children's Hospital, Delaware"; "Cooper Norcross University Hospital"; and "CHOP King of Prussia Hospital, Middleman Family Pavilion", longer than Refuah's. **For the owner:** all eight were approved, two with the typos ("Cooper Universty Hospital", "Nemours Children's Hospital - Deleware /Dupont"); this change is for future ones and renames nothing.

**The two misspelt hospitals on live are renamed (Dec 27, the owner: "Yes, correct them").** "Nemours Children's Hospital - Deleware /Dupont" is "Nemours Children's Hospital, Delaware", and "Cooper Universty Hospital" is "Cooper Norcross University Hospital": Google's names. Only the name of those two places, written straight to the database and read back with the read key. A write straight to the database skips the refresh an admin's save does, so the public pages show the old names until the next deploy or the next admin save.


**Upkeep on a city nobody tuned for: run Dec 27 (the owner: "Yes, run upkeep").** Until now the three rehearsal cities tested adding only. On the hidden `dc-rehearsal` on dev: 34 drafts approved through the admin's own route (30 off the Vaad's list, three shuls, the mikvah), then the nightly watches run for that community alone, twice (`/api/cron/watches?community=dc-rehearsal` on the local site; nothing of Philly's touched).
- **It runs:** both runs finished and recorded ok (4m48s, then 47s).
- **The mikvah is kept:** its two pages found and read, agreeing with what was approved.
- **One shul of three is kept.** Young Israel Shomrai Emunah: three pages found (its davening page and two PDFs); on the first night one update in To do, its Shabbos part read as 8 times from a PDF where the draft had 10. **Kesher Israel and Ohev Sholom have nothing keeping their times: the nightly search of each site "took too long to read", twice, the second time with the whole run's time free.** The Add box had read times from both sites an hour before. Adding finds a shul's page and reads it (`readPageNow`) and keeps only the times; the nightly run then looks for the page again, by its own search, and here failed. **The page that gave the times when the place was added isn't carried into upkeep: found twice, by two paths.** **BUILT the same day (the owner: "Yes, build it"), on `claude/day1-upkeep`.** The reading that fills a draft says which pages it opened (`ReadNowAnswer.pages`); the draft keeps them (`PlaceDraft.pages`); when an admin approves the new place they become its sources, each a page found, and its search is recorded as having found them, so the morning run reads them and doesn't look again until that search stands no longer (`keepPagesRead`, `hoursJobRun.ts`, from the approval route). **Proved on the rehearsal:** the three shuls and the mikvah removed, added again and approved: each had its pages as sources at once (Kesher Israel three, Ohev Sholom three, Young Israel three, the mikvah two), and the night's run read all of them: "Checked 16 of 16". Kesher Israel and Ohev Sholom, read by nothing before, agree with what was approved; Kesher's calendar gave next Shabbos, a real addition. Tests fail on the old code. **Seen, not fixed:** on the first night, minutes after adding, three of the four got a card: one real (Kesher's next Shabbos), and two where the night's reading differs from the reading that filled the draft (the mikvah's men's note, longer; Young Israel's Shabbos, 8 times for 10). A reading that isn't the same twice is a card for the admin each time. **Measured Dec 27 (the owner: "yes you can measure the first-night noise"):** every saved exam page read four times as the watch reads it (`scripts/exam/steady.mts`, two readings that must agree and a third when they don't). **Shul pages: 43 of 51 gave the same lines all four times; 8 didn't (about 1 page in 6). Mikvah pages: 15 of 17.** By line, 401 of 489 shul lines are steady (82%), and one page, Congregation Ahavas Torah's, is 61 of the 88 that come and go. So it is a few pages that read unsteadily, not every page a little. A shul has about three pages, so the chance one of its pages differs between the reading that filled the draft and its first night is higher than 1 in 6. Not counted by this: a note's wording changing while its line stays (the mikvah's men's note on the rehearsal). **The first night: FIXED (the owner: "Do we read pages that haven't changed?", no; then "Build it").** An unchanged page is left alone, so the needless cards come only when a page is read: on its first night, and when its words change. On the first night the page had just been read to fill the draft, and was read again from nothing to set its baseline. Now the reading that fills the draft is the baseline: a page that gave something keeps its fingerprint (`pages[].hash`), and when the place is approved as it was read, each such page starts with that fingerprint and the listing it was read into (`pageBaseline`, `keepPagesRead`). One the admin changed before approving has none, and is compared that night; a page that gave nothing has none, and is read as any page found is. **Proved on the rehearsal:** the three shuls and the mikvah added again and approved, then the night's run: 16 of 16 checked in 57 seconds (3m34s before), every page with a baseline left as agreeing, and **nothing in To do (three cards before)**. Tests fail on the old code. **What it doesn't do:** a shul's page is read on Fridays and Saturdays whether it changed or not, so for a shul this puts the second reading off to its next Friday; and any page is read again when its words change. The unsteady reading itself (1 shul page in 6) is still there on those reads. Not fixed.

**The Friday and Saturday rule is gone: every shul page is read when its words or its coming weeks change, as a calendar always was (Dec 27; the owner: "wait is this rule still serving us? Let's not just follow rules to follow rules", then "I don't get why this is different than a calendar", then "go ahead and build it").** Since Oct 26 every shul's page was read each Friday and Saturday, changed or not. The one page that needed it is a sheet of a season's times: the same file for months, with a different row applying each week, so nothing ever looked changed. A calendar never needed it, because what the guide keeps of a calendar is its entries for this week and next, and that changes each Sunday. Both are dated times read for the same two weeks; only the code told them apart. Now a shul page's fingerprint is its words and the two weeks it is read for (`pageFingerprint`), so a new week coming into view is a change for every kind of page, and `weeklyReadDue` and `readWeek` are deleted. What was read before is given back for the same words (`readingMemo.ts`), so only the new week is read afresh. **Read from live, Dec 27:** Philly has 24 shul pages being read, for 12 shuls; 10 of them (9 pages and a PDF) hadn't changed in a week or more and were being read twice a week all the same; all 24 have their last reading remembered. **On the first night after this deploys** every shul page's fingerprint differs from the one saved, so each is read once; with its reading remembered that should file nothing new, and Claude hasn't seen it happen. Timing changes: a new week is read on Sunday morning's run, not Friday's and Saturday's; next week has been read a week ahead since Dec 20, so nothing is later for a visitor. Tests fail with the old rule. The shul exam isn't affected: it marks the reading, and this changes when a page is read.
- **A wrong website becomes wrong hours.** "The Kosher Kitchen Catering Co.", not on Maps, was drafted with a restaurant's site (medinacuisine.com, same building); the night's run read that site and proposed its hours for the caterer. One of three items in To do.
- **A fault of the rehearsal's own making, not live's:** its Food page had a minyanim field (live's has none: 0 restaurants searched for times on live, read Dec 27), so the first run searched 28 restaurants' sites for davening times. Taken off the rehearsal's page before the second run.
- Not run: Google's sync (it runs for every community at once, Philly's on dev included), menus, and a second real night: what a run files after a day has passed isn't known yet.


**The same words give the same usual times, whatever week they are read in (Dec 27, on `claude/steady-reading`; the owner: "Start on them", the eight shul pages that read unsteadily).** The eight don't share a cause when read from nothing: one table taken as the usual schedule one time and as this week's the next (Ahavas Torah's weekly bulletin), a service called by two names ("Friday night services" as Kabbalas Shabbos or "other"; a kollel's 6:15 learning as Shacharis, "other" or nothing), and a line tagged winter then summer. But the nightly watch doesn't read from nothing: it remembers a reading and gives it back for the same words. **Measured the way it runs** (`.pwtmp/steadyMemo.mts`: one first reading, then three the same day and three a week later, each given the first's memory): the same day, 7 of 8 pages are steady. **A week later, with nothing changed, the usual times differed in 12 of 24 readings.** A page is asked again when a new week comes into view, for that week's dated times; the question holds the week's days, so the whole answer came back afresh, the usual times with it. **Fix (`sameWords`, `scheduleReader.ts`):** the first agreed reading of a page's words stands for its usual times and what kind of message it is; a later reading of the same words gives only its dated times. Words that change are read afresh. **After, on the seven text pages: 1 of 21 a week later (9 of 21 before).** The one is a page whose readings never agreed, so nothing was kept for it. Tests fail on the old code. **Not fixed:** Ahavas Torah's bulletin is a new file each week, so its words always change; a page's very first reading (Add's isn't carried into this memory yet); a page whose readings never agree.

**The Add box's reading is the watch's first memory of a page (Dec 28, on `claude/add-reading-remembered`; the owner: "ok start on the add box and notebook").** The nightly watch keeps what it read of a page and gives the same words the same reading (`readingMemo.ts`). The Add box, built later, read a place's pages to fill its draft and kept nothing, so the watch's first reading of a new place's page started from nothing and could differ from the reading the admin had approved. Now the Add box reads with a memory, what it held goes with each page on the draft (`pages[].readings`), and on approval it is the page's first kept reading (`keepPagesRead`, with its fingerprint and the listing it was read into). **A first version asked as the watch asks, until two readings agree, and a shul with three pages, two of them sheets, ran past the Add box's four minutes: its draft came with no times at all.** So a reading a person will check is asked once and kept as given (`ReadingMemo.once`); the watch's own reads, which nobody checks first, are still asked until two agree. **Proved on the rehearsal:** three shuls and a mikvah added again and approved; all ten pages that gave something start with a fingerprint and their reading remembered (1 to 20 KB a page), and three shul pages read as the watch would, with that memory, asked the AI nothing (the other pages need a browser to draw them, which that check didn't use). Tests fail on the old code. Not covered: a page that gave nothing when the draft was made, and a place the admin changed before approving. **Found on the way, on main too:** a listing test read the real clock and began failing on Dec 28, ninety days after the date in it (a date that old is asked about, "Still right?"); it is pinned to its own day now. That is two tests in one night that depended on the real date; nobody has looked for others.

**Design step 3 is agreed, and its first part built (Dec 28, on `claude/step3-proposal`; the owner: "Yes, start part 1").** Part 1: one function that says who gave or last confirmed a fact and when, from what the site already stores (`src/lib/factWitness.ts`: Google for what it keeps, else the fact's boxes, else the listing's own date when a person gave it; a date nobody is known to have given says so). It changes no data and no screen. `scripts/facts-count.mts` counts live with it, read only: 1,436 facts, 62% with a date, 48% with a date and a known source, as the first count found. **Part 2 is built on `claude/step3-part2` and held: not to be merged until Day 1 is proven** (the owner, Dec 28: "Start part 2", after Claude said the design's "not before Day 1 is proven" is about shipping, not building). A check that dates a box now says which of its fields it read (`ConfirmedFrom.facts`: the page watch, Refuah, an approved card from a source), and the answer gives its date to those alone; an admin's approval of what a source brought is put down to the admin (`confirmedBy: admin`), where it was nobody's. No database change: a first version added a field of its own, which the unit suite refused because the site's own keys are also listed in a migration (`resourceState.test.ts`). `docs/design.md` says what of the proposal this leaves as it is, and why. Tests fail on the old code: 2 for the answer. Live's numbers move only once it is deployed and nights have run. **Not built:** part 3 (saying what isn't known), which is a screen for the site owner. What follows is the proposal as it was made. Counted on live, read only: 1,436 facts on Philly's 171 places, 61% with a date, 48% with a date and a known source; what a watch reads (phone, hours, website, hechsher, davening times, hospital contacts) is at or near all, and the gap is what nothing reads (address, kind of place, description, tags), with 191 facts dated by nobody known. The proposal is at the end of `docs/design.md`: one function that answers "who said so, and when", every write recording it per fact, and saying plainly what isn't known. Four things there are the owner's to decide. Nothing is built. **Drawn Dec 28, not built** (the owner: "Draw the screen"): canvas "Who said so, on a place" (https://claude.ai/artifact/V51xbwZE9M799krNpVuMPL), today's place screen in Places (T1 to T3, photographed on dev) beside four boards. S1 and S4: each row's sticker says who and when ("Google · Dec 27" green where a check keeps it, "You · Sep 4" grey where a person gave it, "No record"). S2 and S3: an opened row's line under its field ("Checked nightly from Google · last Dec 27", "From you · Sep 4", "From before the site kept this"). **A change to Nov 25's stickers** (boards M1 to M6): "Checked nightly", "Checked weekly" and "Not checked" would leave the row; the opened row keeps "Checked nightly". The values on the boards are made up. **Set aside the same day:** the record is the site owner's, not an admin's; the admin's place screen stays as it is, and the proposal in `docs/design.md` says so.

**A reader that has been fixed reads its pages once more (Dec 28, on `claude/reader-version`; the owner: "Yes, both").** Keystone-K's list stayed wrong for two days after its fix because its page hadn't changed, and was read only after its saved fingerprint was cleared on live by hand. The list reader, a shul page's reader and a place page's reader each have a number now, part of their pages' fingerprints (`src/lib/readerVersion.ts`). Raising one makes every page of that reader look changed on the next run, read once, and settle. Version 1 is the fingerprint as it was, so adding this re-read nothing. **To be raised on purpose and rarely**, with a fix that changes what a reading files or confirms: a page read again with nothing changed is where wrong cards come from, and `times` is every shul page on every community. `readerVersion.test.ts` holds the numbers as they stand, so raising one is a line changed in two places and said in the commit. A test fails without the wiring (the list run's). Not covered: menus, events, eruv and hospitals have no number. **Ahavas Torah's weekly bulletin, measured the same day and left alone:** 3 of 6 readings took its weekday times as usual times and 3 as this week's; of the exam's 193 shul pages only two shuls have a sheet that mixes the two; nothing on live reads that bulletin and no card was filed for the shul in 45 days. To fix if its bulletin is ever added as a source.

**Design step 4, the shul finder's first measure: Portland, Oregon, Dec 30 (`claude/design-step-4-gate`; a measure, nothing built into the site).** The gate was checked first (the section at the top of this file). Portland was chosen because no trial, exam or tracker entry names it. `scripts/trial/shulFinder.mts` takes a city's name and nothing else, and sets the design's three parts beside each other using what the site already has: the site's own web search (the service `webFind.ts` asks, the same model), Google's place for each lead (`choosePlace`), the directories read on Dec 22 (the OU's, Young Israel's, Chabad's), and, new, OpenStreetMap's Jewish places of worship, the standard open map. Places are told apart by the site's one identity (`samePlace`). Then `scripts/trial/fresh.mts`, unchanged, reads each shul's own site for times: the gate.
- **The web search, as the site can ask it today, was the weakest net, not the strongest.** One question, answered in about ten seconds: 19, 17, 19 and 19 leads on four askings of the site's model, and 19 and 15 on a larger one. Measured against the eight Portland congregations Wikipedia's page on Oregon names that are still open: the site's model found 4, 7, 4 and 4 of the 8; the larger model 6 and 6, both times missing Kesser Israel, the city's Orthodox shul with daily minyanim, and once naming Beit Yosef, which the Federation's page says closed in October 2025. No asking found Bais Menachem. **Dec 28's "119 shuls, the strongest net tried" was two Claude agents each spending seven minutes and about 160 page reads; the site has nothing that searches that way.** A third model named in the script's first try is not one this account can ask.
- **Google's "synagogue" places found all 8**, among 19: four of the 19 are not congregations (three rooms of Beth Israel's building and a menorah lighting). **OpenStreetMap had 7 of the 8** among 13, with websites and movements on some. **Chabad's own directory had 10 centres** in reach; Google calls five of the Chabad houses the search named "a business, not a place of worship", so for those the directory was the only second opinion. The OU's had one (Kesser Israel). Young Israel has none there.
- **All the nets together: 33 places.** 18 from the search, 13 of them with a second opinion, 12 of those with a website. 15 that no search found, four of them in two other nets (Shaarie Torah, Shir Tikvah and Kol Ami among them).
- **The gate, on those 12: 6 gave times from their own sites** (Kesser Israel 24 lines; Havurah Shalom 5; Beth Israel 3; Beit Haverim 2; Neveh Shalom 1; Chabad SW Portland 1). The six that gave none are five Chabad houses and a humanistic congregation. One of them, Chabad of Northeast Portland, has a page called "Daily Schedule" that was read and gave nothing: not looked into. **Not judged:** nobody has read the 37 lines against the pages (11 pages wait in the trial for marking). The shuls only Google found never reached the gate.
- **No key made by hand yet, and this needs the owner.** The Jewish Federation of Greater Portland's directory lists 22 synagogues across Oregon over three pages; its rules file tells Claude's reader not to open pages two and three, so Claude read only the first (eight, two of them Portland's). The eight-name yardstick above is Wikipedia's, which is thin and has no Chabad house, no havurah and nothing in the suburbs. So "most of the shuls, few to turn down" can't be said for Portland yet.
- **What this changes, for the owner to decide (nothing is built on it):** the design's plan for shuls starts with "a web search for the city's shuls" as the leads. On this measure the leads should be Google's synagogue places together with the directories, with OpenStreetMap as a free second map, and the web search kept as one more net. Getting Dec 28's result inside the site would mean a search that works for minutes and opens pages, which the site does not have; whether the search service offers that ready-made was not checked.
- **Not checked:** a second city; the 37 lines; Reform's, Conservative's and Reconstructing Judaism's directories (not asked here); whether the 15 places no search found are all real congregations; cost (42 to 60 Google calls and two searches a run, about half a minute; the gate took about nine minutes for twelve shuls).
- The trial's files are on the owner's machine only (`trials/2026-12-30-finder-portland*`, git-ignored). Checks: unit, types, lint, knip.

**Design step 4 (finding), where it stands: a first look, Dec 28, read only (the owner: "Go ahead").** Not a proposal yet. Philly's 171 places by page, and what could have found each: **Food, 74:** 70 are confirmed by a certifier's list we read, so given the three lists the list reader finds 95% of them. **Synagogues, 14:** Google's "synagogue" places found 13 of them on Dec 22 (`2026-12-22-shul-sources`), with 77 more to sift. **Hospitals, 15:** Refuah's directory, which already files suggestions. **Mikvahs, 4:** mikvah.org, not measured for Philly; only 1 of the 4 is on Google. **Grocery, 23:** 5 on a list; the rest are ordinary stores with kosher items, which no source names. **The other 41** (hotels, schools, childcare, cemeteries, networking, WhatsApp groups, eruvs): nothing finds them; a person added each. So recall isn't the gap where a source exists. The gaps are: finding a new city's sources (which certifiers, which directories) without being told; sifting what Google over-finds; and that the finders for shuls and mikvahs are trial scripts, not part of the site. Not run today: a fresh pass of every finder over Philly as if unseen. **Proposed the same day, not agreed** (the owner: "Write the proposal"): the end of `docs/design.md`. A finder is a witness that lists places; sources that are the same everywhere are known (Google, mikvah.org, Refuah), a city's certifiers are found and offered to an admin as a hint, and what one finder alone lists is not drafted. Five things there are the owner's to decide. Nothing is built. **Rewritten the same evening around the day's measures (the owner: "Rewrite it"):** several nets and nothing from one alone; for shuls a web search for leads, Google or a directory as a second opinion, and the shul's own site giving times as the gate; for food a register of certifiers gathered once plus the shuls' own links to the local one, each offered to an admin as a hint; mikvahs the weakest; a shelf of national sources gathered ahead; and an order to build in. **Its five decisions made that evening (the owner: "go with your picks except that I think the site's own reading can try for number 2"):** shuls, food, mikvahs and hospitals as they are; a screen of its own for setting a city up, to be drawn first; GoDaven a lead only; nothing built until Day 1 is proven and step 3's second part is merged; and, the owner's own call, the site's reader may try a directory whose rules file allows it though its server refused (Chabad's). Claude's understanding of that, written into the design for the owner to correct: it asks plainly at the address the rules file allows and stops at a check or a refusal; Claude builds no way through one. On `claude/step4-decisions`, off PR 550's branch. **The set-up screens to build from are the W boards (the owner, Dec 28, asked which set to take forward: "yes, W").** W1 the four steps as tasks, W2 Choose your categories, W3 and W4 Add places, W5 a kind opened with its certifier named; a kind opened is one screen for every kind. U and V are the earlier sets, kept on the canvas for comparing. Not built, and not to be before Day 1 is proven. Still the owner's to say: adding several places at once; and today's category screen hasn't been looked at beside W2. **The screen for setting a city up is drawn, not built (Dec 28; the owner agreed to the drawing): canvas "Setting up a city" (https://claude.ai/artifact/5kLRzgMvGemLcFdLYd2EBC).** T1 is today's To do for a new community, photographed on dev: "Set up your guide" above its first drafts in one list. U1: that box's "Your first category" row becomes "Your places · 41 found", first, and the drafts leave To do. U2 (U4 on a phone): Your places, a screen of its own, a row for each kind with how many were found, and above them a certifier offered ("Use its list" / "Not ours"). U3: one kind opened, each place found with a tick, its area and what was read, and one button, "Add 11 to the guide". **Two changes to how things are today, both the owner's to say yes to:** places are added several at once, where every draft has been opened and approved one by one; and a new community's found places are kept out of To do until they are added. The places and times on the boards are made up. **Surveyed the same day (the owner: "think and plan what it would mean to have a finder"):** what a finder would rest on is written into the proposal, with which figures Claude checked itself. In short: certifiers can be gathered ahead (about 110 agencies in one association's list; New York State registers 1,290 kosher places with their certifiers, 338 named, 244 of them certifying one place); four shul directories read plainly and each speaks for its own members; mikvah.org is the one national mikvah list (522) and is a lead, not an authority; Refuah is the one hospital directory. Shtetly's rules file names Claude's readers and says no, so Claude doesn't read it; the owner can give Claude what they see there.

**CI's test database failed to start twice on Dec 28 (PR 549's admin suite, PR 552's browser shard 4): its ports moved, on `claude/test-db-ports`.** Each time: "failed to bind host port 0.0.0.0:54322/tcp: address already in use", on a fresh runner, and again after the script stopped, waited five seconds and started once more; no test ran. Supabase's own ports (54320 to 54329) are inside the range Linux and macOS hand out for outgoing connections (32768 up; 49152 up), so a connection the runner already had open can be sitting on one, for as long as it lives. That is Claude's reading of the error, not proven on the runner. The fix: every port in `supabase/config.toml` is now below that range (14320 to 14329), which nothing hands out; `scripts/testDatabase.test.ts` fails if one goes back (seen to fail on the old ports). Locally the database started on the new ports and the integration suite passed, 31 of 31. A local database already running has to be stopped and started once to move (`npm run test:db -- stop`, then `npm run test:db`). Until this is merged, a failed job of this kind is re-run.

**Tests that read the real clock (Dec 28, on `claude/pinned-clocks`; the owner: "Start on them").** *Unit:* the suite was run with the clock moved 2.5, 5, 100 and 190 days on. Nothing failed within a week; at 100 and 190 days ten tests failed, in three files (You's updates, a join link's date, Google's last update). Every test file now starts at one fixed moment and time passes from there (`src/test/testClock.ts`, installed by `vitest.setup.ts`; `testClock.test.ts` fails without it), so the suite can't go stale by date: 9,935 pass. *Browser:* the whole suite was run three times with the page's clock on a Shabbos morning, a Friday afternoon and a summer weekday (a line in `defaultCommunity`, not kept). 9, 9 and 10 failed, every one from the moved clock itself (test events made relative to the day the database is seeded, tests that pin their own clock, a refresh that waits on real time); nothing real beyond the two Map tests fixed in PR 544. **What this can't see:** the server's clock wasn't moved, only the page's, and 18 files that don't start through `defaultCommunity` were read by eye (none looks at the hour or the day unpinned). The write suites weren't run this way.

**A lone match on the Map waits for Filters to close (Dec 28, on `claude/map-filters-lone-match`; the owner: "Yes, change it").** A filter that leaves one place opens it on its own, as Google Maps does. Flipped inside Filters on a phone, that closed the sheet under the finger and opened the place. The Map now holds it until Filters is closed (`ResourceMapView.tsx`, `heldCommitRef`), then opens the place, or raises the list for more than one. Found because two Map Filters tests read the real clock: the seed has one childcare place open on weekdays, so they passed at night and failed by day (8 of 12 runs, on main's code); both now run at a night hour (on `claude/add-reading-remembered`, PR 544). A new phone test, early on a Tuesday when one place is open, fails on the old Map code. The Map's browser tests on both sizes: 64 passed. That is four tests today that read the real clock; nobody has searched for the rest.

**What isn't kosher is its own box on every page (Dec 28, on `claude/add-reading-remembered`; the owner: "keep going with the amber warning box").** The amber box, first after the buttons, was drawn only on a page whose items were called dishes (`isFoodCategory`, the last place the listing asked what kind of page it was on); a place with the same warning on any other page had it as a line under the name and again in the details. Now a place with the warning has the box, whatever page it is on, said once. `isFoodCategory` is deleted. **A change to Oct 10's note 9**, which kept a grocery's as the smaller line ("a grocery's items are kosher items in a regular store: it stays as it was"). On live only the Food page has the warning set up, so nothing a visitor sees changes today; a Grocery page given the warning would now draw the box. Tests fail on the old code. Not seen on a screen: nothing on dev or live shows a difference.

## Your ideas to come back to (gathered Dec 16)

- **The browser was missing from most routes that need it: fixed (Jan 2).** The owner gave mikvah.org's Pennsylvania page to the Add box twice: "website wouldn't open". mikvah.org turns the site's servers away now and then (one look of three failed in 0.2s on a preview; twelve plain requests 2s apart all answered), and a page that refuses is then drawn in a browser. But the build packed the browser for three routes only, and the Add box's wasn't one, so that step failed there every time. Fourteen routes lacked it: the Add box, a place approved and then read, Read now, emails and posts that arrive, the city finder, the nightly menus, look again. They are one list now (`browserRoutes.ts`), and its test works out from the imports which routes need it. On a preview with the fix the browser drew the page 8 of 8 times and the Add box took it for a list 8 of 8. A page that won't open in the Add box now logs why. Its home page (mikvah.org) is no list: the state's page is the one to give. Live has 4 mikvahs; six within 30 miles on that page aren't on it.
- **A newsletter signed up for that never comes is said in To do (Jan 2, the owner), on `claude/newsletter-reminder`, off `claude/refuah-in-lists`.** Two weeks after "I signed up" (long enough for a weekly one to go out twice) with nothing come, the shul's row says "Newsletter hasn't come", under Broken checks. Opened: look for an email asking you to confirm (the usual cause; those are forwarded to the admins' own inboxes), else sign up again. "Done" waits two weeks more, "Stop asking" ends it. Not said while it may have come from an address that names no place (Mailchimp's) and waits in To do as a new newsletter. No migration. *Claude's calls:* the two weeks, and both buttons. *Can't tell:* an email to confirm that is sent as a newsletter, from the shul's own address, counts as its newsletter having come. One that came and then stopped isn't covered: this is only for one that never came.
- **Refuah is on the Lists screen (Jan 2; the owner: "so we can see all the lists the site reads", then yes), on `claude/refuah-in-lists`, off `claude/other-lists`.** A row with the others, its screen the hospitals matched to it, "Comes with the site" where Remove would be: an admin didn't add it, and stopping it is the site owner's switch. Only where a shown page has a bikur cholim field and the job is on. Google isn't listed: it checks places, it doesn't add them. Also fixed: `home-preview-spot` read the empty preview frame as settled, 1 run in 4.
- **Lists that aren't kosher lists built (page E; the owner, Jan 2: "start on non-kosher lists", "Want to make sure we're not patching"), on `claude/other-lists`.** No second reader: the Add box and the nightly run read every list with the one reader, which is now told whether the list is a kosher certifier's or a list of places (`listOf.ts`, asked once when it's given). Each place goes to To do on the page it is for; the certifier, Meat and Dairy parts run for a certifier's list only. A guide place that was on such a list and isn't now comes to To do as a removal. *Measured:* 28 of 28 saved kosher lists and 7 of 7 others told apart, three askings each; on seven real lists (mikvahs, shuls, cemeteries, a mixed directory) about 150 places, the right page for all but one doubtful and two that wavered. Run against Philly's places on dev with nothing saved: mikvah.org's Pennsylvania page gave 21 rows: 3 already here, 6 drafts (one mikvah is on it twice, at one address), 10 too far, 1 not found. Another asking gave 5 drafts and 2 not found: a place that isn't on Google Maps is looked for by its own website, and that wavers. *Kosher lists:* the list exam gives 1 lost of 472 (Falafelim, South Florida); the code before this loses the same one, twice out of twice, so it isn't from this; the table above had 0, so it is new since Dec 30 and not looked into. *Claude's calls, for the owner to change:* the 30 miles is for these lists only; a place that left is proposed for removal, never removed; a place for none of the categories is only named. *Not built:* a list of places with no names a person would search for on Google and no website of their own (a men's mikvah named just "Men's Mikvah") is named as not found.
- **Finding newsletters built (page E, board 3; the owner, Jan 2: "start on finding newsletters"), on `claude/find-newsletters`, off `claude/admin-site-style`.** A place with minyan times and a website, where nothing gives its times week by week (no email of its own coming, no page or calendar that gave a week, no week posts on its listing), has its site looked at for a newsletter sign-up, by code, no AI (`newsletterSignUp.ts`, `needNewsletter` in `newsletterOffer.ts`). It's part of Look again's night (up to 15 a night for each community, tried again a month after nothing is found) and kept in `look_again` under the kind `newsletter`, so **no migration**. To do says "Has a newsletter", on the shul's own row with anything else waiting there; opened, the community's address to copy, their form, "I signed up" and "Not this one". Either answer and it isn't asked again. **Measured Jan 2:** on 54 shul sites it was tuned on, 30 had a sign-up found; on 60 more it hadn't seen (59 opened), 24. The finds that looked doubtful were read by hand and were real but for one that may need a login (B'nai David-Judea's). BZBI's and Society Hill's sign-ups are found, which Jan 1's search of their home pages by words missed. **On live, a dry run:** of Philly's 14 shuls 11 already have weekly times or an email coming; of the other three it finds Chabad of the Main Line's, and nothing at Kesher Israel or B'nai Abraham. Nothing found never means a shul has none. **Left:** it waits for the night, so a new community's first offers come the morning after its shuls are added.
- **Page E built (approved Jan 2: "Build page E / I'll build the menu and screens first; finding newsletters and non-kosher lists come after"), on `claude/admin-site-style`.** The community admin is four areas, To do, Places, Categories and Settings, the same four on a phone and a computer, in the site's own list style (`AdminList.tsx`). Settings has Name and logo, Admins (was Team), Campaigns, Lists (was in Places), Newsletters (with the community's email, which was on Team) and How it works. Categories is the home page's headings, each category opening to what it's for and its switch. Add is one box; a list given there has "Tell me when this list changes", and off reads it once and doesn't keep it. Feedback about the site is a row of its own, "The site". **Shown in Settings to the site owner alone now, addresses still open to any admin:** the home page's editor, a category's fields (`/category-pages`), Reports, Default location, About and Privacy, Communities. **Claude's calls, for the owner to overrule:** To do's search and filters show only with more than ten waiting; Places' Not checked filter and the note beside Add are gone. Lists that aren't kosher lists were built after (above). **Not built:** making your own category outside set-up (the owner's open question). The superadmin is as it was.
- **What an admin's job is, and what isn't clear to one (Jan 1, the owner, "just thoughts"; ideas, not decisions).** Most of the site moves to the superadmin; an admin has categories and places, lists, newsletters, maybe the logo, maybe campaigns. Said as to a new admin: pick categories or make one (choosing fields within one "maybe even that is unnecessary power"); add places by hand, by having the site read one, or by asking it to find them; what it finds online stays current on its own, showing what's watched and what isn't; lists are kept an eye on for what's added or taken off; a newsletter needs a person to sign up once with the community's address. Whatever is added waits in To do. Three things not intuitive to an admin today: (1) that the community's email is what you sign up to newsletters with; (2) that a list goes on being read (the owner wasn't sure it is); (3) "What is it?" in Add sounds like what type of thing, not its link or name. Goes with Dec 28's "What is an admin's to see", below. **Drawn Jan 1, nothing built** (https://claude.ai/artifact/BCMZEnUcKAPRCmLdiJDqw5): the whole admin, phone and computer, beside today's. Menu: To do, Places, Categories, Settings. Page A has Lists and Newsletters as two rows in Places (Claude's recommendation), page B has them in Settings; the owner asked for both, to compare, and likes Settings ("I like lists and newsletters in settings", Jan 1). Their questions on the boards, with Claude's answers, drawn the same day on page C, not built: newsletters out of set-up (a community may have none), Add as one box with "Fill it in yourself" a small link under it, finding places when a category is turned on rather than from Add, calendars and lists of places as one list, less on Newsletters and on a shul's page, a category opening on its places with no fields shown, and whether a category says what it includes (Claude: only where one is being chosen). The owner on page C, Jan 1 (not drawn yet): should Places look like the site's own category pages; adding a category at the bottom rather than a button; a category's own page (5) gives nothing, its switch could be on the list, and only what it includes would be worth saying there; adding a category shouldn't show the ones already on (6); if places are added in categories, is Places only for finding (7); making your own (8) is confusing; and a shul should be offered its newsletter only when we can see it has one. "Rest looks good." Checked that day on dev's 19 shuls' home pages, by words alone: 10 mention a newsletter, email list or subscribing; BZBI and Society Hill, whose emails we get, show nothing there, so the home page can't say a shul has none. **The owner's voice note, Jan 1, drawn as page D, not built:** To do is the day-one steps, then whatever waits. Places is the places there are and adding new ones, a list of places included, with something in the form to say "keep checking this list". Categories is the ones chosen, with the ready-made ones not on yet to add, and a tap on one says what it's for. A newsletter the site finds while reading a place goes to To do, to sign up or not. **Left open by the owner:** whether an admin may make their own category; whether a list can also be added from Settings (drawn: its Add opens the same box). **For later, the owner's words "fine to leave these off":** (a) a way to ask the site to look again for places it's missing, any time and not only when a community is made; (b) whether and how to tell an admin what is kept current and what isn't, and whose job a fact nothing online gives is, "feels like neither one [admin or superadmin] is really a good person for that". Page D leaves the Not checked filter off Places until (b) is answered. **Their notes on page D, the same day, drawn beside it (4b, 6b, 7b, 7c, 8b), not built:** "Keep checking this list" wasn't clear, so it reads "Tell me when this list changes"; Categories has one "Add a category" row, and the next screen has the ready-made ones with what each includes; making your own (9) stays an open question and is off the new boards; Places' rows look like the site's category rows (the place's picture, its name, its category), without a visitor's details. **More notes on page D, Jan 2, questions not decisions, not drawn yet:** (1) green or blue for what's done; (2) each piece of feedback a row of its own, as the other to-dos are; (4) whether Places needs the count, and Add as a floating + on a phone and under the search on a computer; (5) Add says what to type twice, in the box and under it; (6) when the list screen comes up and how it knows the number; (7) no chevron on a phone, "Add a category" apart or at the bottom of the list, and whether the list should look like the site's landing page; (8) Categories as a plain list with no switches, each opening to its description and a switch or Remove; (12) an Add on Newsletters. 1's layout and 3 look good to the owner. The owner then said what 7 meant by "like the landing page": full rows with no box around them, and the search bar as the site's. **All of it drawn Jan 2 as page E, not built:** every admin screen in the site's own list style (on a computer the site's lists have one thin box, so these do), with Claude's answers to the notes, which the owner hasn't yet said yes to: green for done, feedback a row each, no counts, the floating + and Add under the search, one line in Add, "Add a category" last, a category's own screen with "Show on the site", and "Add a newsletter" as the address to sign up with. Not drawn: a To do reminder when a newsletter signed up for hasn't sent anything in two weeks (Claude's idea; a list's "confirm your subscription" email is forwarded to the admins today, and nothing says so if nobody clicks it). The superadmin stays as it is for now ("I'm kind of ok leaving that messy").
- **An opened found place as the ordinary listing (Dec 31, the owner, "not a full thought so don't need to follow this"):** "'Look at these' vs 'the other 3' is that a little confusing? Should it just be the regular listing and what it couldn't find is in 'not found' like needed or something?" An idea, not a decision. Claude's view: yes, one listing with each blank saying "Not found" and each doubt marked where it sits, in place of two lists; it would change boards E1 to E5 (Dec 24, "Fold them"). **Built Jan 1 (the owner: "great let's do it"):** every row in its usual place, "2 to check" by the name, an amber line in the row it is about, a blank as "Not found" in grey, and the found logo as its photo. A row opened says why it asks or is blank, with "Yes, this is it" or "It's right"; changing it answers it too. New places in To do that the site filled in use the same screen; changes to places already listed don't.
- **The owner on the preview, Dec 30, after the three steps, and what was done.** (1) "first clicks of categories seem to not slide in. I think". **Real, older than that day's work, and not fixed: the cause is not found.** With the server slowed, a first tap on a home tile showed its category with no slide in 3 of 15 tries on the branch and 2 of 15 on main (`f7fc1ffa`), so it came in with the slide itself (PR 562), not with the shared layout; Claude first said the layout caused it, which was wrong. Then 0 of 20 on the same build, watched passively. When it happens the browser's transition runs with the move's name and nothing in it slides. Claude's guess, not shown: the screen arrives in a later piece of the server's answer than the one the move is drawn on, which a cold preview would do more. Not to be patched round; to be caught first. (2) "when they slide they don't go straight across, like it goes up and then down a tiny bit". **FIXED for a category.** Measured frame by frame: a category's own fade-in (see-through to solid, lifting 6px, 180ms) played inside the slide. One rule stops a page's fade-in while a slide named forward runs (the browser's own `:active-view-transition-type`). `e2e/slide.spec.ts` reads the page's opacity and lift through the slide: red 2 of 2 before (opacity 0), green after. A place sliding in was already steady (measured). The "down" part was not seen in the measurement. (3) The Map's sheet: "the move down feel a bit harsh I think compared to google maps". **Set aside by the owner the same day** ("let's not look at the map's sheet's move down right now ... I want to focus on real bugs"). Not looked at. (4) The Map's address had the long id (`?place=fb212e9e-…`; "instead of the name of the place like we have in category landing page. Is that on purpose?"). **BUILT:** `?place=bar-bomb-n-fb212e`, said as the place's own address says it (`src/lib/mapPlace.ts`); a link by the long id still opens its place and the address then reads the new way; an eruv's `?place=eruv:…` is unchanged. The editor's step said the long id until later the same day (below).
- **The slide on Back is the site's own, and stays for now (the owner, Dec 30).** The owner asked what best practice is ("I just want best practice. I don't need to reinvent anything that hasn't already been done"; "I don't want to ask this question and keep getting different answers"). Claude's answer, which doesn't change unless the browser or React come to name a Back: going in slides by the browser's own feature; Back does not slide, and Next's guide says so; the slide on the site's own ‹ (`backReveal.ts`, about 60 lines, and the home's since September) is hand-made, the one thing in the page motion that is. Claude recommended taking it out. **The owner, knowing that: "let's keep it for now."** Not to be taken out, or widened, without the owner. A place rising in the Map's sheet is two keyframes of ours, also kept. Why this needed saying: it was built on Dec 29 and widened on Dec 30 before anyone checked what the platform gives for Back.
- **The browser tests ran out of one visitor's allowance between them (found and FIXED Dec 30).** `e2e/search-lands.spec.ts` "a zman: the times page, with the time asked for picked out" failed in two of seven whole-suite runs with the page reading "Zmanim are unavailable right now". Claude first wrote that the times service hadn't answered; the test's own recording says otherwise: the site's rate limit answered **429**. Every test's browser comes from the one machine with no address of its own, so some six hundred tests shared one visitor's 120 zmanim requests a minute. Not something a visitor meets: each has their own. The tests' server now counts nothing (`RATE_LIMIT=off`, set in `playwright.config.ts`; ignored on the live site, whatever is set there; `rateLimit.test.ts`). Not changed: a visitor who is refused sees "unavailable" until they reload, with no retry.
- **One editor for a place, named readably (BUILT Dec 30, the owner: "let's do all three").** (a) The editor's step in the address says the place by its name (`?editing=bar-bomb-n-fb212e~listing`), on the Map and on the place's page; a link with the long id still opens it. (b) A link that asks to edit a place (`?form=edit`, `?form=report`: old bookmarks, the admin's older reports; nothing on the site makes them now) is sent on by the proxy to the place's own editor (`src/lib/editLink.ts`). It had opened a second editor over the place, a half sheet on a phone and a dialog on a computer, with the same form in it; that one is deleted from `FindResources.tsx` with its Turnstile and its states. "Edit it yourself" from the page's own Tell us opens the place's own editor. `e2e/edit-link.spec.ts`. **Left with nothing to stand on:** `Sheet.tsx`'s handling of a half sheet with boxes to type in (opens at half, a tap in a box takes it to full, lifts before it scrolls, Send in its foot). Its only screen was that second editor, and its three browser tests went with it; the home title's sheet is the one half sheet left and has no boxes. To take out of `Sheet.tsx`, or keep for a screen that needs it: not decided.
- **Pull request 567's first run failed on GitHub's side, not on the code (Dec 30).** "Form submission" stopped while fetching its browser image (`docker: failed to copy ... connection reset by peer`); the suite passes here, 1 of 1.
- **The phone's slides, on the browser's own where they can be (BUILT Dec 30, `claude/one-address-slides-map-sheet`, pushed, no pull request).** Going in is the browser's page transition (React's `<ViewTransition>`) for a category, a place and Edit listing alike; `.slide-in-forward`, `.slide-in-back` and `useSlideOnce.ts` are deleted. **Going back could not be moved there, and Claude had expected it could:** the browser's Back carries no name and React draws it at once, outside any transition (watched: a place left by Back played nothing; Next's guide says the same). So Back keeps the mechanism the home had, kept and widened, not replaced: one class (`.reveal-slide-back`) put on the screen being gone back to, when one of the site's own ‹ asked for it (`src/lib/backReveal.ts`, renamed from `homeRevealSignal.ts`; `backOnSite.ts` unchanged). **Changed for the owner to see:** the browser's own Back and an iPhone's edge swipe slide nothing between a place and its list now (the swipe has already shown the move; the old class slid the list in again after it). Timing still in one place. `e2e/place-slide.spec.ts` rewritten. **Not checked on a real iPhone.** Written up in `docs/transitions-proposal.md`.
- **The Map's sheet moves one stop for a flick, and a place rises in it (BUILT Dec 30, the same branch).** (a) The library's own `snapToSequentialPoints` is on the Map's sheet: a quick flick down from all the way up stops part way and not at the bottom, a flick up from the bottom stops part way, and a slow drag still lands on the nearest stop (a long slow pull can still pass the middle). `e2e/map-sheet-flick.spec.ts`, real touches. The modal sheets (`Sheet.tsx`) are not changed. (b) A place rises from the foot of the sheet over the list, from a row or a pin, and goes back down on ✕: one motion on the site's slide timing, no fade (`e2e/map-place-rise.spec.ts`, which was `map-place-fade`). **What was written by hand, and why:** two keyframes on the layer the fade was on. The library moves the sheet, not what is in it; and a view transition is drawn over the whole page, not clipped by the sheet, so a place would have risen from under the tab bar. **Not known:** Google Maps' own sheet was never watched (its phone web page is another screen); the rule is Material's for a bottom sheet. A gentle flick (90px in about 60ms) moved nothing in the Dec 30 measurement, with or without the option, which may have been the test's timing: unsettled, and the library's speed threshold (0.5 px/ms) is not an option. Not checked on a real phone.
- **The half-way sheet doesn't react the way Google Maps' does (Dec 30, the owner): "it seems like the halfway sheet doesn't really react too well. Or at least not the way it works for google maps. I don't want us patching or reinventing anything that I'd imagine already exists but is there a way for you to see or get a feel for how google maps bottom sheet works and see: A) if we should be doing what they're doing B) how we could do that, like if something arleady exists in the lbirary".** And, the same message: do the address and transitions work now, "just so we can have the UI type stuff done and we can fully focus on the watches". Not said what about the half sheet feels off. **Looked into the same day; nothing changed in the code.** Google Maps' app can't be felt from here: its phone web page is another screen (a "View list" bar) and takes no mouse drag. What Google publishes is Material's bottom sheet, whose rule, from Claude's memory of Android's `BottomSheetBehavior` and not read again: a slow release goes to the nearest stop, and a flick moves one stop in its direction, never past the middle one. **Ours, read in the library's code and measured** (a phone-sized Chrome on the seed, synthetic touches on the Map's sheet, a temporary spec since deleted): a released sheet lands on the stop nearest to where the finger left it plus 300px for each px/ms of speed (Base UI's Drawer, `SNAP_VELOCITY_MULTIPLIER`), so a fast flick down from full landed on the lowest stop, past half; a fast flick up from the lowest landed on half; a slow drag up of 120px from the lowest fell back (half is 280px away). **The library has Google's rule as one option, `snapToSequentialPoints`** ("disables velocity-based snap skipping"): with it on, the same fast flick from full landed on half, and everything else landed as before. So A, yes, one stop a flick; B, one prop on the Map's sheet, no code of ours. Not settled: a gentler flick (90px in about 60ms) moved nothing either way in the test, which may be the test's own timing; the library's speed threshold for a flick is fixed at 0.5 px/ms and isn't an option. To be felt on a phone beside Google Maps. For the transitions session.
- **A shul card's note said "Taken off" for weeks nothing was taken from (found and FIXED Dec 30, `claude/card-note-taken-off`).** Lower Merion Synagogue's monthly calendar turned to January; the page was read again and its weeks made anew, with new ids. The card's note read "Posted: This week's schedule, Jan 1 – Jan 2 / Jan 3 – Jan 8 / Jan 8 – Jan 9" and "Taken off: Times for Dec 27 – Jan 2" and "… Jan 3 – Jan 9". Claude took that, in the morning check, for the card dropping that week's times, and told the owner so; read from what the card would save (live, read only), it took nothing off, and the owner approved it. The note counted a week as posted whenever its id was new, and as taken off whenever its id was missing, though a new week stood on the same days (`scheduleProposal`). Now a week is posted when what it says is new, and taken off only when nothing proposed of its kind stands on any of its days for the same part. A holiday's schedule dropped under a week that stays is still taken off. Two tests from that case, with made-up times, both red against the code before. The same lines go in the nightly email.
- **A place tapped in the Map's sheet could rise, as Google Maps does (Dec 30, the owner): "seems like google maps has similar functionlity but it slides up when you click a place within the bottom sheet. Should we do that?"** A question, not a decision. Claude's view changed with it: yes. The case against a slide from the side was that it pairs with a ‹; a rise pairs with ✕ and with a sheet, so it fits what the Map's sheet already is, and it is one motion for a place from a row and from a pin. To do with the rest of the transitions, on the waiting card, and to be watched on a phone beside Google Maps first: Claude has not looked at Google Maps for this and is going by the owner's description.
- **Two questions on the phone's sheets (Dec 30, the owner, while the Kosher page was being built); questions, not decisions.** (1) "should the listing map sheet come from the side if it's coming from clicking a listing on the list of the map bottom sheet?" Today a place replaces the list in the Map's sheet with a cross-fade, from a pin or from a row alike. Claude's view: keep the cross-fade. A slide from the side goes with a ‹ that slides it back; the Map's sheet closes a place with ✕, as Apple Maps does, and a place there swaps in without a side push (from memory of the owner's Dec 29 screenshots, not looked at again). If a row's place should feel like going deeper, the pair to change is both: a side push and a ‹. (2) "If you filter things and then close like you don't click that big blue button should that save the filters you did or no". Read in the code: Filters applies each choice as it's made, and the blue button ("Show 12 places") only closes; so closing any other way keeps the filters, today. Claude's view: that is the usual way where the button counts results (the list behind is already filtered, and the button says so); throwing choices away on close belongs to a sheet whose button says Apply. Nothing to change. **The owner's own list of what's next, the same message:** the watch next steps, then finishing the transitions and the address fix.
- **A list should give as much about each place as it has (Dec 30, the owner, on the one list reader raising no card when a list's Meat or Dairy differs from the guide's): "this feels important, no? Aren't we trying to have each category get as much about each place on its own as possible?"** An idea, not a decision. Read in the code that day: the one reader does read a list's Meat, Dairy or Parve, puts it on a new place's draft, and fills it in on a place the guide has where the guide has none. What it doesn't do is raise a card when the list says one and the guide says another; Keystone-K's old reader did. **Measured and BUILT Dec 30 (`claude/list-readers-out`; the owner: "Yes, measure and build").** Measured first, on Keystone-K's and Mekor's pages as they are, against what the code written for each page reads (no AI): wherever both gave a type they agreed (20 of 20 and 5 of 5, the same on a second reading), and the reader gave four on Mekor's that the old code missed, all four written on the page. Two faults found: it took no "Glatt Kosher" for Meat (seven places silent), and read "Deli – Glatt Kosher / Bakery – Pareve" as Parve alone. Built: Glatt counts as Meat in a list's words, so that row names two and says neither; and a place that says the list's certifier and another type than the list's gets a card ("…’s list says this place is Meat, and the guide says Dairy", Approving changes it; turned down, it isn't asked again). No card where the guide's several types include the list's. After: 25 of 25 and 7 of 7 agree, none wrong. (A row that named two or three types was still silent at that point, 17 on Keystone-K's; see below.) The list exam after: 368 of 378 names, none invented, 4 of 4 whole; every name lacking is a row left out as not a place to go (it was 375 before that rule). The list reader's version is raised to 2, so **the night after this is deployed every list is read once more**. Compared by name with live's listings (read only): Philly would get no such card that night (16 Keystone-K places with a type from the list, all the same as the guide's). Two tests, both red against the code before. **Then every type a row names, the same day (the owner, on a row of several saying nothing: "should this be true?", then "Yes, measure and build").** Philly's Food Type holds several (read from live: 13 restaurants say two or three). The reader is asked for each of Meat, Dairy and Parve a place is, and code keeps them only when the page's own words for the place name the same ones, no more and no fewer; a page whose field holds one choice is given nothing for a place of several. A card where the list names one the guide lacks, proposing the list's set. Measured twice on Keystone-K's and Mekor's pages against the old code's sets: identical wherever both speak (35 of 35 and 36 of 36 on Keystone-K's, up from 25; 7 of 7 on Mekor's), and three right ones the old code lacked ("Dairy is Cholov Stam; meat is Glatt Kosher"). Silent where the old code spoke, 6 or 7 rows, each read by hand: two supermarkets whose bakery alone is pareve, a pretzel shop ("Pretzels only"), one written in Hebrew, one that says only "Cholov Yisroel", and two whose words name three while the reader gave two. List exam after: 369 of 378, none invented, no place to go left out. By name against live's listings: Philly's first night would bring no card that changes a type, and one that sets one where the guide has none. Three tests red with the one-type rule put back.
- **The Map is a full-screen layer from its first moment (found and FIXED Dec 29, PR 561).** Its page faded in like every other, and while an ancestor animates, a `fixed` thing inside it is laid out and layered inside that ancestor: for the fade's 180ms the Map was a smaller box under the site's header, whose buttons could be reached through it. Two tests look in that moment (`tell-us.spec.ts` "the Map has no Tell us on a computer", `tap-targets.spec.ts` "the map's chips take a fingertip"); they failed 12 of 16 here and one failed PR 561's checks. **Claude first wrote this was not from the sheet work, which was wrong:** the two commits compared were both on that branch. Main passed 16 of 16; the commit that made the phone Map one sheet began it, by making the Map's code a little slower to arrive than the fade, though the fade itself was the fault and is older. The Map's page no longer fades. `e2e/map-first-moment.spec.ts` reads its first frames, red with the fade back (2 of 2); the two tests 16 of 16 after. **Seen in CI only, not looked into:** on Linux, where a scrollbar takes 15px, the computer Map's first dozen frames end 15px short of the page's right edge and then fill it (top 0 and nothing animating throughout). A Mac shows none of it. The first-moment test checks the top edge and the animation, not the right.
- **A place has two addresses on a category, and should have one (the owner, Dec 29): "why do we have different urls I'm confused"; "how does this not cause alarm bells for you".** Read from the address bar that night: a place tapped in a category's list is `/philly/cemetery?item=<long id>`, on a phone and a computer; the same place from search (and its own link) is `/philly/grocery/trader-joe-s-cc1812`; on the Map it is `/philly/map?place=<id>`, which is the Map with a place picked and a different screen. On a phone the first two are the same screen under two addresses. The far-down Food place that opens the old sheet is a symptom of the first kind opened cold. Claude's recommendation, not built and not started: one address, the place's own, written when a row is tapped; an old `?item=` link sent on to it; then the old sheet file has no use left. It is routing work, so it gets the whole browser suite and its own branch. **Read the same night, nothing built (branch `claude/one-address` exists, empty):** a tapped row writes `?item=` with the browser's own `pushState` and no navigation (`FindResourcesConnected`'s `setParams`), so the place opens in place at once; eight places write `?item=` (the list, three home rows for an eruv, the site's own category links) and six read it straight from the address bar. Writing the place's own path there instead looks like a small change and isn't: the page decides it has been left by comparing the address bar's path with its own (the Dec 24 fix, for a page kept alive writing over the next one's address), and a place's own path under the same category is exactly what it would then mistake for itself. Getting round that is one more special case on code that already carries fixes from Nov 17, 18, 19 and Dec 24. The way without a special case is structural: tapping a row is a real navigation to the place's own page, with the category's screen kept in a layout the two addresses share so the list stays where it was. That is a day's work in routing, to be measured first (how fast a tap answers, whether Back lands on the row), not an evening's. **BUILT Dec 30 (`claude/one-address-slides-map-sheet`, pushed, no pull request).** A place on a category has one address, its own readable one (`/philly/restaurant/dottie-s-donuts-f52e19`), on a phone and a computer, and nothing on the site writes `?item=` any more. **How:** the category's screen is drawn by a layout the category's address and its places' addresses share (`src/app/[community]/[slug]/layout.tsx`) and reads which place is open from the address (`SlugScreen`, `useSelectedLayoutSegment`); each row is a real link to its place (`GenericListingCard`'s `href`), so a tap is a navigation through Next's router and Back, Forward and a reload need nothing of their own. The pages under the layout add only their title, their 404 and their structured data. Gone with it: `rowExpanded.ts`, each row's own open-or-shut state, the page's listening for Back to close a place, and the Dec 24 and Nov 17 to 19 special cases that kept `?item=` right. **Old links:** `/philly/cemetery?item=<id>` is sent to the place's own address by a 308 from the proxy, the rest of its search along (`bareListingLink.ts`), and by the page itself where the proxy's lookup fails or the link is met inside the site; an eruv's older id (`?item=center-city`) too. The home's eruv rows and Right now's places link to the place's own address. **Measured before and after** (a production build on the seed, a phone-sized Chrome and a computer's, the same row five times). Phone: the place first drawn about 0.04s after the tap before and about 0.1s after (0.09 to 0.14 over three runs); at rest about 0.40s before and 0.47s after, most of it the slide's 0.35s. Computer: about 0.03s before, about 0.11s after. Back lands on the tapped row at the same place on the screen, before and after (216px from the top both times). A reload of a place's address shows the place. On a computer the list and the map beside it are the same ones after a place opens, not built again (`e2e/one-address.spec.ts` marks them and finds the marks). **The tap doesn't wait on the server.** As first built it did (with every answer held back half a second, 0.6s to the place), because the place's page read its address before anything. The place's page is now instant in the way About is (it reads its address only inside a boundary, with nothing to show in its place), so with the server held back the place is drawn in 0.16s; a browser test holds every answer back and the place still opens, red 2 of 2 with the old page put back. What a list fetches ahead for this: one shell of a place's page (about 6 KB) for the whole list, and about 0.7 KB for each of the first few rows; a row's own page is fetched when a finger or pointer rests on it. **Stepping ‹ › from one place to the next** shows the next at once, ahead of the address (React's `useOptimistic`), after five quick presses went one place on. **Deleted:** `src/components/resources/MobileSheet.tsx` and its tests (1,639 lines), and what only it used (`BodyPortal`, `useKeyboardCover`, `listingOnward`, `whenLoadedAndIdle`, `LISTING_BUTTONS`). **Found on the way:** a shul opened from the minyan board kept the board's own day box open under the shul's (both read `?sheet=minyan/…`, and the board is still there under the place now); the board's box is drawn only while the board is. **Not done:** the Map's `?place=<id>` is still the long id. It is not cheap: four places read it straight from the address and compare it with an id, and an area's id shares it (`?place=eruv:…`); each would have to look the place up by name, and old links by id kept working. **Not checked:** on a real phone; and a tap on a row in the moment before the page has come alive is a plain link (a whole new page, right but slower). **Different from before on purpose:** a link that opens Edit (`?form=edit`) is on the place's own address and closes back to the place, not the list. **Unit tests** 9,814 pass; **browser suite** 596 of 596 on this; tests rewritten where they looked for `?item=`.
- **Edit listing in the Map's sheet doesn't look great (the owner, Dec 29, on the preview): "I don't think the edit in map looks great, but I think that's fine for now."** Not said what is off. Built that night as the place turning into its editor in the same sheet (all the way up, one ‹, Send pinned).
- **The phone Map's bottom sheet may scroll oddly (Dec 28, the owner): "is there something off with the scroll on the mobile version? the bottom sheet specifically. or is it normal", and "this is in general, not from the change here".** Not looked at yet: Claude asked what it does (the list not scrolling, the sheet jumping, the map moving underneath). Waiting on that or a recording.
- **People get stuck on the computer Map (Dec 28, the owner): "a lot of people get confused by map on desktop because they can't figure out how to get back."** Then: "should it not start full screen? Should it go full screen but have that back button next to the search like we do when we click a listing? open to ideas", and "Draw it". **Drawn Dec 28, not built** (canvas "Leaving the Map on a computer", https://claude.ai/artifact/TQpvzkBGDVYFyHf1jxzTp1; boards made by changing the real page in a browser and photographing it): T1 to T3 today (the only way out is "Close map", a bare X in the top-right corner; a place open has a back arrow in the search box, "Back to results"); A1, A2 a back arrow always in the search box, no X; C1 to C3 the site's own left menu stays, no X. Found in the code while drawing: option A was the screen until Oct 15, when a Back beside the search was replaced by the corner X because it "read as close this panel" (`DesktopMapChrome.tsx`). Claude first recommended A, then C on finding that; C's cost is width (C3, a 1100px window). **The owner, Dec 28: "Build C". BUILT Dec 28** (`claude/map-keeps-menu`): the Map page on a computer starts at the side column's right edge (`mapShellClass`'s `besideMenu`) and "Close map" is gone; a boxed map expanded to fullscreen (the admin's preview) still covers the window; the phone is untouched. This changes Oct 15's full-window Map. Built screens photographed beside C1 to C3 at 1440, 1280, 1100 and 1024 wide. Left as they were: Escape still leaves the Map (a step at a time); the list still starts closed at every width, so nothing new was needed for a narrow window, though at 1024 with the list open only Filters and the arrow fit before Set location. Not built, only mentioned: a button to fill the window.
- **The readers are for the admin's ease, whether or not they ever write on their own (Dec 28, the owner, at the day's end; a view, not a decision):** "I'm not sure if we'll ever fully get to a point where it can go straight to the site, but I think all of this is necessary anyway to make the life of the admin easy. I feel like that's the only way we'd be able to actually get admins." Bears on step 5 (trust earned).
- **Two small things from the owner (Dec 28, "lmk if this is for now or not"), in their words.** (1) *Computer home, the middle column:* "At the bottom of middle desktop should we say show all open now or something? That way it's one deduction and it just opens more on this page. No thinking page. If they want to think they have both sides of the page to do real thinking paths." A question about what visitors see, not a decision. (2) *A bug, on a phone:* "Set location on mobile. When I search a location I can't scroll but my keyboard is definitely blocking some listings. Show what door dash does. I'm sure we could copy that." Claude's answer that day: both are for now, being small and nothing to do with the readers that tonight's run is settling; the second is a bug, to be fixed with a test in a real browser; the first to be looked at on the screen before answering. DoorDash's screen is to be matched from the owner's screenshot, never from memory. **(2) fixed the same day, on `claude/two-small-fixes`, not merged:** a sheet leaves room under its content for what an iPhone's keyboard covers (`useKeyboardCover.ts`, in the one `MobileSheet`, so every sheet has it), and its last rows can be scrolled above the keys, as in the owner's screenshot of a delivery app's address sheet, where the list still scrolls. Why it didn't: an iPhone's keyboard comes up over the page, which keeps its height, so a list that fits the screen had nothing to scroll. A browser test stands in the visual viewport and checks the real layout (`e2e/location-keyboard.spec.ts`; fails on the old sheet). **Not seen on a real phone: that is the owner's to try on the preview.** **(1) looked at on dev, not changed:** the computer home's middle column is ten rows of what is open and which minyan is next, and ends with two pills, "All 41 open in Food" and "All 21 open in Grocery", each going to another page; the Right now box beside it has the same two as its first rows. Claude's view: the owner is right, one button that brings more rows in place ("Show more", ten at a time) and no pills, since the box beside it already has them. The owner's to say yes to, as it is what visitors see. **Built the same day (the owner: "Build it"), on `claude/two-small-fixes`, not merged; the computer home only, since the phone home has no feed (Claude had said it shared one, without looking).** The middle column ends with one button, "Show more", which brings ten more rows in under the ones there (`feedRest`, `FEED_MORE_STEP`): the open places, minyanim left today and events this week that the first rows left out, mixed the same way; the first rows don't move. At the end it says "That's it for now". The buttons to other pages are gone ("All 41 open in Food", "All minyanim today", "All events"); Right now beside it and the menu have those. How far it was opened is kept for the visit, so Back from a place far down returns to a feed that long; a reload keeps it too. On dev: 10 rows, then 20, and 65 after six taps. Unit tests for the rows and the keeping; a browser test for Show more and Back (`e2e/home-feed-more.spec.ts`). `feedMore`, which counted what was left for the old buttons, is deleted.
- **Name the set-up steps as things to do (Dec 28, the owner, on boards V1 and V2; "just a thought"): "What if it's called Create the categories you want or something, and then with places we can say add palces and there we can have the places found and places to add".** An idea, not a decision. Claude's view that day: better than V's names. A checklist reads as tasks, and one "Add places" step that holds both what was found and adding your own makes it plain the found ones are a start. Two things Claude would keep: "Choose" over "Create" for categories, since they are ready-made and choosing keeps communities alike (the owner, Nov 5), and the count of what was found on the row. Also that the admin's own word today is "category", which the V boards changed to "pages" without reason. **Drawn the same day (the owner: "Draw them"), not built:** boards W1 to W4, a third row on the same canvas. W1: the four steps as tasks ("Choose your categories · Synagogues, Food and Mikvahs are ready", "Add places · 41 found for you", Your logo, A second admin). W2: Choose your categories, a switch each, those with places found already on. W3 (W4 on a phone): Add places, "Found for you" (a certifier offered, then a row for each kind) and under it "Not here?" with "Add your own", a box for a name, a link or a list. Today's category screen and Add box were not photographed for these; the box is drawn from what the Add box takes. **W3 and W4 changed that evening, on the owner's questions ("is it clear what a list means?", "should add be a button that goes to the add we have in places?"; "Update the boards"):** the box is gone, and under "Not here?" is one row, "Add a place", which opens the Add box Places already has, so there is one Add box and Back returns to set-up; the certifier's button says "Add its 9 places", where it said "Use its list". "A list" was Claude's word, not the site's: the Add box says "A website, a Google Maps link, or a name" and works out for itself that a website is a list. **Redrawn once more that evening (the owner: "can we see the 9 places found", "are those 9 in food?"; "Redraw them"):** the certifier's card is gone from Add places. Its places are the Food row ("Food · 9 · From Vaad Hakehilloth of Memphis"), which opens like any other kind: board W5, the nine with ticks under the certifier's name, "Add 9 to the guide", and one link, "Not our certifier". So every row on Add places is a kind and opens the same way, and saying yes to a certifier is adding its places. The counts on W1 and W2 follow (27 found; Food 9). The first version's numbers didn't hang together (Food 23 beside a certifier of 9 not yet accepted); the food places on W5 are invented names. "3 more" on W5 and "6 more" on U3 are the drawing cut short, not the design: when it is built, every place found shows, since the button adds them all (the owner asked, and said not to redraw it: "I get it"). **Approved and BUILT Dec 31** (boards W1 to W5, `claude/set-up-a-city`).
- **The Map's list rows hover like a category page's (Dec 28, the owner: "the map sheet seems to do a different hover than the category landing pages").** They did: the Map's row stayed white and its name turned blue; a page's row tints grey and its name stays. **Fixed Dec 28** (`claude/map-row-hover`): both take one shared `ROW_HOVER` (`rowHover.ts`). Measured in a browser: both rows white at rest and the same grey under the mouse.
- **Pushing a place's sheet down on the phone Map brings the list back up (Dec 28, the owner): "when a listing is open on half sheet and i push that sheet down it comes back up wiht the list"; "is that what we want it to do?"** As built Dec 14, the list sheet keeps its height under a place and returns as it was, so one opened from a half-height list returns to a half-height list. Claude's view: pushing down asks for the map, so the list should come back lowered; Back should return it as it was. **The owner, Dec 28: "yes". BUILT Dec 28** (`claude/sheet-smoothness`): the shared sheet says when it was pushed down (`onPushedDown`), and the Map then lowers its list; Escape, a tap outside and Back bring the list back as it was. The same night the owner saw the returning list "go up and down very quickly": its slide up raced its shrink, and its top rose 41px past where it ends (recorded frame by frame). It takes its new height unseen now and only slides; recorded again, it goes straight there. **The hitch, measured the same night** (the owner: "there's a hitch in it going down. Is that because each thing is now a new uri"): no request is made, so not a reload; as the place's sheet closes, the site steps back in history, rewrites the address and redraws the Map in one task, 77ms at full speed and 249ms with the processor slowed 4 times, and the sheet closes by shrinking its height, which that task freezes. Same fix as the drag: slide the sheet. Not built (a copy of the measuring script is in `.pwtmp/close-measure.spec.ts.txt`).
- **The phone feels less smooth than an app (Dec 28, the owner, after asking about the Map's bottom sheet): "it's a bit laggy or just not so smooth. idk if that's because it's not an app or what but it feels a bit off... maybe the website in genral".** Not measured. Found in the code, Claude's reading: the Map's sheet is moved by changing its height on every finger movement (`MobileNearbySheet.tsx`, `dragHeight` in React state, `height` animated), which makes the browser lay the whole list out again each frame; apps and smooth web sheets slide by `transform`, which doesn't. Live INP was 150ms on the one reading (Nov 17–24). **Measured Dec 28** (the owner: "Measure it"; a production build on the seed, a phone-sized Chrome, 137 rows in the list, the handle dragged up and down four times; a copy of the script is in `.pwtmp/sheet-measure.spec.ts.txt`, not committed). At full speed all three ways hold 60 frames a second. With the processor slowed 4 times: today's drag 32 frames a second, 22% of frames over 50ms, worst 183ms; the same travel by height written straight to the sheet, without React, 59 a second and none late; slid by transform, 59 and none late. Slowed 6 times: today 19 a second, 30% over 50ms, worst 333ms; by height without React 49 a second, 3% over 50ms; slid 59 and none late. **Claude's reading was half wrong:** layout is cheap (under 10ms a second each way). The cost is script, about 0.5s of every second: each finger movement sets React state, and the whole sheet, list included, renders again. So the fix is to move the sheet without rendering (write the position straight to it, and slide it), keeping React for where it lands. Not built. **The owner, Dec 28: "is that what apps or normal sites have or is this a patch on a patch", then "Write the plan".** The plan is `docs/one-sheet-plan.md`: one sheet for every screen, moved by `transform` without rendering, a library (Base UI's Drawer first) or our own decided by a trial on the two hardest cases, then screens moved a few at a time. Nothing in it is built or decided past its first step. **Step 1 started Dec 28** (the owner: "Open PR, start trial"; `claude/sheet-trial`, not for merging): Base UI's Drawer does the Map's never-closing list and a place over it, and dragging holds 60 frames a second slowed 4 times where today's holds 32. Tried the same night and passing: a place as an entry in the address (Back, Forward, reload), an editor over a place sized to its contents, a field; the library's chunk is 34.9 KB gzipped at most. Left: the phone's own keyboard and a real phone, on a preview of that branch. The plan has it all. The owner on the trial on their phone: "yeah this feels great"; "keep two sheets"; "Start now". **Started Dec 28** (`claude/one-sheet`): the site's sheet on the library (`Sheet.tsx`, loaded when one first opens), with Go to moved onto it and a browser check that dragging a sheet renders nothing. Dec 29: both Filters sheets and the home title's moved too (four of sixteen). The plan lists what's built, what's next, and which of the old sheet's options are carried.
  **Dec 29, the owner tried PR 558's four screens on a phone ("the scroll feels nice") and found two things, both built into 558 ("Add both"):** a half sheet's content scrolled in place where the old sheet was pulled up first (now pulled up first, by holding the content still until the library says it is full); and the Map's Filters needed scrolling to reach its blue button where a category page's didn't (now one pinned foot on the sheet, used by both, on phone and computer). Details and tests in `docs/one-sheet-plan.md`.
  **Dec 29, after PR 558 merged: Set location, Tell us and Add are on the new sheet (`claude/sheets-keyboard`, pushed, no pull request).** Seven of sixteen. The keyboard is the library's for every sheet. Two things a photograph caught and tests now hold: half is half the screen whatever the sheet holds, and a tap in a box at half takes it to full. **For the owner's phone, with the keys up:** Set location's list scrolls above the keys; Tell us's box stays in view; Add's box at half (if it is usable there without going to full, the eight lines that take it to full come out). The owner, the same day: "just checking that we're not patching" and "I can't imagine anything we want hasn't been done before so I assume we can use what's there": the rule for this work is the library's way first, its docs and code read before anything of ours is written, and anything it really lacks named to the owner first.
  **Dec 29, later (`claude/sheets-keyboard`, pushed, no pull request): fifteen of sixteen screens are on the new sheet; a place's sheet and the Map's list are left.** With them, from the owner trying the previews: both Filters open as tall as what they hold ("Yes, change them"); Send is pinned to the foot on the box editor and Edit listing's sheet ("Yes, do both"); every Add opens the Tell us box, search's "how do I add a restaurant" and `?form=create` links included, and the older add form is deleted ("Yes, do it"). Whole browser suite 573 of 573, admin suite 72 of 72, unit suite passing. **Waiting on the owner:** Edit listing on a phone's listing page has two Backs ("‹ Grocery" over "‹ Edit listing") and its Send ends the page under the tab bar; proposed as one header and a pinned Send, not built. **Open, Claude's:** a sheet with unsent changes closes on a stray tap outside; "Discard changes?" is the standard, not built. Details in `docs/one-sheet-plan.md`.
  **Dec 29, evening, the same branch:** Edit listing on a phone's listing page is one header with one Back, Send pinned and the tab bar aside ("Yes, build both"); every sheet has the handle and pulls down by what it holds (the owner found some did and some didn't; not on purpose). **The owner, the same evening, to come back to:** not sure about Filters and the box editor opening tall; "a lot of the things we have just spawn. like they don't ease in the way apps do" (an idea, not started; Safari has had page transitions for over a year, so the old "not possible on Safari" is out of date; unchecked against Shtetly, which Claude can't see); and "Idk if any of this is worth it. maybe just perfectionism distraction and we should stay focused on the real product of the watches". Agreed: finish what's in motion, then reassess; the watches are next in the morning. **Waiting on the owner:** whether the Map becomes one sheet (a place takes the list's spot, ✕ back to the list), which reverses Dec 28's "keep two sheets"; the owner raised it on finding a place opened from the list has no visible way back.
  **Dec 29, night, the same branch:** the Map is one sheet ("got it, let's make the map one sheet"). Then, with Apple Maps open beside it: the Edit listing header keeps Set location and Tell us ("Put them back"); a sheet is one grey in dark mode whatever it holds, its boxes a step lighter; ✕ on a place returns the sheet to where it was (the map after a pin); Edit listing on the Map turns the place into its editor in the same sheet, all the way up, one ‹, Send pinned; a box's Edit stays a small sheet over it with our worded Send. Details and what is unchecked in `docs/one-sheet-plan.md`. **Screens that ease in (`docs/transitions-proposal.md`): the owner, Dec 29, on its first step: "yes this is big".** The trial is the branch `claude/ios-slide-trial` (pushed, no pull request, never to merge as it stands): the iPhone switch-off is out there alone, for the owner to try Home, a category and back a few dozen times on a real iPhone, in Safari and from the home screen icon. Three unit tests that assert the switch-off fail on that branch, as they should. **The owner tried it, Dec 29: nothing froze, and nothing slid ("Just see it appear").** The proposal's main finding was wrong: the slide runs on no phone, because nothing names a move "nav-forward" since the home was rebuilt in October and Back uses the browser's own; watched on a test phone, which Claude had not done before writing it. The correction is at the top of the proposal. The trial branch is moot. **Wired up again the same night ("Wire it up"), branch `claude/slide-again`, pushed, no pull request:** a category slides in from the home's tiles and Right now rows on a phone, the home slides back in on Back, the iPhone switch-off is out, and `e2e/slide.spec.ts` watches the animation run. **The owner tried it on the iPhone, Dec 29: "slides and didn't freeze but I think it might have frozen clicking the you tab but not sure. I had an issue clicking that after going back and forth. but haven't seen it again. but definitely remember that used ot be an issue so flagging".** So: it slides, and no freeze of the kind September had; one tap on the You tab after going back and forth may not have taken, once, not seen again. Tried on a test phone in two browser engines, Chromium and the iPhone's (WebKit): in and out of a category twice, quickly, then You, twelve times each at different moments after the slide. Every tap landed, 12 of 12 in each. But You sometimes took 0.6 to 0.8 seconds to open after a slide, with nothing on screen to say the tap was taken, which may be what it was. Not proven. **The same night the owner found the first sheet of a visit pops in with no rise** ("the first time I click filter it just kind of appears. after that it comes up from the bottom"): a sheet's code is fetched on first use, so it arrived already open. FIXED on the same branch: a sheet is drawn closed for its first moment and then opened (`e2e/sheet-first-open.spec.ts`, which read a rise of 0px without the fix). **Also that night, same branch:** a place fades in and out over the Map's list ("it might pop up instead of transition"; `e2e/map-place-fade.spec.ts`); and, asked for the same night ("i'd love to do this too if we could do it tonight"; "that way we just have url and watch stuff next"), a place slides in from its list and the list back, and Edit listing slides in and the place back, on a phone (`e2e/place-slide.spec.ts`). Each test red on the old code. **Next, as the owner put it: one address for a place, and the watches.** **The owner on the preview, late Dec 29:** "1. when I go to map I see the bottom sheet going down 2. also clicking on a listing seems to be rushed, but I'm not sure I'm hitting on it exactly 3. when I go to the cawtegory landing page for hte second time the movement of search bar lags behind the listings"; "I don't know what's best but that we could take from what the apps do like whatsapp or whatever. Like it seems like whatsapp back goes a bit quicker than entering a page, but that's just random analysis that may not be right"; "also I downloaded to the homescreen and now it goes super slow". (Idea, the owner's: take the slide's timing and feel from WhatsApp, measured, not guessed.) **Of those, fixed the same night:** (1) the Map's sheet is put at its rest unseen for its first two frames (it had been seen gliding down since the Map's fade came off that day; `e2e/map-sheet-arrives.spec.ts`); (3) each slide plays once and comes off its screen (`useSlideOnce`): the list's slide back had been left on, and played again from the left whenever its page was shown again. Both tests red on the code before. **Not changed:** (2) "rushed", which waits on measuring a real app. **On "slow on first clicks" (the owner: pages take long to appear after a tap):** timed from this Mac against that night's preview, a page's first request took 0.2 to 1.9 seconds and its repeats about 0.1; every push makes a new preview with nothing warm, there were about ten that night, and a home screen icon starts with nothing saved. Likely that, not proven on the owner's phone; the slide also adds its 0.4 seconds after the page is ready. **Measured after the owner said "I don't remember it being this slow before": it was slower, by the slide.** On a test phone with no network, a tap to the place being fully there took about 0.07s on main and 0.47s with the slide (400ms on ease-in-out, fading in). **Retuned that night ("Retune tonight")** to what the toolkits that copy an iPhone's push publish (React Navigation, Ionic; Apple publishes none): 350ms, most of the way in the first tenth of a second, the arriving screen solid from its first frame, one timing for every slide (`--slide-time`, `--slide-ease` in `globals.css`). A place is nine tenths in and solid about 0.2s after the tap, from about 0.39s; fully at rest about 0.41s, from 0.47s. **Agreed for later, with the one-address work:** the place and Edit listing slides are hand-made classes, and should run on the browser's own View Transitions through React, as the home and a category do, which also moves both screens together. No library is to be added for this. **Still on the old sheet:** a far-down Food `?item=` link on a phone (a fault). Not the search screen's place, as first written: looked at in a browser Dec 29 after the owner asked, it opens the place's page.
  **Dec 29, about 1 pm (Claude had been saying "tonight"; it was midday): the owner decided the Map becomes one sheet ("got it, let's make the map one sheet")**, reversing Dec 28's "keep two sheets" and Dec 13's "Yes, full sheet" for a place on the Map: the list never closes, a place takes its spot, and an ✕ puts the list back where it was (one ✕ however the place was opened; the other sheets have none because pulling them down closes them, and this one can't be closed). Being built on `claude/sheets-keyboard`. **Next after it, the owner's ask, design only, no code:** "Can we design what the app like transitions would look like for this site ... seeing what the effort would be and what the right thing would be to mimic the apps?" A short proposal: what apps do (step in from the right, Back the other way, tabs don't slide, sheets come up), which of our screens is which, what the browser's View Transitions give and don't (checked in its docs and on a real iPhone), and the cost and risk for each piece.
  **Dec 29, afternoon, built while the owner was out (`claude/sheets-keyboard`): the phone's Map is one sheet**, with a place in the list's spot and one ✕; the stopgap and the hand-written dragging are gone. Details and tests in `docs/one-sheet-plan.md`. What's left on the old sheet is a place opened from a listing card on a phone: from the phone's search screen (a screen still to move, or to make the place's page, as a list's places are), and, a fault found on the way, a Food place far down the list opened by an `?item=` link, which comes up as a sheet where every other place is a page. Both written up in the plan, neither changed. **And the transitions design, no code: `docs/transitions-proposal.md`.** Its finding: the app-style slide between the home and a category was built Sep 9 and switched off on iPhones on Sep 10 for a React bug that crashed them (facebook/react#35336); that bug was fixed in December 2025 and the switch-off was never revisited, which is why nothing eases on the owner's iPhone. First step proposed: take the switch-off out on a preview and try it on the owner's iPhone, nothing else.
- **On the "Setting up a city" drawing, thinking aloud (Dec 28, the owner: "I'm not saying this as what we should do but more asking questions"):** liked a simple step guide that isn't overwhelming; asked whether to tell a new admin about the categories they can add; and of the places, whether it is clear that these are what the website found, and that the admin could and should add more of their own. Questions, not decisions. Claude's answers that day: yes to a row for more pages (the drawing dropped today's "Your first category" row without saying what was lost, and a quarter of a guide is kinds no source names); "Your places" doesn't say who found them, so name it "Places we found"; and nothing on the boards says more can be added, so end the list with "Add one we missed". **Drawn the same day (the owner: "Draw them"), not built:** boards V1, V2 and V4 on the same canvas, under the first set, which stays for comparing. V1: Set up your guide has four rows, "Places we found · 41" first and "More pages · Hotels, schools, groups" second. V2 (V4 on a phone): the screen is titled "Places we found" and its list ends with "Add one we missed". U3, one kind opened, is unchanged. **Approved and BUILT Dec 31** (boards W1 to W5, `claude/set-up-a-city`).
- **Have the finder do what Claude would do if asked (Dec 28, the owner): "How would you go about finding shuls if I just asked you find me a shul in atlanta with a 7am minyan or something. Like can we just mimick what you would do or si that a bad idea".** An idea, not a decision. Claude's answer that day: copy the method (search the web, open each shul's own site, read its times), which the site already does in part (the Add box searches the web for a named place); as a way of getting leads it is a fifth net and may catch what no directory has. Not as a source: what an AI remembers or a search returns is a lead, held to the same gate as any other (AI rule 2), and it answers differently each time, so it is for setting a city up once, measured against Philly first. **Measured on Philly the same day (the owner: "Run it"):** two agents, each told only to find the shuls within about 30 miles of Center City as a careful person would, by web search and opening pages, and to mark each as its own site opened, seen in a search, or from memory. **Each found 119; 114 were the same**, 127 between them, so Claude's "a different answer each time" was wrong here (though the two are the same model given the same words, not two independent finders). **All 14 of the guide's shuls were found by both** (Google's places found 13 on Dec 22). Of Google's 90 places from Dec 22, the searches also found 69; most of the 21 they didn't are not shuls (a church, a camp, a "Praying House"). **The searches found 46 that Google's list didn't**, and they are the kinds no directory holds: independent minyanim (Spruce Street, Heymish, Lechu Neranena), Chabad houses, Sephardic congregations. In each try about 66 had their own site opened and 21 to 23 showed davening times on it; one or two came from memory. Each try took about seven minutes and 160 page reads. The matching between lists was by website and name, by a rough rule, so the counts are near, not exact. **So as a way of getting leads it is the strongest single net tried for shuls**, and what it finds still needs the gate: a place on Google or in a directory, and its own site giving times.
- **Claude's (Dec 28), when the owner asked how finding could be made reliable ("It feels like it's out there, just hard to put altogether"): a city's own places point at each other.** A shul's site links its mikvah, its eruv, the local vaad and where to eat, as Mekor Habracha's does for Philly. So a city's local sources may be findable by starting from the shuls Google finds and following their links, with no register and no search. Not tried. A first measure, read only: of the sources we know for Philly and the three rehearsal cities (certifiers' lists, mikvahs, eruvs), how many does some shul's site link to? And agreement between nets (Google, an authority, a place's own site, a person) as the sign of how much is still missing. **Tried the same day (the owner: "Run the test"), read only, by plain requests and no browser (`.pwtmp/snowball.mjs`, scratch):** from each shul's home page and up to eleven of its pages whose links say community, visitors, kosher, mikvah or eruv. **Philly, 12 of 15 shul sites read:** the certifiers' lists, 2 of 3 linked (Keystone-K by three shuls, KCL by one), and the third is a shul's own page (Mekor's); mikvahs 1 of 4; eruvs 2 of 5. It also turned up IKC's own site, which the guide doesn't read. **The rehearsal cities are thin**, three shuls each and one site apiece that answered a plain request: the Five Towns' and Washington's vaads were each linked from that one shul; Memphis's was not; no mikvah was linked in any (0 of 4). So a city's shuls do point to its certifier (found in 3 of 4 cities, twice from a single shul's site) and mostly not to its mikvahs or eruvs. About half the shul sites tried gave nothing to a plain request, so the site's own reader, which draws a page in a browser, would read more. A first run took restaurants for shuls in the Five Towns (a rehearsal page with a times field) and was thrown out.
- **The OU's directory is a reliable source, not an aggregator (Dec 28, the owner, as the step 4 survey ran): "the ou is probably a primry source, not an aggregator. or whatever not primary in that we'll want to check the shul website, but that's reliable".** The owner's view, to carry into the survey's write-up: the OU speaks for its own member shuls as a certifier's list speaks for what it certifies, so it can stand as the second witness that a shul exists; its times still come from the shul's own site. GoDaven stays a lead only (Dec 22).
- **Measure the finder against Shtetly or another aggregator (Dec 28, the owner): "this is also where we can compare with shtetly or some other aggregator site to see how well our finder does".** An idea, not a decision. Claude's answer that day: a good yardstick for how much the finder finds (what an aggregator has that it missed), not for what is true, since an aggregator can be stale. Shtetly's robots file says no to AI readers by name (found Dec 22), so Claude doesn't read it; a person can look at one city by hand, or the comparison uses aggregators that allow reading (GoDaven's does; the OU's directory).
- **Sweep the national sources ahead of any city (Dec 28, the owner): "before running a city test I'd be curious to know if we can do advanced sweeps of things like this so new cities can read from some sources we already have ready."** An idea, not a decision. Claude's answer that day: yes for what is listed nationally (each certifier's own list of what it certifies, the OU's and Young Israel's shul directories, mikvah.org by state, Refuah's hospitals); not for Google, which is asked around a point and so is a city's own. A new city would then take what falls inside its area from a shelf already gathered. First to find out, reading the web only: for each such source, how many it lists and whether it reads plainly.
- **A register of every kosher certifier, gathered once (Dec 28, the owner, on the step 4 proposal): "there are probably only so many certifications in america. I wonder if we (or maybe this is more me) can find them all upfront so when a new community is started we just read from the certifiers that exist. like refuah."** And of shuls: harder, "they just pop up", Google Maps helps, and some places list a lot of shuls. Taken into the proposal the same turn as its part 2, replacing a search made per city; not agreed, since the proposal isn't. Claude's part: a first register can be gathered from agencies' published lists, reading the web only. **The owner also asked whether "not working around a site that says no" is their rule. It isn't: it is Claude's own limit, and the proposal now says so.**
- **Are all the scheduled jobs needed, and the Friday re-read in particular (Dec 28, the owner: "what's the deal with all the jobs. are they all necessary?", and of `shabbos-times`, "should we look into this at some point too?"; left to Claude whether now or later).** An idea, not a decision. Claude's view that day: six of the eight are needed, `read-menus` is idle ("no menus left to read" each night), and `shabbos-times` is the one to question, since it reads shul pages again on Friday afternoons whether or not they changed, which is how Mekor Habracha's two wrong cards came about. **Counted the same day, read only, and it stays as it is.** Claude had it wrong: the job doesn't read a page that hasn't changed. It runs the ordinary page watch each hour of Friday afternoon for the shuls still without this Shabbos, and that watch reads only a page whose fingerprint changed (`shabbosRereadRun.ts`). Since it began on Dec 4 there have been four Fridays; it filed two cards, both Lower Merion's home page posting that Shabbos's times on the Friday (Dec 4 at 2 pm, Dec 11 at noon), both approved, none rejected. The nightly run would have found each at 2 am on Shabbos, after the Friday night times they gave.
- **What is an admin's to see, and what is only how the website works (Dec 28, the owner, thinking aloud on the step 3 drawing): "what things are necessary for an admin and what should just be for superadmin/this is how the webstie works".** An idea, not a decision. Claude's answer that day: an admin needs what changes what they do (what waits for them, whether a place is right, whether a change of theirs will stay); who gave each fact and when is the site owner's. On that view the drawn stickers (S1, S4) aren't needed, and today's place screen stays as it is.
- **The hechsher isn't on a food listing's top line (Dec 27, the owner: "is that on purpose?").** No. On live, Food's Kosher Certification has "Under the name" off (`onCard: false`), set for the rows; an opened listing's top line is built from the same choice (`rowBadgeFields`), so it went from there too: 71 of 74 restaurants have a hechsher and none shows it on its top line. Grocery's was never switched. Board food-top (Dec 12) has it there: "Dairy · IKC · Rittenhouse · 0.5 mi". Also seen: with live's field order the line gives the store type where the board has meat, dairy or parve. **BUILT (the owner: "when it's not on the row it's also not on the listing itself"), on `claude/steady-reading`:** an opened listing's line of facts is its own (`onListingLine`, `cardLines.ts`): every badge with a filter, and anything the admin put on the row. The row's switch takes a field off the row only; the walk list's rows still follow it. The test fails on the old code. Run read-only on live's settings and places, the line holds the hechsher ("Restaurant · IKC"). Not seen on a screen with live's settings: dev's Food page has the switch set otherwise. By the time it was built the owner had switched Kosher Certification back onto the row on live, and Store Type off. **Left alone:** the line leads with the store type where the board has meat, dairy or parve; that follows the order of the page's fields, which on live isn't the order the code expects. **Then rebuilt as one line (Dec 27, on `claude/listing-line`; the owner: "I don't see meat/dairy stuff on listing. Did we hardcode this? I thought it's just that the things will show up on that line", and "neighborhood should be before certification").** One field had been taken for the place's kind, by being the last choice on the page, left off the line and said only where the place had no words of its own; on live's order that field was meat, dairy or parve, so a restaurant with a short description said it nowhere. Now a food listing's line is everything chosen for a listing, in the page's own order, with where it is and how far after the first (`listingLine`): on live's order "Restaurant · Rittenhouse · 0.5 mi · Dairy · IKC". The owner chose the order; the distance straight after the neighbourhood is Claude's view, said as that. **A change to Dec 12's board food-top and Dec 13's board B:** the separate line for the kind, shown when a place has no words of its own, is gone. Seen on the local site, dev's Philly, desktop and phone; dev's fields are in another order, so it reads "Parve · Rittenhouse · 0.3 mi · IKC · Restaurant" there. Not seen in live's order. Other pages are as they were. **Then made one rule for every page (Dec 27 into 28; the owner: "wait then how did you make a change for one place? Is that going to duplicate code now? I thought these screens are all the same", then "Hold it, one rule").** The listing is one screen, and it had a fork in it: it asked whether its page was a food page, by its items being called dishes, and laid its top out one of two ways. The change above was to the food side only. Now every page's top is the one line (`lineOf`, `listingLine`, `listingView.ts`): the first choice field that says anything leads, where the place is and how far follow, then the rest of what is chosen for a listing, in the page's order. A yes/no field says what a place has, not what it is, so it never leads; a place nothing says more of leads with its page's name. Seen on the local site, dev's Philly, desktop and phone: "Orthodox (Ashkenazi) - Rittenhouse - 0.2 mi", "Mikvah - University City - 2.2 mi - Women's - Men's", "Grocery - Rittenhouse - 0.3 mi", "Parve - Rittenhouse - 0.3 mi - IKC - Restaurant" (dev's Food order; the site draws a middle dot between each). The bold second line of facts other pages had is gone. The walk list's rows follow the same rule by what is on the row (`rowLine`); the admin's preview of a field marks the same leading field. **Claude had said the rows in a list had the same fault: they didn't**; a row already shows what is chosen, in order. **Left as they were, said plainly:** the listing's editor builds its rows around a field picked the old way (`kindField`): changing it rearranged the editor and broke 16 of its tests, and it is another question; the listing still asked whether its page was a food page in one place, to put what isn't kosher first (gone Dec 28, below); the admin's preview still draws a kind line and a facts line where the listing has one. **Found on the way:** a minyan board test passed or failed by the real day of the week, on main too (fixed: it sets the site's shared clock to its own time before drawing).
- **NKS certification (Dec 27, the owner: "have we found NKS certification in our lookings? is it an issue if we haven't?").** Not found anywhere: not one of Philly's hechsher choices on live, on no place, on none of the three lists read (Mekor's names only IKC, Keystone-K and Cherry-K), not among the agencies the code knows. An issue only if it certifies somewhere in the area. To cover it: add it as a choice on the Food page, and give its list, if it publishes one, to the Add box. Not done. **The owner, later the same day: NKS doesn't publish a list of the places it certifies.** So no list can be its witness: the only witnesses are each place's own site saying so, and a person. With NKS added as a choice, a place whose own site says it is under NKS could be drafted with it; nothing would keep it current.
- **Claude's (Dec 27): a mikvah's hours by date.** Washington's mikvah posts a month of hours night by night in a linked Google Sheet, because it opens by nightfall. The guide holds a weekly table and notes. Reading a linked sheet and holding dated hours for a mikvah would be new; how many mikvahs post this way isn't measured. Not built.
- **A list's screen in Places names the rows of it that got no draft: BUILT (Dec 26; Claude's idea, the owner: "Yes, show it").** Under the list's address, in small grey, only when there are any: "Not found: …" (not on Google Maps or the web) and "Left out, not somewhere to go: …" (a maker, a hotel's events programme). From the list's last reading (`last_check.list.notFound`, `notToGo`); a row one reading of two kept is drafted with its question and isn't named. Nothing to press. Looked at on the Washington rehearsal, desktop and phone. A change to Dec 24's "an admin doesn't tend the watches" only in this: the list's own screen now says something its reading found, about its places.
- **A campus dining hall, a Hillel's, a community centre's café: BUILT as a draft with a question (Dec 26; the owner: "I would if it's public but I think it's hard to know if it is", then "yes" to building it).** The list reader names the institution a dining hall or café belongs to, in the page's own words (`host`, checked against the page); its draft leads with "Open to the public? Part of <institution>: it may serve only its own people". A no is remembered, so it is asked once. On the list exam, two runs: 8 and 6 of 10 such rows asked about, and no other place asked about. The misses are rows whose list doesn't name the institution (Keystone-K's "Kosher Corner" says only "Morgan Hall") and a social-service agency's centre the reader names one run in two; those arrive as ordinary drafts.
- **A filter on Events by kind** (Dec 25): "what should count as an event... we could have some filter for torah learning events and other for general idk. it's hard to know what to count." An idea, not a decision. Claude's view given: count broadly (public and dated) and let the visitor narrow by kind, as a filterable choice field on the Events page, which the site already has; it would also be where daily learning could live if "only weekly" is ever reopened.
- **The Five Towns rehearsal, second pass (Dec 24 night, on main after PRs 530 to 533; the user: "merged. what's next").** Same hidden community `fivetowns` on dev. Two earlier drafts set aside by rejecting them (Anshei Chesed, the wrong Far Rockaway mikvah); then given through the real Add box: those two names again, the Vaad's list, and a shul's calendar.
  - **The mikvah is right:** "Agudas Achim Lawrence Mikvah" at 200 Broadway, Lawrence, its shul's page as its site, Women's ticked, "Appointments required", marked not on Google Maps. Still without when it's open and its phone.
  - **The list is a list:** taken as "Vaad Hakashrus of the Five Towns" in a second, saved to be read again, and 79 places drafted from it within a few minutes. All 79 carry the hechsher (the Vaad added itself as a choice). 73 have an address, 72 are on Maps, 74 a website, 71 hours, 58 a short description. **Only 16 have Meat, Dairy or Parve**, though the list says it beside every name: 42 say "Its site doesn't say". 15 weren't read yet when looked at. 7 were found by the web search and not on Maps: unchecked, each needs a look.
  - Things on the list that aren't restaurants went to Food all the same: supermarkets (Gourmet Glatt, KolSave, Bingo Wholesale), a cooking school, a chocolate shop, caterers. The community has a Grocery page.
  - The three restaurants given by name earlier, still waiting in To do, were not given the hechsher by the list: a place already waiting is skipped.
  - **Anshei Chesed, on a quiet machine:** this week's times came (Dec 20 to 26) and its usual times are empty, with "No times found on its site" to look at. Half read; not yet looked into.
  - **The calendar was refused:** "This guide has no page for events". The starter pack's Event page is there and switched off, so a new community can't be given a calendar until someone turns it on, and the words don't say that.
    **FIXED Dec 25 on `claude/day1-next`** (the user: "start on events"). Giving a calendar where the page of events is hidden switches that page on, and the Add box says so: "Added. Its events will be in To do. The Events page is on now". A guide with no page of events at all still says so. This changes Dec 5's "hidden until its admin turns it on": giving a calendar now counts as turning it on (an admin can hide it again in Pages). Red first: the route test fails with the refusal put back.
    **Tried for real on the rehearsal community (dev):** `yihewlett.org/calendar` was accepted in 3s, the page switched on, the calendar kept as an events source and read. **No events arrived, and that is right:** that calendar holds only davening times and zmanim (Shacharis, Mincha/Maariv, Shkiah, candle lighting), which the events reader leaves out on purpose; its one other line was the Fast of Teves, already past. The Add box still said "Its events will be in To do", which for a calendar of only minyan times is a promise nothing keeps: **open, not fixed.**
    **A measure of events sources in the Five Towns** (the events trial on five home pages, saving nothing): the Gural JCC's home page 10 kept (but they read like weekly programmes: Hebrew Conversation, Israeli Dance, a choir), Young Israel of Woodmere 2, Beth Sholom 1, Young Israel of Lawrence-Cedarhurst 0, Young Israel of Hewlett 0. So the reading runs, and the thin part is which page of a site holds its events: none of these was a page whose address says calendar, so the Add box would take each home page for a place, not a source of events. **Open:** an events source given by its home page.
  - Not tried: an eruv (nothing takes one through the Add box, and no status page was found for the Five Towns').
  **Two of the misses fixed Dec 24 night ("Start on them") on `claude/day1-rehearsal`:**
  - **Meat, Dairy or Parve from the list.** The AI read it; the code that checks its answer against the page looked only at lines under a place's name, and this list is a row a place ("Anju Cedarhurst Meat Restaurant"). The rest of the name's own row counts now (`underItsName`, `kosherListFood.ts`). A real read, nothing saved: 73 of the list's 106 places now have one (Meat 32, Dairy 28, Parve 13), where none came from the list before. The 33 without are mostly honest: rows that name two ("Dairy Parve"), supermarkets, caterers, a yeshiva.
  - **A place already waiting gets what the list says.** A draft waiting in To do that the list names is given the list's certifier and its Meat, Dairy or Parve where it has none, marked as the list's (`waitingNamedOnList`, `placeListWatch.ts`; the runner's `amend`). Only from a list read whole. Not yet seen on the rehearsal's three restaurants: the next nightly read of the list, or the list given again, does it.
  - **Not built, and Claude's recommendation is not to yet: sending a list's groceries to the Grocery page.** It is the earlier rule working as written ("a bakery or a grocery on it is still one of its places", `placeListDraft.ts`): a certifier's places go on the page with a hechsher field, and the starter Grocery page has none (its fields are Kosher Store / Kosher Items and a list of items). Moving a supermarket there would drop the certification the list gave it. The real question is whether the Grocery page should have a hechsher field; the user's to decide.
  The user, same night: "this is interesting. I'm curious what a grocery store having a hechsher means tbh". Claude's answer (general knowledge, not a ruling, and it varies by certifier): a certified supermarket is one where the certifier supervises the store itself: its butcher, deli, takeout, bakery, fish and prepared food, and what it lets on its shelves. An ordinary supermarket has no certification; each product carries its own. The starter Grocery page already draws that line as "Kosher Store / Kosher Items" and has nowhere to say who certifies a Kosher Store. Some stores have only a department certified (a kosher bakery or deli counter inside an ordinary supermarket), which is neither. Claude's recommendation, not decided: give the Grocery page a hechsher field; a list's row whose own word is a shop's (Supermarket, Grocery, Butcher, Market) goes to Grocery as a Kosher Store with its certifier; a department-only row says so in its note for a person.
  The user after: "I wouldn't think it losing the certification is a big deal but I also don't really know why it would have one." Claude's answer: for Day 1 they're right, and Claude had overstated it ("worse than being on the wrong page"). What changed Claude's view is a fact, not the push: the Grocery page's "Kosher Store" already says the main thing a visitor needs, that the store itself is supervised; the certifier's name is the smaller part, for the people who choose by certifier. So: a list's shops can go to Grocery as Kosher Stores now, with no new field; the certifier field is an optional addition after. Not decided.
  The user then asked whether the field would always be there or only for a Kosher Store (only then: fields can show for one answer of another, as Food's "Which isn't certified?" does), and said **"Build both" (Dec 24 night). BUILT on `claude/grocery-kosher-store`:**
  - **The page a certified place goes on** (`hechsherPage`, `isShopPage`, `placeDraft.ts`): with two pages that have a certification field, a shop goes on the page of shops (known by its counted list of goods, not dishes; never by its name) and anything else on the other. With one, everything goes on it, as before. Grocery stands before Food in a guide's order, so "the first page with a hechsher" would have sent every restaurant to Grocery: every such pick goes through this now.
  - **A list's shops** (`listedShop`, `placeListDraft.ts`): a row the list's own word calls a supermarket, grocery, market, butcher or fish store, and not also somewhere to eat. On the Vaad's list as read Dec 22: 9 of 104 (Gourmet Glatt's two, Seasons, KolSave, Bingo Wholesale, Rockaway Kosher, two butchers, a mini market); "Restaurant, Grocery" and "Takeout, Butcher" stay with the places to eat.
  - **A Kosher Store with its certifier** (`fillDraft`): a place given its certifier on a page where that field shows only for one answer of another field is given that answer too, marked as the list's.
  - **A new certifier becomes a choice on every page with the field** (`withCertifier` gives a list now).
  - **The field itself** is added by `scripts/shop-certification.mjs` (dry run unless `--apply`; changes a page's fields and no place): after the page's kosher-store choice, shown only for that answer, with the guide's own certifiers as its choices. Applied to the rehearsal community `fivetowns` on dev. **Applied to Philly on dev** (the user: "Add it on dev", Dec 24 night): Grocery has the field after its Kosher Store choice, with Philly's 10 certifiers; a second dry run says nothing is left to change. **Applied to Philly on live Dec 25, 04:3x UTC** (the user: "let's do this for live", then "535 is merged and deployed"): held until PR 535 was merged and deployed, because the code before it sent a certified place to the first page with the field, which Grocery becomes. Dry run shown first; one page, no place; read back after with the read key: Grocery's fields are hours, website, photo, description, Kosher Store, Kosher Certification (shown for Kosher Store), items; its 24 places untouched. The live site shows its cached page setup until the next deploy. A new community copies Philly's pages, so until Philly's Grocery has the field a new one won't.
  - Not changed: the ready-made Grocery template (`categoryTemplates.ts`), whose kosher field is a yes/no with another meaning.
- **How the readers stay maintainable: three things agreed** (Dec 24 night; the user asked "is this a sustainable/scalable solution or is this bad stuff we're making"). Claude's answer: the design is sound (cheap fingerprints, the AI read only on a change, a quote that must be on the page, a person approving, blanks said honestly, measured on unseen cities), and the habit that would hurt is a rule added for each site's quirk (about 30 in the shul-times code; four more added that night). **Agreed by the user:** (1) "I agree with this": fewer hand rules, more "the AI reads, code checks the words are on the page" (an address, say, found by the AI and confirmed on the page, in place of a pattern for each way one is written); (2) one reader path: "yeah I thought we did this already, but if not then that makes a lot of sense to me"; (3) "I agree with exams too": an exam for each kind of place, run before any change to a reader. Where one path stands, checked in the code that night: a shul's times and a mikvah's hours, sections, notes and contacts ARE one reader (`listingPageRun.ts`, by field type), and the Add box's draft goes through it (`readNow.ts`); Claude had listed them as separate, which was wrong. Still their own paths: menus (`menuWatch.ts`, `menuReader.ts`); the three hand-written kosher lists (Keystone-K, KCL, Mekor) beside the general list reader (`placeListRead.ts`); events (`eventsRun.ts`); an eruv's status. Refuah reads data, not a page, and Google isn't a reader: both rightly apart. To fold in: menus, and the three lists into the general one. Not started.
- **Find a place the way a person does: search the web, find its own site, then Google Maps for the place itself** (Dec 24, the user, after the rehearsal took the wrong mikvah: "Did you go about finding it the way I did? Should we?"; "like it's right on the website so I'm confused how we missed it"; "I'm just thinking what I'd do as a human and that's google it, find a primary source and then when I needed the place itself I'd put it into google maps"; "I don't want to claim to know the best way to do this"). What happened: the Add box asks Google Maps only. Maps has no "Agudas Achim Lawrence Mikvah" (asked again that night: one result, the Far Rockaway - Lawrence Community Mikvah), and `namesOverlap` takes a place that shares any one word, so the neighbour was taken and its hours filled in. The site never searches the web, so aalawrence.org was never seen. Claude's view, not yet agreed: (1) a bug to fix whatever else: a place found by name must carry the name's own words, else "Not found on Google Maps"; (2) the user's order is right where it matters: the place's own site and Google Maps are two witnesses, and they must agree on the address whichever is found first; when Maps has no match, or no website for its match (David's Famous Pizza), search the web for the place's own site, read it with our own code, then ask Maps with its address. Maps stays the authority for the pin and the hours. Prices looked up that night (not checked on the providers' own pages): OpenAI's web search about $10 per 1,000 calls plus the words read, with the key the site already has; Brave's about $5 per 1,000 with a new account. The search only finds the site; our code reads it, so no fact comes from the AI.
  **Decided Dec 24 night (the user: "ok keep it as Maps first then"):** Google Maps is asked first, with the stricter name match; the web search is the backup, for a place Maps hasn't got or has with no website; and what is found only by the web is marked for a person. Web first (the user's order) and both at once (Claude's) were talked through and set aside: Maps' website for a place was chosen by its owner or by Google, and a web search has an AI choose each time, checked only weakly (the page says the name, it isn't a known directory, it's near the community). Claude reversed three times on this before reasoning it through, which the user called out; see how-we-work, "Hold a position until a fact changes it". **What would reopen it is a number:** on the next rehearsal, for each place Maps finds with a website, run the web search too and count how often it picks the same site.
  **BUILT Dec 24 night ("Start on it") on `claude/find-like-a-person`**, off the tip of the open pull request 530, not yet a pull request of its own:
  - **A place found by name must carry the name's own words** (`nameCarries`, `placeDraftGiven.ts`): not its kind ("Mikvah"), not where it is. Both for a name of one or two own words, most for a longer one; "Agudas" and "Agudath", "Beth" and "Bais" count as one. Else "Not found on Google Maps".
  - **A web search for the place's own site** (`webFind.ts`, OpenAI's web search with the key the site has; `findSite` on the draft's reach) when Maps has no such place, or has it with no website. Never a directory or a social page. The site must say the name; where Maps has the place, it must give Maps' address. The search only finds the address of a site: our code opens and reads it.
  - **Not on Maps:** the place is drafted from its own site, its address the site's, with "Not on Google Maps: found by its own website" to look at, and no pin.
  - **Two witnesses:** a place Maps found whose own site gives a street address that isn't Maps' gets "Its site gives another: …" on its address.
  A real try, nothing saved (`scripts/trial/findTry.mts`): "Agudas Achim Lawrence Mikvah" is now found at `aalawrence.org/mikvah.html`, not on Maps, where it was the Far Rockaway mikvah before; the other seven Five Towns names come out as they did. Open from that try: the mikvah's address wasn't read off its page ("no address"), and David's Famous Pizza still has no website. Tests on made-up places; 3 failed against the old one-shared-word match. The whole unit suite and the write suites not yet run (the machine was overloaded): before a pull request.
  **The two "it's on the page and we missed it", looked at (the user: "look at why the address and the Agudah's times weren't read").**
  - **Agudath Israel of the Five Towns' times: the reader was right.** Its site is one old page with no davening times on it and no schedule page linked (its links are contact, building, donations, membership and PDFs). It says to join the shul's mailing list. So "No times found on its site" is true, and this shul's times come by email: the newsletter work is what reaches it.
  - **The mikvah's address: two causes, both fixed.** `aalawrence.org/mikvah.html` is the shul's page of four mikvahs nearby, each a name, when it's open, and an address with no zip ("200 Broadway Lawrence, NY"). `addressOnPage` wanted a zip, and took the page's first address whoever's it was. It now reads an address with or without a zip, and with the place's name given, the one after that name. A real draft, nothing saved: found at that page, "200 Broadway, Lawrence, NY", Women's ticked, "Appointments required 718-327-9727", not on Google Maps. None of the other three mikvahs' details came with it.
  - Also fixed: the web search answered once with a sentence and a Google Maps link in place of the site, so the place came back not found. Every address in an answer is looked at now, and an answer with no site in it is asked again once.
  - Still not read from that page: when it's open ("Friday night/Yomim Tovim"), and its phone, which is on the page inside the note.
  - A thing learned: a place's "own site" can be a page listing several places. The address is taken from after the place's name; whether the readers of hours and notes are as careful on such a page is untested beyond this one.
- **One reader for every certifier's list: compared, not yet a drop-in (Dec 25).** The owner: "I honestly don't get why we still have three hand written kosher lists if we have a watch that does kosher lists." No reason but history: Keystone-K's, Mekor Habracha's and KCL's each got a reader written for that site (Oct to Nov 4); the general one (give any list, the AI reads it) was built Dec 24 and the three were never retired. The general reader run on the three, beside what the guide holds on dev (`.pwtmp/listCompare.mts`, nothing saved to a database; result in `trials/2026-12-25-philly-lists/`):
  - **Keystone-K: reads it whole, 48 places.** The 12 of the guide's 35 that the comparison called missing are on the list under another spelling ("Roling's Bakery" / "Rolings Bakery", "Mama's Vegetarian Falafel" / "Mama's Falafel"): the comparison's own name matching was crude, not the reader. Not yet checked with the site's real matcher.
  - **Mekor's (IKC): reads it whole, 76 places, and that is too many:** it took in the list's New Jersey places (Cherry Hill, Marlton, Evesham) along with Center City's. The hand-written reader keeps to the part for the community.
  - **KCL: not recognised as a list at all.** The Add box takes the address for a place ("Which page is it for?"), so the general reader never runs. KCL is a certifier in Lakewood; the guide holds 4 places under it.
  **Corrected the same night.** The owner: "I think cherry hill and places like that count as philly for our purposes" (the guide already holds 19 approved places with a New Jersey address). So Mekor's list read whole is right, not too much; "keep to a community's part" is dropped. With names matched better (accents, apostrophes): all 24 of the guide's IKC places are on the list as read, and 3 of its 35 Keystone-K places are not (Judah Mediterranean Grille, NY Bagel & Deli Shop, The Brazilian BBQ: not checked whether they left the list or are spelled another way). The general reader also gives places the guide lacks entirely: 10 on Keystone-K's, 14 on Mekor's (two Luhv branches, Penn's and Temple's dining, two Kosher Experience in New Jersey). Still Claude's own loose matching, not the site's.
  **Why KCL isn't recognised (the owner: "this part isn't great"):** its list is not on its page. The home page links a PDF, "See Complete Listing", whose address changes each edition, and the PDF is bare names: no addresses, no towns, no kinds. The Add box tells a list by counting addresses or name-and-town rows in a page's own words (`looksLikeList`), a hand rule, so a list behind a link is not seen. And a list of bare names can't add a place: KCL's hand-written reader only confirms the guide's own KCL places and flags one no name could be. **So the general reader lacks two things, neither special to KCL:** following a page's link to the list itself, a PDF included; and a list of bare names, used only to confirm. Not built.
  **BUILT Dec 25 on `claude/day1-next`: the reader says what a page is, and code checks** (`pageIsList.ts`; the owner: "it doesn't consider it a list by it saying complete listing?" and "if we see something that lists more than one thing it's called a list. fine with whatever you think is best"). When the count of addresses doesn't show a list, the AI says one of three: the page lists more than one place, it links to its list, or neither. Checked by code: a list must name two different places that are on the page in those words; a link must be one of the page's own, and the page it goes to must read as a list itself. A list that is a file (KCL's PDF) is found and said to be one ("Its list is a file. The guide can't read that here yet"): nothing is drafted from it. A reader that fails leaves the page one place, as before.
  **Its exam, the first part of the list exam** (`scripts/exam/lists.mts`, `exam/lists/cases.json`: ten real addresses with known answers, read live): **10 of 10, twice.** On the way it caught two things: the first run's 9 of 10 was hollow (a setting the model refuses made every ask fail, so every page was "one place"), and once asking worked, Mekor Habracha's own home page was taken for a list because it links to one. The reader is now told that a shul, school, community centre, museum or business with a list among its pages is its own site. Unit tests: 4 of the new ones fail with the reader not asked.
  **Not built:** reading a list that is a file; a list of bare names used only to confirm.
  **So before the three can go:** those two; a way for KCL's kind of page to be taken as a list; a check of what it does when a place leaves a list (the hand-written ones flag a lost certification); and its own exam, with these three and the Five Towns Vaad's as its first cases, the hand-written readers' weeks of output on live as the answer key. Not started.
- **THE DESIGN, agreed Dec 25: `docs/design.md`.** The owner asked Claude to be the architect ("I want you to tell me what to do not the other way around... What are we doing and where do we want to go and what do we need to do to get there. What's the design."), rejected designs given off the cuff and ones drawn from what exists ("What do we want, not what is"), and agreed to this one: "Yes, build to it". The guide is a set of facts about places, each with a witness and a date; five parts, each existing once (Places, Witnesses, Reading, Reconciling, the admin's desk); finding and measuring across all. Build order: 1 Places once; 2 Day 1 on shuls, food and shops, mikvahs, proven on a second city nobody tuned for (events, menus and eruv are not Day 1); 3 every fact carries its witness and date; 4 finding; 5 trust earned; 6 the other readers. Claude leads and goes to the owner only for writes to live, what visitors see, and whether its judging of a reader is right.
  **Step 1, Places once: begun Dec 25 on `claude/day1-next`.** `src/lib/placeIdentity.ts` is the one answer to "which place is this?": Google's identity (the same, or two places), a source's own page for the place held in any field, the same phone with names that could be one place's, the same name with no two different street numbers, the same street number with one name within the other, the same website likewise. **Asked by the Add box now** (it went by Google's id or the website alone: a chain's second branch was "already in the guide", and a place with neither could be added twice; 2 new tests fail on the old way) **and by lists** (where it was written the same night). **Not yet asked by:** the three list readers written by hand (they go when their lists move), Refuah's match, an event's host. The hand rules it leans on are in `listHandRules.ts`.
  **On the list exam** (Keystone-K's list beside its own reader): 9 of its 11 findings, and 3 or 4 alone, of which GIANT Huntingdon Valley and a duplicate House of Kosher are real. **Keystone-K's list is on the general reader on dev since Dec 25** (the owner: "fix the matching and switch keystone over"). What closed the gap: a place whose own page on the list is still linked from the list's page is never called gone, checked by code on the page itself (`stillLinked`); three runs of the comparison alike. **One real run on dev, through the site as an admin's check:** 48 read, 34 of the guide's places confirmed, 2 cards filed and 1 waiting draft given its certifier, no place drafted twice (the 11 the old reader had waiting were left as they are). The 2 cards: House of Kosher, on the list and one of the guide's two copies of it doesn't say Keystone-K (real: a duplicate place); and The Brazilian BBQ "no longer on the list", which the old reader had filed before and an admin turned down. **That is the one thing the move loses: what was refused under the old reader is asked once more**, then never again. On dev it was this one card. **Live is not switched.** Counted against live, read only (`.pwtmp/keystoneLive.mts`): as first built, the move would have asked again about six things an admin had turned down under the old reader (five new places and The Brazilian BBQ). **So a refusal is now honoured whoever asked** (`refusedNew`, `refusedChange`): a place turned down as new isn't drafted again, by which place it is, and a change to a listing that was refused, or its removal, isn't proposed again. The new run test fails with refusals ignored. **With that, the move would put two things in live's To do:** Kosher Crops as a new place, and House of Kosher to add Keystone-K (the guide has it twice; one copy lacks it). The 39 places it confirms have their dates moved, as the old reader does. **To switch live:** this branch merged and deployed first (the row must not point at a reader live doesn't have), then the one row changed with the owner's word. Admin suite on the night's changes: 72 of 72. **Earlier the same night, before that check:** **Still open before Keystone-K's list moves:** one place called gone in one run of two (its name is read with and without what the page adds in brackets), which is the kind of card that must not be false; one caterer the reader doesn't give; Kosher Crops, which may be a maker. So it is not switched.
- **Moving Philly's three hand-written kosher list readers onto the general one: started, measured, NOT switched (Dec 25).** The owner, after asking four times whether the watches were on the one path: "then why would we make changes to watches before we have them on the right path. let's just fix that first please. I keep asking." So this is the work now, and nothing else on an old reader.
  **What each old reader does that the general one must** (read from the code): Keystone-K's finds new places, places that left, and places on the list that lack its certifier, link or Meat/Dairy, matching by Keystone's own link first. Mekor's is a list of many certifiers, one per place, and never removes anything. KCL's is a PDF of bare names that only confirms. The general reader already had: new places drafted, a card for a place that left (with a guard against a page that changed), dating the ones that agree, a per-place certifier in its reading.
  **Built on `claude/day1-next`:** (1) **a place the list names that doesn't say its certifier gets a card to add it**, with the list's Meat or Dairy where the guide has none (`listAdds`): Keystone's "update", for any list. (2) **The reader takes each place's phone, and two places are one by phone, name or street number** (`sameListPlace`), not by name alone.
  **The measure** (`scripts/exam/listsNight.mts`, the list exam's second part: the general reader's night on Keystone-K's live list, beside Keystone's own reader on the same guide, dev, nothing filed). Keystone's reader makes 11 findings. **By name alone: 9 of 11 found, and 26 the general reader made alone**, nearly all false: 16 places the guide has called new, 8 called gone, for a spelling ("Judah Mediterranian Grille"), a shorter name ("Mama's Falafel") or a street number a door off. **With phone and street number: 9 of 11, and 10 to 13 alone** (it moves by two or three between runs: the AI gives a phone one time and not the next). What is left alone, by kind: places the old reader skips on purpose and the general one doesn't know to (a bottler, a tofu maker in Allentown, a cream-cheese maker); real finds the old reader misses (GIANT Huntingdon Valley; ShopRite, House of Kosher and GIANT Wynnewood on the list and not marked); and still-false ones (a Rita's whose phone and name both differ; NY Bagel, which the list has under a name nothing here ties to it, and Keystone's own link does).
  **Not ready to switch.** Before Keystone-K's list can move: the false ones gone (the list's own link for each place, kept as the old reader keeps it, would settle most); a decision on makers and bottlers; the wobble between runs brought down (ask twice and keep what both give, as the times reader does). Then Mekor's (many certifiers in one list) and KCL's (a file of bare names). Then the three watches changed on dev and, with the owner's word, on live, and the old readers deleted.
- **The third Five Towns rehearsal, from empty (Dec 25, on `claude/day1-next`'s code; dev, the hidden community).** A first rerun was spoiled: Claude had cleared the old drafts by rejecting them, and the list rightly doesn't suggest a refused place again (102 read, 5 drafted). The owner: "Delete and rerun": the community's 99 submissions and 2 sources deleted on dev, then given three shuls, two mikvahs and three food places by name, KCL's page, a calendar, and the Vaad's list. **86 drafts:**
  - **Food, 74:** all 74 with the certifier, 62 with Meat, Dairy or Parve (16 of 79 in the second rehearsal), 68 on Maps with address and website, 67 with hours, 55 with a short description. Six found by their own site and not on Maps (a caterer, cake and platter makers): still unchecked.
  - **Grocery, 7, each a Kosher Store with the certifier:** Seasons, KolSave, Bingo Wholesale, Rockaway Kosher, Ruthy's Grocery, Adam's Glatt and Meat Maven. New: the second rehearsal filed them under Food.
  - **The three food places named first** all got the list's certifier, and the two restaurants Meat. **Gourmet Glatt Cedarhurst, named before the list, is on Food, not Grocery, with no Kosher Store:** a supermarket given by name isn't sent to the page of shops, and the list then puts its certifier on the waiting draft where it stands. **FIXED Dec 26 on `claude/day1-lists`.** Google calls it a supermarket and also a bakery and a restaurant, for its counters, and the rule took any bakery or restaurant for somewhere to eat. Now a place Google calls a supermarket is a shop whatever counters it has, and "grocery or supermarket" alone beside a kind of place to eat is a takeout with shelves (Seasons Express). And a waiting shop its certifier's list names is given the answer its certification shows for (a Kosher Store) with the certifier. Each new test fails on the old code. Not yet seen in a rehearsal.
  - **Mikvahs, 2:** both the right place (Agudas Achim at 200 Broadway, found by its own site). **Both were read rightly: CORRECTED Dec 26.** Claude first wrote "Neither got hours": its own summary script looked for a field called Hours, and a mikvah's are women's, men's and keilim. The drafts hold the women's mikvah, by appointment, with each site's own words ("BY APPOINTMENT ONLY… call the Mikvah Director"; "Appointments required"). Neither site posts clock hours, so none is right.
  - **Shuls, 3:** Young Israel of Hewlett with usual times; Agudath Israel none, rightly (its site posts none); **Anshei Chesed: CORRECTED Dec 26, read rightly.** Claude first wrote "none at all": the same script looked under the wrong name for a dated week. The draft holds four dated parts (this Shabbos, the week's weekdays, next Shabbos) and no usual times, and its site posts no usual schedule, only each day's ("Today's Calendar", "Friday Night", "Shabbos Day"). Young Israel of Hewlett likewise has its usual times and four dated parts. **The one fault was the draft's note**, "No times found on its site" beside times that were read: FIXED on `claude/day1-lists`, it now says the site posts this week's times and no usual schedule (the new test fails on the old note).
  - KCL: "Its list is a file". The calendar: accepted, no events, rightly.
  - **Not accounted for:** the list read 102 places, drafted 78 and matched 3 waiting; what became of the other 21 isn't said anywhere an admin can see. Open.
- **A suggested hospital's Refuah link (Dec 25; the owner: "it didn't put in the refuah link"). FIXED on `claude/day1-next`.** The eight hospitals the watch suggested on live that morning had their Refuah page only in the card's note; the Hospital page's link field ("Refuah Link", required) stood empty. Now it is filled: in the link field the page's hospitals already keep a Refuah page in, else the page's one link shown as a line in the listing; with two such, nowhere (not guessed). Known by what the field holds and how it shows, not its name. 2 of the new tests fail on the old code. **The eight already waiting on live still lack it** (each one's Refuah address is in its note): filling them is a write to live, not done.
- **The events exam (Dec 25; the user: "Start the exam").** After the events fix above was seen to be a patch on an old reader, the user asked "are we just wasting time", and the answer agreed was: stop fixing rehearsal gaps one by one; exams first for the watches with none (events, menus, lists, eruv status), then move each onto the one reader, proven on its exam; then the rehearsal again. `scripts/exam/events.mts` (see `exam/README.md`) runs today's events reader over saved pages and marks it. **18 pages saved Dec 24:** `tuned`, Philly's six sources, and `set-aside`, twelve Atlanta and Five Towns pages. The pages and marks are git-ignored (`exam/events/`: other people's pages, and a calendar can name people), so they are on the owner's machine only. **Marks so far are Claude's, labelled so, on the twelve set-aside pages and the Weitzman's; the five Philly calendar feeds are unjudged.**
  **First score, set-aside (2 readings):** right lines still read 31 of 31; wrong lines still read 11 of 11; missed events read 0 of 5; 18 lines unjudged (a JCC's standing programmes and camp days: the owner's call whether those are events). **What the wrong and missed lines are, by kind (none fixed: the exam comes before the fix):**
  - **A start with no am or pm took the end's half of the day though it is before noon:** "11:30 - 1:00 p.m." filed as 23:30, "10:30 - 12:00 p.m." as 22:30 (`saidTimes`, the Dec 23 rule). 2 lines.
  - **A thing that runs for weeks filed as one day, its end time from its last day:** a course Jan 26 to Mar 2 as "11:30–21:00"; a society Jan 26, 2027 to Jun 1, 2028 as "00:00–01:00"; a year's livestream "January 1 - December 31" as an event on Jan 1. 3 lines.
  - **A standing class or programme read as an event** because the page lists its next dates and never says weekly (Aikido, Early Memory Loss Program). 4 lines.
  - **A stale page:** a 2024/2025 school calendar read into 2027. 2 lines.
  - **A real event left out by the keeping rules:** "MLK Family Day of Service" (taken for a note about the day; "MLK Chesed Day" on another page was kept) and "Havdalah Sound Mikvah" (taken for a service). 2 of the 5 missed; the other 3 are the wrong-time lines above, counted as missed at their right times.
  - **A workshop's end lost** ("Doors open at 10:30 a.m. — Workshop: 11:00 a.m.–Noon").
  **The owner on standing programmes (Dec 25): "if they're public events then they're events".** So an open class or programme a JCC lists (Aikido, Israeli Dance, a choir, Hebrew Conversation) is an event, and Claude's marks changed to say so; a care programme for the people enrolled in it (memory loss, a brain injury support group, social daycare) is not public and stays wrong. That takes "a standing class read as an event" off the list of faults above, leaving the care programmes. **Open, and it conflicts with a rule in the reader:** the AI is told to leave out "anything held every week or every day", which drops public weekly things too (a shul's Torah Study, Happy Half Hour). **DECIDED, simpler (the owner, Dec 25):** a public weekly class is an event on every date its source lists it, like any other event. No single moving entry, no "weekly" mark, nothing new in the When field. The owner: "it's hard to say that we shouldn't show an event when it's happening... feels like we're getting too smart", and "we just read events and add them to a list, no?" Claude had proposed one entry that moves to its next date, to stop repeats crowding the list: a worry it had not measured, and its version hid the class on every Saturday but the next. **So the only change wanted is that the reader stops leaving weekly public things out** (its "anything held every week or every day" rule, and Dec 19's "nothing weekly" for events). Services and davening stay out: those are minyan times. **Not built. One cost named to the owner:** each weekly date is another approval in To do; repeats of a thing already approved going through unasked is an idea, not decided. Earlier in this talk:
  **The weekly change, measured and set aside (Dec 25).** With weekly things kept, the exam's Philly feeds went from 54 lines to 282: the Shtiebel alone 6 to 156, of which 95 are three daily shiurim (Mishnah Berurah Chabura 43, Mishna Yomit 34, Daf Yomi 18). So the decision can't go out by itself: every one would wait in To do. The owner asked "can we just approve it once instead of approving it every time?" (yes in principle, each date still showing on its day; not built). **Daily classes: decided, the owner, Dec 25: "Only weekly".** A thing held every day (Daf Yomi, Mishna Yomit) stays off Events; a weekly one is an event on each date. Not built: the reader must tell the two apart (a title on days one apart is daily; a week apart, weekly), and it waits on approve-once. The weekly change is a saved patch, not committed.
  **The shared finder, given words for events and tried (Dec 25).** `EVENT_LINK_WORDS` (schedulePages.ts) and `searchEventsPages` (eventsFind.ts), wired as `findEventsPages` and an unused `find` option on `previewEventsSource`: no behaviour changes yet. **On six Five Towns addresses it found nothing a site's home page didn't already give:** the Gural JCC 10, Young Israel of Woodmere 2, Beth Sholom 1, all from the home page; Young Israel of Hewlett and of Lawrence-Cedarhurst none anywhere. It did reach the right pages (Beth Sholom's "Upcoming Events", YILC's "News & Events"); they hold the same events or none. About a minute a site. In Atlanta (Dec 23) the fullest page was not the home page on 3 of 11 sites (Chabad Intown's /events, the JCC's /calendar, the Federation's /events). **So for events the finder is not what was missing in the Five Towns: these sites list few events, and what an admin can't do is give a site's home page as a source of events at all** (the Add box takes it for a place). Its faults seen: it weighs one event's own page, a "Tefila Calendar" and an "Event Rental Form" as candidates.
  Not steady: 3 set-aside lines were in one reading of two. **Next:** the owner looks over Claude's marks and the 18 unjudged; then events moves onto the shared reader with a page finder, judged on this.
- **DAY 1, in the user's words (Dec 24): the goal of the next step.** "We're trying to find data, read data, and keep it up to date. We're starting with the main categories of synagogues/minyan, restaurants, mikvah, eruv, and events. I know finding is not fully there, but I want to know if reading and upkeeping is in place for all of this in a semi reliable way for it to go to an admin. Included in that means if I give a name, or list, or something like that that the website can piece together everything into one place since admins think in places. That's what I'm trying to get to for day 1 and it's not clear to me if we're there or not… And if menu is easy to do then we can include that. If not I could turn that off for now… The rest feels like Day 2 things unless I'm missing something obvious." Claude's answer that day: close, not there. Reading and nightly upkeep exist for all five; only shul times have a measured score (95% of lines on unseen cities, Claude's marks). Holes for Day 1: events is off on live; a list given is read once and not kept; an eruv can't be given to the box (by hand, with its status page); restaurants, mikvahs and events have no judged score. Proposed, not yet agreed: one end-to-end try per kind on a city that isn't Philly, on dev, judged by the user, to get a yes or no per kind.
  The user, same day: "this is my day 1 goal. I am open to do anything that you think can bring us there. I have plenty of usage left." **The plan Claude set out:** (1) two builds proposed as sessions of their own, each to its own pull request: a given list kept and read nightly; a newsletter linking itself. (2) Here, a rehearsal through the real product, not trial scripts: a made-up community on the local test database (never dev, never live), a real city, everything given through the Add box, and what lands in To do shown to the user to judge. Correction to the proposal above: a try like it was already run Dec 23 on Atlanta and Dallas by trial scripts with Claude's marks ("A whole listing from one thing given": 35 right, 10 blank, 3 wrong of 48 fields, the 3 since fixed); what is missing is the real product, eruv and events in it, and the user's own marks. (3) After those: an eruv through the Add box. (4) The user's, on live's owner console: switch events on, menus off.
  **The rehearsal, first pass (Dec 24 night; the user chose the Five Towns and "yes run it on dev").** A hidden community `fivetowns` ("Five Towns rehearsal") on the dev database, made through the owner's route with the starter pack (Synagogues, Food, Grocery, Mikvah, Eruv, Events, Zmanim). Eight places given to the Add box by name alone, and one list. What arrived in its To do:
  - All 8 names found on Google in 1 to 4 seconds and put on the right page.
  - Shuls: Young Israel of Hewlett came with its usual times and this week's (Dec 20 to 26). Agudath Israel of the Five Towns: website found, "No times found on its site", no denomination. Congregation Anshei Chesed: "Its website took too long to read", with the machine's load at 34 from two other sessions' test runs, so not a fair read; give it again.
  - Restaurants (Chimichurri, Holy Schnitzel, David's Famous Pizza): address, phone, hours; a short description for the two with a website; no hechsher and no Meat/Dairy for any ("Its site names no certifier"). David's has no website on Google, so nothing else.
  - Mikvahs: Grove Street arrived with its own site, Women's ticked and "by appointment only" (so which sections a mikvah has IS read on add; Claude had said it wasn't). "Agudas Achim Lawrence Mikvah" was taken for "The Far Rockaway - Lawrence Community Mikvah" on Sage St, Far Rockaway, with men's and keilim hours: maybe the wrong place, for the user to say. **The user: wrong.** They searched the name and found aalawrence.org, at a different address. So the Add box took another mikvah for the one named: a name given found a place that shares two of its words ("Lawrence", "Mikvah") and is not it. To fix: a place found by name must match more than a town and a kind of place; when Google's best find doesn't carry the name's own words ("Agudas Achim"), say "Not found on Google Maps" or ask, never take a neighbour.
  - **The list was not taken for a list.** `https://vaadhakashrus.org/establishments/` came back "Which page is it for?", as one place named "Vaad Hakashrus Of Five Towns & Far Rockaway". A page is a list when it gives 8 street addresses (`looksLikeList`), and this one gives a name and a town with no street. A Day 1 hole: a certifier's list of names and towns can't be given. **FIXED Dec 24** in pull request 533 (`listRows` in `placeListRead.ts`): a page is also a list when at least 12 short lines each name a place with Meat, Dairy or Parve beside it as a word of its own, no price, not a sentence. That page now reads as a list of about 106. Checked against 40 real restaurant, shul and grocery sites from the seed: none taken for a list. Still not a list: a page of names and towns that says no Meat, Dairy or Parve.
  - Not yet given: a calendar, an eruv (no status page found for the Five Towns).
  Still on dev: the community and its 8 drafts, for the user to open at `/fivetowns/admin` on a preview and judge.
- **A list given in the Add box is read once and never again** (found Dec 24, answering the user's "it doesn't keep reading the list? I'm confused"). In `api/admin/drafts`, a calendar and the three lists with readers of their own (Keystone-K, KCL, Mekor) are saved to be read nightly; any other list is read then, its places drafted, and nothing is kept, so a place it later adds or drops is never noticed and it isn't under Lists. Claude first told the user it was "watched for the page changing"; that is the old Watches tab's "+ Add a kosher list", not the box. To build: keep the list, read it again nightly with the same reader, and send To do "new on the list" and "no longer on the list". The piece a new community most needs from the kosher side. **BUILT Dec 24** on `claude/wizardly-heyrovsky-479240` (its own pull request, on top of `claude/add-pages`): a given list is saved as a watch of its own (`placeListWatch.ts`, no migration), shows in Places under Lists with its certifier's name, the places that say that certifier, and Remove; given twice it says Already added. Each night its page is fingerprinted, and the AI reads it only when its words changed, from the night's reads (`placeListRun.ts`). To do gets a draft for each new place (10 a night at most, their sites unread) and one card for each place that says the certifier and is off the list, to take it off or keep it; one turned down isn't sent again. Never from a reading that wasn't whole, and never when over half look gone at once. Places the list agrees with have their hechsher dated "Checked". No agency or page is named in the code. **Not built, Claude's calls:** a change of Meat or Dairy on a place the guide has; a delete card when the certifier was its only hechsher (Keystone-K's watch files one; this files the take-it-off card, which says to put the right one in first); moving the three hand-written lists onto this reader. Not yet run on a real list against a database: unit tests with made-up places, and one real page read with nothing saved.
- **Menus read the new way?** (Dec 24, your question: "do you think it would benefit from doing the watch the way we do it now? from my understanding the new watch is one thing that just tweaks what it's looking for depending on the thing. Would that be something to do with menu and shed the old way and will it improve it?"; "not highest on the list".) Claude's view, not decided: yes in principle, dishes as one more thing the page reader looks for, so there's one way to open, read and quote a page and one budget. What it would likely gain: finding the menu page itself (today a menu needs a menu link first). Unmeasured: whether it reads dishes better; no menu has been judged. So put about 20 menus in the exam first, then move it only if the score holds.
- **Keep Meat/Dairy and a mikvah's sections nightly too** (Dec 24, the user: "I assume we should keep the ones for Every night after, right?"). Claude: yes for both, from the page already being read; not the short description, which is written words and would churn.
- **Next, once `claude/add-pages` is merged: where the watches really stand** (Dec 24, your words: "I'm just confused what's live now and what isn't for watches. And if we're actually at a place where the watch product is good or not"; "let's get this up and merged and then we can talk about watches/reader. Because that is the thing I want to work on next. I just want to know what's actually live and in place and what isn't and what's a day 1 type thing and what isn't"). To do: one plain list, from the code and `docs/watches.md`, not from this tracker's headings: each watch, whether it's live, only trialled, or an idea; and which a new community needs on day one. (Claude listed seven ideas as untouched that had trial work behind them; the user caught it.)
  **Given Dec 24, from `docs/watches.md`, the schedule and a read of live (read key, nothing changed).** Live that morning, Philly: Google 133 places; own-website hours and contact 14 + 8; minyan times 26 of 27 shul pages; menus 51 of 57 (2 failing: one drawn by a script, one turning the reader away); kosher lists 3; hospitals 7; eruv 4; links 89 weekly. 121 of 125 read, 4 held over for want of reads. **Events is switched off on live.** Nothing waits in To do on live, and 15 changes went through in 14 days (13 approved, 2 refused). The new readers merged in PR 525 that afternoon, so their first night on live is Dec 25. Still to do with the user: go through this list together and pick what the reader work starts with.
- **Say more about the places on the home** (Dec 24, your words: "I wonder if it also makes sense to say more about these places. Like give a bit of personality to this homepage and give people a little more information about these places instead of just names"). Claude's view, not decided: yes, and start with what a category page's row already says and the home's row doesn't: the hechsher and Meat, Dairy or Parve beside the status, and the place's own short words on a line under ("Vegan pizzeria"). No line where a place has none. It's the one-row-everywhere rule again, and Dec 16's "most people never open the place". Pictures and bigger "post" rows would give more personality and cost more; later, if the words aren't enough. Unchecked: how many places have short words of their own (Food's were written in a batch; other pages may have few). The user after: "Yeah we have some descriptions. And I think for grocery stores we can say what things people can find there. Restaurants too if we still have the menu watch… since we actually have some space on a page like this"; and "we can also say more words. Like a tweet or social media whatever. It can and maybe even should be more loose if we can." **BUILT Dec 24** on `claude/add-pages`, taking that as the go-ahead for the three changes asked about (`homePostWords.ts`): each open or new place says its hechsher and Meat, Dairy or Parve, its own short words, what you'd find there by name (a store's items too, where a list's row only counts them), and its caveat ("Some drinks not certified"). On dev at night: 12 posts, 6 with words of their own, 11 naming things. **Not built: the looser, tweet-like voice.** Everything shown is the guide's own words; nothing is written for the feed. Claude's view: a looser voice means the AI writing a line per place, which needs a person's OK per line before it's shown (the AI never supplies a fact); worth trying as drafts in To do, not live.
- **The home's middle looks dead beside "53 open"** (Dec 24, your words, with a screenshot at night: "the contrast of how many things are open and what the middle front page is showing feels a bit weird idk if that's just me. Like it feels like the city is dead because we're only showing 6 things but there's 53 things open still"). What it is: the feed shows at most 6 open places, 5 events, 4 minyanim and 2 new places (`FEED_LIMITS`); late in the evening only the open places are left, so it's 6 rows, then "That's it for now". Claude's view, not decided: the six aren't the problem, the ending is. "That's it for now" says there's nothing more straight after showing six of 53. Say what's true ("6 nearest of 53 open") or drop the line and let the "All 33 open in Food" buttons end it; and when the feed has only open places in it, show more of them (say 12), since nothing else is competing for the room. **BUILT Dec 24** on `claude/add-pages`: "That's it for now" shows only when nothing was left out, and with no event this week and no minyan left today twelve open places show.
- **"+10" on Right now's Shacharis row when the minyanim are tomorrow's?** (Dec 24, your question, with a screenshot of "Shacharis 11 tomorrow" beside Food's "+32".) It's left off on purpose since Dec 14 (board right-now-photos-dec14, C: "tomorrow's first, alone, as a closed row's"): the "+N" stood for "this many more right now". **Decided and BUILT Dec 24** ("Add the +10") on `claude/add-pages`: tomorrow's row has its "+N" too.
- **A computer's location pill saying "Central Philadelphia" when nothing is set?** (Dec 24, your question: "on desktop should we say central philadelphia instead of set location since we do have a location set?") Claude's view, not decided: yes. Every distance on the page counts from there, Set location's list already says so, and it's your own Dec 11 point ("it should be real since that's the real location"). Keep the pin an outline, filled only for a place you chose, so it still reads as the default and not your pick. What it costs: the words "Set location" are the invitation to set one; the outline pin and the tap have to carry that. A phone has no words either way. **BUILT Dec 24** ("Change the pill") on `claude/add-pages`: the pill says the centre, the button is named "Set location: Central <region>", the pin stays an outline.
- **The Map says a distance from the centre too** (Dec 24, decided: "Remove the rule"). Nov 18's rule, no distance on the Map until a location is set, is gone: its rows say how far from the centre, as a list's do. Built on `claude/add-pages`.
- **Is the home's search list best practice on a computer?** (Dec 24, your question, with a dark-mode screenshot.) Claude's answer: yes, matches dropping under the box being typed in is the standard there, and unlike Add to You's old bubble it hangs off its own box, not over a sheet. The screenshot showed a fault, **fixed Dec 24**: the first row's second line was dark blue on a dark row.
- **The Map's rows look a little different from the others** (Dec 24, your words: "The listings in map look slightly different from others. Like distance and neighborhood and such"; "idk if it's for now or not"). Claude hasn't looked yet. One screen's rows should be every screen's (Nov 30), and the Map's sheet rows were made the category rows on Oct 15, so this is drift since: compare the two and say what differs before changing anything. **Compared Dec 24, in the code, not yet on a screen** (`NearbyList.tsx` beside `GenericListingCard.tsx`): (1) distance: a list says it beside the name, at the right, 14px plain; the Map at the row's end under a small round category badge, 12px bold. (2) neighbourhood: the Map adds " · Center City" after the name; a list says none. (3) "Checked <date>": a list has the line; the Map has none. (4) the name: 17px on a list, 16px on the Map. (5) the small category badge at the Map row's end, which a list hasn't. On purpose and to keep: the Map's icon is the category's (it mixes kinds) and its facts can lead with the category's name. **BUILT Dec 24** ("should we just do it now?") on `claude/add-pages`: (1), (3) and (4) are now the lists'; (2) the neighbourhood is off the name line (cut to "Ritte…" at the bigger size) and said only on a row with nothing else to say. Kept, each asked for earlier: (5) the small badge (Oct 16), and no distance on the Map until a location is set (Nov 18), where a list counts from the centre. Seen on a phone and a computer.
- **Colour that guides without reading** (Dec 24, your words: "I still wonder if there are ways we should be using color better. Like as a focus and to get people to do without thinking or looking. Like I ordered movie tickets and didn't have to really read or think it all. It just happened because the website guided well. One thing I'm wondering about is the location button since I think that could be an important one"). Claude's view, not decided: the ticket sites do it with one coloured thing a screen, the next step, and everything else plain; the site's rule already points that way (blue for a screen's one main button, never for what's chosen). Worth a pass screen by screen asking "what is the one thing to do here, and is it the only coloured thing?". The location button: colour it only while nothing is set and distances are showing, as the thing to do; plain once set. Not drawn.
- **The site finding places from nothing** (Dec 24, your question: "where are we with the site being able to find things on its own? Is that something we're still even trying to do?"). Where it stands: it keeps what it has current, and finds new places in what it already reads (a list, a calendar, Refuah); searching a city cold is trial scripts only (Atlanta: a page found for 5 of 7 mikvahs). Claude's view, not decided: still a goal, not for this ship; a list someone chose to give is a safer source than an open search (the Messianic congregation came from one); later it would feed the box's own drafting code and arrive in To do as suggestions.
- **Lists as a tab of its own: "here's what we're reading from"?** (Dec 24, your idea, for after: "the things that don't happen on their own that we need to feed to the website… certifications, event pages, emails… You'd be able to search and sort by category… is that just watches again? I feel like an admin might want to know where our events are coming from.") Claude's view, not decided: keep the line between a place's own sources (on the place) and things handed over that aren't one place's (Lists); adding every shul's website makes it Places or Watches again. Make it a tab when a real admin looks for it and can't find it.
- **A newsletter links itself** (Dec 24, your question: "do we really even need to tell the site about a newsletter or can it be smart enough to just read it and then add it to the list on its own?"). **Decided Dec 24 (the user: "great should we do that after?", Claude: yes): the first thing built after shipping**, on its own branch. When the sender's address is at the place's own website, link it without asking; otherwise ask in To do as today (it already offers a guess). Nothing it reads goes on the guide unapproved either way. Signing up stays the admin's. **BUILT Dec 24** (branch `claude/admiring-jones-ccf8e6`, `ownSitePlace` in `newsletter.ts`, `linkItself` in `newsletterRun.ts`): a new sender, or one already waiting in To do when its next email comes, links to the one place whose website is the same host as its address ("www." or not), and that email is read for the place. Stricter than To do's guess: no domain under the website's (mail.shul.org), never Gmail, a mailing service or a shared host, and only when the receiving server found that domain really sent the email. Claude's additions, not asked for: that last check; a newsletter an admin removes or puts back in To do is kept as a marked waiting sender, so it asks again and never links itself; adding a waiting sender's address on a place links it, where it was refused. **Eruvs too** (the user, Dec 24: "yes, eruv should do it like any other category should just like we're saying"; Claude had first left them out, since a status email goes live unapproved): a sender at an eruv's own website becomes its status email, as "Link it" on its listing does, and that email is read for the status; only when the eruv has no status page or email yet. A status email an admin empties is kept as a marked sender, so it never links itself again. Not built: nothing on the place says it linked itself (it looks like one an admin linked), and no note in To do or the nightly email that a link was made.
- **The tabs stay as they are** (Dec 24, decided): after talking the categories idea through, the user: "you're right. this is nonsense. let's keep going on the main things." Claude first took "the main things" to mean a list in the Add box and began it; the user: "no please continue with the watches removal and things from before. Just not the latest craziness." So: only the categories idea is dropped. The build goes on as agreed: a shul's calendar on the shul, Watches out of the admin's menu, the Settings lines; a list in the Add box after (its reader is in `placeListRead.ts`, tested and not yet used).
- **The tab as categories?** (Dec 24, your question: "we shouldn't have the tab be categories and the list is categories and in each category is a place and we can add new categories or edit categories and get everything about a category in each place?" It followed "lists are pretty category based".) Claude's view, not decided: yes; each category holds its places, its lists, Add and its setup; search by name and Not checked stay across everything. To draw first. Also yours, same day, built into the Lists screens: no "read last night" or "stop reading", just the list and "Remove this list?" ("it's all places for them").
- **Do Places' Watch and Source menus stay?** (Dec 24, your question: "do we want watches and source anymore? does an admin think like that or need to know about that? I do agree that lists are important but I'm wondering if they need more than that or not." Also yours: a list being read "isn't a setting".) Claude's view, not decided: drop both menus, keep Category and one "Not checked" filter; where a fact came from stays on the place's own listing; lists get a "Lists" row at the top of Places (name, its places, Stop) and need nothing more; a calendar sits on the shul it belongs to. **Drawn Dec 24** (the user: "Yes, draw it"): canvas page "Places without Watches", boards L0 (today) to L6. Not built until the user says.
- **Everything an admin gives is places** (Dec 24, your words): "from an admin point of view they are adding places. A list is a list of places. A calendar is a list of events, which are places." So one Add box takes a place, a list or a calendar, and each arrives in To do; a list or a calendar keeps being read after it's given. A short "still being read" list under the box, with a way to stop one: Claude's addition, **agreed by the user Dec 24** ("You're right. they might want to know which lists are being read"); not built. Where it goes changed the same day: the user, "so to see lists being read I need to try adding something?"; Claude's view since: in Settings, on the page that says how the guide stays current, not under the box (not yet confirmed by the user). With that, no Watches tab is needed; a few lines in Settings. Built so far: the box for one place, the owner's switches. Correction recorded: a shul's newsletter is already set up on the shul in Places, not in Watches; only "+ Add a kosher list" and the events calendars are still inside the Watches tab.
- **Before a new community is "easy"** (Dec 24, Claude's two gaps, raised when you asked where this leaves us; not decided): a list given in Add's box (an agency's page of places), and "add all the ones with nothing to look at" for a first batch of drafts.
- **The admin is places-centric** (Dec 24, your words): "I think it's all going to be places centric now. We add places, and things that help us find information for places… an admin adds places, can change the layout of the site and can approve places." A direction, nothing removed yet.
- **Explain watches in Settings, as we'd say it now** (Dec 24, your words): "maybe in settings we can explain how watches work… we can add places or lists and when we get a place we find everything about it… watches should just be something that works and isn't something an admin should be particularly concerned with at all." Claude's view: a three-line page in Settings ("How the guide stays current") over the on/off switches and when each last ran; "checking has stopped" goes to To do; pointing us at a page goes on the place. Before the tab can go: giving a list in the box isn't built. Not drawn, not built. Then, on the on/off switches: "I'm not even sure we want this anymore. that feels like something an admin shouldn't control." Claude's view: the switches move to the site owner's console as an emergency stop, "last ran" goes (the owner hears by the nightly email), and an admin keeps only "stop checking this place" on a place. It means watching is on from the start for every community, at the owner's cost. **The user: "agreed", then "Yes, build it" (Dec 24). BUILT on the branch** (`jobSwitch.ts`, `/api/admin/communities/:slug/watching`, `CommunityWatching.tsx`; the community's own route refuses the switch; "didn't run" is off the admin's rows). Still not built: "stop checking this place" is where it was, and the Watches tab is still a tab. As decided: a community admin doesn't control the watches; the switches go to the site owner's console; "last ran" goes; an admin keeps "stop checking this place" on a place.
- **Take Watches off the admin's main tabs?** (Dec 24, your question, not a decision.) Once a place arrives as a filled draft and the nightly run finds its pages itself, an admin has little reason to visit Watches. Claude's view: move what's left (each kind on or off, when it last ran) under Settings; anything broken already goes to To do. Not drawn, not built.
- **Google's checks may add up; check only on a change?** (Dec 24):
  "Google checks might add up. is there some way to do the equivalent
  of only check if something changes or not really". Asked while
  talking through upkeep. Not decided.
  Measured the same day ("yes measure it"). **The cheap daily check
  and weekly refresh are already live** (since Sep 29,
  `api/cron/sync-hours`): every night each place is asked only whether
  it is still open; its hours, phone, website and description are
  refreshed weekly, a seventh of the places a night. Claude had told
  the user the full request went out for every place every day; that
  was wrong, read off the field list and not the cron. Live Philly
  (read key, Dec 24): 163 approved listings, 133 with a Google place,
  so about 4,000 Place Details requests a month, about 570 of them
  full. Google's price list as a search of developers.google.com gave
  it (not checked on the account's own bill; the pages disagree with
  each other): Place Details (legacy) $17 per 1,000 with 5,000 free a
  month; the basic fields add nothing, Contact (phone, hours, website)
  $3 per 1,000; the description's charge not found. So one community
  sits under the free 5,000 and costs a few dollars a month at most;
  the cap is per account, and trials' lookups count against it too.
  Ten communities would be about 40,000 requests, some $600 a month,
  nearly all of it the nightly "still open?" request, which costs the
  same $17 per 1,000 whatever it asks for. So at scale the saving is
  in asking less often, not in asking for less. Google has no "only if
  changed". Not decided.

- **The computer's middle stays a feed, filled with current things**
  (Dec 24, on boards J1 and J2): "I like the idea of each, but I think
  I like the framework of what we have today. modeled after twitter
  and algorithm type scroll type stuff, but the content will be the
  current things. what do you think about that". A question, not a
  decision.
  His reason, when Claude proposed time order (Dec 24): "the idea
  behind these social media things is that we don't want to look at
  lists on a homepage", and "like the whole website is lists. this is
  the one place to not have that".

- **The admin's Add as a message box, like Tell us** (Dec 24, on
  board B5: "I like B5 a lot. Should B1 be like that?", then "having
  something that messages what they can fill in and then says thanks
  or something. idk is that bad if it can't talk really? maybe idk").
  Not decided. Claude's view: fine if it never pretends: the box says
  what to send, replies are a status, a question is told it can't be
  answered there. Also his: tap the "Reading" line to see the
  breakdown; and the email row is about a place that exists.

- **Checked or verified on the rows themselves** (Dec 24): "putting
  checked/verified on listings in the rows themselves I think. Not
  saying we should for sure do that but at least talk about where and
  how to display whether something is up to date." A talk to have, not
  a decision. It would change Dec 16's call (the checked date beside
  the fact on the place, not on every row: "on a row it read as a
  warning").
  His reason (Dec 24): "being able to ensure users from the start
  whether something is up to date or not vs each time they look at a
  row they're wondering if it is. Not committed to it."
- **Events on the computer's middle of the home, and in Right now**
  (Dec 24): "want to talk about the desktop middle screen and the
  right now section. I think putting events in both of those could be
  the cherry on top to fill in a functioning website." To talk
  through; Dec 16 put events on the place that holds them and in one
  This week list.
  Open, in his words (Dec 24): "I'm not sure if middle screen should
  be events only or all the right now stuff. Also I'm not sure if any
  of it should be reflected in mobile or leave mobile how it is and
  just add events to right now like the others."
- **The admin's screens for adding a place or a source** are still
  the next step after the shipping list (Dec 24: "we also had a next
  step of some screens, right? Just want to make sure we're still on
  track for that"). Drawn first, on the whole-listing script.

- **Admins feed a community's lists when it starts** (Dec 23): "it's
  good that we're able to have a functioning product without it but I
  also think it'll be good for admins to feed it to the website when
  new communities start." A kosher agency's list, given up front,
  beside tracing a restaurant to its certifier from its own site.
- **How long a whole listing takes** (Dec 23): "I am a bit nervous by
  how long it takes, but I think that's not what I'm up to yet. First
  to see if the product works then to see how to make it scalable."
  Speed is for later, by the user's choice; ten places took about a
  quarter of an hour as trial scripts run one after another.

- **A whole listing from one thing given** (Dec 23): "can we put
  together a whole listing. Place on maps, logo, fill in fields … If
  restaurant can we get certification, short description, meat/dairy
  … from the admin perspective can this website truly self serve to a
  point." Also: an admin enters a website, adds a list, gives the
  Google place, or says we've subscribed to an email, and the product
  does the rest. Asked as a question ("is that something we'd want to
  strive for too or not really?"); Claude's answer was yes, as one
  draft listing the admin approves. Not decided, not built.

- **Test drawing the eruv in other cities** (Dec 23: "I do want to come
  back to that. I'm sure it won't be easy"). Only status was tried on
  the ten eruv sites. The site draws a Google My Maps map or a KML or
  GeoJSON file and nothing else; how many eruvs keep their map that
  way isn't known. Events first, by the user's choice.

Every idea the user has raised and not had built, in one place, so none
gets lost (the user, Dec 16: "I threw out a lot of things and don't want
to lose track of them"). Each line points to where it's written up. New
ones go here the day they're said. Swept from messages Dec 12–16.

- **Fable for finding a city's lists** (Dec 23, the user: "For finding
  lists I feel like I could use fable for that if I really want to.
  that's actually a one time thing more or less"). An idea, not decided.
  A city's kosher agency and its list page are found once per city, so a
  dear model's cost barely counts there. Claude's note: an admin giving
  the address once does the same job; which is better depends on why a
  list wasn't found (site down, none published, or there and not
  recognised), not yet recorded per city.
  The user, later that day, on what was meant: "with fable I didn't
  mean coding that in I just meant finding lists could be done ad hoc
  like we're doing now in theory. not saying we should". So: Claude in
  a session like this one finding a city's list by hand, not a model
  wired into the site.
- **What's missing counts like a missed minyan** (Dec 23, the user, of
  the quarter of a kosher list left for a person and the mikvahs with
  nothing to read: "I view these as almost equal issues to missing
  minyanim. to be reliable I also want to make sure we lower the amount
  that's missing (not sacrificing accuracy of course)"). Not built.
  Claude's suggestions, the same day: count coverage beside right and
  wrong (of a list's places, how many are on with each fact); match on a
  second identifier before waiting (a phone or website beside the
  address); rules for the near-miss addresses seen; a stronger model
  only on what still waits, at no wrong place taken; for a mikvah with
  no website, look by name and on its host shul's site, and list it
  with its phone and "by appointment" as the answer it is.
  **Decided the same day: a place's phone may be used to confirm a
  match** (the user, of matching a list's place to Google's on a second
  identifier: "I like the phone idea btw"). A business's public phone,
  for confirming that a list's place and Google's are one; not a
  person's, and the rule on what is taken from directories stands
  otherwise. Not built. Also the user's, on mikvahs with nothing to
  read: "is google the only option here? Like is there a way to find
  the website? … it could give us a primary source of info at least".
  Not tried yet: our own shul list for the shul a mikvah sits in, a
  plain web search by name and town, the host's site from the contact
  mikvah.org gives, Chabad's directory (the user: "I'm open to chabad
  btw"), and finding by hand in a session what's left.
  **mikvah.org is a finder, not a source** (Dec 23, the user: "I'm not
  convinced that mikvah.org is an authoritative source either. It's
  just an aggregator I think. So idk what we do with that. Ideally we'd
  use it to find websites themselves which are primary source"). An
  idea, not built. It fits what the by-name search showed the same day
  (an old address, a wrong shul, a mikvah nothing else has). Claude's
  reading of it: mikvah.org names the mikvahs to look for; what goes on
  a listing is confirmed from the mikvah's or its host's own site
  where there is one, and what rests on mikvah.org alone is said to be
  unconfirmed.
  The user, a little later: "I'd say it's like shuls too. we can have
  some lists but a lot of the gathering needs to happen still be done
  by us. So we can maybe find lists like we find shul lists or shuls in
  general. Mikva is hard because it's very possible they're not on
  google maps. Obviously it's better when they are but something to
  note". So: mikvahs gathered from several lists as shuls are, none of
  them the authority; and a mikvah that isn't on Google Maps is still a
  mikvah to list. Claude's suggestions, not built: a town's shul sites
  as a finder (the shul watch already opens them, and a shul with a
  mikvah says so), beside mikvah.org, Chabad's directory and a
  community's own "resources" page; and a listing that can stand
  without a map pin, with its address as the list gives it.
  **Decided, Dec 23** (the user, asked whether a mikvah's booking
  number can go on its listing and whether a mikvah can be listed
  without a map pin: "yes"). Both. A mikvah's own number to book on is
  the service's contact and goes on its listing; a person's details
  from a directory still aren't taken. A mikvah that isn't on Google
  Maps is listed on the address its source gives. Not built: how a
  listing with no pin looks and sorts by distance is a drawing first.
- **Next-level things the user is excited to expand to** (Dec 23, while
  the Philly dry run ran: "there are still things I'm really excited
  about expanding to"). Ideas and questions, not decisions, in the
  user's order:
  - Whether minyan, restaurant and mikvah are at the "good middle"
    already, and so whether to get to a good place with next-level
    things. "Idk if we're done with mikvah are we? Did we say that we
    already implemented finding sources for them?" (No: decided and
    tried by hand on 11, not built.)
  - Restaurants: searching for more certification lists. "Right now we
    just found a random list from some aggregator websites. I'm sure
    there are more."
  - Then eruv and events, "and maybe schools and childcare if those are
    easy".
  - Bikur cholim: "that I think isn't too hard because we have refuah
    as the source, but I also know it's working the old way and not
    sure if there's something we'd want to do to bring it in with the
    way we're doing watches now."
  **Decided the same turn: bikur cholim is the first expansion, after
  Philly** (the user: "Yes, bikur cholim"). One expansion at a time,
  each with a fresh-city test before it is trusted; then finding a
  city's restaurant lists properly; then mikvah finding, eruv, events.
- **Hospitals from Refuah, the other way round** (Dec 23, the user, of
  the Refuah watch: "should we do the opposite? Whichever place is on
  refuah we find the hospital and add that?"). An idea, not decided.
  Today a hospital is added to the guide first and then matched to
  Refuah. The reverse: ask Refuah which hospitals near the community
  it has help for, and propose those as hospitals to add. Claude's
  view: yes, as how a new community's hospitals are suggested (it
  leads with what exists, and only 8 of 24 big hospitals tried were on
  Refuah at all), with a hospital Refuah doesn't have still added by
  hand, and a Refuah record with nothing in it left out.
- **Finding kosher places where the agency's list is poor** (Dec 23,
  the user, of KCL's list of bare names: "If KCL is the only problem
  child I'm fine with that. I just want to make sure the average
  certification is fine … I might call them. But I want to make sure
  we're equipped to find kosher restaurants even if the sites are less
  than ideal. Like lakewood people definitely find restaurants. Idk if
  that means we need to find our own kosher lists and cross reference
  them with certifications or something"). An idea, not decided.
  Claude's reading: turn the search round for such a town. Find its
  places from where people find them (Google's places that call
  themselves kosher, a local directory, a community's own guide), and
  use the agency's list as the check on each: a place is shown as
  certified only when its name is on the agency's list. The list of
  bare names is poor for finding and still good for confirming.
- **Something that zooms out and puts a shul's pages together** (Dec 23,
  the user, of a services page saying "evening services" where the
  calendar says Mincha/Maariv: "we don't have anything that zooms out
  and puts it all together"). An idea, not decided. Today each page is
  read alone; the joining decides which page speaks for the weekdays,
  Shabbos and each week, and treats two names as one minyan, but it
  never takes the better name from another page, and never uses two
  pages agreeing (or not) as a sign of how far to trust a time.
  The user, later that day: these are "little notes and you can take
  what you think makes sense", not decisions; and whether a stronger
  model could be the one that puts the pages together while cheaper ones
  read. Claude's view: the putting together should be code's (which page
  speaks, whether two agree), with a stronger model only on the few
  cases code can't settle: a PDF or a picture, two pages that disagree,
  a change about to be filed. To be tried on the exams once the AI
  account's limit allows.

- **A stronger AI model for the readers, if it really moves accuracy**
  (Dec 23, the user: "I'd rather accuracy over money if you think it
  will really move the needle"; they'd rather not, for cost at scale).
  An idea, not decided. Claude's answer: measure it on the frozen
  set-aside exams (`TRIAL_MODEL`) before choosing; and the larger lever
  is which kind of page a time comes from. Claude's marks on the three
  fresh batches by kind of page: a shul's calendar 96% of lines right
  (98% without the "Minḥah" naming bug, since fixed), other pages 89%,
  PDFs and pictures 75% (only three pages).
  The test (`EXAM_MODEL=<model> npm run exam`, which swaps only the
  model and counts tokens), one clean run each on the two newest minyan
  batches, Dec 23: gpt-6-luna (today's) 295 to 296 of 315 and 222 to 223
  of 229 right lines, 8 of 27 wrong still read on the third batch;
  gpt-6-sol 307 of 315 and 223 of 229, 0 of 27 wrong still read, and it
  read the old bulletin PDF as only the days it covers; gpt-6.3-astra
  211 and 191, dropping right lines, so out. Mikvah the same on all
  three. NOT SETTLED: gpt-6-sol's second and third runs are void (the
  first refused for too many requests at once, four exams in parallel;
  the next because the OpenAI organization reached its spend limit
  mid-run, which stopped every model). About 40 lines it gave are
  unjudged, and its price per community isn't worked out. One exam of 32
  pages is about 0.8M tokens in, 0.1M to 0.3M out.


- Remove the silence on denomination where we can (the user, Dec 23: "I'd
  love to remove the silence if possible"). Claude's ways, none built: the
  shul's name (Young Israel, Chabad, Agudah), a link on its site to its
  movement, the movements' own lists of member shuls. Not guessing from
  practice.
- Times given "by appointment": a "By appointment" mark on hours, in
  place of "Open now" (Dec 23; the user asked about showing them as
  hours, then chose note only for now). For later, if many places post
  times this way.
- **Don't keep patching the old hours reader** (Dec 22, the user, on hearing mikvah hours are read by the older general reader with none of the minyan reader's checks: "why are we doing this? Is it better to not use old? Weren't we talking about that?"). Claude had added three instructions to it that day, which is patching. Claude's recommendation, not yet a yes: rebuild hours-by-day reading on the minyan reader's design (each day's hours with the page's own line, checked by code, two readings agreeing), for every place with hours, not only mikvahs.
- **No drawings until the product is good and reliable** (Dec 22, the user, of drawing the finders as watches: "I'd rather not start drawing pages until I know that the product is good and reliable. is that a bad idea?"). Claude agreed: what a finder reliably gives decides what its row has to show. Not yet said: what "good and reliable" is measured by.
- **As many fields as the watches can fill, for minyanim, restaurants and mikvahs** (Dec 22, the user: "I do ideally want the end state to be that we can get as much as we can for a bunch of the fields… like the short description, meat/dairy, type of place, denomination, etc.", then "logo"). Trials exist for Short Description and Meat/Dairy (`foodSites.mts`), Denomination and Nusach (`shulNusach.mts`), certificates, mikvah hours and notes; none is a watch yet. No reader yet: type of place, logo and photos, the kosher standards field, grocery items.
- **Judging everything isn't realistic** (Dec 22, the user: "judging everything every time feels like a lot. Even judging everything once just might not be realistic"; they'd judge once the readers are in a good spot). Claude's proposal, not decided: Claude judges every line, the user sees only what Claude marked wrong, missed or in doubt plus a small random sample of its "right" marks, which measures how far Claude's judging can be trusted.
- **A more robust exam, once the waiting trials are judged** (Dec 22, the user: "I think we can build a more robust exam, once we do that"). Today it knows 28 pages of 14 Philly shuls. Not designed yet; Claude's thought: the 29 new-shul pages go in first, then a restaurant and a mikvah exam of the same shape.
- **A list finds a place; its own website and Google say whether it still
  runs** (Dec 22, the user, thinking aloud about shuls: "no one place
  will have all shuls… we could piece together a bunch of different
  sites", "I'm not sure which will remain up to date. But I'm also not
  sure if it matters if we check if the shul runs on our own", and for
  mikvah.org "just use that to get the website and have the website be
  the decider of whether this place still functions… We can also have
  google help confirm"). Not decided. Food differs: a hechsher list is
  itself the fact, so it must be current. Next: try the OU, Chabad, USCJ
  and URJ directories as shul sources (the user: "yeah that works").
  The user, Dec 22: GoDaven and Shtetly "are solid sources too", unsure
  how current GoDaven is or whether Shtetly can keep its data up; open
  to Google as a finder, "just worried about cost". Checked Dec 22:
  GoDaven's robots.txt allows everything but its admin pages; Shtetly's
  allows ordinary crawlers but turns away AI readers by name (GPTBot,
  ClaudeBot and others) and its /api and /data, so it isn't read
  without asking them. Neither's terms page was found. And half of
  mikvah.org's mikvahs give no website (65 of 129 do; the user: "that's
  crazy"): not yet checked how many have one that mikvah.org just
  doesn't link (their shul's site, Google's place).
- **Where shuls can be found from, tried** (Dec 22, the user: "Yes, run
  both"; `scripts/trial/shulSources.mts`, trial
  `2026-12-22-shul-sources`, judging page :4339). Within 30 miles of
  Center City, set beside the guide's 14 shuls:
  Google (its "synagogue" places around five centres, 15 calls): 100
  places, 13 of our 14 (not Chabad of the Main Line), 77 we don't have,
  55 of them nowhere else. It stops at 60 a centre, so more centres
  would find more. The OU's finder (the list its own page loads, 2,662
  in all, with each one's movement, website and whether it is an OU
  member): 26 near Philly, 5 of ours, 20 we don't have. Young Israel's
  branch finder: 3, none ours. GoDaven (its search in a browser, as a
  visitor: the nearest 50 of its 63): 6 of ours, 41 we don't have, 17
  nowhere else, many of them minyanim that aren't shuls (a law firm's
  Mincha, yeshivas, schools). 25 places we don't have are in two or
  more sources (the three Young Israels, Aish Chaim, Beth Hamedrosh,
  Ahavas Torah, Raim Ahuvim, Chabad at Penn). Not read yet: Chabad's,
  USCJ's and URJ's directories answer a plain request with 403. That
  is their bot wall, not their wishes (corrected the same day, after
  the user asked "can we just do that": I had misread the robots
  files). Chabad's robots file allows its centers list by name
  (`/api/v2/chabadorg/centers/`); URJ's allows everyone but AI training
  crawlers ("search=yes, ai-train=no"), and listing a shul with its
  link is a search use; Reconstructing Judaism's only asks for five
  seconds between requests. So all can be drawn in a browser as the
  watches already do. Shtetly's is different: it says Disallow to AI
  readers by name, and it is the nearest thing to a competitor. The OU's list also holds people's phones and emails; only a
  shul's name, address, website and movement are taken. GoDaven's app
  loads its list with a key of its own; it is read only through its
  page, never asked directly. Not done: each found shul confirmed on
  Google and its own website, then read for times.
- **More sources, and the found shuls confirmed** (Dec 22, the user:
  "yes"; `scripts/trial/shulSources.mts`, `shulConfirm.mts`, trials
  `2026-12-22-shul-sources` (:4339) and `2026-12-22-shul-confirm`
  (:4340)). Added: Chabad's centers list, which its robots file allows
  by name and answers a plain request (4,253 centres worldwide with
  map points and kinds; 35 houses and shuls near Philly, 2 of ours, 20
  nowhere else), and Reconstructing Judaism's directory (names, towns
  and websites, no addresses: 4 matched to found places, 2 of them
  ours). USCJ's and URJ's finders put a bot check in front of the page
  ("Performing security verification"); Claude doesn't get past bot
  checks, so those two wait for the user to fetch them, or for the
  organisations to be asked. The watches don't either, by their own
  rule (`renderPage.ts`, Oct 20: a "prove you're a person" page "is
  given up on, not answered"); what they do for a shul's site that
  refuses a plain request is draw it in a browser, which these two
  still check. Whether to get past blockers ourselves has been the
  user's open question since Dec 17. Little is lost meanwhile: Google
  already finds the Reform and Conservative temples, so these two
  lists would add only their movement and a second witness. With all six sources: 34 places we don't
  have are in two or more. Confirming those 34: 24 are on Google as a
  place of worship at that address with a website that answers; 3 have
  no website; 1 website didn't answer; 6 aren't confirmed (Google calls
  four Chabad centres a business and a kollel a school; Keter Torah in
  Cherry Hill isn't on Google at its address, and a name-only match had
  first taken the Keter Torah in Teaneck, so a name match now has to be
  within two miles of where the lists put it). The 24 were then read
  for minyan times as fresh shuls (`fresh.mts`, trial
  `2026-12-22-shul-new-times`, judging page :4341): 14 gave times (219
  lines on 25 pages, to be judged), 10 gave none. Of the 10, at least
  four have a page that by its name should hold times and gave no line
  (Young Israel of Cherry Hill's /schedule, Aish Chaim's /prayer-times,
  Kehillas B'nai Shalom's /minyonim and /schedule, Torah Links'
  /minyanim, which couldn't be fetched). Looked into the same day (the
  user: "yes dig in"), two causes fixed:
  (1) Times in a box the page embeds. Young Israel of Cherry Hill's
  schedule is in a Wix table frame, not the page's words. A drawn page
  now hands back each embedded box's words (`renderPage.ts`, waiting up
  to four seconds for a box that loads its own data), and a page read
  for times whose own words give none is drawn and its boxes read
  (`framedWords.ts`). Never a zmanim table: the same page embeds
  MyZmanim's ("Latest shacharis 10:25", "Earliest mincha 12:29"), which
  read as minyanim would be wrong. (2) A picture called "minyanim" on
  the shul's own minyanim page is read as its schedule
  (`calendarPictures.ts`); Kehillas B'nai Shalom's page is that one
  picture. Not bugs: Aish Chaim's page shows last Shabbos's dated
  schedule, rightly not posted; Torah Links' /minyanim is empty.
  Reread (`2026-12-22-shul-new-times-2`, :4342): both now give times,
  so 16 of 24. Then (the user: "Yes, do both"): B'nai Shalom's picture
  turned out to be a dated bulletin ("Vayigash, December 18 – December
  25"), so its dated days were right and my worry was wrong. The guard
  is kept all the same: a page's pictures are now read whole first, as
  a PDF is, and one that gives times with no dates is the usual times,
  not this week's (`shulPageRead.ts`; one more AI read for a picture
  calendar). Its /schedule's "Shacharis Sat 10:15 AM" is a Learner's
  Service, for the user to judge. The six left were opened in a
  browser. (3) A third cause, fixed: Beth Midrash Harav B'nai Jacob's
  home page is pictures, and its half-year schedule is a PDF behind a
  picture button (`<img alt="schedule">` to current-zmanim.pdf). The
  finder passed the link over for having no words. A picture link now
  says what its picture is called, and "zmanim" and "luach" mark a
  link worth a look (`schedulePages.ts`). Reread
  (`2026-12-22-shul-new-times-4`, :4343): 8 lines, the next two
  Shabbosos, each right against the PDF, but in part only. Then read in
  full (the user: "Yes, read it in full"; `pagePieces.ts`): a crowded
  sheet that gives dates and isn't a month's grid is drawn, cut across
  at its blank lines into bands, and each band read under the sheet's
  own headings, five times, keeping what two readings agree on. Now 16
  lines on three runs in a row, each right against the PDF: the usual
  weekday Shacharis (with Rosh Chodesh and fast days), the two legal
  holidays at 8:00, and each Shabbos with both Minchas and Maariv.
  Guards added on the way, each tested: a usual time a reading wrote
  out on the week's dates stays usual (it had put 6:30 on Jan 1, where
  the sheet has 8:00); a time a few minutes from a better-attested one
  is a misread; candle lighting beside a Friday Mincha is dropped by
  the date's own candle lighting; Chanukah and Purim are never Yom Tov
  (`scheduleReader.ts`); a PDF the reader times out on is read as its
  picture. The joined reading is kept with the watch's readings under
  the sheet, so it is read once per sheet (about 25 AI reads). Not
  read: its "weekday Mincha" column, one time a week, which week it is
  for unclear. So 17 of 24. The
  other five: the Rohr Center, Vilna and Beth Solomon post no times
  (their pages and boxes were looked through); Chabad at Penn's and
  Chabad in Cherry Hill's home pages show only the day's zmanim, and
  their other pages weren't opened one by one. Framed words are read
  for shul times only, not yet for a mikvah's hours. The user, Dec 22, on GoDaven's leads going to an
  admin's To do: "I'm fine leaving that out for now. Still trying to
  perfect getting the most minyanim, restaurants, mikvah, etc. that I
  can reliably and accurately".
- **How often to look for new shuls** (Dec 22, the user: "are we going
  to keep searching google every day? Every week? Every month? If we
  can get a list maybe that is something we can read once a week").
  Not decided. My suggestion: the lists every week (they're read by
  code and cost nothing), Google once a month (about 15 calls a
  community), and the shul's own site and Google deciding either way.
- **Minyanim that aren't shuls** (Dec 22, the user: "this is big. Would
  love to find those somehow"): an office's Mincha, a yeshiva, a school.
  Google never calls them a synagogue. Seen so far only on GoDaven (15
  of its nearest 50 around Philly are nowhere else). To look into:
  GoDaven's remaining results and its temporary-minyanim page, lists of
  business-district Mincha minyanim, and shuls' own newsletters.
  The user, the same day: "the hard part is that I don't know if
  there's anything reliable… I assume these places don't have their own
  websites", newsletters "a good call", and of a list of business
  minyanim "is there any way to know if they're kept up to date?" Not
  decided. My suggestion: no list of these can be trusted to be current,
  so they are a kind of their own: found from GoDaven and newsletters,
  shown with their date, kept by people's one-tap "Still right?", and
  dropped from view when nobody has confirmed one for some weeks. A
  list's upkeep can be measured: read it twice some weeks apart and see
  whether anything moved, and set its times for shuls we read ourselves
  beside ours.
  Checked for GoDaven the same day (the user: "is go daven reliable
  even?", "Yes, run it"; a benchmark only, nothing of its kept). Each
  of its shul pages says when it was last updated. For the six shuls it
  shares with the guide: June 2021, Oct 2023, Jan 2025, Oct 2025, Dec
  2025 and May 2026. Weekday mornings set beside ours: 22 of 32 the
  same. Three shuls match on every weekday, the two oldest among them
  (Chabad of the Main Line, Sons of Israel): a shul's times hold for
  years. The differences: Mekor's 7:00 where ours is 6:55, Mikveh
  Israel's Monday and Thursday 7:15 missing, and a 9:00 at Lower Merion
  Synagogue that we don't have (not checked which is right). Its list
  near Philly still carries a temporary minyan from February, and most
  entries say "location unconfirmed". So: a fair lead for where a
  minyan may be, not a source for times; its last-updated date is the
  thing to go by for a minyan that has no website.
  **Decided by the user, Dec 22:** "I'm not sure I want to fully copy
  godaven, but reading it as a place to find a source I'm more ok
  with." So GoDaven is a lead only: it says a minyan may exist and
  where, and we then look for that minyan's own source (its shul's or
  host's site, a newsletter, a person). Nothing of GoDaven's own, its
  times included, is shown on the site. A minyan with no source of its
  own isn't listed from GoDaven; it waits for a source or for a person
  to add it. (This replaces my suggestion above of showing its
  recently updated minyanim with their date.)
- **Working backwards from Google's finds to the lists that have them**
  (Dec 22, the user, asking: "is it worth it to work backwards and see
  what lists we could have found them on… or is that not worth it once
  we have them on google"). Not decided. My view: not as a hunt for
  more lists, but the cross-match we already make is worth keeping for
  two things a list gives that Google doesn't: a second witness that
  the place is a real shul, and its movement. Work backwards from what
  Google missed, not from what it found.
- **Shtetly as a benchmark** (Dec 22, the user: "not to copy anything
  but just to see if what we're building reliably finds what shtetly
  has"). Agreed as an idea; its robots file turns AI readers away by
  name, so a person looks: the user pastes its Philly shul names (or a
  screenshot) and they are set beside what the sources found. Names and
  addresses only.
- **Mikvahs with no website on mikvah.org, checked** (Dec 22, 105
  Google calls; `trials/2026-12-22-mikvah-org/sites.json`). Of the 64
  it gives no website for: 25 have one through Google (the mikvah's own
  or its building's; a mikvah page was found on 6), 16 are on Google
  with no website, 23 have nothing on Google at the address. So about
  90 of 129 have a website somewhere, and about 39 have only mikvah.org.
- **Two entries at one address: one place, or not?** (Dec 22, the user:
  "I don't want to have hard rules just for the sake of rules.") About
  mikvah.org listing some mikvahs twice. Not decided; my suggestion was
  to join them on their own only when more than the address agrees (the
  same Google place, name or phone), and ask a person otherwise.
- **Places a watch can't match wait in To do, and admins' answers teach
  it** (Dec 21, the user: "flag this as a to do… I'd rather not focus on
  UI right now. And in terms of learning I totally agree"). A kosher
  list's place Google can't settle goes to To do as a one-tap choice: our
  best guess with Same place / Not it, a chain's branches to pick from,
  or Add without a map pin / Skip, with the agency's own page beside it.
  When admins always answer one kind the same way, that kind writes on
  its own. The card isn't drawn; the user wants the reader right first.
  Trial `2026-12-21-kosher-google-3`'s 49 waiting places are the cases.

- **A kosher watch fills Meat/Dairy, Store Type and the hechsher**
  (Dec 21, the user: "just like nussach and denomination if we can get
  the other aspects of a place from the watch like a meat dairy or
  listing the certiciation on the listing"), and turns each place on
  a list into a real place through Google. Trial results above.
- **Kosher standards as a field of their own, read from the
  certificate** (Dec 22, the user: "should we add that field like we
  added the specialty fields for minyanim… cholov yisroel… yoshon
  maybe"; "I actually see Bishul Yisroel Sepharadi from VKM"). Like the
  holiday prayers got names of their own, so search finds "cholov
  yisroel pizza" and the reader knows which words count. Proposed list:
  Cholov Yisroel / Cholov Stam, Pas Yisroel, Yoshon, Glatt, Bais Yosef,
  Bishul Yisroel (Sephardi), greens checked. Plain Bishul Yisroel likely
  comes with any restaurant hechsher (my understanding, not a ruling),
  so the Sephardi level is the one worth showing. VKM's certificates
  list these outright (Rafaeli's Palace: Bishul Yisroel, Sepharadi on
  request, greens checked, Pas Yisroel, Kemach Yoshon, Glatt). Next:
  reread the saved certificates for these, plus more of VKM's and other
  agencies', before adding any field (a field on live is a production
  write, asked first).
- **Guess Store Type, as the short description is drafted** (Dec 22,
  the user: "VKM also gives the type of the place… we'd want to try to
  get/guess those"). Today the list reader takes it only when the list
  plainly says it; nothing guesses it. Agency pages like VKM's also give
  a paragraph about the place worth reading for the short description.
  Proposed: one Food reader trial that reads the agency page, the
  certificate, the place's site and Google's kinds together and drafts
  Store Type, short description, Meat/Dairy/Parve and the standards.
- **A mikvah's sections read, not only filled** (Dec 22, the user:
  "yes"). The watch reads each section's hours, notes and phone, but
  which sections a mikvah has (Women's, Men's, Keilim) is ticked by a
  person, so a new section or a new mikvah is never noticed. Tried
  Dec 22 (`src/lib/sectionsOffered.ts`, trial
  `2026-12-22-mikvah-sections`, judging page :4332, waiting on the
  user): one reading over all the pages the finder found, an answer
  kept only when its quote is on a page. 15 mikvahs, 14 read. Philly's
  four: 9 answers, all agree with the ticks, none differ; Mei Shalva's
  keilim (ticked) gets no quote. Misreads seen: Ohel Leah "men not
  offered" from "we do not welcome men in the mikvah parking lot" (right
  answer, wrong reason); Moishe Zvi's men's quote is about the lock.
  The Dec 20 list's "Seattle" B'nai Sephardim is in Fort Lauderdale.
  Dec 22, the user decided: a place is where it is ("it's not about
  what the shul names, it's about where it is"). A section in the
  listing's building is the listing's, whatever the shul calls it; one
  at another address is a place of its own to list. Built: the sections
  reader is given the listing's address and lists a section at another
  address under "elsewhere" (place, address, quote); the hours reader's
  Dec 20 rule ("another mikvah of the same shul gives nothing") now goes
  by address too. Oakland's women's and community mikvahs are both at
  3778 Park Blvd, and B'nai's men's and ladies' at 3670 Stirling Road,
  so each is one place with all its sections.
  Appointment Required stays in the notes (my call; not on Philly's
  mikvah page).
- **mikvah.org as the list mikvahs come from** (Dec 22, the user:
  "should be a good source for finding mikvahs"). It is to mikvahs what
  a hechsher agency's list is to food: a directory by country, state and
  town (about 520 US entries linked from its US page), each with a page
  giving address, phones, contact, schedule ("Open By Appointment. 48
  Hours Notice Preferred."), supervising rabbi, how it's built, email,
  website and handicap access. Its robots.txt allows these pages. Around
  Philly it lists four we don't have: Mikvah Mayim Chaim (Rennard St),
  the NE Branch (Loretto Ave), Wynnewood-Overbrook and Elkins Park. Same
  three layers as food: the list finds a place, Google makes it a place,
  its own site fills the rest. Not tried yet.
- **Every place has the same three layers; an authority's list is
  where new ones are found** (Dec 21, the user: "certiciation is
  probably where we'll find our restaruants from so it might be the
  intro in most cases"). Google is the place, its own website fills
  what Google lacks, and an authority's list is how we learn it
  exists: the hechsher agency for food. Shuls have the first two
  already; their lists could be movements' directories (Chabad, OU,
  USCJ, URJ); the user liked shuls coming in from lists ("good call",
  Dec 21). A one-off food add could get its hechsher by matching the
  place against the agencies' lists we read, before any web search.
  Not decided.
- **A list's own links give the real address** (Dec 21, the user:
  Star-K's certificate "says the address in full", and on these sites
  "somewhere… they use a real address it might just be harder to
  find"; they also "call things different from what they're really
  called"). Where a list line has no street address, follow that
  place's own link (its certificate or detail page) for one before
  asking Google, and match on the street number more than the name.
  Tried Dec 21 (`scripts/trial/kosherLinks.mts`, trial
  `2026-12-21-kosher-links-3`). OU, Keystone-K, Star-K and IKC's lists
  already give a street address for nearly every place (the first runs
  undercounted: their test missed "290 8th Avenue" and "Hahaganah 21").
  A place's own website gives it (Lighthouse: 16 of 29; 6 links dead);
  VKM's page for a place links its certificate PDF, which has the full
  address, what it's certified for and "valid until" (9 of 16 found;
  the user saw it, Dec 21). Keystone-K's page hides the place's website
  and Parve / Pas Yisroel in a closed "Establishment Info" fold. IKC's
  remaining places are factories that give only a region. It fixed two
  of Google's wrong picks (Garde n Grille, That Sushi Spot); Rita's
  Valley Village stayed wrong with the right address, and Sababa
  Falafel matched one in California.
- **Check Google's pick against the list** (Dec 21, the user: "yes try
  both"). Tried in `scripts/trial/kosherGoogle.mts`, trial
  `2026-12-21-kosher-google-2`. When the list's street number and
  Google's first pick differ, ask Google's text search and take the
  place at the list's number, or leave it for a person: 11 wrong picks
  caught (Rita's Valley Village, Serengeti, Shevy's Babka, Brazilian
  BBQ), one fixed (Kosher Experience is inside the ShopRite at 2240
  Marlton Pike). A few are the same place a door or two off (Brodsky
  Center 345 vs 349, Kosher Catering 3489 vs 3491), so a person still
  looks. A line with no street number now must land in its list's state:
  3 of KCL's 30 didn't (350 Degrees in Minnesota). Naming the list's
  area when asking barely changed anything; Lighthouse isn't all Rhode
  Island, so it got none. "Same place by name" with no street number is
  still a guess.
- **Each agency has its own way of naming the place it certifies**
  (Dec 21, the user: "each one has some way that it confirms the place
  that it's certifcying… we should be on the lookout for even though
  each one seems to do it their own way"). So far: a street address on
  the list (OU, IKC, cRc), a certificate with the full address (Star-K,
  VKM), a page of its own (Keystone-K, OU), the place's website
  (Lighthouse). For each list, find what that agency uses and match on
  it, before the name.
- **Search first, then choose by what the list says** (Dec 21, the
  user: "yes build it"). Tried in `scripts/trial/kosherGoogle.mts`, trial
  `2026-12-21-kosher-google-3`, same 146 places, 160 calls. One Google
  text search per place (name plus the list's address, or its town),
  then: the place at the list's street number (or the number its link's
  page gives); else the one with the website the list links; else the
  only place with that name in the list's town (KCL: Lakewood and the
  towns beside it) or state; else a person decides. 77 at the street
  number, 4 by website, 12 by name, 49 wait for a person, 4 not found.
  The last run guessed "same place by name" for 55; now 12, and every
  one of the 12 looks right. A name match now needs every word that
  says which place it is ("Tessler Catering" is not "Catering", "Baked
  by Bracha" is not "Baked"); this alone stopped Plant City matching the
  town in Florida. Lighthouse's websites gave 10 street numbers (Ahimsa,
  Pianta, Zhu) and 4 website matches (RAS, Root, Soda Club, Spicy
  Moon). Some places under one roof stay "different name, same address"
  (Kosher Corner in Temple's Morgan Hall, Zinger Café in GW Hillel).
  What a person would see: the 49 waiting, mostly KCL lines with no
  address and Google returning other bakeries.
  Then fixed what made places wait wrongly (trial
  `2026-12-21-kosher-google-4`): the same name a few doors off on the
  same street (Coco 3540/3542, Brodsky 349/345, Kosher Catering
  3491/3489, Serengeti 2835/2839), "X dba Y" as either name, a street in
  the name left out ("NPGS Main St.", "Village Pizza Rt 9"), a ".com" left
  out and a letter short ("Gotts Coffee.com" is Gots Coffee, which Google
  says closed). 44 wait now, each line showing Google's top three. What
  still waits, and needs a person or the agency's own detail: a chain's
  branches (Four Corners ×3, Rosemary, Moshe's Falafel, Caffè Aronne,
  Pizza Palace), home bakers Google doesn't have, campus dining, and
  names Google writes otherwise (Bourbon Meats, Brodsky "of Jewish
  Family and Children Services" for JFCS). Berry and Bowl, Tessler,
  Baked by Bracha and Plant City still wait, as they should. Google's
  answers move between runs: Shevy's at 2000 Spring Garden matched once
  as a bare address and waited the next time.
  Then VKM's map pins (Dec 21, the user: "yeah build it"; trial
  `2026-12-21-kosher-links-4` then `2026-12-21-kosher-google-5`). Each
  VKM place page has a map whose pins carry the address. The links step
  now reads every pin on the list's own pages (in a browser: the pins
  load after the page) and gives each to the place whose name it shares
  the most words with, else the place its page is titled for. A pin with
  no street number is left out (Baked by Bracha's "Lakewood, CA"). Each
  pin left is a branch, matched on Google at its own number. VKM went
  from 8 at the street number and 8 waiting to 17 branches matched and
  4 waiting: Bagels & Co's two shops, all five BloomBars (three in New
  Jersey, two in Brooklyn), Caffè Aronne on Lexington (its page is
  called Pizza Palace), both Tikvah Meats, Haven Sushi apart from Sushi
  Fussion. Still waiting: Pizza Palace Cafe (its page is Caffè Aronne's),
  Moshe's Falafel and Berry and Bowl (no page), Baked by Bracha. Queens'
  "80-02" and a pin's "8002" now read as one number; "4032-34" stays a
  range. Nothing else moved beyond Google's usual drift.
  Then the other lists' maps (Dec 21, the user: "do the same for the
  other lists' maps"; trial `2026-12-21-kosher-links-5` then
  `2026-12-21-kosher-google-6`). Only Mekor links each place to Google
  Maps (its "Map" link, 75 of 76 places). IKC's map is drawn from the
  addresses on its cards and OU's from the addresses its list gives, so
  neither holds anything more; the others link none. The links step now
  opens every Google Maps link a list gives a place (a short link opens
  to Google's number for the place) and the Google step takes that place
  when its name, area and street number agree with the list's, a few
  doors off allowed. Mekor went to 14 of 15: 9 by their own link,
  Brodsky's 349 among them (Google has it at 345). Mekor's own links are
  wrong for the two left: Shevy's on Spring Garden links a Babka
  Paradise in Orangeburg, NY, and the Brazilian BBQ links Mikveh Israel,
  where the truck parks; each line says so. Google's answers that are
  only an address (no business there) are now left out: that is how
  Shevy's, Star-K's Global Appetizers and Y Events and KCL's 350 Degrees
  had matched before.
  Then the certificate first (Dec 21, the user: BloomBar's map "shows
  one place" but "the certificate certifies more than one"; trial
  `2026-12-21-kosher-links-6` then `2026-12-21-kosher-google-7`). For a
  place whose page has map pins, the links step opens its certificate
  and takes the locations it certifies as the branches, the pins only
  when there's no certificate; where the two disagree the line says so
  (`[check: on the map, not the certificate …]`). BloomBar: the
  certificate's five, all five on Google. Bagels & Co: the certificate
  has only 500 E 76th St (the York Ave shop's corner); the map's
  Amsterdam Ave shop isn't on it, a question for VKM. Three more fixes
  from the user's marks on google-6: a page that gives only a town is
  searched in that town (Baked by Bracha, "Lakewood, New Jersey", had
  been searched in New York; Lakewood has no bakery by that name, so it
  waits for a person); a match Google gives no food kind for waits for
  a person ("Google calls it a business, not somewhere to buy food"),
  which holds Brodsky, CBS Food Program, the Hillels and a hotel the
  list words let through; and IKC shows 4 because the other 22 in our
  area are ours already. Not built: the judge shows a picture of the
  list, so CRC's (a Cloudflare screen) and KCL's (a PDF) show nothing;
  "Open the page live" opens the real one.
- **Call the agencies whose lists are hard to read** (Dec 21, the user:
  KCL's list is "December 2025" and there's a 2023 one, IKC's map and
  list are "terrible and embarrassing", "I should call these people").
  The KCL watch reads the PDF KCL's home page links (named June 2025, its
  text says December 2025).
  Again Dec 21 ("i need to call these websites. they're so inaccurate
  it's crazy"). What the trials found wrong, to raise on each call:
  Mekor's Map link for Shevy's on Spring Garden opens a Babka Paradise
  in Orangeburg, NY, and the Brazilian BBQ's opens Mikveh Israel; Mekor
  gives Brodsky as 349 Montgomery, Google 345. VKM's list gives no
  addresses (only its place pages' maps and certificates do), Pizza
  Palace Cafe's page is Caffè Aronne's, and Moshe's Falafel and Berry
  and Bowl have no page. IKC lists Michael's Seitan with no address.
- **Kitchens on a kosher list** (Dec 21, the user: agencies certify
  "university or shul kitchens and what not. Idk if we want to list
  those"). My recommendation: list a place only if a visitor can walk
  in and buy food there; a kitchen that serves only its own people (a
  shul's, a school's, a meal program, a factory) is left out.
  Decided Dec 21, the user: "Yes, leave them out". A caterer stays:
  anyone can order from one.
  Tried in the list reader (`kosherLists.mts`, `own_people_only`):
  first pass dropped LUHV Factory & Vegan Bistro and Tasty Twisters
  (both ours) for "Factory" in the name, and Penn Hillel's and Temple
  Hillel's dining, which sell to anyone. Now only the page's own words
  for it count (manufacturing facility, wholesale, food program).
  Rerun (`2026-12-21-kosher-lists-4`): Keystone-K drops Betty Inc.
  (wholesale) and CBS Food Program; Mekor drops none; IKC's 129
  manufacturing facilities go. Mikveh Israel's kitchen, "(Kitchen)" on
  Keystone-K, stays: the words don't say it's members only. Dec 21,
  the user: a shul's kitchen is "not a restaurant or really a service
  for anyone", so a kitchen in a shul, school or institution is left
  out unless the list says it sells meals to visitors; a dining hall
  or café isn't a kitchen. Rerun (`2026-12-21-kosher-lists-5`):
  Mikveh Israel's kitchen goes, Penn's dining stays, but Tasty
  Twisters goes again (Keystone-K files it as "(Factory)") though we
  list it as a bakery. So in the watch this rule only sorts out new
  places; it never drops one we already list.
- **The goal: the watch finds and keeps every field we show** (Dec 21,
  the user: "the watch can find and then watch all the things we want
  to show so nothing goes stale and nothing needs to be maintained
  unless something goes wrong"). So every field a visitor sees, per
  kind of place, needs a watch that fills it and one that keeps it;
  where none does, say so. Today's gaps for food: Store Type,
  Meat/Dairy, "not all kosher", short description (trials only); for
  shuls: denomination and nusach (trial), holiday schedules (shown
  how, not decided), mechitza and other yes/no fields; for mikvahs:
  Women's/Men's/Keilim and Appointment Required; new places for
  shuls and mikvahs (no list yet). Dec 21, the user decided which
  to fill: denomination, nusach, Meat/Dairy/Parve, Store Type and the
  short description ("fine if it's AI. it's subjective"); not
  mechitza. How "Not checked" shows it waits: "I mostly care how it
  works/if it works right now. I'm focused on the product that is
  this reader." Meat/Dairy/Parve from the certificate, tried Dec 21
  (`scripts/trial/foodCerts.mts`, trial `2026-12-21-food-certs`, 74
  live Food places): a certificate was found for 70 and read for all of
  them, saying Meat/Dairy/Parve on 51; 48 agree with ours, 3 differ
  (Joy Cafe's certificate says Parve, ours Dairy). 9 were read as
  not this place's certificate (a list page, a wrong branch, Ben &
  Jerry's gluten-free page). 12 of the 13 dated IKC certificates
  we link ended in 2023, 2024 or 2025. Waiting on the user's judging.
- **An authority's site lists more than food** (Dec 21, the user: cRc
  "seemingly had a lot more resources than just restaurants. shuls I
  think it even had eruv… seems like it's mostly one mechanism that
  we're perfecting now"). A city's kosher council may also list its
  shuls, mikvahs and eruv, so one authority's site can be where every
  kind of place is found. Its eruv status page is what the eruv watch
  already reads, given as that eruv's page. Not decided.
- **A short description on every food place** (Dec 21, the user: "can
  we also add a short description of each place?"). Food has two:
  Description, Google's summary, filled on its own when Google has
  one (45 of Philly's 74 live food listings), and Short Description,
  the few words under the name ("Bagel Shop", 27 characters at most),
  on all 74 but written by a person; nothing fills it, so a place
  found on a list arrives without one. It could be drafted from
  Google's summary and kind of place, the list's Store Type and the
  place's own website, for an admin to OK. The website read could
  also give Meat/Dairy, which the lists mostly leave out. Not decided.
- **Food products on a kosher list** (Dec 21, the user: "do we want to
  be adding food products or just restaurants?"), from Lighthouse's
  list. My recommendation: places you can walk into only; a product
  isn't a listing. Not decided.
- **Kosher lists: the agency's own, nothing else** (decided Dec 21,
  the user: "I only want the source itself. mekor is an exception
  because I know for philly that is the main source"). No shul's or
  app's copy of a list (Young Israel of Cherry Hill's, Kosher Connect).
  Philly's places by hechsher on dev, Dec 21: Keystone-K 35, IKC 24,
  Cherry-K 6, KCL 4, OU, cRc, Star-K and Tartikov 1 each.
  Copies can still point the way (the user, Dec 21: "we could use them
  to help us point to more sources"): read which agencies a guide
  names, then read each agency's own list. Kosher Map NYC's vegan
  dashboard named IKC, Lighthouse K, Cup K, RAM and VKM. IKC's own
  list (ikckosher.com/en/clients) is plain HTML with addresses, 23
  to 26 places in Pennsylvania (two readings), most of them in Philly, but for Philly
  Mekor's page is the current copy of IKC's places (the user, Dec 21:
  "for philly it's kept on mekor's website"): Mekor has six IKC
  places IKC's list lacks (Casa Borinqueña, Cheezy Vegan, Rita's South
  St, Say She Ate, Luhv N 12th, Dottie's Rochelle Ave); only IKC's has
  Kilwins on 13th St, which has closed (the user, Dec 21), so IKC's
  own list lags on both new and closed places. And the other way: a
  place on an agency's list may still have closed ("these
  certification places are really slow and not great websites
  often"), so being listed never shows a place is open; that comes
  from Google's status and the place's own site. OU's list is
  opt-in and has one PA place. cRc's and Star-K's are their home cities.
- **Kosher list trial, Dec 21** (scripts/trial/kosherLists.mts,
  kosherMatch.mts, kosherGoogle.mts; reads only). Ten agency lists
  read, no invented names. The user judged the first round: nothing
  wrong on Keystone-K, Mekor, IKC or Star-K. OU's line for a place
  "no longer OU certified" is now left out. Three judge pictures
  misled: cRc's is Cloudflare's check page (the reading got through a
  browser), KCL's is a PDF with no picture, and VKM's carousel isn't
  in the full-page shot though its places are in the page text. OU's
  page shows only 10 places until searched.
  Filling a place's other facts from the list, like nussach: of the
  Philly places we already have, the list's Meat/Dairy/Parve and Store
  Type agree with ours 99 times and differ 9, but most lists say
  neither for most places (Keystone-K gives one for 28 of 76 facts).
  The differences are mostly the list calling a bagel shop a Bakery
  where ours says Restaurant. A real watch would need a field marker
  for Food Type and Store Type (today the trial uses Philly's keys).
  Turning a reading into a real place: Google's Find Place gives the
  same place for nearly every line with a street address (Keystone-K,
  Mekor, IKC, cRc, Star-K, OU). A list with names only (KCL, VKM,
  Lighthouse) is not safe: Google matched "Sweet Clouds" to Louisiana,
  "Heavenly Sweets" to Michigan, "Al-Andalus" to a mosque, "Plant City"
  to a city. Such a list needs the agency's town and a check that the
  answer is a food place in that area. Google also catches closed
  ones the list still has: Kilwins on 13th St and Z Candy Bar
  (permanently), Rita's Roosevelt Mall (temporarily).
- **Food website trial, Dec 21** (scripts/trial/foodSites.mts, reads
  only; judge on port 4321). The AI read each food place's own site
  (home, About and Menu pages) and drafted its Short Description and
  Meat/Dairy. For Philly's 74 live places, 70 sites were read. 17
  drafts match what a person wrote word for word, and most of the rest
  are close ("Bagel Bakery" for "Bagel Shop"). The drafts lose what
  people chose to put first: "Meat Catering" becomes "Catering &
  Gourmet Market", "BBQ Delivery" becomes "BBQ Smokehouse", and
  "Vegan Dine In" becomes "Cocktail Bar & Small Plates". Joy Cafe's
  draft says Vegan where ours says Dairy. Meat/Dairy: only 8 sites say
  it, and all 8 agree with ours, so a site is a sure source when it
  speaks but mostly silent. The 14 new places from the lists that
  Google matched by name and street number include several that
  aren't places to eat (a Temple's student centre, a children's meal
  program, a tofu factory), so a watch would also need to tell those
  apart.
- **Which store has kosher chicken or beef right now** (Dec 21, the
  user: "people in my neighborhood want to know which store currently
  has chicken. which store currently has beef stew or whatever").
  Live stock of a few kosher meat brands at local stores. Ways in,
  none tried: a store's own site where it shows stock per store, the
  delivery day a store or butcher announces, and quick reports from
  people that fade after a day (GasBuddy-style).
  The user, Dec 21: after restaurants and events ("third"); menus and
  grocery items "cool but maybe aren't so likely/easy".
- **Read a shul's nusach and denomination from its website** (Dec 21,
  an idea: "getting nussach from a shul would be cool. or a
  denomination"). Also asked Dec 21: can we read Instacart for a
  grocery's kosher items (Firecrawl-style tools say they get through
  any site)? Not tried. Tried Dec 21 (`scripts/trial/shulNusach.mts`,
  trial `2026-12-21-shul-nusach`, Philly's 14 live shuls): Denomination
  came back on 10, quoted, agreeing with ours on 8; the other two read
  Leyv Ha-Ir as Reconstructionist ("Reconstructing Judaism") and Society
  Hill as Conservative ("services are based on Conservative liturgy"),
  where ours says Non-Denominational. Nusach came back on 2 only (Chabad
  of the Main Line, Mikveh Israel's "Spanish-Portuguese ritual"): shuls'
  sites rarely say it. Waiting on the user's judging.
- **Get a place's photo ourselves** (Dec 21, the user: "a cherry on
  top… if we could even get photos on our own"). Today every photo is
  an upload in our own storage (68 of 72 food places, 14 of 16 shuls on
  dev); nothing fetches one. Of Philly's 88 live food places and shuls,
  44 sites give a share picture (`og:image`), some a logo or stock
  shot. Google's photos can be shown with their credit but not copied
  into our storage (its terms), and each view is billed. Not built.
- **Watch grocery stores' kosher items** (Dec 21, an idea; the user
  "not sure how realistic that is"). Keep a grocery's kosher item list
  current from what the store itself shows. Today nothing watches a
  grocery's items (`docs/watches.md`, "What nothing watches").
- **Admin by telling, not by builder screens** (Dec 21, an idea, still
  being thought through). Automate building and upkeep as much as
  possible; an admin tells the AI or a ready skill "make a category for
  bakeries" instead of using screens built to set one up. Manual ways
  maybe kept for one-offs or admins who prefer them, maybe taken out.
- **Add a place by its name, and it builds itself** (Dec 21, an idea;
  the end state still being talked through, nothing drawn). Give a name
  (and a newsletter if you know one): Google gives the basics, the
  website search finds and reads its pages, a newsletter is found and
  signed up for (decided: on its own, no OK each time; a form with a
  robot check goes to To do), a person checks the listing once and
  publishes, and every source it used stays watched. Watches becomes a
  short list of sources (own websites, Google, others' lists, things
  sent), never kinds of place; a source is added on the place ("What it
  reads"), and is read only for that place's fields.
- **See every page a place's watch reads, in admin** (Dec 21, drawn:
  https://claude.ai/artifact/T1dcYVAVMqVPzjxSjznBYA, six boards, not
  built). A "Pages it reads" card on the place, with stopped pages ("By
  itself" or "By you"), "Searched <date> · next by <date>" and the
  reason a place has no pages, which the route already sends and no
  screen shows. Also drawn: a box says its watch is off instead of
  "Nothing". New and the user's calls: Search now, the Given tag. On the place in Places, a list of all its pages: each
  page, what its last read found (hours or times, nothing, nothing three
  times running and stopped), with Stop and Read it again, so an admin can
  see too many or too few pages. Today a place's opened page shows one
  source line per box (the page that gave it, else the first page read),
  not the full set. The user also feels the admin needs a general pass
  after the reader changes.
- **Holiday times drawn like the next 7 days** (Dec 21, drawing
  https://claude.ai/artifact/HUnJQbhHtRn3oKY7BAMARg, six boards, not
  built). A day is one row with notes behind ›; same-time services as
  one line marked "3 services". Board 6 replaces board 3: when a
  holiday starts within the 7 days, the list runs to its last day
  ("Minyanim · through Simchas Torah", up to ~15 rows for Pesach), and
  the holiday box shows a holiday only before it reaches the list. So
  no day is shown twice. Board 6 BUILT Dec 21 (a504e8ad): the list
  runs to the festival's last day when it is on by day seven, and the
  holiday box and its "may not apply" sentence step aside. Boards 1–4
  (one row per day with notes behind ›, same-time services as "3
  services") are drawn only, not built. The user, Dec 21, not certain:
  "regardless schedules should be the same"; maybe every minyan on the
  first page, and click only for details. (The 7-day list already does
  that; the open part is only whether identical lines collapse.)
  Decided Dec 21, the user: "make yuntif look the same as regular for
  now". So boards 1–4 are not built: no "3 services", every minyan
  its own line. (Corrected the same day: no holiday box shows beside
  the list. The box appears only on today or tomorrow, and only when
  the list itself has nothing to show; a holiday further off isn't
  shown until it reaches the list.)
  The user, Dec 21: two same-time minyanim shouldn't look the same with
  nothing to tell them apart, but "3 services" costs a tap and too much
  text crowds the row. Proposed: only when two lines would read the
  same, the note's words (a room, "Family") go after the time in grey,
  as a station board shows the platform; one line with a count only
  when there's nothing to tell them apart. The user said build it;
  BUILT Dec 21 (dayLines in nextSevenDays.ts). No dev shul has a
  same-time pair yet, so only the tests have seen it.
- **Name the day on the 7-day list** (Dec 21, the user: put Chol
  Hamoed under the date, "even fast days", "to acknowledge that we're
  aware and we're not feeding you some outdated thing"). Drawn on
  board 5. The calendar already marks each date (`DateFacts`: Yom Tov,
  Chol HaMoed, Rosh Chodesh, fast day). The name sits above the day's
  times: green when the shul gave times for that day, grey "Chol
  HaMoed · usual times" when we have nothing else, so the name never
  vouches for times nobody checked.
  Where the name goes (Dec 21, the user: "I think google maps does it
  under the day"). Checked on Google Maps (Target, Philadelphia, Dec
  21): the day's name sits under the weekday in brackets, "Friday
  (Christmas)", plain colour, and the hours carry a green "Holiday
  hours" under them. My suggestion from that: the name under the date,
  and the green or grey mark goes with the times instead.
  Decided by the user, no drawing needed: Sephardi (a minyan's nusach)
  becomes a grey tag on the 7-day row like Online; on Yom Tov with no
  times of its own the list says "No times posted", on Chol HaMoed,
  fasts, Rosh Chodesh and Erev Yom Tov it shows the usual times,
  labelled. BUILT Dec 21 (a504e8ad): the name under the date in plain
  colour; beside the times a green "Holiday times", "Fast day times"
  (Tisha B'Av too) or "Rosh Chodesh times" when the shul gave its own
  (my wording), grey "Usual times" when not; on Yom Tov with its own
  times the weekday's usual rows are dropped. Sephardi tag from the
  note ("Sephardi/Sefardi/Mizrach", not "Sfard"), never on an "other"
  time.
- **Every minyan's room, not only to tell two apart** (Dec 21 trial
  `2026-12-21-rooms`, 32 pages, reader prompt changed for the run only,
  not kept). 145 minyanim gained a note, mostly real rooms (Bais
  Medrash / Simcha Hall, Belonofsky Sanctuary, Beit Midrash), plus
  some that aren't rooms ("Shabbat Ends", "for more details see this
  week's announcements"). New Rochelle came through as the page's
  codes (BM, MP1, SH). 66 notes were reworded, some merged with the
  minyan's name ("Early Minyan; Beit Midrash", "Sephardi; Large Beis
  Medrash"); Great Neck lost 48 names it had kept before. Not ready:
  the rule needs to keep rooms apart from names and drop non-rooms
  first. An unchanged page still reads the same (`readingMemo.ts`), so
  rewording only shows on a page that changed.
- **Should this be a skill?** (Dec 20, asked during the fresh-12 trial).
  My view: not the watches (they run on the server unattended); the
  trial round (pick shuls, fresh.mts, judge, score, fix red-first,
  reread) could be a project skill once a round runs the same way twice.
- **Menus may not be worth it at scale** (Dec 20): the user may drop
  the menu watch as data grows, but is open to it if it's easy with
  what's built. My view: leave it as it is (built, cheap, an AI read only
  on a change), invest no more. Also asked: after shuls, mikvahs and
  restaurants next; my suggestion was a mikvah trial, then kosher lists
  any agency can use (only Keystone-K, KCL and Mekor are read today).
- **Google is worth paying for** (Dec 20): minyanim and Google closures
  are what set us apart (others post broad, stale times); the user would
  rather not cheap out on Google, since a closed place should show as
  closed and we use their maps anyway. Not looked into: what Google
  costs today, and checking every place more often.
- **Speed of the nightly reads, once there are many communities** (Dec 19,
  a later worry, after the reads are reliable): spread pages over several
  nights if one night's run gets too long. Not looked into.
- **Don't reread an unchanged page; let rereads vote** (Dec 19, on
  keeping a table's future weeks). An unchanged page already skips its
  read (`pageHash`), but a shul's page is reread weekly anyway
  (`weeklyReadDue`), since reads count from today. With future weeks
  kept, an unchanged page with a whole table could skip that too. And
  rereads of one unchanged page that disagree could be weighed as votes
  for the right read (asking three times helped only partly, Dec 19).
- **Tell which Shabbos by its Havdalah time** (Dec 19, judging Forest
  Hills and West Hartford): a page's "Shabbos ends 5:24" against this
  week's real zmanim (5:20 today) says the box is next week's. When
  still unsure, look elsewhere on the site to confirm.
- **A phone number on "confirm by phone"** (Dec 19, judging Hollywood
  Beach): a minyan whose note says to call ahead should carry the
  number to call. Built Dec 20 (5356e58a): the listing's own number,
  as a link, after any note that says to phone and gives none.
- **Is Friday's Mincha the weekday one?** (Dec 19, judging Woodmere):
  when a page gives weekday Mincha and says nothing of Friday, flag it
  rather than guess, and look on the shul's other pages. Built Dec 19
  (8bb9db64): a weekday Mincha isn't Friday's unless the page says so,
  and a read with none for Friday says "Friday Mincha not found".
- **A kiddush note as its own row?** (Dec 19, San Diego: "in the
  winters it is after kiddush"): should a time that moves by season be
  a row of its own? Decided Dec 19: it stays a note, since the page
  gives no time for it.
- **Read a shul's events while reading its times?** (Dec 19, after
  judging fresh shuls.) Whether the watch that reads a shul's page should
  also pick up its events, or events are their own job. Not decided.
- **Notes on a minyan that shares a time with another** (Dec 19, same
  day: "two in the same", a room, "teen minyan", "Zoom"). The reader
  keeps notes like "Online only" already, but is told to leave out a
  room in the shul's own building, so Shomrai Emunah's two 5:33s read as
  two identical lines. Built Dec 19 ("Yes, do it now"): a room or
  nusach is noted only to tell two at one time apart, who it's for or
  how it's held always, codes written out; what a read found shows its
  notes. Shomrai Emunah reread: every pair told apart, and its PDF's
  Shabbos Mincha 4:25 and weekday Mincha/Maariv now read. Details
  beyond that are part 2.
- **Follow the schedule if there is one; usual times only if not**
  (Dec 18, asked while judging fresh shuls: "how much of this is
  gravy"). A simpler rule than keeping usual and dated apart: show what
  the shul's page says now, read weekly; fall back to usual times only
  for a shul that posts no schedule. Not decided.
- **Mincha or Kabbalas Shabbos on Friday: one name, by rule** (Dec 18,
  judging New Rochelle). Shuls write Friday's afternoon minyan
  differently, people call it differently, and some non-Orthodox shuls
  have no Mincha, so what we call it hasn't been consistent. "Something
  for us to decide on as a rule maybe." Agreed Dec 18: name it the
  way the shul's own line does. Today the site has fixed names
  (Shacharis, Kabbalas Shabbos, Mincha, Mincha & Maariv…) and the AI
  picks one, so "Mincha and Kabbalat Shabbat 4:10pm" came out as Mincha
  on one page, Mincha & Maariv on another and Kabbalas Shabbos on a
  third. Built Dec 18 (the user chose the fixed names, picked by the
  line's words): a new name, Mincha & Kabbalas Shabbos; a line naming
  only Kabbalat Shabbat (Maariv or not) is Kabbalas Shabbos; a line with
  one time decides, a line with two leaves the AI's name. Mincha and
  Kabbalas Shabbos searches and chips both find the new one.
- **Times the schedule can't hold yet** (Dec 17, judging the watch
  trial). Raised while marking pages, as possibilities: "please call" for
  a minyan (B'nai Abraham: "Unless we need to relax our structure"), a
  federal-holidays time (Beth Zion: "we probably should" have a slot),
  once-a-month minyanim (Society Hill, Sep–Jun), Rosh Chodesh-only times
  (Chabad of the Main Line, Mikveh Israel), times tied to candle lighting
  or Havdalah, and a teen minyan (Sons of Israel). Also asked: is "usual"
  still a useful word now the week and usual times are one list?
- **What makes a usual time, and what removes one** (Dec 17, after
  Beth Zion's Wednesday Maariv: a newsletter said "starting October 28,
  through December 2", the reader made it a weekly time with no end, and
  it stayed two weeks past Dec 2 until removed by hand). "Is it called a
  usual time if it has an end date?" Few shuls give an end date; "it's
  not crazy that a usual time could fall off". To think through before
  building end dates.
- **One schedule on a shul's page, not two** (Dec 17; DECIDED and BUILT
  Dec 20, the user: "I thought we were doing one calendar like google
  maps", then yes to dropping the fold). "I'm
  wondering if people want to see two calendars": the next-7-days list
  plus the "Usual weekly schedule" fold. Raised as a question; would
  change Dec 16's fold below the week. Google Maps shows one hours list
  and marks a day that differs. Same day: further-out times could go in
  "a section for trip planning"; worry that showing some times as more
  reliable than others "could harm the user experience".
- **"15 min before sunset" isn't exact in practice** (Dec 17). Shuls
  round, so a time we work out from sunset can be a few minutes off
  what they actually do. "Maybe something to take into account."
  **Decided** ("yes great"): a sunset time is shown rounded to the 5
  minutes, earlier (built Dec 17, `resolveAnchorTime`). Candle lighting
  and Havdalah stay exact. A posted time always wins. The watches still
  compare exact times. The trial can measure how far off computed times
  run.
- **The watches are the foundation; finding new things on top** (Dec 17).
  "Everything else we have is the outside of a house. This is the actual
  foundation." Make it, use what exists, or build on it, whichever is
  best. And "if our watch can also find new things that would be even
  better": new places, minyanim and changes nobody told us about.
- **The watch finds the right page on its own** (Dec 17): "does this have
  to be manual approval or can our watch get to a point where it figures
  this all out on its own?"
- **The tracker finds shuls on its own** (Dec 18): "it would be cool if
  our tracker is able to find shuls on its own but not sure if we're
  there yet". New places in a community, not only new pages of places we
  have. Not yet: first the watch has to read a shul it has never seen
  (the fresh-shuls trial, Dec 18).
- **Be more flexible with AI, less rigid structure** (Dec 17): "Part of me
  wonders if all of that was overkill and we should be more flexible with
  AI." Raised over the times the reader has nowhere to put (Rosh Chodesh,
  legal holidays, Maariv tied to Havdalah, a teen minyan, "please call").
- **Get past blockers ourselves rather than fall back to Firecrawl?**
  (Dec 17, asked.)
- **The site's difference: gabbaim and owners never have to maintain
  anything** (Dec 17). "No gabbai wants to maintain someone else's
  website." The watches copy what a shul or shop already publishes for
  its own people. Shapes the watches plan ("Next big piece" below).
- **Next up, in this order** (the user, Dec 16): the watches running
  on their own, then what the site covers, then making it an app. See
  "Next big piece: the watches" below and "Come back to" under Board T.
- **Show it to real people soon.** What they say settles the home's
  middle, the map, and Cards or List (Board T's later ideas).
- **The home's middle:** popular places, by what's rising (Board T's
  later ideas).
- **Validation, a More section, add-to-home-screen instructions, the
  filters sheet's height** (Board T's "Come back to").
- **Where the sign-up boxes go** (Dec 16, open): under the next-7-days
  list, as today, or inside a day's sheet beside "Say you're coming".
- **Tell us as a floating button; customising the home, iPhone style**
  (Board T's later ideas).
- **Map-first or guide-first; should this week's times replace the
  usual ones; should AI plan for people** (`docs/what-the-site-is.md`,
  Open questions).
- **"Your stay, answered" for newcomers; weekly classes as repeating
  events** (`docs/what-the-site-is.md`).
- **Search: the eruv's map and Google Maps' "food open now"**, saved
  for later (Dec 15, under "You decide", search).
- **The admin in dark mode** (Dec 12; "The admin gets dark mode"
  below). Not started.
- **What other guides list, as a checklist** (the user, Dec 16: "use it
  to see what resources are out there"). Shtetly's Philly has Rides,
  Money help, Gemachim, Weeklies, Grocery prices, Business mincha, Trash
  days, Shiurim and Simchas, and which agency certifies each place. For
  each: does Philly need it, and where does the real information live?
  Not a source to copy from.

## Where this is going (the user, Nov 23)

The goal is accuracy and trust: that is what makes the site work. As
Philly adopts it, the plan is to open it to other communities, and for
a new community's admin to start simply: paste in its shuls, grocery
stores, restaurants and the rest, and the site does everything else. The
admin needs only the To do page, plus any changes to how their site
looks. Weigh new work against that: does it keep facts right and
sourced, and does it work for a community neither of us knows, with no
hand-fixing by Claude or the site owner?

For now the focus is Philly (the user, Nov 23). One person from another
community is interested; theirs is the natural city for 86 when it
comes, not a reason to hurry it.

What stands between today and that, in order: the watches staying calm
(52), a shul watch whose behaviour is predictable on websites it has
never seen (82, merged by Dec 11), then a rehearsal with a real second city (86).

## Everything open (thinned with the user, Nov 23)

On Nov 23 the user and Claude went through the list and kept only what
someone will act on. Everything else is in `docs/history.md` ("The open
list before thinning, Nov 23"), word for word with its number, so an
old number can still be looked up. When an item is done, move it to
`docs/history.md`; the rest keep their numbers.

### Next big piece: the watches, thought through (the user, Dec 16)

"This is the biggest key to our success and I want to be very
thoughtful about it just like website design." Not now: after the
current list. Treat it like the design pass: what's out there (how
other directories and data products keep listings current), best
practice, what we can do, then a plan. Questions already raised Dec 16:
letting a watch that admins approve unchanged write without review;
a code reader per shul website builder (ShulCloud, Chabad sites)
before AI; shul times as the riskiest field, menus the least; a paused
watch showing its source and date.

Research done Dec 17, written up as a plan for the user to read,
nothing built: "Keeping every fact current: the watches plan"
(https://claude.ai/artifact/GLASfVgHvskTauyjWwHgK9). In short: count
each watch's record honestly (the review-edit record overcounts, and
rejections carry no reason), fix Mekor's list reader, let every fact
age by kind, then let a source with a clean record write on its own,
shul times last.

Dec 17, the user: the watches are the product ("if we can have the best
watch we win the game"), and not to rush into a patched thing: buying,
or a new idea, are both open. So before building, survey buy / borrow
/ build properly and try the best two or three side by side on the
same shuls, judged by the user on the spot: a trial shows what a watch
read beside its source, and the user marks it right, wrong, or what it
missed (Dec 17: "the same way we designed the website"). Those marks,
kept with a saved copy of each page, become the answer key every later
reader is scored against.

The first trial (agreed Dec 17): shul pages, round one judged on the
usual weekly times only, round two on this week's. Contestants are
today's reader and free tools (Crawl4AI, Jina Reader, Firecrawl's free
tier), each reading the same pages at the same moment. Decided Dec 17:
getting past a site's "prove you're a person" screen is OK ("we're
using it for good"); today's reader gives up there (`renderPage.ts`), and
the three Philly shul sites that block us are part of the test.

Step 3, Claude as the reader (Dec 17, 8bf4d53c): `scripts/trial/read.mts
<trial> claude-…` reads the trial's pages with a Claude model in place of
today's reader, and the judge page scores it beside the others. Built,
not run: it needs the user to sign in to a Claude Console account.

Step 4, finding the schedule page (Dec 18): `scheduleLinks`
(`src/lib/schedulePages.ts`) ranks a shul website's links by what they
say, as the menu watch finds a menu; `scripts/trial/find.mts <trial>`
starts from each listing's website, follows the best three links one
step, and scores the pages found against the ones admins picked. On the
Dec 17 trial, every page that gave right times was in its shul's first
six (15 of 15, all 10 shuls), with the home page first. Tuned on that
same trial, so it needs fresh shuls before it counts. Trial only: no
watch finds its own page yet. Not decided: which of the six a watch
reads, and how it tells a shul's regular list from a newsletter (Beth
Zion's).

Reading what's found (Dec 18): `scripts/trial/pick.mts <trial>` reads
each shul's six pages with today's reader and keeps their times together
(`chooseTimes` in `schedulePages.ts`): each usual part from the page the
live watch's own rule says speaks for it (`speaksFor`: not the home
page, then the page giving the most), dated lines from every page, each
line once. No person picks a page. On the Dec 17 trial, website in and
times out: 59 right, 8 wrong, 26 not judged (pages read fresh, and
calendars the judging page didn't show). Every wrong line was wrong on
the admins' own pages too (Beth Zion's calendar box, which is on every
page of its site, and two lines on Chabad's and B'nai Abraham's
schedules), so choosing added none. Of 74 right lines, 59 were kept; the
15 missed were read only from Jina's or Firecrawl's copy (Kesher
Israel's home page, Sons of Israel's calendar), which is step 2's
problem. Not solved: a page that only shows a site-wide calendar box
(Beth Zion), and one page at two addresses (Chabad's Schedule.htm and
article.asp?aid=1628794).

Step 2 so far (Dec 18): Kesher Israel's home page isn't a blocker. Our
copy has the same times as Jina's; the reader read them differently.
`cal.php` was not a refusal of us: it was our bug. It redirects to
`/calendar`, and on a redirect Chromium sent its own brand header again,
"HeadlessChrome", which ShulCloud answers 406. Our browser now says who
it is at the browser itself (`introducePage`, `e2e/page-introduction.
spec.ts`), redirects included, still naming the guide. And a page that
is an empty shell until its script runs (St. Louis's) is drawn in the
browser now, as menu pages already were. Rerun (`trials/2026-12-18-
blocked`, `trials/2026-12-18-stl`): Great Neck 48 lines, Plainview 23,
New Rochelle 40, Scarsdale 7, St. Louis 9, all from pages that gave
nothing before. Riverdale's `elements.html` is a real 404, a dead link
on their site. Judged Dec 18: 108 lines right, 3 wrong; Scarsdale not
judged (its picture is cut off on the right). Fixed from it: a box a
page shows twice (Great Neck's home page has Shabbos in two) was read
as two minyanim at every time, since the morning's "written twice" fix;
now a line that comes again beside the same neighbour is the same box.
And "Early Minyan : 7:30am" came back as Mincha; a morning minyan whose
line names no afternoon prayer is Shacharis now. Left: Great Neck's
month grid writes "29 Kislev 19" (the 29th, 19 Kislev), and the reader
put two of Dec 5–6's times on Dec 19–20 (the model, not the page);
missed lines (New Rochelle's Sunday 10pm Maariv, Plainview's 5:07
Maariv, which is in a picture, not the page's words); St. Louis's
winter Kabbalas Shabbos "at candle lighting" (times tied to candle
lighting, below).

Fresh shuls (Dec 18): `scripts/trial/fresh.mts <trial>` runs the finder
(`scripts/trial/finder.ts`, moved out of `find.mts`), the reader and
`chooseTimes` on a list of websites it was never tuned on, and lays out
each page that gave a time for the judging page. 16 shuls
(`trials/2026-12-18-fresh-shuls`, the user's Bais Medrash and Woodmere
plus 14 Young Israels from New York to San Diego): 14 gave times, 23
pages to judge. Scarsdale gave none (its times are on `cal.php`), nor
St. Louis. Both were ours to fix (step 2 above).
The first judging round failed on the pictures, not the reads: each was
the first screen only, often under a cookie bar, and PDFs had none.
`scripts/trial/shoot.ts` now takes the whole page, opens boxes that
scroll inside, hides consent bars (in shadow roots too) without
accepting them, and keeps PDFs; `reshoot.mts <trial>` retakes a trial's
pictures. Judged Dec 18 (20 of 23 pages; San Diego's three left):
111 right, 2 wrong, but times missed on about 12 pages. The misses are
reading, not usual-vs-dated: our reader takes the first time of a list
(Woodmere's "5:45, 6:00, 6:30…" became 5:45 alone) and skips whole
sections (Bais Medrash's Mon–Thu, Hillcrest, Teaneck's newsletter). Hollywood Beach (judged in
round one, 4 right): its weekday and Friday Mincha are "close to
sunset, confirm by phone", which a schedule can't hold yet.
Fixed the same day: on a Friday the reader was given the days only to
Sunday (`datesBetween` stops at eight), so next week went unread, and
two minyanim at one time were merged in three places. Rerun
(`trials/2026-12-18-fresh-rerun`, 27 pages): Bais Medrash 17 → 60
lines, Shomrai Emunah's davening page 20 → 52 with both 4:30s and both
5:33s, Hillcrest 2 → 6, Riverdale's PDF 5 → 12, Orange 3 → 16. Not judged
yet. Woodmere's "5:45, 6:00, 6:30…" gave 5:45 alone about one read in
three: the AI quoted each time with its label ("Weekday Shacharis:
6:00"), which sits on the line above the times, so the quote check
dropped all but the first. A label line with no time in it now counts
as part of the line under it: 6 reads since, every one whole.

Reread Dec 18 with every fix above (`trials/2026-12-18-fresh-3`, 28
pages, 412 lines; marks carried over from earlier rounds where the page
and line were the same). Judged Dec 19: 333 right, 8 wrong, something
missed on 18 pages, 63 lines not judged (Riverdale's dated page,
Scarsdale's Shabbos, a San Diego page). Wrong: a week's times read as
the usual ones (Woodmere's 4:20, Riverdale's dates as "Winter"); West
Hempstead's three pages were West Hartford's (the trial's own list gave
West Hempstead West Hartford's website, youngisraelwh.org; the finder
never left the site); Great Neck's 5:05 as 5:02; Teaneck's 8:00 and
Shomrai Emunah's Saturday 2:30 on Friday. Since: Teaneck's "Weekday
Mincha/Maariv 8:00" is no longer Friday's (fixed Dec 19, 3 of 3 rereads);
Great Neck gave 5:05 in 5 of 5 rereads and Hillcrest's December in 4 of
4; Shomrai Emunah's early Mincha 2:30 (a footnote under the table)
lands on Shabbos the 19th in 1 of 4. Missed, most to least: days
skipped inside the week read. New Rochelle's and Plainview's month
calendars now read every day to next Shabbos (2 of 2 each, Dec 19): a
page was cut at 8,000 characters, before this week, and given a whole
month the reader stopped at Wednesday, so a month of dated boxes is now
read from this Sunday only (`monthGrid.ts`). Teaneck's and San
Diego's home pages lost their box's Mon–Thu in the trial (read Dec 18
as a week, spread over Friday and Shabbos only); since the Dec 19
parsha-heading rule both read the box as their usual times (2 of 2
San Diego, 1 of 1 Teaneck), so no day is lost. Where such a box
differs from the usual times and another page speaks for them, it is
weighed as a week (each time on its next date, today to six days on)
and, unless a calendar or newsletter settles it, asked of the admin:
next week only, or the usual times now (`boxAsWeek`, Dec 19).

Dec 19, the rest of the misses:
- **Special days.** Fast days are a day of their own now, beside Rosh
  Chodesh and legal holidays (`fast_day`: the minor fasts, from
  Hebcal; not Tisha B'Av, not Ta'anit Bechorot). A Rosh Chodesh,
  holiday or fast-day time stands in for that weekday's time for the
  same tefillah, on the site (next seven days, Next minyan) and when a
  reading is compared. The reader is told to use those days, and reads
  "1:15 before Shabbos ends" (hours, and "Shabbos ends" is Havdalah).
  Tisha B'Av is like Yom Tov: its usual weekday times aren't that
  day's, so with no times posted for it the site says "not posted".
- **A week read as the usual times.** A time whose own words name a
  date ("week of December 13", a "December 19" row) is never the usual
  times, and a table by week is read as this week's row (Woodmere,
  Riverdale: both reread right, 1 of 1). A shul's page is read for six
  weeks (this one and five ahead, `pageWeeks`), and each week a table
  gives is kept as that week's times: Riverdale's winter sheet reread to
  Jan 23, Shomrai Emunah's fall sheet to its end, Jan 7.
- **Footnotes.** "Shabbos Mincha**" with "** Early Mincha 2:30" is
  Shabbos's, never Friday's (Shomrai Emunah, 2 of 2 rereads). A time
  counted from another ("Sephardi: 5 minutes before listed time") is
  worked out from the listed time (Mincha 4:25 gives a Sephardi 4:20),
  and left out only when there's no one listed time to count from.
- **Plainview's announcements**: rereading the trial's copy gave
  Friday's Mincha 4:15 (1 of 1). Its Maariv 5:07 sits inside a
  scholar-in-residence flyer, so leaving it out is fair.

Still loose: one Hillcrest read of four put the 26th's Shabbos on the
19th (not looked at). Two minyanim
at one time in two rooms was not a miss: the reader gave both, and the
judging page drew identical lines once (it shows ×2 now). Reads aren't steady either: Teaneck's home
page gave 16 lines one read and 3 the next, Hillcrest's PDF 7 then 0.
Dec 19: asking three times and keeping what two agree on helped only
partly (Hillcrest still 8 to 17 lines), so it was set aside for the
causes. Teaneck: weekday lines under a parsha heading are now read as
usual times (6 of 6 reads), and one time written "7:00" and "7:00 AM"
is one minyan (it had read 10 or 16). Hillcrest: the finder skips a
page for months that are over (its September–October PDF, and posts
for a Shabbos a year gone). Hillcrest's December calendar had read 17
to 26 lines, sometimes as dated weeks and sometimes as usual times. Now
a calendar by date is always a week, from today on, a band across a
row goes on the dates it's drawn under, days gone by are marked
(past), and "5:05(S)" is a minyan of its own at 5:05 with the note
"(S)" (no key says what S is; the user doesn't know either). Eight
rereads: 55 or 56 lines each, every (S) minyan kept. Still loose: one
read of four put the 26th's Shabbos times on the 19th, and one gave
the plain 8:45 a garbled note.

Reread Dec 19 with every fix above (`trials/2026-12-19-fresh-4`, 32
pages, 713 lines, marks carried where page and line were the same).
Judged Dec 19: 567 right, 42 wrong, 104 not judged (Riverdale's
zemanim PDF, too confusing to judge; Scarsdale's and San Diego's month
calendars, whose pictures cut off the right side). Wrong, by cause:
- **A month calendar's first row read as this week** (West Hartford's
  and Great Neck's ShulCloud months, 14 lines). The month was never
  cut: Great Neck's filters' drop-downs and West Hartford's long menu
  outweighed the boxes. A drop-down's choices no longer count as
  words, and a month holding half a page's times is cut even when it
  isn't half its words. Each box now opens with its date written out
  ("Sunday, December 20, 2026:"), since ShulCloud's "20 Tevet 10"
  doesn't say it to a reader. A month is cut to all six weeks a shul's
  page is read for, not two (New Rochelle's stopped at Dec 26).
- **A Shabbos box read on Shabbos put on next week** (Great Neck's and
  Forest Hills' home pages, 12 lines: Vayigash's times on Dec 25–26).
  Judged right after all (below); an undated Shabbos box beside today's
  is now read as next week's (8a7482f2).
- **Teaneck's home box** (7 usual lines): the user reads "MS"/"BM" as
  rooms of the same minyanim, not minyanim of their own, and can't find
  its 8:00 Maariv. Rooms: a usual time given with its room and again
  without is one minyan now (8298045c). The 8:00 Mincha/Maariv is on
  that page, in an old summer list ("Candle Lighting 7/31 7:55") left
  up; nothing general can tell it's stale.
- One each: San Diego's Friday Mincha & Kabbalas Shabbos on Shabbos;
  St. Louis's Mincha & Maariv "Mon–Thu" (the user thinks Sun–Thu, not
  sure); Riverdale's Maariv with a needless "(Sunday – Thursday)" note;
  Shomrai Emunah's Mon–Thu 4:15.
Missed: rooms and kinds in brackets (Simcha Hall, Beis Midrash, Young
Professional, Sephardic), Rosh Chodesh and fast-day Shacharis (West
Hempstead's 6:40, Riverdale's 6:20 and 7:15), "15 minutes before
sunset" Mincha, some weekday Shacharis (Riverdale, San Diego, Plainview,
Hillcrest) and Friday Mincha (Hollywood Beach).

Reread the five month-calendar shuls Dec 19 after that fix
(`trials/2026-12-19-fresh-5`, 13 pages, 286 lines): 283 right, 3 wrong.
Every calendar line was right; Great Neck's and Forest Hills' home
boxes on Dec 25–26 were judged right after all (their Shabbos-ends time
is next week's). Wrong: West Hempstead's (West Hartford's) /services
put a Shabbos on today that is probably next week's. Missed: Forest
Hills' Dec 20 and Dec 26, New Rochelle's month after Dec 30, some of
Plainview's Shacharis, West Hartford's Sunday 8:15 Shacharit Club,
Sephardic notes (Forest Hills 8:30, New Rochelle 8:45), Rosh Chodesh
and fast-day times. Of those, New Rochelle's stop was a cap: a reading kept
its first 80 times. It keeps 420 now (six weeks at up to ten a day), and
the page reads through Jan 2, all it shows. Forest Hills dropped
nothing: its home page gave Dec 20 and 26, the same times, so they show
under the home page. A month page shows one month, so it now reads on
through its "Next Month" link when the weeks asked run past it.

A shul page is read for two weeks now, this one and next, not six (the
user, Dec 19: "Yes, two weeks"). A visitor sees the next seven days and
each page is read again weekly; six weeks made a month's read so long
the AI stopped partway (New Rochelle's at Jan 2 of Jan 23).

Reread all 16 shuls Dec 20 (`trials/2026-12-20-final`, 32 pages): 554
right, 14 wrong, 14 misses written. Calendar pages looked like they
dropped whole days (Great Neck's and Forest Hills' Dec 20, 21 and 26,
Plainview's weekday Shacharis, most of Shomrai Emunah's sheet). They
didn't: each page read alone gives every day. The judging page showed a
time only under the first of a shul's pages that gave it, so Great
Neck's calendar showed 40 of its 53 lines. It shows each page's whole
reading now, and this trial's 13 such pages were rebuilt from the saved
reads, so they have unjudged lines, and some misses written against
them are now shown. The one real miss found looking: Hillcrest's Dec 27
4:25 Mincha/Maariv and 9:45 Maariv, not read from its PDF.

Why (looked into Dec 20): its calendar draws each week's evening times
as one band across the week's row ("Mincha – Ma'ariv 4:25PM ✡ Late
Ma'ariv 9:45PM"), and the last week's starts under Sunday the 27th,
whose box also has an early Mincha. The AI puts the band on Monday to
Thursday only: 0 of 10 reads of the PDF gave Sunday the band, with the
reader's calendar rule spelled out for this case or not. Sent our own
sharp picture of the page in place of the PDF, it did 3 of 5. One read
in three also copied Friday the 25th onto Jan 1, a date the December
calendar hasn't got; the rule now says a calendar gives only its own
dates (0 of 7 since). The Sunday miss is fixed by reading a calendar
PDF a week at a time (Dec 20, the user: "Try week by week";
`src/lib/calendarRows.ts`): a PDF whose reading gives dated times is
drawn as a picture, cut at the lines across its grid into week rows,
each with the row of weekday names on top, and each week read apart;
a week's times replace the whole read's for its dates. Sunday the 27th
got its band in 4 of 4 reads (one more timed out, five run at once).
Only a page ruled into seven days down each row is cut, so a ruled
table of times (Shomrai Emunah's fall times lost its Shabbos mornings
cut) is read whole. And only the weeks with a band are read again (the
user, Dec 20: "Yes, do that"): a line inside a week running unbroken
past two and a half days. Of the trial's PDFs only Hillcrest's two
months have one; the rest are read once, as before. A date whose week
gave fewer times than the whole read keeps the whole read's (one read
in three lost a week's Monday–Thursday Shacharis); with that, 3 of 3
reads gave every Shacharis and Sunday's band. Costs: one read more for
each banded week (Hillcrest: 6 reads, about a third of one Sol read), and
`@napi-rs/canvas` (native, ~36MB on Linux) to draw the PDF. Seen
working on a Vercel preview (Dec 20): Read now gave Sunday the 27th its
4:25 and 9:45, in 56s. It first ran out of Read now's 60s, so the admin
routes that can read a page now get 300 (`pageReadRoutesTime.test.ts`).
A calendar sent as a picture, not a PDF, isn't cut yet.

Judged Dec 20 (the user, `trials/2026-12-20-final`): 673 right, 13
wrong, 9 missed (98% right of what it gave, 99% found); 6 pages left
unjudged (161 lines: Great Neck's and Plainview's second copies,
Riverdale's zemanim PDF, Shomrai Emunah's fall sheet, Scarsdale's and
San Diego's calendars, whose pictures still cut off the right side).
Hillcrest's mark is on its read from before week cutting. Wrong:
- **A weekday Maariv put on Friday night or Motzei Shabbos** (10 of
  13): Bais Medrash's 9:15 and 10:00 on Friday (the user: a late Maariv
  on Friday night "isn't a thing"; the list without days meant Sunday),
  Woodmere's "Daily Maariv" read as Sun–Thu and Sat.
- **A reader's doubt shown as a line**: Woodmere's "Note: Friday Mincha
  not found". Whether "Daily Weekday Mincha" includes Friday is open.
- Riverdale's 9:00 Maariv with a garbled note "(Ma'ariv - &)".
- Teaneck's 8:00 Mincha & Maariv: the old summer list still on the page.

Judged again after the Friday/Motzei Shabbos Maariv fix (707c84fd, the
user, Dec 20): 733 right, 4 wrong, 4 missed (99% right, 99% found).
Three fixes from that round (Dec 20, the user: yes to each):
- **A minyan a page names with no time is kept** ("Confirm by phone",
  "Close to sunset", Hollywood Beach), added only on a day and tefillah
  no timed row covers. So the watch now files such a time where the
  listing has none (since Nov 25 it never did).
- **"Holidays" beside "Secular Holidays" is Yom Tov** (West Hempstead);
  "Secular/Legal Holidays" stays a legal holiday. Yom Tov times are kept
  as usual times now.
- **"15 minutes before the earliest sunset of the week" was dropped on
  every run**: it read as counted from another minyan, and with none to
  count from was thrown away. A time counted from a zman is kept as said.
Reread into `trials/2026-12-20-words`: 22 of 32 pages changed, mostly
the AI's run-to-run wording (a room or note kept or dropped). Judged
Dec 20, every page: 857 right, 8 wrong, 3 missed (99% right, 100%
found). Great Neck's /calendar is the same calendar as cal.php. Wrong:
- Hillcrest's Friday Dec 25 Mincha taken from Dec 11's cell (3:00 early
  Mincha, 4:10, 4:15; the calendar says 4:15 and 4:20). Three earlier
  rounds read it right, so a run-to-run slip, not a new rule.
- Riverdale's Sunday (the fast's own schedule): a second 9:00 Maariv,
  "Late Maariv II", on both its pages. The user: only one.
- Teaneck's 8:00 Mincha & Maariv again (the old summer list).
San Diego's Friday Mincha and Kabbalas Shabbos are last week's, so not
read on purpose (reads start this Sunday).
- Riverdale's winter sheet: its "Weekly Mincha" column (4:20, 4:25) read
  as a second Shabbos Mincha. It is the weekday Mincha; which week a
  "Week of" row means (the days before its Shabbos or after) the sheet
  doesn't say, and the user couldn't tell either.
- Missed: Shomrai Emunah's fall sheet, the Shabbos Sephardi Mincha "5
  minutes before listed time" (4:25). Its footnote has three clauses;
  Friday's one-clause note is read right. Missed on every round of this
  sheet; their Shabbos Shorts sheet has it. The user: "This is really
  impressive" otherwise.
- Both fixed Dec 20 (the user: "Yes, fix both"). A weekday column in a
  table by week is never Shabbos's, and is left out when its row doesn't
  say which weekdays. The Sephardi Mincha was read every time but
  dropped: two Shabbos Minchas to count from (the footnote's own 2:30).
  Now never from a time in its own footnote, and the AI names the listed
  time it counts from ("[4:30 PM]"), taken only if it's one of that day's.
  Reread twice (trials/2026-12-20-footnote): both pages right both times.

Philly's own shuls next (Dec 20, the user: "let's do that"): the pages
admins set on live, read with today's reader, no page finding
(`trials/2026-12-20-philly`, 28 pages, read-only). Finding its own
pages stays trial-only until decided. Judged Dec 20: 107 right, 16
wrong (87%, against 99% out of town), about 12 misses written. The
user: "these non orthodox shuls are so hard". Wrong:
- **The same minyan more than once** (most of the 16): Sons of
  Israel's weekday 8:15 three times with different notes, Mincha &
  Maariv as both Mon–Thu and Sun–Thu, its Shabbos 9:00 and Mincha
  twice; Kol Tzedek's Friday and Shabbos twice.
- **Kinds of day mislabelled**: Sons of Israel's weekday 8:15 and
  Chol Hamoed as Yom Tov; Mekor's 8:30 as Holiday; BZBI's "most
  Federal holidays" and a Yom Tov 9:30.
- Kesher Israel's Shabbos ends 11:30, not 11:45.
Missed: Rodeph Shalom's and Society Hill's next week (Dec 27–Jan 2),
Sons of Israel's winter Friday Mincha, Motzei Shabbos Maariv and teen
Mincha/Maariv, Chabad of the Main Line's Shabbos Mincha/Maariv at
candle lighting, B'nai Abraham's "call to find out" Mincha/Maariv,
Shivtei Yeshuron's Jan 9 minyan.

Looked into and fixed (Dec 20, the user: "Yes, fix them"):
- The repeats were mostly the other fetchers' copies (Jina, Firecrawl)
  shown beside ours. Our reader alone: 97 right, 4 wrong.
- Mekor's 8:30 is right: the page gives it for "Major secular holidays".
- Chol HaMoed is no longer Yom Tov (21e2b980).
- Calendars read this week and next every day (4182c6f2). Before, next
  week was read only from Thursday (the Oct 20 rule), so Rodeph Shalom
  and Society Hill lost Dec 27–Jan 2 on a Sunday read.
- A minyan given as a zman with no clock time is kept (21e2b980):
  Chabad's Friday and Shabbos Mincha at candle lighting, 3 reads of 3.
- Sons of Israel's winter Friday was read, then left off because the
  summer 7:00pm counted as covering it (96f7fcee). Reread: winter
  Friday, Sun–Thu, Rosh Chodesh 6:30 and Maariv by Havdalah all there.
Also fixed (Dec 20, the user: "Fix the rest of them too"): Sons of
Israel's teen minyan stays its own (4551dae5); B'nai Abraham's "call to
find out" is Sunday to Thursday (96aab269); Shivtei Yeshuron's list of
service dates is read as the schedule, and Kesher's Shabbos ending 11:30
shows as a change (26dc6edf); a watch reads new words twice and keeps
the reading only when two agree, a third deciding (17ad880b). Rechecked
live: Sons of Israel 3 of 3 Sunday to Thursday, B'nai Abraham 3 of 3,
Rodeph Shalom 2 of 2 with Dec 24 right and Dec 31 read.
Shivtei Yeshuron: Jan 9, not Jan 2 (the user, Dec 20). Its home page
lists the dates ("1st Saturday... Holiday weekends, the second
Saturday"); its calendar repeats the 1st Saturday regardless. Both are
watched, so the listing would get both dates. Decided (the user, Dec
20): when two of a place's sources give different dates, or its dated
times run out with nothing ahead, it goes to the admin, not a rule
picking one, "unless we can be good enough to realize that in this case
the homepage is the right one". Built Dec 20: a week's finding from a
calendar or a schedule carries any other dated source that says
otherwise, and the admin's item lists it ("But thelittleshul.org says:
Shacharis Sat Jan 9 10:00 AM", or "has no minyan then"); a schedule
that matches the usual times still goes to the admin when another
source disagrees. A newsletter is never set beside others. A page of
dates alone now counts as dated through its last date, as a calendar
does. When every dated source's last date has gone by (a day's grace,
for time zones), To do shows "No upcoming dates" with Read it again
and Give the page with its times. Shivtei's watch unchanged.

Fresh shuls, round two (Dec 20; the user: "Let's do a fresh shul trial
round first", "Yes, pick 12"): 12 shuls out of town that we had never read,
picked by Claude, pages found by the finder (`trials/2026-12-20-fresh-12`).
Judged by the user: 271 right, 4 wrong, 1 missed. Houston's UOS has its
times only in a members' calendar, so it gave nothing. Fixed (976b7006,
5 tests red first):
- Shearith Israel's "Early Minha/Arbit" (Dec 24) came back as Maariv:
  the Sephardic spellings are Mincha now.
- ASBI's newcomers' guide laid Shabbos morning out part by part and gave
  two minyanim. The user: "it's just explaining the parts of davening".
- Park Avenue's 9:00 on holidays was missed.
- Dallas's times are only in its weekly bulletin, a PDF on ShulCloud's
  file host, which the finder dropped as off-site while five of its six
  pages were dates of one calendar. Both fixed in the finder.
- The judging page now shows the words the reader read: a calendar's
  feed and next weeks aren't in its screenshot (Adas Israel, Shearith).
Reread the six (`trials/2026-12-20-fresh-12-reread`): Shearith's Dec 24
is Mincha & Maariv, ASBI's guide gives one 9:00, Dallas gives the
bulletin's times. Park Avenue gives its holiday minyanim as dates
(Christmas Eve evening, Christmas, New Year's Eve and Day, online only),
which is right, but its in-person list (MLK Day, Presidents' Day…) is
left out: those have no fixed date. Reading the lists as the site's
"holiday" day was tried and taken out again: that day is a fixed set of 11
public holidays (`secularHolidays.ts`) with Veterans Day and without
Christmas Eve, so it would be wrong both ways. Open: date named
holidays in code, or let a shul give its own holiday list.
Central Synagogue's "Shacharis Sat 9:30" was marked wrong (the user:
"it's only some Saturdays"). Its worship page says "Shabbat Services:
Fridays, 6:00 pm, Saturdays, 9:30 am" plainly, and the reader quoted that
line; the "Select Saturdays, 9:30" service below it was left out, as it
should be. Its calendar has an 11:30 on Jan 23. We copy what a source
says, so this isn't a reader fault: the page is wrong about its own
Saturdays. The user, on whether to drop a usual time the page says to
check the calendar for: "Yes, drop it". Built: the reader leaves out
times a page says change week to week, and reads its calendar's dates on
their own. Central reread 3 times: weekday 8:00 kept, the usual Fri 6:00
and Sat 9:30 gone (the sentence covers both), Dec 25, Dec 26 and Jan 23
read as dates every time.

Mikvah trial, Dec 20 (`trials/2026-12-20-mikvah-10`,
`scripts/trial/mikvah.mts`): 11 mikvahs from other cities, a name and a
website each, found and read as the live hours watch does. **9 of 11
sites turned the plain reader away (403/406)**, and the live search for a
place's hours pages (`searchHoursPages`) never draws a page in a browser,
so it would find nothing on them; the shul finder and the nightly read
do draw. The trial drew them: 9 of 11 then gave hours or notes (Englewood
didn't load at all; Natick gave nothing). 12 pages wait on the user's
judging. Most pages give notes ("by appointment, 48 hours ahead",
"sunrise to 50 minutes before sunset") rather than clock hours. Open:
draw refused sites in the hours search too.

Mikvah trial rerun, Dec 20 (the user: one finder for every kind of place). The same 11 mikvahs went through the shul finder (`scripts/trial/finder.ts`), with a mikvah's link words (`MIKVAH_LINK_WORDS` in `schedulePages.ts`; a shul's davening pages kept out, since a mikvah's site is often its shul's). It found a little more than the live hours search plus drawing: 9 of 11 mikvahs, 14 pages (New Rochelle and Oakland's community mikvah page added). Trial `2026-12-20-mikvah-finder`, judged Dec 20: all right but four places. Fixed in the reader: a page saying a mikvah doesn't offer something (Scarsdale "We do not allow Toiveling", Adat Yeshurun "exclusively a women's mikvah") gives that section nothing, not a note (the user: rather not list it at all than show it as offered); hours from sunrise or to sunset go in the notes in the page's words, never a one-ended "closes 12:00 PM" (Denver); a page about another mikvah of the same shul gives nothing (Oakland's community mikvah page). Reread, all four right. Seattle's two pages weren't judged: the screenshots cut off. Dec 21, the user: build it, no PR yet (the reading product and its screens get perfected first). Built on `claude/dark-mode`: the live watch uses this one finder for shuls and mikvahs (`src/lib/pageFinder.ts`; `scripts/trial/finder.ts` now wraps it). A place's website is searched only for a reason (`searchDue` in `hoursJob.ts`): a new place, a changed website, a page that broke, or its last search standing too long (pages found 90 days, nothing on the site 30, site didn't open 7), or the admin's Check now. Each search is kept as the place's searched record (when, the website, why nothing was found), pages found or not. It runs in the morning run, due places only, up to 60s a night; a search can run up to 40s past that. The nightly check of known pages stays. Read now uses the finder too, one browser per Read now. Dry run Dec 21 (`scripts/trial/switchrun.mts`, trial `2026-12-21-switch`, live read-only): all 18 Philly places are due on the first night (no record has its website yet), so the first round takes a few nights. The browser drew 33 pages (Chabad of the Main Line, Sons of Israel, Lower Merion Synagogue, Mekor, Society Hill, Moishe Zvi). Slowest place 26s. It finds 49 pages where the live search found 27: new pages on 15 places (Chabad's Schedule, B'nai Abraham's Minyans, Rodeph Shalom's and Kol Tzedek's calendars, Sons of Israel's Shabbat, Moishe Zvi's home page), dropped 3 (Mikveh Israel's About, Lower Merion Synagogue's zmanim.php for cal.php, Society Hill's newsletter). Some new ones are likely noise (a home page, "What is a mikvah", Brides, Contact us); the reader gives a page with no times nothing. Leyv Ha-Ir answered 429 again. Dec 21, the user: "drop the noise pages". Built, so no page needs telling each time: a mikvah's page is read only for hours lines of its own; a line on several pages (a footer's "Schedule your appointment", a menu's "Appointments") counts for the first page with it only (`hoursPagesToRead`). Mentioning an appointment ("before your appointment") isn't booking; "by appointment", "schedule your appointment" and "for an appointment" are. Brides, bridal and kallah pages are never a mikvah's hours. Rerun (`2026-12-21-switch2`): Mei Shalva's Contact us, What is a mikvah and Appointments (fees only), Ohel Leah's Brides and What to expect, and LMC's FAQs are gone; LMC's Contact us stays (its winter and summer hours are on no other page). A home page stays when it has the hours (the footer's, at Mei Shalva and Ohel Leah). A page a search found that the AI then reads as nothing three times running (fresh reads only; an unchanged page isn't read again) is stopped on its own, as an admin's Stop reading does, and Read it again brings it back (`stopsAfterNothing`, Dec 21, the user: "Yes, add it"). Pages given by hand are never stopped. Dry run Dec 20 (`scripts/trial/dryrun.mts`, live read-only, no AI; 14 shuls, 4 mikvahs): today's search gets nothing on 3 shuls whose sites turn it away (Chabad of the Main Line 403, Sons of Israel and Lower Merion Synagogue 406), and the new finder finds their pages in a browser; the rest mostly agree. The finder's slowest place took 24s. To fix before switching: past holiday pages kept as schedules (Mekor's Selichot 5786 and Tisha B'Av 5786, the Shtiebel's High Holidays 5785, BZBI's 5786 page in place of /worship), and a calendar's day links counted as separate pages (Ohel Leah's appointment page three times, crowding out its FAQ). Leyv Ha-Ir's site answered 429 straight after today's search, so its miss there is likely the back-to-back run, to rerun on its own. Fixed and rerun the same day: a link for a Jewish year that is over is left out (`pastJewishYear`), and a calendar's day links (`?daynum=…&month=…&yr=…`) are the page itself, so Ohel Leah's FAQ and What to expect are found again. Dec 21, the user decided: a holiday's page counts only from a month before the holiday to its last day, and is left out the rest of the year ("when we do we'd want the holiday schedule to show"). Built in the finder (`holidaySeason`); "most times wins" stays only for picking one copy of a calendar shown on every page. Rerun Dec 21: BZBI keeps /worship, the Shtiebel /calendar, and Leyv Ha-Ir's page is found (today's search got 429). Still not decided: how the site shows a holiday timetable once a watch reads one. Holiday trial Dec 21 (`scripts/trial/holidays.mts`, trial `2026-12-21-holidays`, live read-only): each Philly shul's fall pages found as of Sep 1, read by the reader a pasted Yom Tov schedule goes through (`readSchedule`). 4 of 13 shuls had one still up (BZBI, the Shtiebel, Chabad of the Main Line, Mekor's Selichot page with no times); the rest have likely taken theirs down since. What was read matches the page's own words. Found: the evening before is dropped, so Erev Rosh Hashanah and Kol Nidre never come through, because the reader is given only the festival's own days (`Festival.from` leaves out Erev); this is how a pasted schedule works today too. Candle lighting, Havdalah, Daf Yomi, Kiddush and classes come through as "other" times. BZBI's Sukkos part is cut off. Chabad's Sukkos 5788 page and its seating page read as nothing, rightly. Waiting on the user's judgment. Dec 21, the user: fix the evening before. Fixed: the reader is told the day before the festival as Erev (`eveOf`), keeps a time on it, and the schedule then starts that day. On a shul's page that day keeps its usual times except the prayers the schedule gives (Kol Nidre in place of the usual Maariv, the usual Shacharis kept), only on a day the calendar names Erev; any other day a schedule covers is as before. Rerun (`2026-12-21-holidays-erev`): Kol Nidre comes through at Chabad of the Main Line (6:45) and BZBI (6:15), and Erev Rosh Hashanah at Chabad, Mekor and BZBI. Kol Nidre still reads as an "other" time. The schedule editor lists the Erev date but doesn't name it Erev. Dec 21, the user: fix candle lighting and Havdalah too. Fixed: the holiday reader leaves out candle lighting, Havdalah and "Yom Tov ends" (the home page's candles card shows them from the calendar), and a time that is only one of them is dropped in code too (`onlyAZman`); a prayer held at candle lighting stays. Dec 21, the user ("Yes, add them"): six holiday prayers of their own, so search finds them by name. Built: Mussaf (Yom Tov's; the Mussaf chip and the word "mussaf" find both), Selichos, Kol Nidre, Neilah, Shofar and Megillah (`HOLIDAY_TEFILLOS` in `davening.ts`), in the order of the day. Only a holiday's schedule offers them: the usual-times pickers and the weekly reader leave them out (`USUAL_TEFILLOS`, `WEEK_TEFILLAH_ORDER`). The holiday reader is told which is which. A bare Kol Nidre or Neilah time is the evening; a Megillah's is left as written (night or morning). "Kol nidre" counts in search only as the two words, since Kol Tzedek is a shul. An "other" time always has its name: the reader's, or the page's own words around the time, or it's dropped; visitors see it by that name ("Yizkor 11:00 AM"), never "Other" (`minyanName`). Daf Yomi, kiddush and classes stay out, as decided. Rerun Dec 21 (`2026-12-21-holidays-types`): Selichos, Shofar, Kol Nidre and Neilah come through by name at Chabad of the Main Line, Mekor and BZBI, Tashlich as its own named time, and Chabad's Chol Hamoed is dated. But told it could put Yizkor and Hakafos "in notes of the nearest prayer", the reader hid them there and filled notes with classes, Daf Yomi and kiddush lunches. Fixed in the prompt: Yizkor, Tashlich and Hakafos with a time of their own are their own named time; a kiddush, meal, class, Daf Yomi, Tehillim or other program is left out, never put in notes; a plain "Service" is the prayer of its hour (BZBI's "Service in Goldberg Sanctuary" is Shacharis, the room in notes); "approximately 10:30am" gives "10:30am". Rerun (`2026-12-21-holidays-named2`, 76 times): Yizkor at Chabad (both days) and South Philly, Hakafos at Chabad and South Philly, all named; programs gone. Chabad's notes repeated "Morning Services"/"Afternoon Services", which tell nothing apart. Dec 21, the user: drop them. Built: a prayer's note that only says it's a service is dropped in code (`saysNothing`) and the reader is told not to write one; a note that tells times apart ("Family Service", "Kahaner Auditorium") stays. Rerun (`2026-12-21-holidays-notes`): Chabad's times carry no notes; BZBI's rooms and family services stay; Yizkor, Hakafos and Tashlich still named. Still open: BZBI's cut-off Sukkos part; search for "shofar" or "megillah" now means shuls, so a Judaica shop selling one is no longer what it finds first. Dec 21, LMC: its home page gives the women's hours and notes, and its appointments and FAQ pages each gave the women's notes again in other words, so each read would replace the last. The user chose option 1: the page that gives a section's hours owns its notes; another page gives that section's notes only when no page of the place gives its hours. Built (`notesFromHoursPage`): each hours page's check keeps the hours it gave (`hoursGiven`), and a page without a section's hours drops its notes when another page last gave them, saying so in the check's note. Checked on LMC's five pages with the mikvah fields: Women's notes from the home page only; men's and keilim's from their own pages. A page records what it gave on its next read, so on the first night after this ships, a page read before its owner may still file notes once.

Sentry, Dec 20: "Failed to load votes" and "Failed to load site
settings", both at Dec 19 11:21 PM, the database answering with an HTML
page. Looks like a short outage on Supabase's side; not looked into.

The "…: check the group first" box under a shul's times is gone (Dec 20,
Mekor; the user: "Yes, take it off"). Each sign-up row keeps its mark, and
the tapped day's sheet says it and has the button. The box stays on top
of a place where every minyan is sign-up.

### Board T (Dec 16): T6's sides and a T5 middle BUILT, unmerged

`docs/boards/desktop-home-feed-dec16.html`, from the user's Twitter-like
idea. T1–T4 were drawn only (a feed of changes; live cards; a Friday;
the search docked). The user liked T5 (a passive middle) and T6 (the
frame with Twitter-style sides), said "Yes, build both", and "I wouldn't
go to prod without the middle".

BUILT on `claude/dark-mode`, pushed, no PR, not merged:

- The side column is the page's colour with a line beside it (was D4's
  shade off the page).
- From 1280px a rail on the right: Set location and Tell us, Right now
  (the user, Dec 16: "I want right now on the side"), Coming up (a fast,
  Yom Tov, candle lighting with the parsha, Shabbos ends, from the zmanim
  data) and Your places (the first three saved, with All saved). Below
  1280px there is no rail: the pills sit beside the search and Right now
  stays in the middle, as before.
- "Started by two friends · How it works" is off the computer home for
  now (the user, Dec 16); How it works stays at the foot of the side
  column. The phone keeps the line.
- The middle, at most 640px: the search, then a place of the day (a place
  with a Google description, a new one each day), this week's events,
  and yesterday's place. Real data, no hard-coded posts.

Not built from the boards: T6's map card (dropped with D) and its footer
links under the rail (they stay in the side column). The fast shows only
once it is inside the zmanim window (3+ days ahead). Live has no events,
so its middle is two places. Whether the middle is right is still the
user's call.

Parked (Dec 16, the user: too in the weeds for now): the middle grabs
the eye but holds the filler; Right now back under the search would put
the best answers there. Not decided.

### Board P (Dec 16): category pages on a computer without the photo, P5 and P6 built

`docs/boards/category-no-photo-dec16.html`. **P5 is BUILT**, on a
computer only: no photo, no visible title (an sr-only h1) and no site
header (`data-category-top` hides it, as on the home; a window under
640px tall keeps it). The search sits at the top in the home's grey box,
544 wide, with a white "in Food" chip and "Search Food"; Set location and
Tell us across from it; the list heading at the top of the list column.
Sticky bits measure from `--chrome-top` (0 there, 3.5rem elsewhere).
"Distances from central Philadelphia · Use my location" is gone. The
phone is unchanged. `CategoryHero` is deleted; the other photo pages
(You, What changed, Feedback, About, Privacy, Zmanim) keep their photo.
**P6 is BUILT**, phone and computer: a search that only names another
category ("mikvah" in Food) shows "Nothing in Food", a row per category
it names with its count, and "Search everywhere for …"
(`namedElsewhere`, `ElsewhereList`); the map shows no pins. P2-P4 were
not chosen. Tell us and Set location scroll away with the page, as on
the home; Tell us beside the search keeps an open listing open (the
search itself closes it).

**Home e2e on this branch (fixed Dec 16):** all 40 home tests pass on
the seed, as CI runs them. `desktop-home-widths.spec.ts` was written with
T6 and never run: it now takes the hero's own Tell us, and checks that the
search runs to the middle's edge rather than a 560px width. The Right now
placeholder was always two rows tall, so dev's admin choice of three
(Mincha added) moved the phone's tiles 52px. It now takes its height from
the rows chosen (`RightNow.test.tsx`). `phone-home.spec.ts:70` and `:138`
still fail against dev's data only: dev has one community, so no switcher,
and its Right now has the Mincha row that test says isn't there.
On dev, Friday's tiles still move 20px: the placeholder's 410px is the
seed's candles card, and dev's card (its Shabbos shopping) is taller.

Later idea (the user, Dec 16, "not for now"): on a computer, a "Plan
your visit" or "New to Philly" entry in the side column that opens as
its own guided experience, saying "we've got you".

Later idea (the user, Dec 16, for when the home comes back): an Events
row in Right now, like "Events · 2 tonight", shown only on a day with
an event (no "0 events"), opening the events list. The middle's This
week box keeps the week. First check how many days a month have one:
Dec 16 had none, Dec 17 two, Dec 18 one.

### Board D built (Dec 16); what it left open

Board D, `docs/boards/desktop-home-dec16.html`, D4 without the map, is
BUILT on the computer only (the phone is unchanged): a side column on
every computer page (name, Home, Map, You, the categories under their
groups with grey glyphs and no counts, How it works, About and Privacy at
the foot), and a home of the search with Set location and Tell us beside
it, the "Started by two friends" line and Right now. The header's
Categories and More menus, the computer footer, the search prompts, and
the zmanim, Map, Davening, Shabbat times and Email Signup cards are gone
(their components deleted). The user wants to see it and play with the
home before adding anything back. Open:

- **Email signup is now nowhere on the site.** It was only the computer
  home's card. Bring it back somewhere, or let it go?
- **The admin's computer home settings change nothing now**: the Home
  cards list's computer side, the Top nav, the Email Signup and Map card
  settings (`settingsReaders.test.ts` lists the last three in
  `UNREAD_UNTIL_DECIDED`). Take them out of the admin once the home is
  settled.
- **Map in the column**: kept as a link (the map card is off the home);
  the user asked "I thought we're taking map off". Drop it from the
  column too?

Fixed on the way: the column's wrappers are flex columns that grow, so a
page's `<main>` still fills the screen (the phone's map had jumped as it
loaded; `e2e/page-fills-screen.spec.ts`), and Friday's Right now
placeholder is 410px, the candles card's height (`layout-shift.spec`
had failed on Fridays since Dec 14).

Later ideas from the same day, not now:
- Tell us as a floating button again (as Shtetly), so only location sits
  at the top.
- Customising the home, iPhone style: hold to reorder or remove a piece,
  and a place in You to bring one back. Pays off only for people who use
  the site daily as a hub, once trust is high; below the watches.
- Popular places in the home's middle (the user, Dec 16). Counted
  already: `listing_view` adds one per place per day (since Oct 17;
  about 1,540 opens over two months on live). Not plain "most opened",
  which is the same big places every week and feeds itself; what's
  rising against its usual, as Twitter's Trends. Decide with the middle.
- Come back to (the user's list, Dec 16; my suggestions, not decided):
  - Validation: with the home's numbers gone, "What was validated" has
    no visitor way in. Suggested: keep "Checked Dec 16, from their
    website" on the fact and one line in How it works; the page stays
    for admins.
  - A More section (How it works, Add to home screen, Send us
    anything, Privacy, Terms). Suggested: at the foot of You, not a
    fifth tab.
  - Add-to-home-screen instructions (Shtetly shows them on first
    open). Suggested: on the second visit, iPhone only; Android has its
    own prompt.
  - Filters on a phone: half or full height, rows or chips. Suggested:
    a sheet as high as what it holds, growing to full when it scrolls,
    with "Show N places" at the foot; rows past about five options;
    keep pull-down to close.
  - The order after the current list: the watches, then scope, then
    app design. The map (Google) is an advantage for now; its cost
    grows with use.
- Show it to real people soon (the user, Dec 16: "I've been
  dillydallying… and not showing it to real people"). What testers say
  settles the open questions (the home's middle, the map, Food's rows).

### Dated checks

86. **After 82: rehearse a second city before inviting anyone.**
    How the watches apply to a new city, and what nothing watches:
    `docs/watches.md` (Nov 29). Pick a
    real one (Teaneck, Baltimore), paste its real lists into a hidden
    community, and let it run two weeks with no hand-fixing. Count what
    lands in To do, what's wrong and what it costs. Things it will show:
    - sources that are Philly-only today (Keystone-K's and Mekor's
      lists, Refuah, the eruv) need to be something an admin chooses or
      adds, not code written for each city;
    - a new admin's first weeks are the noisiest, for the person least
      able to judge them, so start calm: read everything in once and
      confirm it as a batch, then only real changes;
    - the nightly AI reads for 30 shuls and 50 restaurants should be a
      known, small monthly cost before anyone is invited.
    - how many of its shuls publish a calendar feed. If most do, name
      their entries by code instead of the AI (decided Dec 6 to wait for
      this). On live, 7 of the 18 shul pages being watched are calendars
      (6 shuls). Their feeds are already pulled by code, but the AI names
      each entry and writes its note, and it doesn't give the same answer
      twice.
90. **Monthly, next about Dec 24:** the health review (the user, Nov 24).
    `npm run health` (`scripts/code-health.mjs`), `npm run sentry:check`
    and the last Sundays speed email (which replaced 81's hand check of
    real visitors' speed, Dec 11); compare with the numbers below and
    bring the user only what changed or got worse, with a recommendation.
    Then write the new numbers here. Nov 24 (after the hooks audit):
    139,238 app lines, 14 files over 800 lines (largest ListingView,
    1,552), 73 `as unknown as`, 26 `any`, 24 rules switched off (13 of
    them hooks), no TODOs, 102 files naming Philly-only sources, 4
    packages a major version behind (TypeScript 7 among them), no
    advisories.
91. **When typescript-eslint supports TypeScript 7** (its issue 10940;
    TS 7.1 brings an API back): drop the `typescript` →
    `@typescript/typescript6` alias and make `typescript` 7. Until then
    `npm run typecheck` is TypeScript 7 (`@typescript/native`, ~4s) and
    lint and `next build`'s own check use 6 (~19s), as TypeScript's 7.0
    announcement recommends (Nov 24). Both run in CI.
121. **Later (the user, Dec 16: "Not now"): is each undated eruv page
    really updated weekly?** An eruv page that says "up" with no date is
    read as up for this Shabbos (`src/lib/eruv.ts`), and since Dec 16 the
    line under it no longer shows the time. A page nobody maintains would
    still read as up. Check each undated page over a few weeks (does its
    wording or anything on it change?), and mark one that never changes.

### Building now

110. **Every place is a listing** (the user, Nov 29: "I'd rather it all
    just be one thing"). Four steps, in the user's order:
    1. **The old hospital table is gone** (BUILT Nov 29, on
       `claude/nov29`). Four hospitals from the start of the project,
       which no admin screen could edit: the map pinned them over the
       Hospital listings (HUP, CHOP and Jefferson twice, Temple only
       there) and the volunteer form listed them. Both use the listings
       in a hospital kind of page now (`src/lib/hospitalChoices.ts`).
       **Migration 122** (`supabase/migrations/20240101000122_drop_hospital_table.sql`)
       dropped the table, run by the user on dev and live Nov 29,
       before this code was deployed: until it is, live's layout read
       fails (it falls back to no hospitals) and the map loses the four
       old pins.
    2. **Eruvs become listings** in the Eruv page (started Nov 29, on
       `claude/eruv-listings`). Built: Eruv status and Map line are
       kinds of field (`src/lib/eruvFieldTypes.ts`); each eruv row is
       copied to a listing (`scripts/move-eruvs-to-listings.mjs`, the
       conversion in `scripts/eruvListing.mjs`, both gone since the
       table was dropped, in git history; the id made from the
       old one, which stays as `legacyId` so old links and saved eruvs
       still find it); the site and the watches read and write the
       listings (`src/lib/eruvStore.ts`, readings in the site's own
       keys `eruvRead` and `lineRead`). Copied on dev Nov 29. Left:
       the eruv's screens become the ordinary listing ones (the
       visitor's listing and Suggest an edit, the admin's place screen,
       the queue), which is what lets the Eruv page take any kind of
       field (it's limited to simple ones, `ERUV_FIELD_TYPES`, because
       its own screens draw only those). Agreed Nov 30 (canvas
       G7NtovVqphmQZT9HSWueT9, S1 and S2, a shul and an eruv side by
       side): every eruv screen is swapped for the shared one, with
       Status and Map as two kinds of field those screens draw; G1
       (Remove), G2 (Up or Down in Edit listing), G3 (a note on the map)
       and H1/H2 (Add from its website, the page's fields in three
       groups) come with it. Building, in four steps: G1's removal page
       for every category (d0b06358); **the visitor's listing** (Nov 30):
       an eruv opens on the shared listing, its Status box first (read
       from `/api/eruv`, `EruvStatusBox`), no round buttons on a page with
       no address (its links are rows), a hotline as written; its own
       address (`/philly/eruv-information/<id>`) opens it; the shared
       editor has Status after Name and Map last. **G2** (Nov 30): a
       visitor's Status is Up or Down through the queue; approved, it
       stands until the eruv posts something new (the watch keeps
       `since`, when its post last changed), for that week only, and says
       "From a visitor, …, approved by an admin · until <site> posts
       again". Where the status is read from is never a visitor's: the
       public listing says only that it comes by email, never the
       address (it showed on dev's Eruv page before this), and the
       submission and the approval keep the listing's. **G3** (Nov 30):
       a visitor's Map row is the eruv's map, "Something wrong on the
       map?" (tap the place, say what's wrong) and "Or a newer map",
       through the queue. Approved, a note is a red ring on every map of
       the eruv, "From a visitor, <date>" and their words, until an admin
       clears it or the eruv's map changes after it (the map watch keeps
       `since`; any change, not only one at that spot). What of the map
       shows, and notes already on it, stay the admin's. **The admin's
       place screen** (Nov 30): Places and a To do row open an eruv's
       listing on the shared screen (`PlaceListing`), no longer
       `EruvListing`. Its Status, Map and Website rows are the Eruvs
       job's (`listingSource.ts`, no Read now: its own watch reads them).
       The Status row has "Its page dates each week's post" and a
       visitor's word with Clear; the Map row has the map, Parts shown,
       Its markers, and each visitor's note with Clear
       (`EruvFieldInputs.tsx`), all saved with Update the listing. An
       admin's own edit keeps where each is read from (only the source
       line's Change moves that) and takes the rest (`adminEruvStatus`,
       `adminMapLine`); an edit without the field leaves it as it is. A
       sender who wrote in is linked from the Status row as before. Add
       is still `AddEruv` (now `src/components/admin/AddEruv.tsx`) until
       H1. **Old screens gone** (Nov 30): the admin `EruvListing`, the
       visitor's `EruvListing` and `MapEruvDetail` (the Map tab opens an
       eruv's listing in `MapPlaceDetail`); a visitor's Add an eruv is a
       listing's form. **The user's look on dev** (Nov 30): the Status
       box has its Edit, Up or Down alone (`BoxEditSheet`); the home
       page's Suggest a listing offers the Eruv page and opens its + Add
       box (`?form=create` at `/eruv`, `addableCategories` now in
       `categories.ts`); the admin's Fields has Status and Map as boxes of
       their own, first and last, not rows of Contact (`fieldBoxes.ts`).
       **The Eruv page is the shared category page** (boards P1 and P3,
       Nov 30; `EruvInfo` gone): a search box, a card per eruv whose
       answer is its status and whose last line is "Checked 1:26 PM" (or
       the day) or "From a visitor · Thu" (`eruvRowLine`), the category
       map drawing each eruv's line (`AreaMap`) with a row and its eruv
       picked out together, above the list on a phone with no Map button.
       Each follows the kind of field, not the page: a Status field gives
       rows their answer, a Map field gives the map lines and the map on
       top (`statusFieldOf`, `mapFieldOf`). Its own id is its address,
       and every link goes there; `/eruv` stays a short address to it
       (`SHORT_ADDRESSES` since Nov 30). A page of areas' + Add goes straight to the
       form ("Fill it in yourself"), with no Find the place.
       `src/test/eruvKindChecks.test.ts` lists every check left on the
       eruv kind with its reason (the watch, the status service, the
       home cards) and fails on a new one. Not the same as the board:
       the hero says "5 places", as every page's does.
       **The eruv watch's findings are a listing's** (Nov 30): its
       website's hotline and alerts link are filed as a suggestion on the
       eruv's listing, its Contact box (`eruvWebsiteRun.ts`, the `eruv`
       job in `FINDING_SOURCES`), and To do opens them on the shared place
       screen with the Contact box's Edit, as any website's. Nothing to
       move: no `target_type: 'eruv'` suggestion was waiting on dev or
       live (read Nov 30). With that, `EruvEditor`, `NewEruvRows`,
       `newEruv.ts`, the eruv's own submissions (`/api/submissions`
       refuses `targetType: 'eruv'`) and every reader of them (the queue
       card, approval, the emails, To do) are gone.
       **Live since Nov 30**: migration 123 ran on dev and live, PR 480
       merged, then the copy wrote the five eruvs as listings (the merge
       landed first, so live showed no eruvs for those minutes). Checked
       on phillyjewishguide.com: the Eruv page lists all five in its
       server markup, each with its status, and draws their lines.
       **The old eruv table goes** (Nov 30, `claude/drop-eruv-table`;
       there never was an `eruv_suggestion` table). Nothing reads it:
       deleting the Eruv page takes its listings and the eruv watch's
       website watches (`categoryStore.ts`), the seed has no `eruv`
       table, the copy script is gone, and a restore leaves out a
       table a migration dropped (`DROPPED` in `scripts/restore.mjs`).
       **Migration 124** (`supabase/migrations/20240101000124_drop_eruv_table.sql`)
       rewrites `delete_category` without the table and drops it. It runs
       after that PR is live, dev then live. Not run anywhere yet.
       **The Eruv page is edited as every page is** (Nov 30, same
       branch; the user: "I don't see a place to add a photo for
       eruv?"). Its editor kept rules from the old table: no Photo, no
       Before it's opened or Questions, a picker cut to seven kinds and
       never showing other pages' fields, its fields filled in from code
       when unsaved. Now one picker for every page (`readyMadeFields`,
       `pageMenu`), Photo under Before it's opened → First line, and the
       saved fields only. Live's and dev's Eruv pages have their fields
       saved already (the starting-fields code went Nov 30: an Eruv page
       is made as any page is).
       **Status and Map are fields like any other** (board F8, Nov 30;
       the user turned down F7's warning: "I feel like we can make these
       like regular fields just like davening"). Every box's + Add a
       field offers them, on any page, with no warning
       (`cardFieldChoices`), and their own boxes take any field (Hotline
       dragged into Status). A Status is drawn where its box puts it:
       first as its own box, or a row of Contact under its name
       (`EruvStatusIn`); a listing with nothing filled in shows nothing
       (no "Not checked yet"). A page of places with a Map field keeps
       its pins and Map button and draws the line of each listing that
       has one under them (`useAreaLines`); only a page of areas, a Map
       field and no addresses (`areasPageOf`: the Eruv page), is its
       lines alone, above the list on a phone, with Add straight to the
       form. An eruv is a listing with a Status or Map filled in, on any
       page, plus every listing of a page of areas (`eruvListings`), so a
       shul page given a Status field makes only the shuls it's filled in
       for eruvs (the status service, the watch, the full map). The home
       Eruv card counts its page's listings, as any card does
       (`countsByCard`; it counted every eruv). Unchanged: a Map has no
       row on a listing, and Make your own field offers neither.
       **No eruv in the code, and every page a listing but Zmanim**
       (Nov 30, same branch; the user: "every category is a listing
       except zmanim. Map isn't a category anymore. Hospital is a
       listing. And eruv is a listing"). `CategoryKind` is `listing` or
       `zmanim`. An Eruv page is a page of places of kind Eruvs; what
       makes its rows eruvs is its Status and Map fields, found the same
       on any page (`statusPages`, `statusFieldOf`, `mapFieldOf`): Right
       now's and the Friday card's eruv line, search's "eruv" words, the
       Eruvs watch's places, the home card's count. A page someone makes
       from scratch with a Status field is all of those, and is what the
       old `/eruv` address now leads to (`SHORT_ADDRESSES`). The Map row
       is gone: the map is the site's own screen, and its zoom cap is
       `site_settings.map_zoom_radius_miles`. The medical kind is gone.
       `AddEruv` is gone (Add is the page's form, as any page of areas);
       saved eruvs are kept by listing id; a page's delete takes only
       its own places' website watches. Until migration 125 runs, the
       site reads an `eruv` row as a page of places and leaves out the
       Map and medical rows (`rowKind`). `src/test/kindChecksMatchMigrations.test.ts`
       fails if the code's kinds and the database's checks differ (125
       also lets `place_kind` be `eruvs`, which 088's check refused).
       **Migration 125** (`supabase/migrations/20240101000125_listing_and_zmanim_only.sql`)
       makes the Eruv rows listings, copies the Map row's zoom into
       site settings, deletes the Map and medical rows, swaps the home
       card `eruv` for the page's id, and narrows the kind check. Run it
       after this PR is live, dev then live, after 124. Not run
       anywhere yet (tried on the local test database: right on the old
       rows, safe twice).
       A place's This Shabbos line shows the status of the listing its
       pick-list answer names, matched by name wherever a page has a
       Status field, no longer only when the answer says "eruv".
       **An eruv's phone and links are fields like any other** (Nov 30,
       same branch). Its hotline, alerts link and website are read from
       its page's fields by kind (the first phone field; the url field
       called Website, else the first; the other url field:
       `contactKeysOf`), not from fixed detail keys, and an edit writes
       them back to those fields. Covers is ordinary listing text, and an
       edit's details keep it (only Status and Map are the watch's own).
       `/api/eruv` serves the status alone, with the name, page and phone
       the home screens show, never a copy of the listing (it stays for
       its live re-read of stale statuses); the admin's copy keeps the
       rest. The eruv watch files its findings into the page's own field
       keys, and files nothing a page has no field for. A page's delete
       finds each place's website by that page's field. The + Add button
       no longer treats a page called `eruv` as a screen of its own.
       **Map is now "Eruv boundary"** (Dec 1, same branch; the user:
       "for eruv maybe it should just be eruv boundary as a feild and
       then where it goes is separate"). The `mapLine` kind is called
       Eruv boundary in + Add a field and on its field screen, which says
       the map shows above the list on phones on a page without
       addresses. That follows from the fields (no Address, a boundary):
       there's no question and no switch for it. The ready-made
       Eruv fields call it Boundary; Where it goes stays its own text
       field. Philly's saved Eruv page still names it "Map" on dev and
       live (an admin's rename, or a data fix with the user's go-ahead).
       The config's `features.eruv` and `features.zmanim` went too (Dec
       1): nothing read them, and `configFeaturesRead.test.ts` fails on
       a flag with no reader. The starter pack still names the Eruv page
       by Philly's id, as it does every page in the pack (by design: it
       copies the default community's pages), so that isn't an eruv rule.
       H1/H2, redrawn Dec 1 as H3/H4 (H4b) for any page, are BUILT
       (below, under the watches note). Left: PR 481 live, then
       migrations 124 and 125, dev then live.
    3. **Refuah reads a section saved on the field**, not five fixed
       field keys (`FIELD_FOR_TYPE`, `refuahWatch.ts`), so a new contacts
       field can take a Refuah section. Not started.
    4. **Then how the admin sees it**: the boards on the "Fields and
       their watches" canvas (F1–F6, Nov 29; the user's notes: a plain
       gray Watched tag on the right, a fuller "Kept current" box on a
       field's page, the Refuah question on its own screen, no "Not
       kept current" row on the Watches tab). Drawn only.

109. **To do: "didn't load" only when a site failed** (OK'd Nov 29, to
    build Nov 30, after the first nightly run with PR 478's browser fix).
    Decided Nov 29: no "not read lately" filter or row line in Places, and
    nothing new in To do. Not reaching a page is the run's problem, shown on
    the job's Watches line and in the nightly email. Revisit only if
    "Ran out of reads" or "not reached" survives the fix. To do
    shows "Website didn't load" for a page the run simply didn't reach
    (watchHealth's `stale`, watchPlaces.ts). Only a real failure goes to
    To do; Places already says "not read since …". Nothing on the Watches
    tab (docs/how-we-work.md). First check that night's run: Mike's,
    Center City Pretzel, Insomnia, Shlomo's and LUHV all read, and no
    "Ran out of reads".
    Also that night: Chabad of the Main Line's schedule page and Authentic
    Kosher Chinese's menu, turned back on in live Nov 29 (the user's OK)
    now that refused pages are drawn. Read, or "turned away" again (then
    the site blocks Vercel's servers as well).
    Then (the user, Nov 29): check the places with no watch, or a watch
    turned off. Some may have been given up on because of this false
    "didn't load". Try each one's page with the reader and the browser, and
    list the ones that read fine, to turn back on.

95. **Kept current: what's left is "later, or not at all"** (agreed Nov
    25). An email from an unknown sender linked by its domain or postal
    address when exactly one place matches, otherwise To do with the guess
    picked; "confirm your subscription" emails to To do. Everything else
    in it is built (Nov 25–28); the record is in `docs/history.md`,
    "Kept current, on Add and the listing".
- **Fixed Nov 26, the seed's About was a test's marker.** The committed
  seed's About body was "Mid-regeneration check … round 2", left by a
  cache run cut off before its `finally` and copied in by the backup the
  seed was made from; the seed check didn't know that marker. It now has
  About's live text (Nov 16, its Gmail made up), and `scripts/testWrites.mjs`
  lists what the write suites save: the seed builder refuses a backup
  holding one, the committed-seed check fails on one, a check fails if a
  suite writes one the list doesn't know, and the About tests stop on one
  rather than restoring it.
- **Nov 26, About laid out as Privacy (the user: "two things that are
  pretty similar type of pages looking different"; canvas "About like
  Privacy", boards A1 and B3).** One rule for both pages: the mission
  line, the first section open with its points as icon rows, the rest as
  boxes on a computer (with On this page beside them) and rows that open
  on a phone ("More about the guide"), then Ways to help as one box of
  rows. The pairs and card grids went (`aboutBlocks` deleted). The text
  now opens with What sets it apart, its points in the user's order (one
  community, every kind of Jew, every fact dated, anyone can fix), the
  first point's sentence leading with what it is. Seed, dev and live
  have the new text (live written Nov 26 with the user's go-ahead, old
  text backed up first) and showing since its cache was refreshed.
  Done.
- **Fixed Nov 26, every community screen logged "URL data outside of
  <Suspense>" in dev** (Next's instant-navigation check, not only About).
  The community layout and every screen read the community from the
  address first, on purpose (404 before anything is sent; a whole-screen
  boundary painted empty, then jumped, Nov 24), so each now says
  `instant = false`: nothing changes at runtime. About is the exception:
  its text is shared, so only its count reads the address, in a boundary
  of its own, and a navigation to About shows the page at once.
  `src/test/instantNavigation.test.ts` holds both (13 of 14 red before).
- **Built Dec 4, To do's change marks (T3c, canvas
  KnHMPRKaRjkiZeF9HUR95s).** Found on Chabad's suggestion: a minyan the
  read took off vanished from the card, and nothing said so. Now a
  minyan taken off stays, crossed out, on a pale red row tagged Taken
  off. A changed one crosses out its old time or days just before the
  new ("was …" is gone), yellow, Changed. A new one is green, New. The
  same three colours mark dishes, contacts and the AI-reading card
  (its "Going" is now "Taken off"). A changed field's "Was X" is now X
  crossed out. The buttons name the change: Take it off / Keep it,
  Change to Mon–Thu / Keep Sun–Thu, Make the 3 changes / Don't change
  them (`minyanAnswers`, `changeView.ts`). Look: `MARK_ROW`,
  `MARK_CARD`, `MarkTag`, `OldValue` in `editorParts.tsx`.
- **Fixed Dec 4, three shul misreads in To do.** Chabad's Sun–Thu
  Mincha/Maariv "Call to Confirm" was proposed Off because the page says
  it in a sentence, not a time: a minyan held in words stays unless the
  page gives a time for it that day (`keepUnread`). Sons of Israel's
  "Weekdays" section was read as Mon–Fri, dropping Sunday: the reader is
  told a Weekdays section with a "Sundays:" line runs Sunday to Friday.
  Its calendar's Dec 4–5 Shabbos came without Friday night (a misread;
  5 of 5 reads again had it): a Shabbos with no Friday night, and no
  Friday said cancelled, isn't the whole of Shabbos, so it files nothing
  (`missesFridayNight` in `shulTimes.ts`). The two items already in To
  do stay as they are: reject them.
- **Fixed Dec 4, the top bar gone after Map and Back on a phone.** Next
  keeps the map's page in the document, hidden by React's Activity, so
  its `[data-collapses-header]` marker still hid the header on the
  category page. The rule in `globals.css` now skips a marker inside a
  hidden page. `e2e/mobile.spec.ts` (red on the old CSS).

116. **A tester's notes on Filters and the home (Dec 6).** BUILT Dec 6
    on `claude/events`. First the three that were plainly bugs:
    - **Back closes Filters.** Filters on a category page and on the Map
      is `?sheet=filters` now (`useSheetInAddress`), an entry of its
      own: Back closes it and stays on the page, Forward opens it again.
      It was state alone, so Back left the page and Forward came back
      with Filters still up. Closed on the page, it steps back over its
      entry, or writes the page's address in place once a filter chosen
      in it has changed it. `e2e/filters-back.spec.ts` (4 of 4 red
      without it).
    - **Clear all is on the "Filters" title line**, shown once something
      is on, in both sheets (it had a line of its own, kept empty).
    - **No gap at the top of the Map's Filters** when there's no "All
      categories" section: no rule above the first section.
    Then three more, on your OK (Dec 6):
    - **Open now first, then the choices** (you, Dec 6, changing the
      "choices first" built earlier that day): Open now, then a
      category's select fields in its fields' order, then its other
      switches, then Has; the Map's sections the same. Food's choices
      come out in Food's field order. You asked for Type, Food Type,
      Kosher Cert, so `foodType` was moved before `t` in Food's fields
      (Dec 7, on your OK, live and dev; backups in `backups/*-category-
      restaurant-fields-2026-12-07.json`). Checked on the live Filters.
    - **Open now is the size of Type**: every filter's name is one style
      (`FILTER_LABEL`), switches included.
    - **A clearer off switch**: white with a gray ring and a small gray
      knob (the flat gray read as broken). The admin's `AdminSwitch`
      still has the old look.
    - **The short description stays beside the kosher caveat** (you,
      Dec 6): a category page's row says what the place is ("Vegan Dine
      In"), then the kosher caveat at the bottom, under it
      (`listingRowNotes`; you, Dec 7, undoing Dec 6's caveat-above); the
      caveat used to take the description's line. Other exceptions ("Not confirmed by anyone yet") still take it.
    - **The caveat says drinks or food, and "not certified"** (you, Dec
      7: people read "Not everything here is kosher" as "not kosher").
      The hechsher's caveat asks "Which isn’t certified?", Drinks or
      Food (`caveat.kindField`, `kindQuestion`), and the row says "⚠ Some
      drinks not certified" or "Some food not certified"; "Some items not
      certified" until someone picks. The note stays on hover and in the
      opened listing. `scripts/caveat-drinks-or-food.mjs` adds the
      question to pages that have the caveat and picks for each marked
      place from its note: run on dev (7 places: 6 drinks, Tasty Twisters
      food). Run on live Dec 7 with your go-ahead, after the deploy: the
      same 7. The live write key now waits in your Keychain
      (`jtg-prod-write`): a live write is one Allow click.
    - **Every Food place has a short description** (you, Dec 7: "give a
      short description similar to how the others are"). 50 places had
      none; drafts from each listing's own data, read by you in chat,
      written on live with your go-ahead
      (`scripts/food-short-descriptions.mjs`, fills only empty ones).
      Not on dev. Then, with your go-ahead, on live: "Puerto" spelled
      right at Casa Borinquena, Playa Bowls (Walnut St) Bakery →
      Restaurant, and Meat/Dairy/Parve for Shlomo's (Meat), Rita's Cherry
      Hill, Joy Cafe, The Bagel Spot (Dairy), Diane's (Dairy + Parve).
      **Still blank, for someone who knows:** Roling's, Gelbstein's,
      That Sushi Spot (nothing online says Parve or Dairy).
    - **Tell us → Add on a page with no addresses opens the form** (you,
      Dec 7: WhatsApp Groups' Add asked for a name or address). The box
      searched Google first on every page but areas and events; it now
      uses the rule the page's own Add and the admin's Add already used
      (`isCategorySyncEligible`): no addresses, no Google.
    - **Cemetery and Funeral Home is set to no addresses on live** —
      no Google, address or map pin when adding one. Probably wants
      addresses on; that's a live write, waiting on your yes.
    - **The first click shows at once and starts sooner** (you, Dec 6:
      "let's do it"). Measured on the live site first, with a phone-speed
      CPU: the server answers a category in ~0.1s (1 load in 16 waited
      2.2s on a regeneration), but nothing on screen changed until the
      page was drawn, and the first tap of a visit also loads the page's
      code; Food (75 places) took 0.5–1s. Home tiles (phone and
      computer) and the All categories rows are `IntentLink` now: they
      prefetch nothing until a finger touches one, a pointer rests on it
      or the keyboard reaches it, then prefetch it in full; and the
      tapped one goes pale (`LinkPending`, Next's `useLinkStatus`) until
      its page is drawn. Not `loading.tsx`: the `[community]` layout waits
      for the server on purpose (`instant = false`, so an unknown address
      is a real 404), and a skeleton would bring back the page jump fixed
      Nov 24. `e2e/intent-prefetch.spec.ts` (3 of 3 red without it).
    - **A long category draws a screen of rows first** (you, Dec 6:
      "Yes, do it", every category). Opened from inside the site, a
      category page draws 16 rows, then the rest in a transition
      (`useFirstScreenFirst`, `DirectoryList`); the server's page and its
      hydration keep every row. Measured on a phone-speed CPU against a
      local build: Food ~265ms to ~140ms from the tap (first tap of a
      visit 487ms to 386ms), Shuls and Grocery unchanged. Unit test 3 of 6
      red without it; `e2e/first-screen-first.spec.ts` also checks the
      server HTML and Back/Forward to the last row.
    Still open: new Networking and Eruv home
    photos (production content); the rare wait on a regeneration after an admin save expires every
    page; and what the tester meant about candle lighting.

### You decide

119. **How minyan times look: the screen and the rows** (the user,
    Dec 14: "what we want minyan screen and rows to look like"). To
    fix at some point. Drawn Dec 14 as board M
    (`docs/boards/minyan-rows-dec14.html`), on our own rows plus two
    train-app habits: M1 time-first rows (A, recommended) or with the
    shul's picture (B), "in N min" on the next within the hour, no
    denomination, the third line only when never confirmed (a change to
    Oct 23's "Usual time · last checked" on every row); M2 the list
    rolls into tomorrow at night; M3 search, time-first or place-first
    with a picture. Then M4 (the user asked for one list, as train
    apps have): no day pills; the list runs from now into tomorrow, and
    Day moves into Filters beside Tefillah (Shabbos = Friday night to
    Havdalah). Search box stays (shared by every category). **M4
    BUILT Dec 14** (the user: "Yes, finish it"): one list from now,
    "Earlier today" folded above, "Tomorrow · date" below; Day first
    in Filters (Today and the six after, Saturday as Shabbos), in the
    address as `?day=`; no box around the list. Rows, as the user
    settled them that day: time first with "in N min" within the
    hour, the shul, the distance (or walk) right; then the tefillah
    and the shul's denomination (kept: "no denomination on", which
    puts back what M1 had dropped), "this week's times" or "Sukkos
    times", the sign-up mark; no notes ("too noisy for a row"); a
    third line only for a usual time no one has checked ("Times not
    confirmed by anyone yet") or a part not posted. List only, no
    Cards. Same rows in the hotel walk list and search. Later Dec 14
    ("fix both"): no "Nothing more today" over tomorrow's rows (the
    Tomorrow heading says it, as on a train board), and search runs
    on into tomorrow the same way: a minyan typed with no day ("mincha"
    at night) lists tomorrow's under "Tomorrow · date". A day typed
    ("mincha tonight") is that day alone, so still "No more Mincha
    today.". Search's Right now shows today's minyanim left and,
    once they're over, none: no night row for tomorrow (built Dec 14
    from board M5, C, then off Dec 15: "it loses our simplicity that a
    row changes shape at a certain time"; home's Right now already
    says tomorrow's first, and typing "shacharis" still finds them).
    **Boards T and T4 BUILT Dec 15** (the user: "Yes, build them";
    `docs/boards/search-key-dec15.html`, `tomorrow-fold-dec15.html`).
    T1/T2, a change to M's time column in search: search's minyan rows
    (typed and Right now) are a place row with a time tile where the
    picture goes, the time bold with AM/PM under it, the tefillah
    starting the second line (green with "in N min" within the hour).
    The walk list keeps M's rows (a `tile` prop on `MinyanRow`); the
    Minyanim by time page took the tiles later the same day. T3, a change to Oct 13's "Enter goes
    to the first line's page" for home's search screen only: its search
    key puts the keyboard away, the words and rows stay (the map's
    still pins every match; the computer home's box still goes). T4,
    replacing Dec 14's "Tomorrow · date" in search: search answers
    today. While today's remain, a line under them, "Mincha tomorrow
    (N)"; once none are left, the empty screen (`SearchNothing`,
    centred like every "nothing found"): "No more Mincha today.", Ask
    in a WhatsApp group first ("Anyone know a Mincha still tonight?"),
    "Mincha tomorrow" outlined in Add's place. Either puts "mincha
    tomorrow" in the box, a new search. Minyanim by time keeps its
    Tomorrow heading. Also Dec 15 (the user: scrolling "didn't seem to
    apply to category searches"): a category page's box lets go when
    the page is dragged, as the search screen's rows do. Later Dec 15
    (the user's search notes): every search box on the site lets go on
    a drag, You's, Add's, Filters', the map's and the admin's included,
    by one page-wide rule (`src/lib/letGoOnDrag.ts`, loaded with
    `BackGuardFirst`), so a new box can't miss it. A lone word finds a
    name from two letters ("sa", Say She Ate; never an address), and
    initials written with periods are the letters ("ps" finds P.S. &
    Co.). A category page's "Nothing in Food for …" sits in the middle
    of what's above the keyboard, as home's and WhatsApp's do (it sat
    under the box). Back to home's search from a place, the box is
    simply there: the glide is the opening tap's alone. Saved for later
    (the user, Dec 15: "we'll get back to it"): how Google Maps handles
    "food open now", when its sheet shows; and how search answers a
    category whose answer is a map (the eruv), thought about broadly,
    not for the eruv alone. My suggestion when it comes back: as map
    apps do with a layer (Google's transit, Apple's, Citymapper), one
    answer row with its status, opening the map with that layer on,
    keyed off the map field type. Built Dec 15, not drawn on a board
    (the user: "Yes, build it"): the Minyanim by time page in search's
    tile rows, its day headings kept; the walk list keeps the time
    column. Found on the way: budgets' "a phone prefetches nothing
    from the computer-only cards" failed on every phone run since
    Right now's minyan row (Dec 13) linked to the same Minyanim page;
    the test now leaves the shuls out of Right now. Its phone half
    can't go red any more: a phone stopped drawing the computer's
    layout first on Nov 22, so the card it guards is never drawn there.
    Minyan and event times always show their minutes, "7:00 AM" not
    "7 AM" (the user, Dec 15: "Yes, show 7:00"): rows, tiles, a
    shul's tables, the editor and the queue. A grouped row keeps
    AM/PM on the last only ("7:00, 8:00 AM"). Opening hours keep
    "9 AM–7 PM": that was not asked.
    A place's page on a phone names the guide over its title
    ("Philly Jewish Guide" above "Synagogues") only where a link
    landed the visitor; reached from inside the site, the title alone
    (the user, Dec 15). Moving on drops it (`landedFromOutside`).
    Removed (the user, Dec 14: "both can be
    removed"): "+ Add a minyan" at the minyan list's foot and the
    dashed "Add X · Not in the list?" row under a search's results;
    adding goes the way every category's does. Drawn, not decided
    (board M5.4): search's minyan rows as place rows, the shul's
    picture and the time where "Open until" goes ("Mincha tomorrow
    2 PM"), with (P1) or without (P2) the denomination, against A
    (time column, "Tomorrow" under the time). Taken off for now (the
    user, Dec 14: "clutter that we need to figure out at some point"):
    "Check group first" on rows, home's Right now and Ask's answers,
    and "Times not confirmed by anyone yet" on minyan rows and shul
    rows. The shul's own page still marks a sign-up minyan beside
    where to sign up; `usualCheckedAt` is kept for when a checked line
    comes back. Still open:
    the minyan's own screen (tapping a row) should lead with the
    minyan's note; better words for the usual-time line ("maybe
    that's not the battle right now"); a day typed in the search
    picks the day but isn't shown ticked in Filters; from now, a
    Yom Tov tomorrow whose times aren't posted says nothing until
    that day is picked.
120. **The map's listing sheet** (the user, Dec 14: "don't love how it
    is"). To fix at some point; nothing drawn yet. Start by asking what
    they don't love, then a board beside today's sheet.

- **Map: one sheet at a time (BUILT Dec 14; the user: "then we can do
  Map listing sheet opening over the open sheet").** Before Dec 13 a
  place opened inside the map's list sheet, in place of the list; since
  c90809b9 it opens in the category page's full sheet over the tab bar,
  and with the list pulled up the list showed dimmed behind it, two
  sheets. Now the list's sheet goes down out of sight (and out of reach)
  while a listing is open, and comes back at the height and scroll it
  had when the listing closes; the full sheet stays. Red on the old
  sheet: 1 unit test, 1 @mobile e2e (`map-back.spec.ts`).
  `phone-map-row.spec.ts:157` (a known failure on the seed) looked for
  the listing in the list sheet, stale since Dec 13; it now reads the
  listing's own sheet and closes it before the map's back arrow.
- **Sheets: Back closes them, How it works swipes, no blue edge (BUILT
  Dec 14; the user: "Yes, fix them").** How it works, Tell us (the site's,
  a category page's, the help card's), Add a minyan and a box's Edit are
  in the address now (`?sheet=how-it-works`, `tell-us`, `tell-us-here`,
  `tell-us-card`, `add-minyan`, `edit-box`), so a phone's Back closes the
  sheet and stays on the page. How it works has the handle and swipes
  down. A sheet that takes focus itself no longer gets Safari's blue ring
  (globals.css). "How it works" and "Explore by category" take sentence
  case. Not done: Back inside Tell us's own steps (Add a place, the form)
  closes the whole box rather than stepping back one. `e2e/sheets-back.spec.ts`.
- **The map's search is home's search screen, with Saved on top**
  (DRAWN Dec 14, board S8 on `docs/boards/search-shortcuts-dec14.html`;
  the user OK'd building it in three steps. BUILT Dec 14, all three.
  Step 1: the search screen loses its tiles, takes S8c's shading and
  S8d's Saved row; `e2e/search-screen.spec.ts`. Step 2: typed letters
  grey in each row's name (`typedParts`). Step 3: a phone's map box
  opens the screen (`MapSearchScreen`, `?sheet=search`, so Back closes
  it); a place's row shows it in the map's own sheet, Enter shows the
  matches as pins; `e2e/map-search-screen.spec.ts`. A computer's map
  keeps its own dropdown. Dec 15 (the user: "when you go back you're
  still on search"): home's box lets go of the focus it gets back as
  the screen closes, as the map's box did, so it's grey again with no
  keyboard. The grey boxes on other pages (a category's, All places)
  no longer turn white with a ring while typing, like the map's (the
  user, Dec 15: "Yes, keep them grey"); `e2e/search-box-focus.spec.ts`.
  Dec 15, one "nothing found" on every search (the user: Right now stays
  three a kind with no headings, "rest I'm fine with"): a category
  page's, the computer home's and map's dropdowns take the search
  screen's look (`AskTheGroup`, no card, Ask blue: "I think blue is better" than the drawing's ink), the buttons
  always stacked the same width, Ask on top, whatever was typed. The
  computer home's sits on a white panel like its lines;
  `e2e/search-nothing.spec.ts`.
  Dec 14, after the user compared it with
  Google's dark screenshot: dark mode takes Google's colours, the box's
  section and the list one near-black (#131313), the box a lighter grey
  (#303030), a black strip between; Saved is smaller, 36px pictures and
  15px names). From the user's Google Maps screenshots. The
  map's box opens the same full screen home's does; tapping a row there
  shows the place on the map with today's card, Enter shows every match
  as pins. On that screen, home and map alike: a sideways row of what
  this phone has saved (places and searches, newest first), only when
  something is; typed letters in grey in each name. Left out: Recent
  (board H) and Google's fill-in arrow. S8b (Dec 14, after the user
  found S8's two sideways rows cluttered): the tiles leave the search
  screen; Saved sits under the box when something is saved, nothing
  when not, and Right now stays below. S8c: the same, shaded as Google's
  (box and Saved in one white or dark grey section, a strip under it,
  quiet grey circles). S8d: a saved place shows its own picture
  in the rows' rounded square, grey with its glyph when it has none; a
  saved search is a grey circle.
- **A listing's ‹ goes back, as an app's does** (BUILT Dec 14, not
  drawn: the look doesn't change; the user: "Just build it"). On a
  phone, a listing opened by its own address (from search, the map,
  Right now, Saved) goes back to where the visitor was, the search
  with its typing still in it (Next keeps the page). With nothing of
  ours behind it (a shared link, Google in the same tab) it goes up to
  its category, as before (`src/lib/backOnSite.ts`: the Navigation
  API's canGoBack, else history and the referrer). The words beside ‹
  stay the category's name, read as the screen's title, as WhatsApp's
  chat name is. The search screen's ‹ still closes search, as
  WhatsApp's and Google Maps' do. The computer's "‹ All N places" is
  unchanged. Since later on Dec 14 every page's ‹ does the same (a
  category, Zmanim, All places, Validated today, New events, Feedback,
  About, Privacy: `backOr` in `backOnSite.ts`), after the user found
  Validated today's ‹ "didn't go back". A tab's own page (Activity,
  reached from "updates") has no ‹, as before (the user, Dec 14:
  "keep as is"; the tab bar is how you leave a tab).
  `e2e/listing-back.spec.ts`.
- **Home search remembers; a category's filters slide** (DRAWN Dec 14,
  boards H and F on `docs/boards/search-shortcuts-dec14.html`; waiting on
  the user). H: tapping the home box shows Cancel, recent searches (this
  phone only) and Try asking (Try asking since dropped on the phone). F: Filters · Map · Sort become one sliding
  row of the category's filters, ticked ones first, Sort and Map at the
  end; it also shows what a search turned on, in place of R (the user
  didn't like R). The user doesn't like F either (Dec 14), nor Filters
  naming what's on ("Dairy · Open now"); the Filters button stays.
- **Say how a category search was read** (DRAWN Dec 14, board R on
  `docs/boards/search-shortcuts-dec14.html`; waiting on the user). A
  search that turns on Filters shows them as chips under the box, each
  with an ✕, instead of only a count on Filters. Found while drawing it,
  and fixed Dec 14: "dairy open sunday" read as Dairy + Open now and
  dropped "sunday". A weekday after "open" (or after a time, "open after
  6 on sunday") is now that day: the list is what's open then, each row
  says that day's hours ("Sun 10 AM–3 PM"), home's line says "open
  Sunday", and the AI reader's tag is "Open Sunday". Today's own weekday
  is today. The user leaned
  against the tap panel (A–A4) on Dec 14: the list under the box already
  answers.
- **Tapping a category's search box (DRAWN Dec 14,
  `docs/boards/search-shortcuts-dec14.html`; waiting on the user).** The
  user asked whether to follow WhatsApp/iMessage/Spotify in showing things
  when search is tapped. A: a panel with the category's own filters as
  one-tap shortcuts, then this phone's recent searches. B: only the
  shortcuts, in place of Filters · Map · Sort. "Frequently searched" left
  out (needs logged searches; data too sparse). Moves none of the seven
  health lines. A4 (Dec 14, after the user's Spotify and WhatsApp screenshots): A
  with Cancel beside the box; while typing, Filters · Map · Sort stay
  away, a matching recent sits on top, then the places. Not built until
  the user picks one.
- **Counts that show the site is alive (BUILT Dec 14, REMOVED Dec 16, board E of
  `docs/boards/site-alive-dec14.html`).** The user asked for how many
  places, how many validated today and how many changes in 30 days, on the
  home, answering a friend who found the site dull and static. After A–D3
  (in the title, above or under the search, a box under Right now), they
  chose E: the three numbers flat on the phone home, under Right now
  (`SiteCounts.tsx`, numbers from `GET /api/counts`, `siteCounts.ts`).
  Then they asked for proof (Dec 14: "checked today can lead you to what
  was checked today… last 30 days can take you to activity tab"):
  **checked today** opens that night's "What was validated" page and
  **changes in 30 days** opens What changed, each counted from what its
  page lists, with blue words (not drawn on the board). **places** has
  no one page and is just the number. Without Activity on a tab or link
  they aren't links; before tonight's checks have run, "checked today"
  isn't shown rather than a low number. The title's link and its sheet
  are now **How it works** (was "how we keep it current"; the user,
  Dec 14). Phone only; the computer home has none yet. Then the user
  asked to try lines (Dec 14): drawn E3, a hairline above and below the
  numbers, and E4, the same with Right now's row lines taken out.
  Claude's pick: E4 (in E3 the top line reads as a fourth Right now
  row). Then (Dec 14) the user: "all buttons should be clickable to
  somewhere", no green dot, a middle dot between them, numbers centred
  over their words; and yes to a new page so places opens something.
  Drawn F: centred, all three blue, inside E4's lines; F1 middle dots,
  F2 thin upright lines; and All places, every place A to Z with its
  category and street and a search by name. Waiting on the user's pick
  of F1 or F2; none of F is built until they OK it. The user didn't
  like F2's lines and wondered about bigger dots or none: drawn F3 (6px
  round dots) and F4 (nothing between). **F4 BUILT Dec 14** (the user:
  "Yes, build it"): the numbers centred over their words, all three blue
  links, a line above and below and none between Right now's rows.
  **places** opens **All places** (`/philly/all`, `src/app/[community]/
  all/`, `allPlaces.ts`), and counts exactly what that page lists (every
  approved place in a visible listing category). The label says
  **updates** (still the last 30 days, with no "in 30 days"), and the
  middle one **validated today** (Dec 14: "validated today", then "just
  saying Updated, not in 30 days", then "actually say Updates"); What changed's list ends with
  "That's the last 30 days." (Dec 14), unless its top already says it; the page it opens is still titled What changed. Search on All places is
  not in the address. Note the home
  once had "155 places · …" under "Kept up by the community" (Oct 17),
  replaced Dec 13.
- **WhatsApp as the standard, raised Dec 12 (open, nothing drawn).** The
  user: the aim is a site nobody thinks of as designed, "it just is",
  like WhatsApp. Four things they raised, with Claude's view:
  1. (BUILT. The two lines, 52px picture and warning-only third line
     went in Dec 12 (f926cc16); the sizes, Dec 14 (the user: "If bigger
     name rows follows whatsapp then we can do it"): on a phone the name
     17px, the line under it and a warning 15px, how far 14px; a
     computer keeps 18/14. `e2e/row-sizes.spec.ts`, the phone test red
     against the old code.) Names in rows are smaller than WhatsApp's contact names. Today a
     phone row's name is 16px semibold (`row-name`, GenericListingCard);
     WhatsApp's is about 17px with a 15px grey line under it. Suggested:
     name 17px, facts 15px grey. Draw before building.
  2. Right now (Shabbos etc.) has its own photo backgrounds. The user
     wonders if it should be one plain, standard screen whose content
     changes by day. Claude agrees: draw the plain version first.
     CLOSED Dec 14: the user likes Right now as it is after the Dec 14
     home changes; nothing to draw.
  3. A screenshot (dark mode, a listing): the blue filled bookmark with
     a light ring, the outlined blue thumbs-up pill, and a round icon
     top right with a small triangle badge. Claude's unverified read:
     the ring is the focus outline left after a tap, and the triangle is
     Vercel's preview toolbar (previews only, not the live site). Ask the
     user what they meant before changing anything.
  4. WhatsApp's right edge holds a timestamp. Worth using for something
     of ours (distance, or "till 10 PM")? Not for now, the user said.
  Not being worked: Kept up by the community (still in progress).
  Dec 12, later, the user's next list. BUILT: (1) a set location's pin
  in dark was a white blob (its dot was painted white); the dot is cut
  out now. (2, 3, 7) Less blue, none of them sends: Share my live
  location (and its Live and listing rows) grey with ink; Filters' Show
  N button ink (white on black in dark), All N items and Clear all ink;
  Ask in a WhatsApp group grey with ink, on home and in Tell us
  (`src/test/lessBlue.test.ts`). (8) Previews and local dev start on
  List; choosing Cards is remembered; live still has Cards. The 3rd
  item of the four above (the screenshot) is answered by (1)-(3).
  Then the user asked whether (2, 3, 7) were right, not just done. Claude
  wasn't sure: WhatsApp keeps one accent on what you press. DRAWN Dec 12
  (`docs/boards/accent-blue.html`): A, blue as it was; B, grey (built,
  on the branch); C, Apple's softer blue on what you press, filled only
  for a sheet's main action. Claude picked C. The user kept A ("I
  actually mostly like what we have today"), with All N items and the
  Add under Ask in plain ink, left to Claude. BUILT Dec 12: Share my
  live location, Show N listings and Ask in a WhatsApp group are blue
  again (as before (2, 3, 7)); All N items, Clear all and the Add stay
  ink. The general aim, the user's words: "the simple sleek types of
  whatsapp and other places… that's the model."
  (4)-(6) DRAWN Dec 12 (`docs/boards/whatsapp-plain.html`; the user:
  "Yes, draw them"), each beside today in light and dark: a listing's
  top centred like a WhatsApp contact (A, Claude's pick) or kept left
  (B); Activity as a chat list; Right now as one plain grouped list for
  a weekday, Friday and Shabbos. Waiting on the user. As raised:
  - (4) A listing's top (seen on Sweet Box Bakery) is messy: the facts
    come in an odd order over three lines (Dairy · Rittenhouse · 0.5 mi
    from central Philadelphia, then Open until 7 PM · Bakery · IKC, then
    Dessert Shop), two words for what it is (Bakery, Dessert Shop), and
    the name wraps beside a bookmark and a likes pill. Claude suggests
    WhatsApp's contact page: picture, name, one grey line, then the
    round buttons, with Save and likes among them.
  - (4) across categories DRAWN Dec 12 (the user: "intrigued", asked
    whether it works for the others; `whatsapp-plain-2.html` part 1:
    yes, with initials when there's no picture, at most five buttons,
    Email down to the contact lines, a WhatsApp group's wide Join).
    BUILT Dec 12 (the user: "I really like what we have for #4. I'm good
    to build that"): centred round picture (initials in proportion when
    there's none), name, one grey line, status, then grey tiles —
    at most three of Directions, Call and the links (`ACTION_TILES`),
    then Save and Share. Email, the certificate and any further link
    are contact lines. A group's Join is wide, blue only for a WhatsApp
    group. The tagline stays, as a centred line. Changes board S1 (a
    no-address page's links are tiles now) and A4/B6 (Save moved off
    the top into the tiles). The rows and Right now are still open: the
    user wants them changed but hasn't settled how.
    BUILT Dec 12 (`food-top.html`; the user: "yeah gray line. you can
    just do it"): a food place's top is a grey line, "Dairy · IKC ·
    Rittenhouse · 0.5 mi" (meat/dairy/parve · hechsher · area ·
    distance), then the status alone, then its own words, or the kind
    of place ("Restaurant · Catering") only when it has none. Every
    listing's distance is the row's short "0.5 mi", always. Changes to
    earlier decisions: the half-mile cut-off (Sep 30), "N mi from central
    Philadelphia" and "N mi away" are gone, and Oct 15's "Opens Fri 4 PM
    · Parve · IKC" on one line is replaced. The sheet opens to the
    buttons plus a peek of the next box (`MobileSheet`'s `openTo`).
    Kept, agreed: "Opens Sun 8 AM" rather than "Closed"; the certificate
    stays a Certification line lower down (the hechsher name is kept by
    the kosher watch, not Google). "More … near here" still says "0.3 mi
    away": it is measured from that place, not from you.
    Rows DRAWN Dec 12 (`rows-pattern.html`; the user: "should the row
    follow the same pattern?… Yes, draw it"), on the top's pattern:
    line 1 the name, a short status at the right ("Open", "Closes 7 PM",
    "Opens Sun 8 AM"); line 2 grey, kind · hechsher · area · distance;
    line 3 its own words or a grocery's items; warnings below. Would
    change: the area leaves the name line, the status leaves the facts
    line, "Restaurant" goes from a food row with its own words. Not
    built until the user OKs it.
    Second rows board DRAWN Dec 12 (`rows-distance-right.html`; the
    user: "if someone filters by open now they'll just get all opens"):
    distance at the right of the name instead (the list is nearest
    first), the status back at the start of line 2 in full, then kind ·
    hechsher · area. BUILT Dec 12 (the user: "Distance at right"; then
    "I still think just saying closed when closed is shorter and
    easier… people are usually looking to see if it's open or closed"):
    a closed place's row says "Closed" in grey, "Opens Sun 8 AM" its
    hover title, on every row (a category page, the map's list, You,
    "More … near here"). The listing's own top still says "Opens Sun 8
    AM" (open question for the user). Sorted by most liked, the likes
    take the right and the distance stays on line 2. Found while
    building: Food's top grey line took the kind field (the last select
    badge), which on the live field order is "Restaurant", so live would
    have read "Restaurant · IKC · Rittenhouse" and lost Parve; it read
    right only on the dev database, whose Food fields are in the order
    before Sep 30's (store type first). Fixed: the grey line is every
    badge but the kind, so "Parve · IKC · Rittenhouse" on live. The dev
    database's Food fields (philly, baltimore, e2e-writes) were put in
    live's order the same day (the user: "Yes, reorder dev"), store type
    after the hechsher fields; only the order changed.
    Third rows board DRAWN Dec 12 (`rows-whatsapp-height.html`; the
    user: "make the rows like whatsapp in height", and that "some drinks
    aren't certified" and "closing soon" share a colour, and dark mode's
    colours are hard not to look at). Height: B (Claude's pick) is
    WhatsApp's spacing with the same lines: a 52px logo centred, the
    divider starting at the words, its own words grey, 79px a row (90
    today); C is two lines, 70px, dropping hechsher and area from the row.
    Colours: the caveat's words grey with only its ⚠ orange; dark mode's
    open #3fb56a and closes soon amber #d9a43f instead of #4ade80 and
    #fdba74. BUILT Dec 12 as C with a third line (the user: "let's try
    calmer and whastapp exact except let's have the third line be the
    full warning if it's there"): line 1 the name and distance, line 2
    the status and the place's own words (or a grocery's items; with
    neither, the facts, area last), line 3 only a warning or "not
    confirmed", whole. 70px a row on a phone, 83px with a warning. Own
    words too long for the line end in "…" (2 of Food's 24 on a computer,
    the stadium ones), whole on hover and in the listing. "Closes soon"
    has its own colour, `--color-soon`, apart from `--color-caution`.
    Same day, the user: "I think we want consistency", then "I want
    number 2 except that we put distance there when we have popularity
    sorted": line 2 is the status, then the distance when sorted by
    likes, then its own words, on every category-page row. Meat/Dairy/
    Parve, the hechsher and the area are the listing's, words or not (a
    place with none reads just "Closed"). Sorted by likes, the right is
    the likes' column on every row, empty for a place with none. The home
    search's mixed results and the map's lists keep their badges and
    address line.
    Later Dec 12, one fact per kind of place (the user: "yes let's do
    it", no board). BUILT: a page whose rows have no words of their own
    shows its under-the-name choices again (606ec54d had dropped them:
    shuls' denomination, schools', childcare's After School / Early
    Childhood, a mikvah's Women's · Men's · Keilim, Kosher store). A
    grocery's items are a count ("10 kosher items"), not names. A
    hospital with bikur cholim listed says "Bikur cholim" (by the field's
    `holds`). Hours split by who they're for (a mikvah's) give no Open
    or Closed on the row. No "No hours listed" on any row; the listing's
    top still says it. An eruv's check time is on its status line ("Up
    for this Shabbos · Checked 8:21 PM"). The Minyan switch is no longer
    blue (the colour rule below).
  - (5) the user, Dec 12: "definitely good". BUILT Dec 12: Activity is a
    chat list (`ChatRow`), no day headings or count, when at the right.
  - (6) the user doesn't love it; asked for Claude's reasoning.
  - (5) Activity as WhatsApp's chat list, the time at each row's right.
    Claude agrees.
  - (6) Right now plain, the next big win (the user).
    BUILT Dec 12 (the user: "keep the style card but remove the
    background… so the screen is just calm"; no board, "you can just do
    it"): a phone's Right now row is a plain card in the page's own
    colours, light and dark, its words as before, a chevron. No photo
    (a change to boards K1c and Q1). Only the Friday candles card keeps
    its own dark colours.
    Same day (the user: "I'm open to trying dropping category
    pictures"): the phone home's Explore by Category is a list, like a
    phone's settings: each category's line icon on its tint, its name, a
    chevron, in one card, most places first as before. No photos. A
    change to boards J2b, K1c ("no icons on the home") and R3. The
    computer home's tiles keep their photos for now.
    Same day, the colour rule (the user: "with you on color rules. I'm
    open to trying it"). BUILT: blue is for a link or the one main button
    only. What's chosen is filled with the words' colour, black in light
    and white in dark, like Cards/List (`CHOSEN` in `src/lib/chosen.ts`): a
    filter chip, Sort and Filters once on, Synagogue/Minyan, the Open now
    switch, a ticked box in Has. The search boxes' focus is a slightly
    darker grey outline, not a blue ring. Show, with its count, is pinned
    to the foot of the Filters sheet and of Has, and stays blue. Then
    (the user: "Yes, apply it") the editors too: Edit listing's Done,
    its "Not on the listing yet" lines, the store type's bubbles, the
    minyan editor's chips and Add a minyan, the minyanim's day pills,
    and the Tell us box (grey outline, a grey chip for what it's about,
    chosen chips filled). Typing boxes everywhere there are outlined grey.
    Still blue: Send and each sheet's main button, links in a sentence,
    and the Tell us why-box's outlined action (pinned blue earlier that
    day, `lessBlue.test.ts`).
    Same day, a listing's small map is Google's map drawn dark when the
    phone or computer is set to dark, as the Map tab's map already was
    (`staticMapUrl`'s `scheme`, `ListingMapTile.tsx`).
    Same day, the home screen drawn again (`docs/boards/home-dec12.html`),
    the user open to moving the trust band and to rethinking the home:
    H1 (the band as the header's second line), H2 (a greeting that knows
    the day, Right now as one card of answers, the categories as a grid,
    the trust line at the foot; my pick), H3 (your saved places first).
    Waiting on the user; nothing built.
    The user liked H2 but not a Jewish greeting, and couldn't see where the
    band went: H2b (`docs/boards/home-dec12b.html`) says "Good evening" by
    the clock and puts the band as one line under Right now, opening the
    same sheet. Waiting on the user; nothing built.
    Built Dec 12 ("Yes, build both"), without the band: the user wants
    the listings and About to carry the trust. The phone home says
    "Good evening" and "Saturday night in Philadelphia" by the clock
    (`greeting`, `phoneHome.ts`; `HomeGreeting.tsx`), Right now is one
    card of lines (an icon, the name, the answer in green or red, a
    chevron), and the categories are four across, a big tinted icon
    over the name (`CategoryTiles.tsx`). The trust line and its sheet
    are gone from the home on both phone and computer (`TrustBand.tsx`
    deleted); what the sheet said is About's new "How the guide stays
    right" section, live from the listings (`HowItStaysRight.tsx`, after
    the short version). My calls: the computer's band went too, and the
    label stays "Explore by Category" (the board said "Categories").
    Still yours: About's two admin-written points that now repeat it
    ("Every fact says when it was checked", "Anyone can fix anything")
    are live content; trimming them is a production edit, not done.
    Dec 13 (the user agreed): Right now's label is just "Right now", no
    day. The greeting above says the day, and between midnight and 5am
    the two named different ones ("Saturday night" over "Right now ·
    Sunday"). Built Dec 13 (the user: "we can do B"): a listing's short
    description sits right under its name, then the grey details, then
    whether it's open, last over the buttons
    (`docs/boards/listing-top-dec13.html`, B). A food place with no
    description shows its kind ("Restaurant") in that spot instead.
    Dec 13 (the user: "can we take gray out from dark mode"): Right now's
    card on a phone is the page's own colour inside its outline, black in
    dark mode, no longer the grey card colour. Drawn, waiting on the user
    (`docs/boards/home-dark-dec13.html`): the category colours lighter or
    none in dark mode; an outline around Explore by Category; Right now
    without the lines between rows; Friday and Shabbos as rows (Candles,
    Eruvim, Shabbos shopping) in place of the navy candles card.
    Also drawn Dec 13 (`docs/boards/home-nobox-dec13.html`): the category
    icons with no square behind them, coloured or plain white/black, and
    Right now with no box and no lines, spacing only.
    Built Dec 13 (the user: "Let's do no boxes, no chevron. Let's have the
    beginning of the icon on right now start at beginning of icon on
    cateogries"; board `home-aligned-dec13`): a category tile is its icon
    alone, in its colour, no square; Right now on a phone is lines on the
    page, no card, no lines between, no chevron, its icons starting where
    the first column's do. Still drawn only: Friday and Shabbos as rows
    (today's candles card stays), and dark mode's colours ("let's go with
    light for now").
    Changed Dec 13 (the user: "Just move them to 16px, keep 52"): Right
    now's circles start at the edge, under the heading, as a category
    page's rows do, no longer under the first tile's circle (36px against
    52px, so only their left edges matched). Rows 52px tall.
    Drawn Dec 13 (`docs/boards/right-now-minyan-dec13.html`; the user: "can
    we draw what minyan will look like"): a third row, the next minyan, as
    the site draws it today (A, long shul names cut), without "next at"
    (B), and with the shul on a second line (C). Would change two Nov 15
    decisions (two rows at most; no weekday minyanim on Philly's). Not
    decided, nothing built.
    Then drawn (`docs/boards/right-now-minyan-count-dec13.html`; the user:
    "I like saying how many more are left", "these are the remaining open
    minyanim"): the next tefillah and how many of it are left today, in
    open-now green ("Mincha · 3 more today"), no shul. Mincha & Maariv
    counts as either. Built Dec 13 (the user: "build it"): the phone line
    is "Mincha · 3 more today" in green ("tonight" for Maariv); with
    nothing left today, tomorrow's count of its first tefillah,
    "Shacharis · 11 tomorrow", in grey (the user: "Show tomorrow's
    count", over hiding the row or "no more today"). The computer card
    says "3 more today", with "Mincha next 2 PM · the shul" under it
    ("11 tomorrow", "Shacharis first 6:45 AM" at night), three across. Right now takes three at most (`MAX_RIGHT_NOW`, two before).
    Philly on dev chooses Food, Grocery, Synagogues; live is unchanged
    until the user says (a production write).
    Built Dec 13 (the user: "Should I make both black… and go through the
    other 120 for any more that aren't links?- Yes"): "Earlier today" on
    Minyanim and the number on Filters were blue against the colour rule.
    Every public button of words alone, every show-more and every chosen
    or open state is ink now (about 60, Map's Filters chip, the saved
    bookmark, a vote, a chosen day included). Blue stays on Send, main
    buttons and a link in a sentence. `lessBlue.test.ts` fails on a new
    one. Found on the way: `minyanim-view.spec.ts` failed every phone run
    since Nov 17 (it waited for the count heading a phone hides); fixed.
    Drawn Dec 13 (`docs/boards/contacts-underline-dec13.html`): a
    listing's details and a hospital's contacts, underlined (today) or
    the icon alone. Built Dec 13 (the user: "Off everywhere"): no
    underline on any phone, website or email; the icon beside it says it.
    Drawn Dec 13 (`docs/boards/home-icons-dec13.html`): the phone home's
    category and Right now icons in colour (today), black or grey; the Map
    keeps the colours. And (`home-icons-matched-dec13.html`) one matched
    set of icons (Lucide's, plus eruv, candles and cemetery drawn to
    match), in black and in grey. Built Dec 13 (the user: "let's just use
    what your suggesting"): the matched set everywhere a category icon
    shows (Lucide's, copied with its ISC notice; our fork and knife, star,
    eruv poles, headstone and candles drawn to match, at one stroke), the
    hospital a building rather than an "H" (on the map too), and the
    home's tile and Right now icons in ink. The icon picker's names follow
    (Baby, Eruv, Candles).
    Lighter, Dec 13 (the user, beside the Claude app's sidebar: "Yes,
    make it lighter"): every icon's line at 1.5, the home's tile icons
    28px and Right now's 20px, and the tile and Right now names (and
    Right now's answer) in regular weight. The section headings stay bold.
    Then evened with a category page the same day (the user: "I would
    love for the homepage to feel the same as the category landing
    page… an even experience"): the lighter home read too small beside
    Food. Lines back to 1.75 (the header, search and tab bar icons are 1.8
    to 2.2), tile icons 32px with 13px medium names, and Right now's rows
    in a Food row's own type: name 16px semibold, answer 14px medium,
    24px icon, text starting where Food's does.
    Gaps evened the same day (the user: "Explore by Category might be
    too close… even them out"): Right now's rows 44px (were 56), 2px
    more under Explore by Category, so each heading has 18px to its
    first icon; phone-home.spec.ts measures both.
    And a category page's line between Right now's rows (the user: "the
    landing pages have lines… Home page feeling so bare", then "Yes, add
    the line"): 1px, from where the names start, none under the last.
    Reverses the boxes-off pass's "no lines between the rows". No line
    between sections or in the category grid.
    Names (Dec 13): "Candle Lighting & Zmanim" is "Zmanim" on live (an
    approved one-off write), dev and the seed; "Eruv Information" is
    "Eruv" on dev and the seed, as live already had it. The dev
    database's six "Integration Test …" categories (left by test runs
    Nov 20–25, before each suite had its own database) are switched off,
    not deleted.
    Colour on the home (the user: "My fear is lack of color on the
    site, mainly home page"; no chevrons): drawn in
    `docs/boards/home-colour-dec13.html`, light and dark. A today, B a
    tinted circle in the category's Map colour behind each grid icon, C B
    plus Right now's icons, D the icon lines coloured (near this
    morning's passed-over A), E C in one blue. My pick: B. Redrawn and
    C built Dec 13 (below).
    Filters notes (the user, Dec 13: "choosing something in filter on
    dark mode looks weird"; the Show button "you can see under it when
    you scroll"). Built Dec 13: in dark mode a chosen chip is Apple's
    raised grey (#636366, white words) rather than a white pill; light
    keeps the colour rule's ink (the `chosen` class, globals.css). On an
    iPhone the Show foot reaches the sheet's bottom edge, so chips no
    longer show under it in the home-bar gap. The phone sheet title being
    smaller than the section names (16px semibold, the computer's 18px
    extrabold) is not deliberate; asked the user.
    Map listing as a full sheet (the user, Dec 13: "Yes, full sheet"): a
    place opened from the Map comes up as the category page's full sheet,
    over the tab bar, rather than half the map's list sheet. The map, its
    peek and its list keep the floating bar.
    Sheet titles (the user, Dec 13: "Yes, 18px bold"): every phone
    sheet's plain title (Filters, Has, Edit and the rest, one MobileSheet)
    is 18px bold, from 16px semibold. Titles with a line under them stay
    24px.
    Add a place's icons back (the user, Dec 13: "I definitely want to
    bring back… the icons next to the categories in add a place"; board
    `add-icons-dec13`, "Yes, build it"): each kind of place in Tell us ›
    Add a place yourself sits beside its category's own 36px circle, as
    on the home and the Map; "Not sure" an outlined one with a speech
    bubble. Still no chevrons (Dec 10).
    Dark mode looked muddy there (each colour faded over black), so
    `docs/boards/home-colour-dec13b.html` redraws A, B, C and E with
    Google's Material colour tool: a pale and a deep shade of each Map
    colour, swapped between light and dark. The user chose C ("Yes,
    build C") and it is built (Dec 13): a round circle behind each grid
    icon (52px) and each Right now icon (36px), on the phone home only
    (the computer home keeps its photos). The shades are a table in
    `categoryCircle.ts`, checked against the tool by its test, so phones
    don't download the tool; dark mode swaps them in `globals.css`
    (`.category-circle`). They come from the same lookup as the Map's
    pins (`getCategoryColor`), so a category is the same hue on both.
    Events has no colour saved and gets orange from the palette, on the
    Map too; giving it one in the admin changes both.
    `docs/boards/category-colour-dec13.html` draws the same shades in
    the three places still on the old 18% fade (the Map's Nearby list
    and search suggestions, a listing's icon with no photo, the admin's
    Icon screen), and the Map's pins in dark mode in Material's light
    shade. My pick: the shades for the three, keep today's pins (not dim
    on the dark map; the light ones run the blues and teals together).
    Built (Dec 13, the user: "build the circle shades for 1–3 and the
    events row"): all three use `categoryCircleStyle`, a listing's icon
    loses its ring when it has no picture (a picture keeps it), and the
    pins stay as they are.
    `docs/boards/home-solid-dec13.html` draws the home the other way
    round, following the Map: each circle the pin's exact colour with a
    white icon, beside the Map. Asked for after the user found the
    home's shades and the pins confusingly different. Activity's grouped
    "N new events" row was a white circle with a blue icon; it is now
    the Events page's colour in the home's shades, as a single event's
    is (built Dec 13). Pale-vs-solid on the home: the user asked what is
    common practice (Dec 13) rather than choosing; I said pins and list
    icons differ in most apps (a solid pin with a white glyph on a map,
    a tonal circle in a list), so I'd keep the shades. Decided (Dec 13,
    the user: "keep the shades on the home"): the home keeps them, and
    home-solid-dec13 is not built.
    `docs/boards/home-pin-icon-dec13.html` draws the in-between
    (Dec 13): light keeps the pale circle with the pin's exact colour as
    the icon; dark makes the circle the pin's colour with a pale icon.
    Icon contrast falls from 7.2:1 to between 8.0 and 2.8:1 (Hospitals'
    gold under 3:1, Synagogues' green 3.1:1). Not decided; drawn only.
    `docs/boards/listing-pictures-dec13.html` (the user, Dec 13: circle or
    box? Charlie was a sinner. still shows white on dark; tab bar less
    clear than WhatsApp's). Draws places as rounded squares everywhere,
    the listing's own picture included (a change: it is a circle), and
    the 21 pictures with a white band around a dark logo re-uploaded
    cropped to the logo instead of new trimming code (the user: rather
    "just upload the pictures again"). Replacing them is a production
    write. Tab bar: the current tab's icon filled, keeping Dec 11-12's
    grey pill. Not decided; drawn only.
    Decided (Dec 13, the user: "I think I might just need to upload
    better pictures"): pictures with a band or the wrong background get
    a better upload by the user, not trimming code. The listing's picture
    is the rows' rounded square (`shape="big-square"`, 96px with 22px
    corners, down from the circle's 112; the user: "Yes, make it 96px"), and
    the current tab's icon is filled (Activity's line drawn heavier); the
    admin's bar keeps its own icons. BUILT Dec 13 (the user: "build the
    rounded square and filled tab icon").
    `docs/boards/map-halo-dec13.html`: the dark Map's pins looked light
    and glowing to the user because of the white halo dark mode adds
    (three white drop-shadows, `globals.css`), not their colour. Drawn
    today, thinner and none. The user chose none ("Yes, remove it") and
    it is built (Dec 13): dark mode keeps only the soft dark shadow, and
    Google's own white border does the rest, as in light mode
    (`mapPinDarkEdge.test.ts` reads the rule; CI draws no pins, since
    Google refuses the Maps key on localhost).
    Built Dec 14 (board `home-current-dec13`; the user: "Do Yaakov Hagler
    and Aviv Maman. I think we're good without where the lists come
    from"): the phone home leads with the guide's name, large, and under
    it "Started by two friends · how we keep it current", the second part
    blue with no chevron (`HomeTitle.tsx`). It breaks only between the
    two parts and drops the dot when it does. The blue words open "How we
    keep it current": the two faces (initials, YH and AM, until there are
    photos; `founders.ts`), "Yaakov Hagler and Aviv Maman", why we built
    it, the three points About has (`StaysRightPoints`, shared with
    `HowItStaysRight.tsx`), and a link to About. The header's own name
    hides on the phone home while the large one shows and fades in once
    it scrolls under the header (`site-name-tucks`, `globals.css`); not
    the community switcher. Changes to earlier decisions: the greeting
    is gone (`HomeGreeting.tsx`, `greeting()` deleted), and a trust line
    and its sheet are back on the home, undoing Dec 12's removal (phone
    only; the computer's home is unchanged). Still yours: photos of the
    two of you, to replace the initials.
    Found on the way (Dec 14), failing on the seed before this change
    too (a baseline run of the last commit): 10 e2e tests. Phone home's
    "icons start where the categories' do" and "same gap under their
    headings" (both written before Dec 13's 16px move);
    layout-shift's tiles on Tuesday and Friday (16 and 20px);
    phone-list-spacing (both); phone-map-row's second map tile;
    row-whole-words (the seed has no row too long for a phone);
    server-rendering's "says nothing about what's open" on both sizes
    (a closed childcare row says "Closed", which its pattern lacks). Not
    fixed yet.

122. **No newsletter was read from Dec 10 to Dec 28** (found Dec 28, on
    the user's question "is it just as good as minyan reader"). Resend's
    deliveries to `/api/inbound/email` timed out from Dec 10 and Resend
    switched its webhook off on Dec 14 (the user read both off Resend's
    Webhooks page); mail kept arriving at Resend. Claude's reading of
    why, not measured: the route read the email with the AI before
    answering, and Dec 7's second read (for events) pushed it past the
    route's 60 seconds, so nothing was saved and every retry started
    over. **Built Dec 28** (`claude/newsletters-quiet`): the route
    answers within 5 seconds and finishes the read afterwards (limit
    300s); the nightly check reads a sender's latest email if the guide
    never took it, says when the webhook is off, and warns after 15
    days without an email (was 30). **Yours, once it's live:** enable
    the webhook in Resend, then check the next delivery is 200. The
    night after, each newsletter's latest email of the last 14 days is
    read on its own. Still open: the email reader has no exam set, and
    reads each email once (a page is read until two readings agree). Its
    cards on live since Oct 19: 20 approved, 16 turned down; the reasons
    weren't gone through.
    **Jan 1: two more were lost, with the webhook on.** Mekor Habracha's
    and the Shtiebel's emails of Dec 31 reached the guide (Resend's log:
    `"status":"reading"`), neither was read, and the check said "No
    newsletter from them since Dec 4". BZBI's, Kol Tzedek's and Society
    Hill's that week were read. **What stopped the two reads is not
    known:** the AI reads of five older emails of theirs took 4 to 26
    seconds here with no failure; their own two emails, attachments and
    the save weren't tried. **Built Jan 1** (`claude/email-read-retry`):
    an email is kept as not read until it is, retried hourly in a job of
    its own, and the error says the step it stopped on (`docs/watches.md`).
    **Yours:** Read now on both shuls for the two already lost, which
    have no mark to retry by. If a read stops again, the watch's error
    names where: that is the cause still to fix.
112. **A newsletter whose dates don't match its days** (found Dec 3,
    the Shtiebel's "Shabbat VaYeishev 5787" email, To do #1427). The
    cause was ours, fixed Dec 4: we read an email's plain-text copy, and
    Mailchimp stops updating that copy once someone edits it by hand. The
    Shtiebel's still held last December's Mikeitz email ("Friday, 12/19",
    "Shabbat, 12/13"), while the copy people see had this week's. We now
    read the HTML, as every mail app shows it, with its links written out
    as a text part writes them, and the text part only when the HTML has
    no words (`plainText`, `inboundEmail.ts`). #1427 is last year's
    schedule: reject it. Still yours: whether a time the source calls
    Shabbos (or Friday) on a date that isn't that day becomes a question
    for an admin, as a backstop (my recommendation, not built). On the
    way, a display bug was fixed (Dec 3): a change to a week past next
    week showed the whole listing on To do, because the editor had rows
    for this week and next only. Such a week has a row of its own now
    (`laterWeekRowId`, `changeEdit.ts`).
28. The drawings for asking for location when it helps (the hospital
    location boards, branch `claude/eager-nash-317067`): look, or let go.
73. A phone that throws the page away in the background might ignore
    taps until it reloads: a gap noted Nov 16, never seen; every way of
    causing it in a browser worked fine (Nov 22). Only if you see it:
    which screen, how long away, installed or in Safari.
96. **Add, rethought** (Nov 26–27): BUILT Nov 27 as drawn, on
    `claude/kept-current` (`docs/add-rethink.md`, "Add, rethought"
    canvas R1, R2, R3b, R4, P6b). Every Add opens one Find the place
    list; the AI box is a row on it, says it's AI, and a read about one
    place we have opens its Edit listing. Counting it (the plan's step 1)
    and the home page's nothing-found card's Add BUILT Nov 28. Left: the
    forwarding phone number the user hopes will replace paste and
    camera (Dec 3, the user: a good next thing while waiting on the
    focus group). Decided and BUILT Dec 3 (`docs/forwarding-number.md`):
    WhatsApp through Meta's Cloud API, one number per community, anyone
    may send, one "Got it" reply; `/api/inbound/whatsapp` keeps a
    forward as a sent message and reads it with the same `readAndFile`;
    To do marks it "On WhatsApp" and has Block (not drawn). Waiting on:
    merging PR 494 (migration 132 is on dev and live, Dec 3),
    the user's Meta account, number and four env values, and the
    privacy page line (a live write, after the deploy, on their OK). The AI read's speed: 97.
    Then BUILT Nov 27 (the user's OK, the dot chosen over a pop-up): a
    post or photo is sent as it is (S1b, S2: Send, then "Sent", no AI
    tag) and read afterwards at the "high" level into ordinary
    suggestions (`src/lib/messageFiling.ts`; S3b, today's card). What
    the read can't file (which of two places, a menu, a question, a
    failed read) waits on To do as "Posts to sort by hand", the post as
    sent with what was left, and Done (not drawn). A read that never
    finished is tried again when To do loads. "Your updates" on You
    lists what this phone sent (Live / Waiting / Not changed, S4c), and
    the dot on You lights when one goes live (chosen over the pop-up,
    S4b and S4d, which aren't to be built). Needs migration 118 first: 98. The menu and shul
    times boxes still read while the sender waits.
99. **Add, renamed and one box** (Nov 27): BUILT on claude/kept-current,
    not live yet ("Add, rethought" canvas U1c, D1b, V1b, V2b). The
    header's button opens the screen's own Add when it has one (a
    category, the eruv), else the site's (`src/lib/addHere.ts`).
    The search's dotted last row keeps its wording ("Add bagel · Not in
    the list? Add it to the guide"; the user, Nov 27). On a phone the
    floating button is a round blue button with a white "+" (U1c); on a
    computer it's gone, and an outlined "+ Add or update" sits in the header
    beside Set location, not on the Map (the user, Nov 27) (D1b, chosen over D1c and D1d; brings back Sep 22's header
    button, drops Oct 26's apricot); the sheet is titled "Add or update", search first, then a
    whole-text link, "Or tell us in your own words ›" (V1b). That opens
    "Tell us": one bordered box holding the words ("Type it, or paste it
    from WhatsApp or an email") and any photos (thumbnails with ✕), with
    "Add a photo" as a strip along its bottom edge (the phone's own
    menu); the site's wide Send alone below it, live once there's words
    or a photo (V2b). Replaces today's box.
100. **The site's own email address** (BUILT Nov 27, live Nov 28:
    the first test email was forwarded to the admins): one address per
    community, `<community>@phillyjewishguide.com`, a catch-all at
    Resend (it receives mail too, so no second service), which posts
    each email to `/api/inbound/email` within seconds instead of the
    Gmail script's hourly check. An eruv's email is read for up or
    down; a watched newsletter is read and filed, as the script's are;
    anything else from a person is forwarded to the community's admins
    with Reply-To the sender, so the admin's Reply answers them.
    Auto-replies and bounces are never forwarded; other machine mail (a list's "confirm your address", a receipt) is, since an admin may need it (Nov 28). A newsletter or list the guide doesn't watch (it has List- headers) is never forwarded either (Dec 2: the address is for watches and To do). Since Dec 7 it isn't dropped: it's kept as a sender waiting for its place, one per sender (by its list, when it came through one), with its latest email and how many have come (`keepNewSender`, board N1), and nothing is read until an admin says whose it is. A watched sender's email was never forwarded, even one its watch finds nothing in (a JCOR email that isn't about the eruv). A list's post is known by its List-Post, a groups.io List-Id, or the list it was sent To: JCOR's Chanukah post came with no List-Post the site could read and was forwarded (Dec 2), so all three are asked now (`listsOf`). Two more JCOR posts were forwarded Dec 3: each came with the poster's own From, and Resend's copy carried neither the list's headers nor its To. So when Resend's copy has no List- header, the route reads the original email's header block (`withOriginalHeaders`, `receivedEmail.ts`) and fills in what's missing, and Read now does the same. Each email's outcome is logged (`[inbound/email] <id> <status>: from …; lists …; headers …`), so a wrong forward can be traced in Vercel's logs; an admin sees a list only as what a watched one files on To do, and adds it on Watches to have it read. A list's "confirm your address" usually comes without List- headers, so it still gets through; if one doesn't, that's the exception to add (`isNewsletterMail`). Once set,
    `getCommunityEmail` gives this address when Settings has none
    saved, so it becomes the reply-to on every email the site sends
    visitors, and the site sends from it too (one address a visitor
    sees everywhere; sign-in links stay on `RESEND_FROM`). No "in."
    subdomain: the domain receives no other mail (the user, Nov 27). Eruv emails this way are believed on Resend's receiving
    server's word, `receive.forge.rmta.net` (`INBOUND_AUTH_SERVERS`,
    read off the first real email Nov 28), from the topmost
    Authentication-Results only (`topHeader`). The first forwards
    landed in Gmail's spam (a new sending domain; DKIM, SPF and DMARC
    are all in place): each admin adds the address to their contacts.
    The admin pages no longer ask for a Gmail once the address is set
    (Nov 28): Team and Community email show the address, the setup
    step is gone (nothing to set up), and Read now looks in Resend's received mail (14
    days, `receivedEmail.ts`) before the Gmail script. Each received email counts against Resend's send quota
    (Free: 100 a day, 3,000 a month), and Resend keeps it 30 days.

103. **Who hears what, the gaps** (found Nov 27 while mapping mail
    for 100). The first two are built (Nov 28): a "+ Add" post the AI
    couldn't file emails the admins (through "Something new to decide"),
    and marking it Done emails the visitor who asked. And (Nov 28)
    "Leave it" / "Don't update" on To do, for something sent with an
    email, asks "Why? It goes in the email to …" first, blank allowed
    (`useSayWhy.tsx`; a part of a change asks nothing, no one hears
    until its last). Left, and my recommendation is to leave it: a form
    response's Reply is a plain mailto link from the admin's own address
    (100's forwarding covers the visitor answering back, not the admin
    writing first).

111. **Fields drive everything; a category is only a list of fields**
    (the user, Dec 1: "a category isn't real. So food is food because of
    the fields it has"). Building it now (Dec 1), as the code side of
    86's second-city rehearsal, in this order: Google's types on each
    place, week emails on Minyanim, a Hechsher field type, a Bikur
    cholim field type, search on place types, drawings for per-field
    on/off and the icon pick, then drop the column. **Step 7 built**
    (Dec 1): a category has no kind. `placeKinds.ts` is gone and nothing
    reads or saves `place_kind`; a page's icon is its pick, else its id's
    (`pageIcon.ts`). `noPlaceKind.test.ts` fails if a kind comes back in
    `src` or `scripts`. **Migration 129**
    (`supabase/migrations/20240101000129_page_icons.sql`) saves each
    page's icon as its pick (the kind's, else the id's, else the
    squares): run it any time, dev then live. **Migration 130**
    (`supabase/migrations/20240101000130_drop_place_kind.sql`) drops the
    column: after 129, and only once this code is live (the code before
    sends `place_kind` on a save). Neither run anywhere yet (both safe
    twice on the local test database). What's left that isn't by field:
    pages are found by name until `googleTypes` fills (a Mikvah always),
    new places from the kosher lists go to `restaurant` (To do item
    below), Refuah's section-to-field list is by key, and the bikur
    cholim marker can't be set in the admin. The plan as built:
    - **A behaviour comes with a field type**, never a kind or a name.
      Week emails follow a Minyanim or Status field (step 2 built,
      Dec 1: a place's listing in Places offers the email address by
      its page's fields, `takesWeekEmails`), the eruv follows Status
      and Boundary (done).
    - **Field types are named for what the information is, not the
      source:** a Hechsher field, not "Keystone"; a Bikur cholim (or
      Hospital services) field for the set of sections Refuah sends, not
      "Refuah". Sources attach to the type, so a second city's agency
      fills the same field. The kosher watch covers the pages with a
      Hechsher field (no kind; groceries in or out by having it).
      **Step 3 built** (Dec 1): a Hechsher field is a Choice field
      marked `holds: "hechsher"` (a hechsher is a list of choices, so
      filters, the diff and the editor keep working as they are). The
      ready-made Kosher Certification carries it, the kosher and menus
      watches cover any page with one (`hechsherFieldOf`), and a renamed
      one keeps its editable choices, "is everything kosher" and its
      certificate link. **Migration 127**
      (`supabase/migrations/20240101000127_hechsher_field.sql`) marks
      the copies pages already have; until it runs, the code knows
      Philly's by its key `kosherCert` (`isHechsherField`), so either
      order works. Not run anywhere yet (safe twice on the local test
      database). Once it has run on live, drop
      that key fallback. New places from the kosher lists still go to
      the `restaurant` page (the To do item below).
      **Step 4 built** (Dec 1): a bikur cholim section is a Contacts
      field marked `holds: "bikurCholim"` (a marker, not a new field
      type: each section is still a list of contacts). A page with one is
      a hospitals page (`hasBikurCholim`): Refuah's watch and its morning
      match, the volunteer form's hospitals, the hours and site jobs'
      skip, the Hospitals row in Places and What's tracked all follow it,
      and Refuah fills only the marked sections. Which Refuah section
      goes in which field is still by key (`refuahWatch.ts`), as before.
      **Migration 128**
      (`supabase/migrations/20240101000128_bikur_cholim_fields.sql`)
      marks Philly's six sections; until it runs, the code knows them by
      their keys (`liaisons`, `pantry`, …), so either order works. Not
      run anywhere yet (safe twice locally). Drop that key fallback once
      it has run on live.
      **One Bikur cholim help field, built** (Dec 1, canvas "A bikur
      cholim field built from Refuah", boards K1-K3; the user's idea:
      Refuah decides what's shown, so a kind it adds shows with nothing
      set). The field is `bikur_cholim` (`BIKUR_CHOLIM_FIELD`, offered
      ready-made); each entry carries its `section` (Refuah's service
      type: liaisons → Who to call first, our words for the known kinds,
      any other title-cased, other → Also last) and `source: "Refuah"`
      when the watch brought it (`contacts.ts`, `refuahWatch.ts`'s
      `sectioned` path). A new kind is a new section on To do, marked
      New (Add it / Don't add it); one Refuah dropped is struck through
      (Take it off / Keep it); one added by hand says "Not from Refuah ·
      stays" and is never taken off. The editor shows sections with how
      many and where from, and Add an entry asks for a section (one can
      be new). The six-field shape still works for a page that has it.
      **Migration 131**
      (`supabase/migrations/20240101000131_one_bikur_cholim_field.sql`)
      folds each hospital page's six fields and boxes into the one, and
      each listing's six lists into one (marking Refuah's from the
      watch's memory, keeping the latest box date). Run on dev, then
      live, only after this code is live. Safe twice. Not run anywhere
      yet (verified on the local test database; the seed is in the
      folded shape). Differs from K3: the editor is one level (section
      headings with their entries), not section rows that open.
    - **Watch on/off moves onto the field, per page** ("Watched: Keystone,
      Mekor" with a switch on Groceries' Hechsher), not only the whole
      watch per community (`jobOff.ts` today).
      **Step 6 drawn** (Dec 1, canvas "Fields and their watches",
      https://claude.ai/artifact/G7NtovVqphmQZT9HSWueT9, section "Each
      field's watch, and the page's icon"): J1, a field's screen gets a
      Kept current box, one row and switch per source, for this page
      only, saved on the field (no migration), greyed when the whole
      watch is off on Watches; J2, the Fields rows name only the sources
      that are on, and each watch's page lists "On these pages", linking
      to the field; J3, the icon becomes a row in Basics opening an Icon
      screen of the site's 14 line icons, saved on the page. The user
      OKed building it (Dec 1). **J1 built** (Dec 1): the Kept current
      box (`KeptCurrent` in `FieldScreen.tsx`; sources from
      `fieldSources.ts`), saved as `watchOff` on the field, and each
      night's runs leave a page's places out of a source switched off
      there: the place watches (`sourceOfWatch` in `watchesRun`), the
      hours and site jobs, menus, Refuah, the Sunday link check, shul
      emails, eruv status pages, Google's hours and website, and the
      three kosher lists' findings. A page is read whole, so while any
      field on it still wants a source, its page is still read; the
      basic Phone and Address have no field screen, so no switches.
      A kosher list's "agrees" date still lands on a switched-off page's
      places (only findings are left out).
      **Switches taken off again** (Dec 2, the user: "i'm not really
      sure what a hechsher on a grocery store even is… and if it did
      have one somehow then maybe we would want to check it"). A watch
      only suggests, so a wrong read costs one To do item; a watch is
      on or off for the community, on the Watches tab. The box is now
      **Watched**: a row a watch, naming what it reads ("Reads Google
      and its website"), opening that watch's page, where what it does
      is said; Off on Watches when it is. No switches, no How watches
      work. `watchOff`, `pageSourceOff` and every run's skip went with
      them (no data had any).
      **J2 built** (Dec 1): each watch's page ends with "On these
      pages", each page with a field the watch reads and which of its
      sources are on there ("Kosher Certification · All three lists"),
      opening that field's screen (`pagesOnWatch` in `fieldSources.ts`,
      `OnThesePages` in `JobPage.tsx`). Found by the field, so a second
      city's Bakeries shows up with nothing set.
      **Taken off again** (Dec 1, the user: "I would want to remove on
      these pages"). A watch's page is its switch, its line and what it
      reads; where it's on is each field's Kept current box (J1). Fixed
      with it: an eruv's emails were filed under the newsletters watch,
      so Minyan times' page listed the eruv's Status field. They're the
      eruv watch's now, and the eruv watch, renamed **Eruv status and
      map** ("Up or down, from its status page or emails. Its map, each
      night."), is the switch for all three. Until then an eruv's emails
      and its nightly map read ignored both the Watches switch and the
      field's own (`eruvEmailRun.ts`, `eruvLineRun.ts`).
      **Decided** (Dec 1, the user): Places' Not checked lists every
      field some watch could read but nothing is reading, not every
      field. Built: `placeCoverage` keeps its eight and adds any other
      filled field with a `fieldSources` row (an eruv's Status, its main
      thing, and Map; a second phone; a link). (Its "turned off for
      this page" went with the switches, Dec 2.) An eruv nothing reads now says "Not checked: status"
      on Places, where it used to say nothing after the colon.
      On the way: the Watches tab's off list is asked only once a
      field's screen opens (`useJobsOff`), and switching Delivery
      Details' WhatsApp group off no longer slides its screen onto the
      next field (the open screen was a position in the list).
      **J3 built** (Dec 1): Basics is Name, then an Icon row, then
      Banner photo; the Icon row opens `?icon=1` (`IconPick.tsx`), the
      14 line icons with their names, four across on a phone and five on
      a computer, the current one ringed; a tap picks and goes back, and
      the Save bar saves it. The pick is the page's `icon` (no
      migration; `pageIcon.ts`). Every icon reads the pick first, then
      (until step 7) the kind, so Philly's pages, whose `icon` still held
      the old emoji, looked as before. A ready-made page brings its icon. Four
      `placeKinds` readers went (the tab bar, its editor, the map, the
      glyph), leaving `pageIcon.ts`'s one fallback for step 7.
    - **What a place is comes from the place** (Google's types, a source
      like Keystone saying "grocery"), for search words, "+ Add" and
      schema.org. The icon is the admin's pick; a copy brings its own.
      **Step 1 built** (Dec 1, `claude/drop-eruv-table`): the Google
      sync saves Google's types on each place as `googleTypes`, asked
      with the status every night (Basic Data, billed once per request,
      so no extra cost), so every place with a Google id has them the
      night after it's live, with no backfill.
      **Step 5 built** (Dec 1): a page is what at least half of its
      places Google knows are (`placesAre.ts`: synagogue, hospital,
      hotel, grocery, food), worked out in the cached category list,
      never saved. Search's "restaurants" finds a page of restaurants
      under any name, "+ Add" puts such a page first for a Google pick,
      the question reader's hospitals are a page of them, a page with
      bikur cholim fields or a place Google calls one, the home cards'
      hidden words follow the places, the fields (Status, bikur cholim)
      or the page's own name, and schema.org takes the place's own
      Google type first. Until the nightly sync fills `googleTypes`
      (live only, the first night after deploy), pages are found by
      their names as before; a Mikvah has no Google type, so always by
      name. The category list now also expires with any listing save.
      **Migration 126** (`supabase/migrations/20240101000126_google_types_are_site_state.sql`)
      makes it one of the site's own keys, so an edit can't wipe or set
      it. Run it after this is live, dev then live. Not run anywhere yet
      (safe twice on the local test database).
    - **Three kinds of watch** to keep in mind: checkers (keep fields we
      chose current: hours, shul times, eruv status); lists (bring new
      places and their facts: Keystone, Mekor); and one whose shape our
      fields copy (Refuah). For Refuah, keep its section-to-field list in
      one place and say when Refuah adds or drops a section (not checked
      whether it does today).
    - **A new place from a list goes to To do with a page suggested**
      (Keystone says "grocery"), and the admin picks the page when two
      have the field (the user, Dec 1). Google's types are the other
      option, not taken.

### You do

87. Settings, a few minutes each (the user will do them, Nov 24):
    - Supabase regions checked (Nov 29): live is us-east-1, beside
      Vercel's `iad1`. Dev is us-west-2, so previews and local runs pay
      a cross-country trip per read; visitors never do. Left as is;
    - Migrations 120 and 121 ran on dev and live (Nov 29). Resolve
      JAVASCRIPT-NEXTJS-12 in Sentry (its runs N+1, gone since Nov 29's
      deploy). -13 was a second N+1 on the same read, each watch job's
      findings asked separately; fixed Dec 2 (every job asks the same,
      shared once): resolve it a day after that deploys, as with
      JAVASCRIPT-NEXTJS-V, the CSP "unsafe eval" report (the admin's Add
      screen had pulled Node's crypto polyfill into the browser, fixed
      Dec 2, `nodeBuiltinsOutOfBrowser.test.ts`); after a week of `ai_read` rows, work out what a read costs
      and set the read caps from it (the user, Nov 29: "an informed
      decision with numbers instead of a guess");
    - Keystone-K's list and Judah's menu stopped loading Nov 30: their
      servers refuse a Chrome older than about 135, and every watch sent
      Chrome/130. Fixed Dec 2: the agent's version moves with the date
      (`watchUserAgent`). Both should read on the first night after the
      deploy. Ben & Jerry's menu page answers 403 to the live site only
      (it loads from here): probably its server blocks cloud addresses;
      left as is;
    - Turn down two shul findings on live To do, both reader bugs fixed
      Dec 2: the Shtiebel's (Nov 30, its weekday newsletter took off its
      usual Shabbos times: a whole usual schedule now changes only the
      parts it gives) and Lower Merion's (Dec 1, its learning page's
      "after the 9:00 AM Shacharit minyan" as the usual Shabbos time: a
      page the reader calls an event gives no usual times);
    - Main dishes: Read now on the three menus stopped since Nov 4. (The
      phone "+ Add" hiding as you scroll: tried on a phone Nov 29, fine.)
19. Mekor's list against ours: PLNT Burger Jenkintown (IKC?), and Nothing
    Bundt Cakes, Cherry-K there and Keystone-K here.
35. Magical Sweet Shop's hechsher: call 856-309-1100, or ask Mekor.
36. Elkins Park's eruv sender: ask 267-415-6760.
37. The Shtiebel's calendar: add southphiladelphiashtiebel.org/calendar
    as its page.
38. House of Kosher's menu link is still a PDF on live: set the catering
    menu (?).
39. Try the newsletter's Read now by email once.
43. PostHog: check Session Replay's project settings.
47. Refuah: ask them, and read their terms.
85. UES (made up, on dev only, 2 listings): delete it in the site
    owner's console (Communities). Harmless meanwhile; nothing relies
    on it.
107. **Watches, part 2: a place's own kosher certificate** (the user,
    Nov 28; after part 1, the Watches tab). Today a hechsher is checked
    only when Keystone-K's, KCL's or Mekor's list has the place; any
    other shows Not checked, and its certificate link is only opened on
    Sundays. Proposed: read the certificate page weekly (agency, still
    this place, expiry), so adding a place to the kosher watch means
    giving it its certificate link. Count the "not listed" Food places
    first.
106. **Off the guide's old Gmail** (phillyjewishguide@gmail.com). Decided
    Nov 29 (the user): **a community's own address
    (`philly@phillyjewishguide.com`) is never an admin or a superadmin.**
    It's a mailbox for the public; mail to it is forwarded to the admins,
    so as an admin its sign-in links would be forwarded too, and a forward
    to itself would loop. The superadmin sign-in is
    jewishtribeguide@gmail.com (`SUPERADMIN_EMAILS` in Vercel). Item 106
    used to say the opposite (add the site's address as admin, Nov 28);
    that was wrong. Left:
    - take phillyjewishguide@gmail.com off Philly's admin list (Team tab)
      and off `SUPERADMIN_EMAILS` wherever it is (the local `.env.local`
      has it), once nobody signs in with it;
    - proposed, not built: the site refuses a community's own address as
      an admin or superadmin, and the inbound route never forwards mail
      sent from the site's own domain;
    - list who owns and pays for each service (Vercel, Supabase live and
      dev, Resend and the domain, Google Cloud, PostHog), moving any on
      the old Gmail, before the Gmail is left alone for good.

### Waiting on others

79. Sons of Israel's newsletter has sent nothing.
80. Penn Presbyterian and Pennsylvania Hospital are empty on Refuah.

## Decided, so not to reopen

- **Weekly classes are events that repeat** (the user, Dec 16, "Yes, add
  it"; not built). A weekly shiur is in Events, like a one-time event,
  not beside a shul's usual times: people look for shiurim across the
  community by day, and many aren't at a shul. As a phone calendar
  does it:
  - **Stored once.** One listing, "Every Tuesday, 8 PM", approved
    once; a change of time or its end is one edit. The When field
    gains "every week".
  - **Shown on each day.** Under every Tuesday in the Events list, and
    on its host's page, about a month ahead (one-time events show
    however far off they are). A filter (All, Classes, One-time) keeps
    classes from crowding the one-time events.
  - **A skipped week** is marked on that week only. The watch asks in
    To do when a shul's calendar leaves a week out; a post sent with
    Tell us, or the admin, can skip one too. The list leaves that day
    out; the host's page says "no class Dec 24".
  - **Trust:** each shows when its source last confirmed it, since a
    class ends quietly (the summer, a new rabbi). A cancellation no
    source posts, we can't know.
  - **When:** after one-time events are live and full. Reading a
    series off a calendar feed, which lists every week separately, is
    the hard part.
  This replaces Dec 5's "Let's not count weekly classes for now" (below).

- **An event is its own listing, on an Events page every community has** (the
  user, Dec 5: "an event is fundamentally its own thing", replacing the
  morning's "events hang off places"; canvas WW3cjAPRRGvNPHS5YoWHHE, boards
  N1–N8, approved "Yes, rebuild it"). Events is a category, hidden until an
  admin shows it; each event has its own address and pin. Two field types
  make a page's listings dated things: **When** (a day, start, end) and
  **Hosted by** (optional, a place in the guide). A page with a When field
  lists what's to come by day ("Today", "Tomorrow", the weekday, then the
  date), leaving out what's gone by. An event's Hosted by links to the
  host's listing; the host's listing says "Events here · N coming up",
  which opens the Events page narrowed to it (`?host=`, a chip with ×).
  Admin edits events in Places, where such a page shows Coming up / Past.
  Not on the home page to start (board H3b waits).
  BUILT Dec 5 on `claude/events` (no PR yet), replacing the first model
  (taken out in d4610ebf). Since Dec 7 a newsletter and a post sent with
  "+ Add" propose new events too (`messageEvents.ts`): the AI copies the
  day as written, our code works out the date from when it was sent (one
  it can't read, or whose weekday and date disagree, is left with the
  words), the host is the place the message names, else the newsletter's
  shul or the listing the post was sent from. The events watch's rules
  hold (no services, nothing weekly, nothing members-only), one already
  on the page or waiting in To do isn't filed again, and each waits in
  To do as "New event".
  **Two events may be the same** (the user, Dec 7, "ok") when they're on
  the same day and have the same host or a close name, unless both give
  start times more than an hour apart (`maySameEventAs`,
  `SAME_EVENT_WITHIN_MINUTES`). It's only a flag, never a skip: one like
  a listed event asks "Already listed?", one like a new event waiting in
  To do from another source asks "Waiting already?", and the admin
  answers Same event or It's a different one. Built on
  `claude/event-match`.
  **Comes with the site** (the user, Dec 5, "yeah exactly"): like Activity
  or You, every community has it without making it, but it's an ordinary
  page in code (`src/lib/eventsPage.ts`), edited like a category, and can
  be a bottom tab like any page. It starts hidden; the admin turns it on.
  New communities get it from `addMissingSiteScreens`; existing ones from
  migration
  [`20240101000133_events_page.sql`](../supabase/migrations/20240101000133_events_page.sql),
  **on dev (Dec 5) and live (Dec 7, after PR 499 deployed; Philly's
  Events page is there, hidden).** It skips a community that already
  has a page with a When field. To show it, an admin turns Events on.
  Its icon is a new line icon, Calendar. **Add opens on the event form**
  (the user, Dec 5, "yeah do that"): on a page with a When field, the
  page's + skips Find the place (an event isn't on Google; Hosted by finds
  where it's held), and the same-name warning looks only at events still
  to come. For later (the user, Dec 5): an
  Events tab on the home page, a Right now line, an events watch.
  **The events watch, what's decided so far** (Dec 5, after a read-only
  look at all 16 Philly shuls' sites: five publish a calendar feed,
  about 65 one-off events in six weeks, Chanukah-heavy). Weekly classes
  are not events, for now (since Dec 16 they are, as repeats: see the
  top of this section) (the user: "Let's not count weekly classes
  for now"). Sources won't only be shuls: the user expects to add
  non-shul ones later (schools, organisations), so a source is any
  listing with an events calendar, keyed off a field type, never a
  category. **BUILT Dec 6** on `claude/events` (no PR yet), as boards
  V2d–V6 (canvas WW3cjAPRRGvNPHS5YoWHHE): the Events job's page lists
  its sources (the watch's own, named by their page, Edit renames), "+ Add
  a source" asks for the address and says how many events are coming up;
  To do files a new event, one that may already be listed (Same event /
  It's a different one), a time that moved (the shared change screen,
  not V5's own buttons) and one gone from its calendar. Read by code
  only; runs only while the Events page is on; host found by website,
  and its address is the event's. Google skips pages with a When field.
  An approved event's box says "Confirmed by <its calendar>, <date>":
  any source's approved change dates the boxes holding what it gave
  (`boxesGiven`), and an event's day and host box is dated like any
  other (Dec 6). **Newsletters, BUILT Dec 7** on `claude/newsletter-senders`
  (canvas UNUV4PAnK43J5bPY78539y, boards N1–N3, N2b, Rows2, N6d): a
  newsletter we don't watch waits in To do as "A new newsletter" (its
  latest email, the place guessed from its address, Watch it / Ignore
  this sender, or "No place, events only"); a linked one is a source line
  on each of its place's rows but the usual times, and a row only it
  keeps reads "Checked weekly"; on the Events watch each newsletter that
  is read for events is a source by name ("Email · read Dec 7") with only
  ✕, which turns off its events (a shul's keeps its times) or removes an
  events-only one; "+ Add a source" takes an email address. Stopping a
  shul's newsletter altogether stays on the shul in Places.
- **An event links to its own page** (the user, Dec 8, "Event page";
  boards E1–E2, "Yes, build it"). The Events page has one link field,
  Event page, shown as a round button beside Directions. The events
  watch fills it with the event's own page from its calendar (never the
  calendar page itself), keyed on the page's one link-type field, never
  the category: a new event's To do card says "Event page goes to …",
  and a listed event whose page is new or changed waits as "Its event
  page has a change". BUILT Dec 8 (PR 514). New
  communities get the field from `EVENTS_PAGE`; existing ones from
  migration
  [`20240101000136_event_page_link.sql`](../supabase/migrations/20240101000136_event_page_link.sql),
  **on dev and live (Dec 8; the owner ran it on live).**
- **A row never cuts a word off with "…"** (the user, Dec 8: "might not be a good look"; on live Food 32 of 74 phone rows lost their last fact, usually Meat/Dairy/Parve). The facts line shows only facts that fit whole, dropping from its end, and the badge field most of the page's places share goes last (`badgeOrderByShare`: Food's "Restaurant" before "Parve"). A long name wraps and leaves out the place beside it. `e2e/row-whole-words.spec.ts`. BUILT Dec 8.
- **A home tile shows a category's whole photo; the page keeps the banner crop** (the user, Dec 8: Networking's tile was "one person's face"). The 4:3 tile was cut from the 5:1 banner strip. Tiles now prefer the pasted photo (`tileImageFor`), and the category page, Right now and Before candles keep the banner first (`bandImageFor`). Drawn alternatives (photo on the right, blurred fill) were turned down: "I like the way it is now." BUILT Dec 8.
- **An admin can hide a place without archiving it** (the user, Dec 8,
  board KmSwti9ZcKwj4p4JLQcWJe, "Build it"). An On the site switch on a
  place's title line (category and form pages moved theirs there too);
  Places' Show menu has Hidden, a grey pill on each row. A hidden place
  stays approved and is off every public read (`listApprovedResources`
  leaves it out unless `withHidden`, which only the reads listed in
  `hiddenPlaces.test.ts` may ask for); watches keep reading it. What
  changed says nothing about hiding or showing, except a place hidden
  within 10 minutes of being added counts as never on the site, so
  switching it on is a new place then. BUILT Dec 8 (PR 516), proved by
  `e2e-admin-write/hide-place.spec.ts`. Migration
  [`20240101000137_hidden_places.sql`](../supabase/migrations/20240101000137_hidden_places.sql)
  **on dev and live (Dec 8; the owner ran it).**
- **A calendar page of words is read by the AI** (the user, Dec 8, "no
  let's do ai"). A source with no feed and no event data in its page
  (the Weitzman's calendar, Mekor's events) is drawn in a browser and
  its words read by the AI, only when they change; the AI copies each
  event's name and day as written and our code works out the date
  (`eventsPageReader.ts`). Nothing read this way is filed as gone.
  BUILT Dec 8 on `claude/newsletter-senders`. Read-only probes: the
  Weitzman 5 events to come, Mekor 1. Mikveh Israel's events address
  now goes to its museum page and B'nai Abraham lists no dated events,
  so neither has anything to read. The four readable sources (Society
  Hill, Kol Tzedek, Rodeph Shalom, South Philly Shtiebel) and the
  Weitzman are sources on dev (Dec 8), not on live. Left out as well:
  days the place is closed, and a committee's or board's meeting.
- **A day's new events are one row in What changed** (the user, Dec 8:
  "let's actually start with daily row and we can change if people don't
  like it"). Added events on a page with a When field roll up into one
  row per day ("4 new events · 9:05 AM", at the day's latest approval),
  which opens that day's list at `/[community]/changes/events/<day>`.
  An event's edit or removal is still a row of its own; no New tag on
  the Events page. BUILT Dec 8 on `claude/newsletter-senders`.
- **Phone layout: a floating bar, bigger tabs, a header that shrinks**
  (the user's item 8, Dec 10). DRAWN Dec 11, `docs/boards/phone-layout.html`
  (and `.png`): the header opens tall with the name large on its own line
  and Set location beside the logo, and shrinks to 48px with the pin alone
  once scrolled; the bottom bar floats, rounded and set in, with 28px icons
  and a tinted pill on the current tab. Take 2 the same day, after the
  user ("I don't want philly jewish guide to get its own line"; the
  location button "as big as the icon on the left"):
  `docs/boards/phone-layout-2.html` keeps the name beside the logo and
  doesn't shrink on scroll; the logo, the back button and Set location
  are all 40px, the header 60px. Take 3 the same day
  (`docs/boards/phone-layout-3.html`), after the user dropped Set
  location's words and asked to try Tell us as a header icon, "big and
  noticeable… match measurements" of WhatsApp: measured from their two
  WhatsApp screenshots (44pt round buttons, 16 from the edge, 12 apart,
  header 62 below the status bar, name 17 semibold). The header is the
  page's own grey at the top, no white band or line, and frosted once
  scrolled. B puts Tell us in the header as a blue circle, A keeps it
  floating. Take 4 the same day (`docs/boards/phone-layout-4.html`), measured
  from the user's screenshot of WhatsApp scrolled: once scrolled the header
  is nearly solid (the page shows through at about a sixth, blurred) with a
  one-screen-pixel light grey hairline under it; at the top, no band and no
  line. Take 5 the same day (`docs/boards/phone-layout-5.html`): the logo
  in a 44 white circle like the right-hand buttons, and the scrolled header
  white (not our grey), letting through about a tenth, as iMessage measured
  from the user's screenshot (WhatsApp about a sixth). A community switcher
  is not drawn: the user asked whether a menu button should switch
  communities; Claude suggested the logo and name open it instead, once
  there is a second community. Take 6 the same day
  (`docs/boards/phone-layout-6.html`): the logo bare, no circle or white
  square, the bell 44 tall. Needs Philly's uploaded logo to have no
  background. Checked: it doesn't (a bell on a solid white 1024 square),
  and take 6's scrolled header showed that square. Take 7 the same day
  (`docs/boards/phone-layout-7.html`) draws from a see-through copy of
  the real file. Building it needs that copy uploaded, or the header
  removing the white itself. The user thinks the logo may need redoing
  at some point. Side-by-side the same day
  (`docs/boards/phone-layout-compare.html`): ours over the user's WhatsApp
  and iMessage screenshots at real size. Every size matches; the boards
  drew a 47pt status bar, so every take sits 7pt high (fixed on that board;
  a build uses the phone's own). WhatsApp has a filled colour button (its
  green +), as B does. DECIDED Dec 11: B (Tell us a blue circle in the
  header), and the name stays on the left beside the logo, not centred
  (Claude: a centred title has about 154pt beside the buttons, just the
  name's width, and WhatsApp puts a picture and name on the left too).
  BUILT Dec 11 (the user: "Build it, bare bell"): take 7 on every phone
  screen. The header takes the white from around the uploaded logo itself
  (`/icons/header/<community>`, `cutOutWhite`), so no new upload is
  needed; the app icons keep the uploaded file. Tell us is a blue circle
  in the header; the floating one stays only over an open listing's
  sheet. A computer's header is unchanged. Then, the same day (the user:
  "header stay put and we want to do footer"): the phone header no longer
  hides scrolling down, and the bottom tabs float as take 1 draws them
  (rounded, 14px in, the current tab's icon in a blue pill; sized by
  `--tab-bar-top` in globals.css), the admin's phone tabs too. Drawn
  only, not built: a community switcher, centred titles on inner screens.
- **Home tiles aim a little above a photo's middle** (the user, Dec 11:
  Hospitals' nurse lost the top of her head). `object-[center_30%]` in
  `TilePhoto`; a photo wider than its tile, like Eruv's, fills the height
  and doesn't move. BUILT Dec 11.
- **"bzbi" finds Temple Beth Zion-Beth Israel** (the user, Dec 10). A
  name's initials match without a leading Temple, Congregation, Kehilat or
  "the", as people say them, and a place whose initials are typed ranks
  first in the search's places and opens on Enter (`initialisms`,
  `namedListings`). BUILT Dec 10.
- **A week read mid-week keeps its days already gone** (the user, Dec 10:
  "we lose the davening times that already passed"). A calendar read on
  Wednesday gives Wednesday on, but the week is filed from Sunday, so
  Sunday to Tuesday had no minyanim. Taking the new read now keeps our
  copy's days before the first day it shows (`forPart` in
  `shulTimes.ts`). BUILT Dec 10.
- **Tell us says what it's for** (the user, Dec 10). Its first screen's
  title is large, with "Add a place, correct or remove one, or send us
  feedback." under it; a box opened for one thing (a shul's times) keeps
  the small title. BUILT Dec 10.
- **Add a place lists kinds by name alone**, with no icons or chevrons (the
  user, Dec 10). BUILT Dec 10.
- **Right now's rows and a category's banner cut most of a photo away**
  (the user, Dec 10: "they zoom in too much"); Grocery, Hospitals and Eruv
  most, as they have no wide banner of their own. Right now's rows were
  drawn four ways and stay as they are today (the user, Dec 10: "I'm fine
  with right now being the way it is today"); that board is off the
  canvas. The category page's top photo is drawn four ways on
  `docs/boards/category-top-photo.html` (today's crop, taller, the whole
  photo over a blurred copy, the whole photo beside the title on the
  category's colour): DRAWN Dec 10. On a phone it's settled: no photo
  (flat-lists, Dec 11). The computer's top photo is still the user's pick.
- **Lists as flat rows on white, like WhatsApp's chat list** (the user,
  Dec 11: "it could make the screen feel bigger"). `docs/boards/flat-lists.html`
  draws a category page three ways (today's box on grey, flat rows with
  the photo, flat rows with no photo on a phone), a listing today and flat
  (one white page, a line between groups), and home on grey and on white.
  The real site restyled in the browser. The no-photo version would also
  settle the top photo board above for phones. The user picked the new
  one of each (Dec 11: "I actually think I want to try the new for
  each"). BUILT Dec 11, phones only: the public site's page, header and
  listing sheet are white (`--color-surface` under `data-public-site`),
  the list runs edge to edge, a phone's category page has no photo, and
  a listing's groups have a line under them instead of a box. The admin
  and a computer keep their grey and boxes. Not on the board but white
  too: You, Activity and Map's list, which use the same page colour.
  Follow-ups (the user, Dec 11): BUILT, the phone header stays white on
  scroll, no frost or line (it frosted from the first pixel until the
  user, Dec 11: "I think we can lose that"), and a list has no line above its
  first row. NOT DONE, the strip behind the clock in the installed app:
  `statusBarStyle: 'default'` paints it solid, and `black-translucent`
  (which would let the header run up behind it) draws the clock white,
  unreadable on a white header. Not checked on an iPhone: the simulator
  needs Xcode's first-launch setup, which only the user can run.
- **A computer in white too** (asked Dec 11, whether the computer site
  should be white like GitHub and Claude). `docs/boards/desktop-white-2.html`
  (published as an artifact) draws Synagogues, the home on Shabbos and on a
  Tuesday with its open-now cards, and an open listing, grey beside white.
  BUILT Dec 11: the public site's `--color-surface` is white at every
  width; only the background changes, the cards keep their outlines. A
  computer's admin keeps its grey. This reverses the earlier "grey so the
  white cards don't blur" choice.
- **Your updates on You: remove, see what you sent, live ones leave**
  (the user, Dec 11: no way to remove one, the post's name cut off, a
  tap doesn't show what was updated). `docs/boards/your-updates.html`
  (published as an artifact): Remove as Saved's (swipe, × on a computer),
  every row opens a "what you sent" sheet (kept on the phone at send; a
  post's "on the site" needs the server), a post's name on two lines, a
  live one gone a week after it's seen. DRAWN Dec 11. Take 2
  (`docs/boards/your-updates-2.html`, after the user's answers): states
  Live · Waiting · Not used ("Not changed" read as "not yet"); a read
  post named after its listing; Remove only on Live and Not used (swipe
  and in the sheet on a phone, an always-showing × on a computer); Remove
  only hides it on this phone. Asked (the user, Dec 11): "See the
  listing" on Not used too, when there's a listing. BUILT Dec 11 (the
  user: "yes, add it and build it"): `YouScreen`'s rows and
  `UpdateSheet` (`?sheet=update/<id>`, `useSheetForInAddress`); what was
  sent is kept at send (`sent` on each update, `src/lib/sentRows.ts`);
  `/api/updates` adds the listing's name and what went on the site
  (`getOnSite`, from the activity row); a live one leaves 7 days after
  You first shows it (`seenLiveAt`). Differs from the board: an old
  value isn't struck through, since only the new values are kept.
  Updates sent before Dec 11 have nothing kept, so their sheet is the
  state and the buttons.
  Later, not now (the user, Dec 11): a way to take back a Waiting
  suggestion, "so a user doesn't have to feel like it was final". It
  would pull it from the admin's queue; a post already split into
  suggestions is the hard part. DRAWN Dec 12 (`docs/boards/take-back.html`,
  artifact 7ftqpy1YpqBvS6CrUaYXWG): a post shows its parts; Take back on
  a waiting part only, at once with Undo (no "are you sure": a change to
  what was talked about). Order agreed Dec 12: parts view, then Take
  back, then dark mode.
  Parts view BUILT Dec 12 (the user: "go ahead and build the parts
  view"): a post read into more than one suggestion gets `parts` from
  `/api/updates` (`messageParts`, one per suggestion: the listing, what
  it changed, where it stands; a part not on the site is said from its
  own payload through `visitorChanges`, `getProposed`/`partSaid`). The
  row and the sheet's lead say "Partly live" when some parts are live
  and some not; the sheet's "What we read from it" lists the parts, a
  Live or Not used one opening its listing, in place of "On the site"
  and "See the listing". A post with a part still waiting can't be
  removed (the board: once every part is decided). A post of one part
  looks as before.
  Take back BUILT Dec 12 (the user: "Build Take back"), as the board: a
  waiting part has a small Take back pill, a waiting single suggestion
  (or a post not read yet) a red Take back where Remove sits. It goes
  at once, "Taken back · Undo" at the sheet's foot, and the part says
  Taken back in slate. `POST /api/updates/take-back` (by the ids the
  phone kept): a suggestion goes `withdrawn`, a post `taken_back`, kept
  as records (migration 138 widens both status checks; run by the user
  on dev and live, Dec 12). An admin who decided
  first wins: "Already looked at". Both leave To do on their own (it
  reads only pending and left). A post taken back mid-read has what the
  read filed withdrawn, no emails. Admins emailed about it get a short
  "Taken back" email 8s later, unless Undo came first; a post never
  emailed sends none.
- **Dark mode** (the user, Dec 11: "whether we should have a dark mode
  option and how that would work"). Drawn Dec 12 (board
  `docs/boards/dark-mode.html`); BUILT Dec 12, public site only (the
  user: "Yes, public site only"). It follows the phone's or computer's
  setting, with no switch on the site. `globals.css` swaps the colour
  variables under `:root:has([data-public-site])`, so the admin
  (`data-admin-site`) stays light. Near-black page, cards one step
  lighter, light words. What is dark already keeps its look (Right now
  `data-own-colours`, Cards/List, buttons in the community's colour).
  The logo sits on a white tile, photos are unchanged, and "Still right?"
  is `#fdba74`. The map is Google's dark map (`mapColorScheme()`), every
  pin has a white edge, and the All chip and the current tab are
  `#1e3a8a`. Changes from the board: a button in the community's colour
  keeps its dark blue fill (white words on the board's lighter blue
  fail contrast). The sheet's dim stays a dim. Checked by
  `e2e/dark-mode.spec.ts`: axe colour contrast on home on a weekday,
  Friday and Shabbos, a category and a listing, and that the admin stays
  light. Not checked: the map (Google refuses the key on localhost).
  Greys, BUILT Dec 12 (board `docs/boards/neutral-greys.html`; the
  user: "dark and light"): the public site uses Apple's system greys,
  as WhatsApp on an iPhone does, in place of Tailwind's blue-tinted
  slate. Dark is a black page, `#1c1c1e` cards, white words. Light is
  black words and `#f2f2f7` washes. The admin keeps slate, and so does
  Google's dark map. `src/test/neutralGreys.test.ts` fails on a grey
  with blue in it. The same day (the user: "Yes, both"): every search
  glass is grey, and the phone's current tab is ink on a grey pill with
  a bold word (it was a blue pill), as WhatsApp's are. The admin's tab
  bar keeps its blue. Then (the user: "Yes, both"): About and Privacy at
  the phone home's foot and under a form are grey, as the computer's
  footer is; in List view a phone's rows sit on the page with no card
  band (`LIST_ROW_BG`), the computer's box keeps one. Fixed in dark the
  same day: Tell us's typed words were navy hex on near-black (its hex
  colours are theme colours now), and a disabled blue button that names
  its own grey (Add by hand's Next) showed as a pale pill with white
  words (`src/test/darkFormColours.test.ts`). Then (the user: "Grey
  icons, keep Send"): About's, Privacy's and Tell us's icon circles
  (`GlyphDot`) and You's + and Add pill are grey with ink, as the
  header's circles are; Send stays blue. Not changed: Tell us's blue box
  outline and the computer's dashed Add card on You.
  Follow-ups Dec 12, BUILT: the computer home's map band fades to the
  dark page; the map is remade when the device switches mode
  (`useMapColorScheme`); Tell us's Photo, Send and dividers go dark; a
  map-list row's icon is its pin's colour lightened in dark
  (`categoryInk`, `--cat-ink`), and its kind and distance are plain
  grey in both modes (the user: coloured words were "tacky"); the
  computer's footer is a shade off the page in light too
  (`--color-footer`); an amber outline (the "What isn't kosher" box)
  is a muted amber in dark, the border only; the map's chip row fades
  out under its arrows in both modes instead of cutting a chip off
  (`chip-fade-l`/`-r`, a mask, since the row sits over the map); a
  logo on Activity (`wholePicture`) has the plain margin its square crop
  baked in trimmed off, so it shows larger, and its tile takes the
  trimmed picture's own colour when its square edge agrees on one
  (Charlie's black strip on black, ALDI's round badge stays on white;
  `fitPicture` in `src/lib/pictureEdge.ts`, read in the browser).
- **A simpler phone site** (the user, Dec 12, boards `phone-simpler`,
  `outlined-boxes`, `grouped-box`). BUILT Dec 12, labels and less blue
  ("build labels and the blue"). Labels: no small capitals on the public
  site; a section's name is a normal-case heading (`text-ink`, 17px), a
  small label in a card is 13px grey (`src/test/noCapsLabels.test.ts`).
  Less blue: the header's Tell us is a plain icon (outlined on a
  computer), the search boxes are grey fills, Filters, Map and Sort have
  ink words, a listing's links are underlined ink, its round buttons and
  Join/Share pills are grey, Save is grey, and Edit listing is an
  outlined pill (`src/test/lessBlue.test.ts`). Blue stays on the current
  tab, a chosen filter, the search glass, Set location's pin and a
  button that sends. Waiting on the user: Cards or List (to ask real
  people with the dev switch), dropping the word that repeats the
  category from rows ("Restaurant" on Food), and the trust line under
  the search.
  (Dec 12, later: "I'm back to liking list view now that the site is
  more like whatsapp" — a lean, not yet a switch of the default.)
- **Fewer things on a phone, Dec 12** (the user: "yes, build all three").
  BUILT: (1) the quick question card is out of the category list
  (`useQuestionCard` gone); the place page's question stays.
  `QuestionCard`'s list mode and `pickQuestion` are now used only by
  their own tests, a tidy-up for later. (2) No search is saved any more:
  the category box has only its ✕, a home or You line for a kind of
  place has no bookmark (a place's line keeps its), and You's add says
  "Find a place". Searches saved before still show on You. The user
  asked about the box; the lines and You's wording went with it so no
  door to saving a search was left. (3) The swipe is iMessage's: 50px
  circles with the glyph alone (a copied Share shows a tick), 66px each,
  the row a rounded grey card while open; Share grey in dark
  (`light-dark()`), Save blue. Found on the way: Enter in a search box
  that closed a sheet also pressed the button focus went back to (You's
  + Add reopened); `SearchBox` now uses Enter up. e2e not run here (the
  dev server holds port 3000); `e2e/saved.spec.ts` was rewritten to seed
  a saved search instead of saving one.
- **The admin on a computer gets a white background** (the user, Dec 12:
  "admin desktop doesn't have the white background. I assume we want
  that but we can see after on the ways we'd want to upgrade admin").
  Later, with the other admin upgrades; not started.
- **The admin gets dark mode** (the user, Dec 12: "for later: admin dark
  mode"). The admin stays light today (dark is `:root:has([data-public-site])`
  only). Later; not started.
- **The admin catches up with the phone site** (the user, Dec 11: "see
  the changes we did on mobile main site and see where it applies to
  admin"). BUILT Dec 11: a phone's admin pages are white
  (`data-admin-site`), with no line under the heading; its boxes are the
  listing's cards (`ADMIN_CARD`: hairline, soft shadow on a phone);
  To do's, Places' and Look again's menus, Filters, Add and Category
  pages' "+ New category page" are the list's chips (`headingButton`);
  the search boxes are the category pages' blue-edged box. A computer
  keeps its grey. Then (the user, Dec 11: "the header should hold like
  the main site header"): on a phone the headings hold at the top, the
  page's white with no line, and the chips sit 8px apart as the site's
  do (`e2e-admin-write/phone-header.spec.ts`). Left alone: location,
  Tell us, You and Cards/List don't apply.
  Watches' explaining paragraph is now a one-line banner, "How watches
  work", with no count, that opens its four points in the site's sheet (a
  dialog on a computer), as the home's "Kept up by the community" does
  (the user, Dec 11). Editors' own fields and buttons (forms, Save bar) unchanged.
- **Two bugs the user hit on a phone, Dec 11.** FIXED Dec 11:
  (1) Tap the search box, tap a listing, close it: the keyboard came
  back. A sheet gives the focus back to what had it, and nothing did (a
  tap on a listing focuses nothing), so `useDialogFocus` took the search
  box, left before, from its list of what had it last. Focus that goes
  nowhere is on that list now, and means nothing gets it back.
  (2) The eighth day of Chanukah on Shabbos made the site say "Yom Tov
  tonight": `findHolidayPeriod` took any holiday between candles and
  havdalah, and Hebcal files Chanukah as a major holiday. Only a day
  Hebcal marks `yomtov` makes a period now. The user's own to change:
  the kosher stands' short descriptions should name their section
  ("Phillies Kosher Stand Section …", "76ers Kosher Stand Section …").
- **Map tab: the list sheet and the floating tab bar** (the user, Dec 11:
  "The bottom might conflict with the floating footer and the bottom
  sheet"). `docs/boards/map-bottom.html`: today the map stops above the
  bar, so the "144 places" peek and the white behind the bar make one
  ~140px slab. (a, recommended) the map runs to the bottom and the peek
  floats as a rounded card above the bar; (b) no peek, a "List · 144
  places" button opens the sheet. Either way Google's logo and "Map data"
  must move above the bar. DRAWN, not built. The user didn't like either
  ("the extra floating layer") and wants the bar to keep floating.
- **Tab bar: a lighter shadow** (the user, Dec 11: the bar "flips" colour
  from Home to Map). Measured: on Home the see-through bar comes out ~248
  over a white page; on Map it's 255 and its 30px shadow turns the white
  strip ~231. `docs/boards/bar-shadow.html`: keep today's Map, give the
  bar a short faint shadow plus the chips' hairline, on every tab.
  BUILT Dec 11 (`TAB_BAR_CLASS`). Not yet seen on a real iPhone.
- **Location as a sheet from the bottom** (the user, Dec 11: "should
  location come up from the bottom like the other things?").
  `docs/boards/location-sheet.html`: on a phone the location box becomes a
  sheet like Filters, headed "Measure distances from", and rides up on the
  keyboard. Rule: a short pick-one list (Sort) opens from its button;
  anything you type in, or with several choices, comes up from the bottom.
  It would also close the bug found the same day: a tap outside today's box
  closes it and still opens the listing under the finger
  (`LocationControl.tsx` closes on pointerdown and lets the click through).
  BUILT Dec 11: a phone gets `MobileSheet` (a ✕ in its header rather than
  the board's handle, since it doesn't drag), suggestions listed inside it;
  the Map's pin opens the same sheet. A computer keeps the box, and the tap
  that closes it is swallowed, so the bug is fixed there too.
  TAKEN BACK Dec 11 (the user: "still janky. Can we just put it back to
  how it was before where it came from up top?"): a phone gets the box
  from the top again, across the screen under the header (the pin is no
  longer at the header's edge, so a box hung from it ran off the left);
  its closing tap is swallowed as a computer's is.
- **A phone sheet above the iPhone keyboard** (the user, Dec 11: "the
  location that comes from the bottom gets covered by the keyboard on
  iphone"; "Yes, fix the sheet"). An iPhone's keyboard covers the page
  rather than shrinking it, so a sheet at the screen's bottom sat under
  it. BUILT Dec 11 in `MobileSheet`, so every phone sheet gets it
  (location, Tell us, Add minyan, edits): it stands on the visible part
  (`useVisibleArea`, from `visualViewport`) and its height fits in it.
  Then (the user, Dec 11: "it's pretty slow. looks a little janky"): an
  iPhone reports the keyboard only once it's up, so the sheet moved after
  it, and Safari shifted the page meanwhile. Now a tap in a field raises
  the sheet to full height at once, its field near the top, as Apple
  Maps does; the keyboard's report only trims the bottom under it.
  Checked in a browser with a stand-in keyboard; not yet on a real
  iPhone (the simulator needs Xcode's first-launch setup).
  TAKEN BACK Dec 11, both steps (the user: "still janky", then "can you
  do an analysis and see what's best practice?… I trust you"). A web page
  can't move with an iPhone's keyboard: Safari tells it only once the
  keyboard is up, and pans the page itself meanwhile, so anything the
  page does lands late or on top of Safari's own move. The location box,
  the one this was for, drops from the top again, so the sheets are back
  to what live has: Safari slides the page up with the keyboard, one
  smooth system move. If one sheet's Send ends up under the keyboard,
  fix that sheet's layout (its field and Send near the top), not the
  sheet's motion.
- **The Map's location arrow** (the user, Dec 11: "looks a bit different.
  smaller maybe"). BUILT Dec 11: 24px and full blue like the eruv button,
  an outline until a location is set, filled once set (was 20px at 40%).
  With no location set it opened the same sheet as the pin, so two buttons
  did one job. DECIDED and BUILT Dec 11 (the user: "Yes, central Philly",
  over Claude's suggestion of asking for GPS): with none set it takes the
  map back to the community's centre, where distances are measured from.
- **One location button** (the user, Dec 11: "we're not taking the map one
  into account when we make changes to the other one"). BUILT Dec 11:
  `LocationPinButton` is the header's pin and the Map's beside its search
  box; the Map's had been a copy, still 16px with an outline.
  `LocationPinButton.test.tsx` renders both and fails on any difference.
- **A listing's groups as white cards** (the user, Dec 11: "I'm wondering
  if we can keep the white just like category page is white and still the
  card looks good"). `docs/boards/listing-cards.html`: Trader Joe's and
  Mekor Habracha at phone size, today beside each group as a card with the
  Cards view's outline and soft shadow on the white page, the credit and
  Edit inside the card. Cost: about 30px less width a card, and the Today
  row and sign-up box become boxes in a box. BUILT Dec 11 (the user: "Build
  them"): `LISTING_GROUP_CLASS` is the card on every screen, a soft shadow
  on a phone only; the full-width lines (`phone-edge-line`) are gone. A
  computer's boxes are as they were. `listing-cards/built-phone.jpg`.
- **A listing's top, boxed or not** (board `listing-top`, Dec 11). The user
  asked whether the name and what's around it should be a card too. Drawn:
  a today (bare), b the name boxed, c the name and buttons boxed. Claude's
  pick is a (the bare top reads as the page's title). DECIDED Dec 11: the
  user agreed to stick with a. Nothing to build.
- **The map's dot at the default location** (Dec 11). The user: "In my
  mind a dot says here's the location we have for you, not you are here."
  Proposed: with no location set, the dot at central Philly, its popup
  "Central Philadelphia · distances from here"; with one set, the popup
  names it instead of "You are here". BUILT Dec 11 (the user: "let's
  build the dot"): `userDot` in `ResourceMap.tsx`; a walk list still has no
  dot (`noDot`). Checked on the Map (phone) and a category's side map.
- **Tell us on the outside** (the user, Dec 11: "let's swap tell us and
  location"). BUILT Dec 11: the header's right side is the location pin,
  then Tell us at the edge, on a phone and a computer, as WhatsApp keeps
  its filled + at the edge.
- **Take 2: home's big title, the distance line, a listing's sections**
  (the user, Dec 11). `docs/boards/flat-lists-2.html`: home with the
  community's name large under the header at the top, going small into
  the header on scroll, as a WhatsApp or iMessage tab; a category page's
  "Distances from…" line moved from above the search box to just above
  the list; and three ways to close a listing's sections so the credit
  and Edit lines don't float (grey gaps, recommended; full-width lines;
  a square outline). DRAWN Dec 11. The user picked b, full-width lines
  (Dec 11: "let's try full width line"): BUILT Dec 11, a phone's listing
  groups have a line under them from one screen edge to the other
  (`phone-edge-line`, drawn past the sheet's padding). Then the user
  ("Just build both", Dec 11): BUILT Dec 11, the header's site name is
  20px bold (was 17 semibold; 17 then 15 when a community's name is
  long, `siteNameSize`), and a phone's category page has no "Distances
  from…" line: the header pin's sheet says it in its address box, as
  real text, not a grey hint ("Central Philadelphia"; the user: "it should
  be real since that's the real location"), selected on a tap so typing
  replaces it; and the page starts 16px under the
  header (`SLUG_MAIN_TOP`). The computer keeps its line under the title.
  Filters, Map and Sort above a list are 32px white chips with a hairline (grey until the user, Dec 11: "Try white") with no
  outline (were 40px, outlined, blue words; the user: "just build it",
  Dec 11), white on a computer's grey page; the Synagogues switch
  matches. BUILT Dec 11. Their words and icons are blue again, as is the
  header's location pin on a phone (both near-black that morning; the
  user, Dec 11: "we definitely had a blue theme before that feels
  gone"), matching the Map tab's. BUILT Dec 11.
  The tab bar's blue pill covers the icon and its word together, as
  WhatsApp's does, each pill its tab's width (was the icon alone; the
  user: "Yes, build it", Dec 11). The admin's bar matches. BUILT Dec 11.
  The bar is WhatsApp's size (the user: "Footer looks like it got
  really big. Can we match it to whatsapp?", Dec 11): 62px tall (was 72),
  24px icons (28), 11px semibold words (13px bold), the pill 48px. BUILT.
  A Friday's closing time reads "Open until 4 PM" in green, as any day's;
  "Until 4 PM, before candles" in amber is gone (the user: "Yes, drop
  it", Dec 11). Closes soon stays. Category pages no longer fetch candle
  lighting for it. BUILT Dec 11.
  Home's big title is still drawn only, and matters less with the name
  at 20. Not run: `e2e/mobile.spec.ts`'s updated distance test (the dev
  server held port 3000).
- **You adds from a button, not a search box** (boards you-add-2,
  you-add-3 and you-add-6; the user, Dec 11: "yes, build it at 44").
  A phone with saves has "+ Add a place" across the top, 44px, in the
  light tint; with nothing saved, a 56px tinted + 64px down, above
  "Nothing saved yet" and "Tap [bookmark glyph] on any place or search."
  A computer has no search on the photo: the first empty outline is a
  "Find a place to save" card, and with saves an "Add a place" card ends
  Places (or Searches, when no place is saved). Each opens "Add to You",
  a sheet on a phone and a window on a computer, holding the home's
  search with round bookmarks; Done, Escape or a tap outside closes it.
  BUILT Dec 11. Not run: `e2e/focus-and-announcements.spec.ts`'s
  updated You test (the dev server held port 3000).
- **A one-link listing's button says "Website"** (the user, Dec 10, on
  Cemetery's "Visit montefiore.us"), as every other listing's does. It
  named the site from Oct 6. BUILT Dec 10.
- **Candle Lighting's page has the photo strip at the top on a phone**,
  as every category page does (the user, Dec 10: "work same as other
  categories"). Both draw the one `CategoryPhonePicture`. BUILT Dec 10;
  replaced Dec 11 by flat-lists: no category page has a photo on a phone.
- **An admin approving a new place confirms all of it** (the user, Dec 8:
  "an admin adding means it was confirmed"). A new place a source found
  is dated by the approval as a person's, so every box says "Confirmed",
  even ones the source didn't give or the admin fixed first; the boxes
  the source gave still say "Confirmed by" it. An approved change from a
  source still dates only its own boxes (Nov 5). Places approved before
  this (three Dec 6 events on dev) keep "Not confirmed yet" until their
  next approval. BUILT Dec 8 on `claude/newsletter-senders`.
- **An events source is named for its place, not its page** (Dec 8).
  Rodeph Shalom's title, "Events for December 2026 – Rodeph Shalom",
  named it by the longer part, and each event it filed credited "Events
  for December 2026". A title's part about events or a calendar is now
  the name only when nothing else is (`pageTitle`). Dev's 11 waiting
  events and the one approved were renamed by hand; the source isn't on
  live.
- **A category page's rows are one flat list** (the user, Dec 5: one
  list reads calmer than a stack of cards). Until Dec 11 the live site
  showed only the list; previews and local dev keep the Cards/List switch (RowLookSwitch),
  starting on List. BUILT Dec 5. The switch starts on Cards since Dec 11
  (the user: "can we default to have card view instead of list?"). The
  live site shows Cards, with no switch, since this branch went live
  (PR 519; the user, Dec 11: "can we now do cards for prod?"). BUILT
  Dec 11: `ROW_LOOK_SWITCH` in `RowLookSwitch.tsx` gives live Cards.
- **What arrives on its own is emailed as it arrives** (the user, Dec 3).
  A person's suggestion, a forwarded post and a newsletter's findings
  email the admins right away; only what the scheduled checks find
  (websites, Keystone-K, Google) waits for the morning email, which still
  lists newsletter findings. BUILT Dec 3 (`docs/watches.md`, "When the
  admins hear").
- **A site that refuses the reader is drawn in a browser** (the user, Nov
  29, dropping Oct's "never a way round a block"). A 401, 403 or 429 on a
  menu link or a watched listing page is drawn, by the nightly run's rules
  (nightDraw.ts). Still never: an ordering app, a "prove you're a person"
  page, a page that isn't there (404, 406, 500). Finding a menu on a website
  (findMenus) and admin Read now don't draw a refused page yet.
- **Phone home order:** trust line, search, Right now, tiles. Search stays
  right under the trust line.
- **Trust line stays two lines** ("Kept up by the community" over "155
  places · …"); the one-line version was tried and not taken (Oct 17).
- **The founders' faces are in the sheet only** (the user, Dec 14, after
  board home-faces-dec14): the home keeps "Started by two friends" with
  no faces. The sheet's initials become photos once the user sends two.
- **No "checked 3 hours ago" on the home's line.** Claude has suggested
  a when-it-was-last-checked time there three times, most recently Dec 14,
  and it was not taken. Don't suggest it again; the dates live on each
  listing.
- **Tiles: one grid, no group headings, every category** (Oct 17). Under
  headings, groups of one or two left tiles alone in a row. No "Also:" line.
- **Right now:** on a weekday, what's open in Food and Grocery (Grocery says
  how many kosher items are tracked); on Friday, the candles card with the
  eruvim's status on it and Before candles; on Shabbos, the card with the
  eruvim. An admin chooses up to three (two until Dec 13): what's open,
  the minyanim left for the next tefillah ("Mincha · 3 more today",
  board right-now-minyan-count-dec13), or the eruv. Changed Dec 13: was
  "never weekday minyanim on Philly's" (Nov 15); the user, Dec 13,
  "build it", for Food, Grocery and the minyanim.
  Its rows are 52px tall (were 44, the tap minimum, with the circles 8px
  apart; the user, Dec 13: "Yes, make them 52px").
  On a phone, an open row shows a real place's own picture, the nearest
  open one that has one, with the rest open as "+N" behind it; overnight,
  the first to open, alone; a minyan or eruv row, or a category with no
  pictures, keeps its icon (board right-now-photos-dec14, C; the user,
  Dec 14: "Yes, build C"). Built; try it on the preview and take it out
  if it feels busy. Most pictures are logos, not photographs.
  The minyan row the same since Dec 14 (the user: "Yes, next minyan's
  shul"): the next minyan's shul, the rest of that tefillah left today
  as "+N"; tomorrow's first, alone. Shuls' pictures are mostly logos too.
- **Trust sheet ("How this guide stays right"):** the idea in three lines,
  naming only the checks that ran that week, by what they check, never by
  source (Oct 23). No reading
  schedules beyond "every day" (Oct 18).
- **Search box** on the phone home is the category pages' blue-edged box.
- **Try asking is the computer's only** (the user, Dec 14: "drop on
  phone"). On a phone it drew under the box as it was tapped, a hitch
  before the search screen opened; the box now goes straight to it. A
  computer still shows the three that fit, minyan questions kept (Oct 17).
- **What changed / "what's happening in Philly"** stays off the phone home
  until the activity log has real traffic.
- **The Today home is gone** (the user, Nov 28: "I'm not sure we really
  need today with the rest of the things we have"). Its code, its switch in
  `features.ts` and its Site box were removed; Right now, the candles card
  and Shabbos shopping stay on the home. Migration 119 drops 067's
  `home_style` and `today_hidden`; 067's other column,
  `before_candle_items`, is Shabbos shopping's and stays. The user ran 067
  on live and 119 on dev and live (Nov 28), so admins can change Shabbos
  shopping's items on live now (was item 55).
- **One contact email for every community** for now: there is one
  community, all phillyjewishguide (the user, Nov 23; a rebrand later).
