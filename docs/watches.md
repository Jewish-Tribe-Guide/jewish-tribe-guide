# How the watches work

Written Nov 29 from the code (not from memory), because this was the one
part of the site that couldn't be explained in a few lines. It says how a
watch decides where it applies, what each one reads and writes, what
nothing watches, and which parts would hold up in a city we've never seen.
File and line references are to the code as of commit `6db98627`; the
rules for where a watch applies were brought up to date Dec 1 (tracker 111).

## The one idea

A watch never looks at a field's **name** or a page's **address**, and
a page has no kind (tracker 111, Dec 1). It goes by what the admin chose
when setting up a page's fields:

1. **A field's type.** Every field is one of: text, phone, long text,
   number, yes/no, choice, tags, web address, hours, minyanim, photo,
   contacts, eruv status, map line (`src/lib/categories.ts`).
2. **What a field holds**, for two that are a type plus a marker: a
   Choice field marked `holds: "hechsher"` is a hechsher (the kosher and
   menus watches), and a Contacts field marked `holds: "bikurCholim"` is
   bikur cholim help (Refuah's watch). Since Dec 1 that is one field,
   `bikur_cholim`, whose sections are Refuah's kinds of help, so a kind
   Refuah adds shows up as a new section on To do (migration 131 folds
   the old six fields into it). A watch is on or off for the whole
   community, by the site owner on the owner's console (Dec 24); there is no switch for one page (Dec 2,
   `src/lib/fieldSources.ts`).

So "Weekday time", "Davening times" or "Zmanim tefillah" are all the same
to a watch **if the field's type is minyanim**. If someone makes it a plain
text field, nothing watches it. A watch can't read a sentence as times,
and doesn't try.

The ready-made templates (`src/lib/categoryTemplates.ts`) already give
every ready-made page the field types its watches look for: a Synagogue gets a
minyanim field, a Mikvah gets women's, men's and keilim hours, Food gets
a hechsher and a dish list. A category built from a template is watched
from the first night. One built from scratch is watched only as far as
its field types allow.

## Each job: where it applies, what it reads, what it changes

Nine jobs, the rows on the Watches tab (`src/lib/watchList.ts:38`).

