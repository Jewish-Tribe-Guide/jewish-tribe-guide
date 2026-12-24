# What shipping this branch would change

Written Dec 24 for the user, who asked for it ("Yes prepare it"). It is a
list to read, not a plan to run: nothing merges, deploys or writes to
production until the user says so, each step.

Measured Dec 24 against the live site (`origin/main`, last changed Dec
11): the branch `claude/dark-mode` is **601 commits ahead and none
behind**, over 13 days. About 500 files of the site itself changed
(`src`); the rest is tests, trial scripts, exam pages and notes.

## Before anything: what needs doing first

- **No database change is needed.** The branch has one new migration
  (138, Take back). The notes say the user ran it on dev and live on
  Dec 12. Worth a look that it's there before deploying.
- **No new setting is needed** that the notes show. One new package is
  built into the site (`@napi-rs/canvas`, for reading a shul's calendar
  PDF); the host builds it as part of a deploy.
- **A pull request has never been opened** for this branch, so GitHub's
  own checks have never run on it. The suites were run on this computer
  on Dec 23 (below).

## What a visitor would see change

Nearly all of this was built Dec 12–20 from boards the user approved at
the time. It has only been seen on previews.

1. **Dark mode**, following the phone's or computer's own setting.
2. **A plainer look everywhere**: neutral greys, less blue (blue is for
   Send, main buttons and links in a sentence), labels in normal case,
   phone and website links without underlines.
3. **The phone's home**: the guide's name large, "Started by two
   friends · how we keep it current", Right now as plain rows with the
   places' own pictures, categories as a list with coloured circles.
   The row of numbers and the All places page are gone.
4. **The computer's home**: three columns, Right now in the side rail.
5. **Search takes the whole screen on a phone**, with Saved and recent
   searches, from the home and from the map.
6. **Rows in every list**: two lines, distance at the right, one fact
   per kind of place on the second line (a food place's hechsher and
   Meat/Dairy/Parve).
7. **A place opens as its own page on a phone**, and Back returns the
   list where it was. A listing's top is centred, with its short
   description under the name and a rounded-square picture.
8. **A shul's page shows one list of the next seven days**, no usual
   schedule folded under it, and no sign-up box under the times (it is
   in the tapped minyan's sheet).
9. **The minyan board**: day tabs over one week-long list, time tiles,
   Go to a time, a tapped minyan opening its day at its shul.
10. **"Checked <date>"** beside the facts, site-wide.
11. **New places say "New"; the public feed of every update is gone.**
12. **Your updates, with Take back** for something still waiting.
13. **Smaller things**: Save to contacts beside a phone number; a
    shared link's preview carries the place's answer; a sunset minyan
    time rounded to five minutes; a hospital page's nearest minyan.
14. **Fixed**: a page for a community that doesn't exist reads nothing
    (the Sentry noise of Dec 10–20); the Friday home page's 20px jump on
    a first load.

## What an admin would see change

1. **The shul watch reads differently.** It reads new words twice and
   keeps what two readings agree on, follows a few dozen new rules
   (Friday night, calendars, PDFs, bulletins, past seasons), and tells
   the admin "seen on one reading only" and "on the page, not read".
   **Philly's To do will get a batch of proposals** the first night: the
   Dec 23 dry run on live's 14 shuls would have proposed about 20 items
   across 9 shuls. Each still waits for a person.
2. **Hospitals suggested from Refuah.** A new nightly step proposes
   hospitals Refuah has near the community that the guide lacks. The
   Dec 23 dry run on Philly found 8. They arrive in To do as new places.
3. **Read now** draws a page that refuses a plain request, and the
   eruv search does too.
4. **The mikvah, events and eruv watches** each have new rules (a
   site's menu bar is no note; a person's own occasion is no event; an
   eruv page of weekly posts gives the newest post's status).
5. **Add has a box that drafts the place** (Dec 24). Give a website, a
   Maps link or a name; the place arrives in To do filled in from Google
   and its own site, with what to look at said first. Each draft asks
   Google two or three times and the AI a handful (a few cents). It
   needs `OPENAI_API_KEY` and the Google server key on live, which the
   watches already use.
6. **The watches' on/off switches move to the site owner's console**
   (Dec 24). A community's admin sees "Off" and can't switch a watch;
   you switch them at `/admin`, under each community. What's off on
   live stays off: the same markers are read.
7. **No Watches in an admin's menu** (Dec 24). Places loses its Watch
   and Source menus and gains "Not checked" and a Lists row (certifiers'
   lists and events calendars, each with Remove). Settings gains three
   lines, "How it stays current". The old Watches pages still open by
   their addresses.

## What it would cost

- **The nightly AI bill goes up**, since new words on a shul page are
  read twice. A page whose words haven't changed still costs nothing.
  Not measured on live. The Dec 23 dry run of Philly's 14 shuls used
  about 1.1 million tokens in and 0.3 million out on the cheap model,
  as one full read; a normal night reads only what changed.
- **Google**: no new nightly use that the notes show.

## What is on the branch but would not go live

These are trial scripts and measurements. Shipping the branch carries
their files along and changes nothing a visitor or admin sees:

- finding places from lists, mikvah gathering, drawing eruvs in other
  cities (the whole-listing draft, the certifier's list, logos and the
  Messianic flag are in the product since Dec 24: admin item 5);
- the exams and their saved pages (`exam/`), about 360 files.

## How sure we are

- **Run on this computer, Dec 23, on the test database:** unit 9,580
  of 9,581 (the one is untracked scratch files), browser 561 of 563
  then the two fixed and rerun, database, form and admin (70) all
  passing, cache 6 of 6 after a fix.
- **Not done:** one whole run of all six suites after the last fix;
  GitHub's checks; the reader exams after the last two days' changes
  beyond the one batch rerun Dec 23; a look by the user at the whole
  site on a preview since Dec 20.
- **Judged by Claude, not the user:** nearly all of the readers' marks
  from Dec 22 on.

## The order I'd suggest

1. Open a pull request, so GitHub's checks run. Nothing merges.
2. The user looks over the preview on a phone and a computer, in light
   and dark.
3. Decide whether the first night's proposals (about 20 for shuls, 8
   hospitals) should arrive at once, or the new watch steps be switched
   on a day after the look ships.
4. Merge. Check Sentry and the first nightly email the next morning.

## Decisions that are the user's

- Ship it all at once, or the look first and the watches' changes after.
- Whether Philly's admins should be told a batch of proposals is coming.
- When.
