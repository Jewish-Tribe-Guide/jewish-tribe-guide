# Shul rules review (item 82, Dec 2)

This review read the shul schedule and watch code as one piece: how times
are read, how they're compared with the listing, and what gets proposed.
It also answers item 31: are these patches on patches?

The bar (Nov 23): behaviour that's predictable on a website the watch has
never seen, even if it catches a little less.

Nothing in this review is built yet. Each proposal below waits for the
user's OK.

## The short answer to 31

**The week is not patches. The usual times and the side doors are.**

- **This week's times, read off a website:** one rule, written once
  (`shulTimes.ts`, from `docs/shul-watch-rebuild.md`). It's clean.
- **The usual times, read off a website:** the old pre-Nov 19 chain still
  runs. Four patches sit on top of `compareTimes`, each learned from one
  Philly shul, and two of them break the Nov 19 rule (below).
- **A newsletter, a paste, "+ Add", Add a minyan:** these still put weeks
  on a listing the old way (`applyUpdate` in `scheduleUpdate.ts`). Each
  follows its own merge rule, not the Nov 19 one. The rebuild planned to
  move them over "once the watch settled". It has settled.

## Where each rule lives today

### Reading

| Rule | Where | General? |
| --- | --- | --- |
| A calendar is read a week at a time, as that week whole | `shulPageRead.ts`, `asCalendarWeek` | Yes |
| A week given by weekday goes on the guide's Sunday–Shabbos week | `weekdaysOnGuideWeek` | Yes |
| A page's dated times become that date's week | `datedAsWeeks` | Yes |
| The same words are read the same way | `readingMemo.ts` (Nov 24) | Yes |
| A date-only line doesn't make a page new | `todaysDateLine.ts` (Nov 24) | Yes |
| A time held at another shul is left out | `heldElsewhere.ts` | Yes |
| A page the reader calls an event gives no usual times | `shulPageRead.ts` (Dec 2) | Yes |

### This week (website watch)

All in `shulTimes.ts` and `shulWeekFiling.ts`, and all general: the two
parts, picking a whole source by rank, a short source sorted against the
usual times, a highlight never removing a minyan, notes compared by their
words, the Nov 25 rules (`quotedIn`, `namedApart`, `joinEvening`,
`fridayIsShabbos`, `fridayOnItsOwn`).

### Usual times (website watch)

In `shulPageRead.ts`, applied in this order after `compareTimes`:

| Rule | Learned from | Verdict |
| --- | --- | --- |
| `keepUnread`: a time given only in words stays | general | **Keep** |
| `keepUncovered`: a minyan comes off only if the page gives that tefillah that day | Society Hill, Oct 19 | **Replace** with the part rule (P2) |
| `dropListed`: a "new" time the listing already has isn't new | Mekor, Oct 19 | **Keep the listing half, move it into `compareTimes`**; cut the half that checks dated weeks (P1) |
| `yieldToDated`: a usual time gives way to a date's time | Sons of Israel, Oct 22 | **Cut** (P1) |
| A home page leaves a usual part to the shul's schedule page | Sons of Israel, Nov 23 (`scheduleTakesPart`, in `listingPageRun.ts`) | **Fold into one pick** (P2) |
| A page that gives more of a part replaces another's waiting finding; a page over the home page always does | `fileParts`, `listingPageRun.ts` | **Fold into the same pick** (P2) |

### Weeks from somewhere other than the website watch

| Entry | How a week goes on | Rule it follows |
| --- | --- | --- |
| Website watch | `withFindings` | Nov 19: a whole part replaces; a missing day has no minyan |
| Newsletter | `applyUpdate` → `mergeReadWeek` | Oct 28: a day the read doesn't give keeps the listing's times |
| Paste box, forwarded message, "+ Add" | `applyUpdate` → `mergeSchedule` + `withoutWebsiteDays` | Oct 20: merged by name; a person's week takes the website's dates |

## What's wrong

1. **Two patches break the Nov 19 rule.** "A dated week is never compared
   with, matched to, or filled from the usual times." `yieldToDated` does
   exactly that: it holds a usual time against a date's. `dropListed`
   does too, in its second half. The case behind them was Sons of Israel's
   calendar saying 9:00 one Shabbos while its Tefillot page says 8:30.
   Today that's handled by the week: the calendar's week shows 9:00 in
   This week's box, and the usual times stay 8:30, as the Tefillot page
   says. It also makes the usual times depend on whatever week happens to
   be on the listing, which is the opposite of predictable.