| Job | Applies to | Reads | Keeps current | Set up by |
| --- | --- | --- | --- | --- |
| **Basic information** (Google) | Every place matched to Google (has a Google place id), on a page with an address and no **When** field: an event happens at a place and isn't one, so Google neither checks nor looks for it (`isCategorySyncEligible`, Dec 6) | Google Places, every morning | Name, hours, phone, website, open or closed | Matching on Add, or Find it on Google |
| **Basic information** (its own website) | Places whose category has phone, email or plain hours, **except** pages with minyanim, named hours or bikur cholim fields, which have jobs of their own (`hoursJob.ts`) | The place's website | Hours, phone, email, **only what Google doesn't have** | Automatic: added when a website has something Google lacks, removed when Google has it all (`hoursJob.ts:260`) |
| **Minyan times** | Any category with a **minyanim**-type field (`listingPageWatch.ts:68`) | The shul's schedule page, or its emails | Usual weekday times, usual Shabbos, this week's schedule | Automatic page search from the website, or an admin gives the page; emails from a sender the admin names |
| **Menus** | Categories whose item list is worded as **dishes** (a tags field shown as a count, noun "dish") (`menuLink.ts:24`) | The menu link, or the page a reading found the menu on | New dishes, and listed dishes no longer on a menu read whole (text or PDF, not photos), waiting on Main dishes; nothing is taken off without an admin | Automatic once the place has a menu link |
| **Kosher certification** | Pages with a **hechsher** field (`hechsherFieldOf`); with two (Food, and a page of shops that has one, Dec 24), a shop goes on the page of shops and anything else on the other (`hechsherPage`) | Any list of places an admin gives in the Add box (`placeListWatch.ts`, `placeListRun.ts`), Keystone-K's, KCL's and Mekor's included: until Dec 30 those three each had a nightly reader written for it, and all three now run on the one list reader (on live since Dec 28 to 29). A list's page is fingerprinted each night and read by the AI (`readPlaceList`) only when its words change, a night's read for each piece of a long list | The hechsher field, and new places on a list (the three known lists: to the `restaurant` page for now; a given list: to the first shown page with a hechsher field). A given list sends To do a draft for each place on it the guide lacks (at most 10 a night, their own sites unread; the rest the next night) and one card for each place that says its certifier and is no longer on it, to take the certifier off or keep it. A reading that wasn't whole, or that gave a name the page's words don't have, never says a place left; nor one where over half its places look gone at once (the page changed). One not whole is read once more the next night, then waits for the page to change | Code for each of the three (below); any other list by giving its address in the Add box, which names it for its certifier and adds the certifier to the hechsher field's choices. It shows in Places under Lists, with Remove  **Since Dec 25–26, on dev, all three of Philly's lists run on that one reader** (`docs/design.md`; `placeIdentity.ts` says which place a row is; `listHandRules.ts` holds its rules written by hand): a list may name a certifier for each place (Mekor's), be a file behind a link, or be bare names that only confirm (KCL's). Live's three still run on the readers written for them until their rows are moved. |
| **Lists of places** that aren't a certifier's (a federation's shuls, a page of mikvahs; since Jan 2) | Any page of the guide shown to visitors, but events (`listPageChoices`) | The same reader and nightly run as a certifier's list (`placeListRun.ts`, `of: 'places'`), told what the list is of. That is asked once, when it's given (`readListOf`) | New places, each to To do on the page it is for (`readListPages`, by the admin's own page names); a guide place that was on it and isn't now, as a removal to approve. Nothing about anyone's certifier. Places for none of the pages, and ones over 30 miles away, are named under the list and not added | An admin gives the list in the Add box; kept as a `directory list` watch, shown in Settings, under Lists |
| **Mikvah hours** | Categories with **hours** fields other than the plain "Hours" (women's, men's, keilim) | The mikvah's page | Those hours, and each section's notes ("by appointment"); a section's notes come from the page that gives its hours, and from another page only when none of the place's pages does (Dec 21) | Automatic page search, or an admin gives the page |
| **Bikkur Cholim details** | Pages with **bikur cholim** contacts fields (`hasBikurCholim`) | The hospital's page on Refuah | The contacts boxes, and (since Dec 23, on this branch) hospitals Refuah has near the community that the guide lacks, each sent to the admin as a new hospital with Refuah's help for it and Google's place (`refuahSuggestRun.ts`; a few a night, never one suggested before) | Automatic: matched to the nearest Refuah page each day, when the names are one hospital's as well (`refuahMatchRun.ts`, `sameHospitalName`); a hospital next door under another name waits. Shown in Settings, under Lists, as "Refuah", marked "Comes with the site" and with no Remove (Jan 2); not shown while this job is off |
| **Eruv status and map** | Listings on a page with a **Status**-type field (`statusPages`), whatever the page is called | The listing's status page or emails; its map file each night | Up or down, and its Map line; turned off on Watches, or per page on the Status or Map field, none of them is read | An admin gives the page or sender |
| **Events** | The first shown page with a **When**-type field (`eventsPageOf`); runs only while there is one. A calendar given to the Add box where that page is hidden switches it on (Dec 25) | Calendars and events pages the admin adds on the job page, the watch's own, not a place's (a shul's, a school's, a city's); by code first: an iCal feed the page links or embeds, else the page's own events (`eventsRun.ts`); else a page of words with written dates is drawn in a browser and read by the AI, only when its words change (or on Check now), one AI read from the nightly budget. The AI copies each event's name, day as written and times; our code works out the date, and only a written month and day count (`eventsPageReader.ts`, Dec 8). An event the AI left out is never filed as gone | Nothing on its own: a new event, one whose time moved, and one gone from its calendar each go to To do. Left out: services, minyanim, anything every week (classes too), members-only events and days the place is closed ("Building Closed", Dec 8) (`eventsWatch.ts`). The host is the one place whose website is the source's site; its address is the event's, as calendars give none. The event's own page goes in the Events page's one link-type field (Event page), never the calendar page itself; a new or changed one waits in To do as "Its event page has a change" (Dec 8) | An admin, "+ Add a source": a page, or a newsletter's email address (an events-only newsletter, or a shul's with its events turned back on). Each newsletter read for events is listed among the sources, ✕ turning off its events only (Dec 7). A shul's newsletter and a post sent with "+ Add" propose one-time events too (`messageEvents.ts`, Dec 7): the AI copies the day as written and our code works out the date; same rules, and none twice (a source skips any event waiting in To do but its own with the same name and day). One that may be the same as a listed or waiting one (same day, and the same host or a close name, unless both starts are over an hour apart) is filed with a flag for the admin, never skipped (`maySameEventAs`) |
| **Broken links** | Every link no other job reads | Opens it every Sunday | Nothing; a dead link goes to To do | Automatic |

What every job has in common:

- **Read cheaply, read with AI only on a change.** The page's words are
  fingerprinted each morning for nothing; the AI reads only a page whose
  words changed (`listingPageWatch.ts`, `menuWatch.ts`). A capped number
  of AI reads per night; past the cap, the rest wait for the next night.
  A shul's page that could give a time by date (a calendar, a file,
  pictures, or words naming a day still to come, `pageDates.ts`) is also
  read when a new week comes into view; a page of usual times only is
  read when its words change and not before (Dec 28).
  A reader that has been fixed reads its pages once more: each of the
  list reader, a shul page's and a place page's has a number that is part
  of its pages' fingerprints (`readerVersion.ts`, Dec 28), raised on
  purpose with a fix that changes what a reading files. Menus, events
  and the other readers have none yet.
  A page drawn in a browser, or one that turns its reviews (Mike's), reads
  as changed every night. So a menu re-read keeps any dish the last
  reading quoted whose words are still on the page (`keepStillOnPage`,
  Dec 2): the AI names a few different dishes each time, and a night it
  left one out used to replace the reading that had it.
- **A person approves every change.** What differs goes to To do as a
  suggestion; nothing writes to a listing on its own except Google's own
  fields, which Google keeps.
- **Agreement dates it.** A page that agrees with the listing stamps
  "checked <date>, from their website", so a visitor sees it's current.
- **An approved change dates the boxes it changed, by its source** (Dec
  6). Approving a source's suggestion as it came dates each box holding
  a field the source gave ("Confirmed by BZBI, Dec 6"), worked out from
  the category's fields (`boxesGiven`), so it holds for any watch and
  any category. An admin's own edit before approving dates it as theirs.
  About isn't dated by a source: no watch reads descriptions.
- **A shul's times come one way, from wherever they're read.** The
  website's pages, the shul's newsletter, and what a person sends ("+ Add",
  a forwarded post, the paste box) all go through `shulTimes.ts`: a part
  of the week (Shabbos, or the weekdays) a source gives whole is that
  week's, and a day it leaves out has no minyan; a time or two goes to an
  admin as a question; a newsletter never changes the usual times (item
  82, Dec 3).
- **A newsletter links itself to its place** (Dec 24). A newsletter from
  a sender nobody has linked is linked, without a question in To do, when
  its address is at exactly one place's own website: the same host,
  "www." or not (`ownSitePlace` in `newsletter.ts`, `linkItself` in
  `newsletterRun.ts`), and the receiving server found that domain really
  sent it (`emailAuth.ts`). That email is then read for the place. Never
  by a mail provider's address (Gmail, Outlook), a mailing service's or a
  host many places share; two places on one site, or none, is no link.
  Otherwise it waits in To do with a guess, as before. A place of any
  kind, in any community. For a place with a Status-type field (an eruv)
  the sender becomes where its status comes from, as "Link it" on its
  listing does, and that email is read for the status, which goes live as
  any status email does (the user, Dec 24: "eruv should do it like any
  other category"); only when nothing gives its status yet, by page or
  email. What the email says still waits in To do. It
  shows on the place like one an admin linked, and is stopped there the
  same way. A sender an admin answered about is never linked this way: a
  place's, events only and ignored are left alone, and one taken off (a status email
  emptied on its listing too) or put back in To do is marked (`answered`
  on its watch) and asks again at its next email.
- **A shul's Shabbos is read again on Friday afternoon.** Every hour from
  noon until an hour before candle lighting, local, a shul with no
  Shabbos for this week yet is read again, if its own pages gave one
  before and none waits in To do (`shabbosReread.ts`,
  `/api/cron/shabbos-times`, Dec 4). Off with Minyan times. A shul whose
  Shabbos comes only by newsletter isn't read.
- **An email is answered before it's read** (Dec 28). Resend hands each
  email to `/api/inbound/email` and waits only seconds; a newsletter's
  read can take longer. The route answers within 5 seconds and finishes
  the read afterwards. Each night a newsletter's check fails with "the
  webhook at Resend is switched off" while it is
  (`receivingSwitchedOff`). The check reads no email itself: for a day
  (Dec 28) it read each sender's latest when the guide hadn't, the five
  reads held the night's run to its limit, and none finished. A newsletter warns after 15
  days without one, not 30.
- **An email that came is kept until it's read** (Jan 1,
  `unreadEmail.ts`). Before its read starts it goes on its sender's watch
  (`lastCheck.unreadEmails`), and comes off when it's read. A read is
  stopped at 4 minutes, with the step it was on. `/api/cron/retry-emails`
  (hourly, `emailRetryRun.ts`) reads again what's still there, one at a
  time, up to 4 tries; one that had begun to file its suggestions isn't
  retried, since they could be filed twice. The night's check says "An
  email came Dec 31 but wasn’t read: …", and To do says "Their email
  couldn’t be read", with Read it again, once the tries are spent.
- **A community's admin has no Watches tab** (Dec 24). The pages below
  still open by address. A certifier's list or an events calendar is
  added and removed in Settings, under Lists.
- **Each job has one switch, and it is the site owner's** (Dec 24): on
  the owner's console (`/admin`), under each community's Watches. A
  community's admin sees "Off" and has no switch; a late or failed run
  is not said on their screens (the owner hears by the nightly email).
  Off means it reads nothing, and its places
  say so only when one is opened (Places' Not checked filter went Jan 2).

## When the admins hear

Decided Dec 3. What arrives on its own is emailed to the admins as it
arrives: a person's suggestion, a forwarded post, and a newsletter's
findings (`receiveNewsletter` with `tellAdmins`, set by
`/api/inbound/email`). What the scheduled checks find (websites,
Keystone-K, Google, the monthly look again) waits for the morning email,
except a Shabbos found on Friday afternoon's re-read, which is emailed at
once (`shabbosRereadRun.ts`): Shabbos is hours off
(`nightlyEmail.ts`), which still lists newsletter findings under what's
waiting. An admin's own Read now emails no one.

## The previews' watches run outside Next

The dev project's watches run from `scripts/run-test-watches.mts`
(`.github/workflows/test-watches.yml`), not inside Next, so a `'use
cache'` read throws there ("cacheTag() is only available…"). Code the
runner reaches reads communities with `readCommunity`/`readCommunities`.
From Dec 6 to Dec 7 the website watches and the events watch on dev all
failed that way; `src/test/watchRunnerUncached.test.ts` now fails on a
cached community read anywhere the runner reaches.

## What nothing watches, and nothing says so

This is the biggest gap, and it's quiet.

Coverage (`src/lib/fieldCoverage.ts`; Places had a "Not checked" filter by
it until Jan 2, and nothing lists those places now) only knows about a fixed set
of things that go out of date: **minyan times, hours, phone,
website, email, hechsher, menu, hospital contacts.** Anything else on a
listing is neither watched nor counted as unwatched:

- a choice or yes/no field (a shul's mechitza, a hotel's Shabbos
  elevator, a grocery's "has a bakery"),
- a grocery's kosher items (a tags field that isn't dishes),
- a number, a text field, anything on a Plain category,
- the address (never checked, on purpose).
- an event's When and Hosted by, for an event no source lists (Dec 6):
  the events watch proposes and moves only what its sources' calendars
  have; one added through Add or Places is nobody's to check.

So if a new community adds a field, the site never says "nothing keeps
this current". That was a fair choice while every field was one we'd
thought about, since most such fields rarely change. It stops being safe
as admins add their own.

## A new community's first night

Since Dec 31 making a community starts the finder (`cityFinder.ts`): shuls,
food from a certifier's or shul's kosher page, mikvahs and Refuah's
hospitals are drafted into set-up's "Add places", and a kosher page it read
is kept as a list. None of it is on the guide until the admin adds it.

What a city we've never seen would get, if its admin pastes in shuls,
food and mikvahs from the templates:

- **Works with no setup:** Google for every place it matches; the website
  read for what Google lacks; a shul's schedule page searched for from its
  website; menus once a menu link exists; mikvah pages; Refuah's hospitals
  (if Refuah covers the city); broken links.
- **Needs the admin:** eruv pages, and an eruv's sender when its address isn't at the eruv's own website; signing up to a
  newsletter, and saying whose it is when its address isn't at the
  place's own website (since Dec 24 one that is links itself; else, since
  Dec 7, a new sender waits in To do for its place, or events only); a page the automatic search didn't find.
- **A newsletter is found, and a person signs up** (since Jan 2). A place
  with a minyanim field and a website, where nothing gives its week, has its
  site looked at for a sign-up form in Look again's night
  (`newsletterSignUp.ts`, `newsletterOffer.ts`). To do offers it. It can't
  say a place has none: some show no form. One signed up for that
  hasn't come in two weeks is said in To do (Jan 2, `newsletterOffers`).
- **Kosher lists: works once the admin gives the list** (since Dec 24).
  The Add box takes a page for a list when it gives 8 or more street
  addresses, or names 12 or more places a line each with Meat, Dairy or
  Parve beside the name (`looksLikeList`; a list of names and towns
  with neither is still taken for one place).
  A list that isn't a certifier's works the same way since Jan 2 (the
  table above). What it can't do: say a place left when its name is still
  somewhere on the page, or when more than half the list went at once.
  A certifier's list given in the Add box is kept (Settings, under Lists)
  and read by the AI the day it's given and on any night its words
  change (`placeListRun.ts`): a place that joined it arrives in To do as
  a draft, and a place in the guide that says its certifier and is no
  longer on it gets a card to take the certifier off or keep it. No
  agency or page is named in that code: whose list it is comes from the
  watch, and where its places go from the hechsher field. Where a list
  says Meat, Dairy or Parve of a place and the guide says another, it
  files a card to change it (Dec 30; where the guide says nothing, a card
  to set it, as before). A place can be several ("Deli – Glatt Kosher /
  Bakery – Pareve" is Meat and Parve): it is given each the list names,
  where the page's field holds several, and only when the AI and the
  page's own words for the place name the same ones. Glatt counts as
  Meat. No card where the guide already says every one the list does. What it doesn't do: notice a
  place that's on the list under a quite different name (the card says
  to check). Keystone-K's, KCL's and Mekor's lists are read by it too
  (Dec 30: the nightly readers written for their pages are deleted). The
  admin's Kosher certification page and Add's "is it on a list" read the
  same record (Dec 30): the places each list's last read kept on its
  watch, compared the way the night's read compares them
  (`/api/admin/watches/kosher`, `kosherJob.ts`, `readNow.ts`), for any
  community's lists. No code names a list or a certifier now; a list's
  card is known by how its watch signs it. Not yet tried on a real list night
  after night: the reader's score on lists is from the Dec 21-23 trials,
  on a single reading each.
- **Unknown:** how well the shul reader does on sites it has never seen.
  See below.

## How much is general, and how much is Philly

Three layers, from sound to unproven:

**1. Where a watch applies: general.** Field types and markers, no
category names or kinds, no field names except the plain `hours` key
(which every template uses), and, until migrations 127 and 128 run on
live, the hechsher's `kosherCert` and the six bikur cholim keys. A search of the watch code
for a category address turns up nothing. This part was rebuilt for other
communities on Nov 22 (item 68).

**2. The sources: some general, some written for Philly.**
Google, a place's own website, emails, Refuah and broken links work for
any city. Every kosher list is read by the one list reader, and the admin's Kosher
certification page reads its record (Dec 30): no code is for an agency. The
eruv reader is general in shape, but every eruv it has read is Philly's.

**3. How well a page is read: tuned on Philly.**
The shul times code is where the dated fixes are: about 30 across
`schedules.ts` and `scheduleUpdate.ts`, more in the mikvah and page
readers. None names a shul: each turned one site's quirk into a general
rule ("a date-only line doesn't make a page new", "a week read mid-week is
compared with the week we hold"). But every rule was learned from about 30
Philly sites, so they are general in form and untested beyond them. This
is item 82 (review it as one piece) and item 86 (a second city for two
weeks).

## What would close the gaps (not decided)

Recommendations only; none is built, and none is on the tracker yet.

1. **Say what nothing keeps current.** Coverage should
   cover every field a person typed, not a fixed list, with a way to mark
   a field "rarely changes" (a mechitza). Moves the trust line: the admin
   sees every fact without a source.
2. **Steer times into the right field.** When an admin makes a field
   with "time", "minyan" or "davening" in its name on a Shuls category,
   offer the minyanim type. Small; closes the "Weekday time" case.
3. **Kosher lists an admin can add.** One general list reader (a page of
   places and their hechsher, read by the AI on a change and matched by
   name and address), with the three Philly readers kept as they are, and
   new places filed into the community's own Food page. Needed before 86.
4. **Item 82 and 86 as planned.** The review makes the shul rules
   readable as a short list; the rehearsal shows which ones fail.

The order I'd go in: 2 (an afternoon), 1 (a few days, needs a drawing),
then 82, then 3 as part of preparing 86.