2. **Friday is split four times, two different ways.** The watch says an
   early Friday Mincha (before 2 PM, at a clock time) belongs to the
   weekdays (`fridayIsShabbos`, Nov 25). The listing's display
   (`withSchedules`), the usual-times boxes (`minyanimBox.ts`) and the
   parts tally (`timesParts.ts`) say everything but Shacharis is
   Shabbos's. **This is a real bug, proved Dec 2:** a weekdays week filed
   with Friday Shacharis 7:00 AM and Mincha 1:30 PM shows only the
   Shacharis on the listing. The Mincha is dropped.

3. **"Same minyan" is written five ways.** `shulTimes.sameName` and a
   copy in `shulWeekFiling.ts` (a combined Mincha/Maariv matches either);
   `scheduleUpdate.sameName` and `shulPageRead.sameMinyanName` ("other"
   matches anything, any two evening tefillot match); `schedules.sameCrowd`;
   and `compareTimes` pairs on the exact tefillah only. So whether "Mincha
   / Kabbalat Shabbat" matches a listed Mincha/Maariv depends on which
   path read it.

4. **"Which page owns a usual part" is decided twice,** once when reading
   (`scheduleTakesPart`) and once when filing (size compare, `overHome`),
   by different tests.

5. **Three ways to put a week on a listing** (table above). A newsletter
   that leaves out Wednesday keeps the listing's Wednesday. The website
   watch reading the same thing would say "no minyan Wednesday".

6. **Dead code.** `scheduleUpdate.ts`'s website-week path
   (`postedBy: 'website'` with dated rows, `mergeReadWeek` for the
   website) is only reachable from `shulPageRead.ts`'s usual-times step
   now, which posts undated rows. Worth confirming and cutting with P3.

## Proposals, in order

Each is small, has its own tests, and is shown red against the old code.

- **P0 — One Friday rule** (fixes the bug). `fridayIsShabbos` in one
  place, used by `withSchedules`, `minyanimBox.ts` and `timesParts.ts`.
  About 30 lines. *Moves no line of the seven on its own, but it's a
  wrong answer on a listing, so do it first.*
- **P1 — Usual and dated stay apart.** Cut `yieldToDated` and
  `dropListed`'s dated half. Move `dropListed`'s season/name match into
  `compareTimes`, so the paste box gets it too. One "same minyan"
  function, in `davening.ts`, used everywhere (fixes 3). This changes an
  Oct 22 decision ("since calendar has date and 9am we go with that"):
  the 9:00 still wins, but in This week's box, not in the usual times.
- **P2 — One page per usual part.** For each usual part (weekday,
  Shabbos), the shul's page that gives it is the one that gives the most
  of it, a home page last. That one page speaks for the part, whole: a
  minyan it doesn't list is proposed as gone, and the admin approves. A
  page that isn't the pick files nothing for that part. This replaces
  `keepUncovered`, `scheduleTakesPart` and `fileParts`' replace rules.
  It's what "Usual times come from the shul's regular-schedule page" says
  (Nov 19).
- **P3 — Newsletters and pastes on the week rule.** A newsletter's or a
  person's week goes on through `withFindings`, as a whole part, like the
  website's. A newsletter already ranks first, so nothing it gives
  changes. Only its missing days do: they become "no minyan" instead of
  keeping old times. Then `mergeReadWeek`, `ownWeek`, `guideWeeks`,
  `withoutWebsiteDays` and the dated half of `applyUpdate` go. This is
  the largest step (roughly −300 lines). A paste of one day ("Mincha
  Tuesday is at 2") is not a whole part, and stays a one-day addition as
  today.

Not proposed: `GenericDirectory` and `ListingView` (split when work lands
in them), and the reader's prompt (it's general already).

## Before building, check

- P2 needs a dry run over Philly's shuls (`scripts/shul-times-dry-run.mts`)
  to see which page each one would pick, before and after.
- P3 changes what a newsletter's short week does. Check the last six
  weeks of newsletters for one that left a day out, so the user sees a
  real case before it goes live.
