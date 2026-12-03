# Shul rules review: taking out the old path (item 82, Dec 2)

Shul times reach a listing by two paths. The new one was built Nov 19
from the rule (`docs/shul-watch-rebuild.md`). The old one was meant to be
deleted at the switch (that doc's step 6: "Delete the old pieces in the
same PR"). Only the website's weeks moved, so both paths still run. This
review is how to finish the job, plus one bug found on the way.

It also answers 31, "patches on patches?": the new path isn't patches.
The old path is, and most of the special cases live there.

The bar (Nov 23): behaviour that's predictable on a website the watch has
never seen, even if it catches a little less.

All five steps are built (Dec 2–3). The user OK'd 3–5 to run straight
through (Dec 2). Only the new path is left.

## The two paths (before Dec 3)

Both start with the same AI read of the text (`readRegular`). They differ
in what they do with it.

**New path:** `shulTimes.ts` → `shulWeekFiling.ts`. A week has two parts,
Shabbos and the weekdays. A part comes only from a source that gives it
whole, picked newsletter, calendar, schedule page, then other page. A day
missing from that part has no minyan. A part the source doesn't give is
left alone.

Used by one thing: the morning website watch, for **this week's** times.

**Old path:** `readShulWeek` (`shulWeekReading.ts`) → `applyUpdate`
(`scheduleUpdate.ts`). Weeks are merged into the listing day by day, and
usual times are checked through a chain of patches.

Used by everything else:

| What | File | What the old path does |
| --- | --- | --- |
| A shul's newsletter | `newsletterRun.ts` | A day the newsletter leaves out keeps the times we had (`mergeReadWeek`). **Moved Dec 3 (step 4)** |
| "+ Add" and forwarded posts | `messageFiling.ts` | Merged by name; a person's week takes over the website's dates (`withoutWebsiteDays`). **Moved Dec 3 (step 5)** |
| The paste box, Add a minyan | `/api/resource/[id]/times`, `/api/schedule/read` | Same as "+ Add". **Moved Dec 3 (step 5)** |
| The website watch's **usual times** | `shulPageRead.ts` | `compareTimes`, then `keepUnread`, `keepUncovered`, `dropListed`, `yieldToDated`, then `applyUpdate` |

So the same text can be filed differently depending on how it arrived.
A newsletter that leaves out Wednesday keeps the old Wednesday; the same
schedule on the shul's website says there's no minyan Wednesday.

## The old patches, and what happens to each

| Patch | Learned from | What happens |
| --- | --- | --- |
| `keepUnread`: a time the page gives only in words stays | general | **Keeps**, it's general |
| `keepUncovered`: a minyan comes off only if the page gives that tefillah that day | Society Hill, Oct 19 | **Gone** (step 3), replaced by "the page speaks for the whole part" |
| `dropListed`: a "new" time already on the listing isn't new | Mekor, Oct 19 | **The listing half moves into `compareTimes`**, so the paste box gets it too. The half that checks this week's schedule **goes** |
| `yieldToDated`: a usual time gives way to a date's time | Sons of Israel, Oct 22 | **Goes** |
| `scheduleTakesPart`: a home page leaves a usual part to the shul's schedule page | Sons of Israel, Nov 23 | **Gone** (step 3), folded into `speaksFor` |
| `fileParts`' replace rules (a page giving more of a part, or any page over the home page, replaces a waiting finding) | `listingPageRun.ts` | **Gone** (step 3): only the page that speaks for a part gets to file it, so it replaces what waits |
| `mergeReadWeek`, `ownWeek`, `guideWeeks`, `withoutWebsiteDays`, `datesHeldOverWebsite` | Oct 20–28 | **Gone** (step 5) |
| `readShulWeek`, `datedAsWeeks`, `weekdaysOnGuideWeek` | Oct–Nov | **Gone** (step 5): `readShulUpdate` reads a person's text; `weekdaysOnGuideWeek` stays, for the website's weeks |

What stays in `scheduleUpdate.ts`: `compareTimes` (the before-and-after
of usual times), `sameTime`, `cleanUpdate`, and `mergeSchedule`, which
the Yom Tov schedule route still uses.

### Two patches break the Nov 19 rule outright

"A dated week is never compared with, matched to, or filled from the
usual times." `yieldToDated` holds a usual time up against a date's time,
and `dropListed`'s second half checks new usual times against this week's
schedule. Their case was Sons of Israel's calendar saying 9:00 one Shabbos
while its Tefillot page says 8:30. On the new path, the 9:00 goes in This
week's box and the usual times stay 8:30, as the Tefillot page says. **This
changes the Oct 22 decision** ("since calendar has date and 9am we go with
that"): the 9:00 still wins for that week, but it no longer touches the
usual times.

## A bug found on the way: Friday

**Fixed Dec 2 (step 1).** Friday was split between the weekdays and
Shabbos in several places, and they disagreed:

- `shulTimes.fridayIsShabbos` (the new path, Nov 25): Shacharis is the
  weekdays', and so is a Mincha at a clock time before 2 PM.
- `withSchedules` in `schedules.ts` (what a listing shows),
  `minyanimBox.ts` and `timesParts.rowPart`: everything but Shacharis is
  Shabbos's.

Proved Dec 2: a weekdays week filed with Friday Shacharis 7:00 AM and
Mincha 1:30 PM shows only the Shacharis on the listing. The Mincha is
filed and then dropped. This is a fix on its own, not part of the old
path.

Now `fridayIsShabbos` and `isShabbosDay` live in `davening.ts`, and every
split asks them: the listing's weeks (`schedules.ts`), the usual boxes
(`minyanimBox.ts`, `scheduleUpdate.ts`), Reads' parts (`timesParts.ts`),
the box editor, the Shabbos lines and weekday table, and a Shabbos-only
shul's row. `fridayRule.test.ts` fails on a split by Shacharis alone
anywhere else.

## "Same minyan" is written five ways

`shulTimes.sameName` and a copy in `shulWeekFiling.ts`;
`scheduleUpdate.sameName` and `shulPageRead.sameMinyanName` (the same
code twice); `schedules.sameCrowd`; and `compareTimes` matching on the
exact tefillah. So whether "Mincha / Kabbalat Shabbat" matches a listed
Mincha/Maariv depends on the path. One function in `davening.ts`, used by
all of them, goes with step 2.

**Built Dec 3.** `sameMinyan` in `davening.ts`: the same tefillah, or two
evening ones where one is Mincha/Maariv or Kabbalas Shabbos. Mincha alone
isn't Maariv alone, and "other" is only "other" (the old path's copies
let it match anything, so an unnamed 10 AM matched a listed Shacharis; it
now comes to an admin as new). Every copy and `sameCrowd` are gone.

## The order

Each step is small, has its own tests shown red against the old code, and
is pushed before the next.

1. **One Friday rule.** Built Dec 2. `fridayIsShabbos` in one place,
   used by every split. Fixes the bug.
2. **Usual and dated stay apart.** Built Dec 3. `yieldToDated` and
   `dropListed` are gone, and the "date wins" note with them. A usual
   time the listing already has (another season's, or named another
   way) is dropped inside `compareTimes` (`alreadyListed`), so the paste
   box gets it too, and the listed minyan it matched stays rather than
   coming off. One `sameMinyan`.
3. **One page per usual part.** For each usual part (weekday, Shabbos),
   the shul's page that gives the most of it speaks for it, a home page
   last. It speaks for the whole part: a minyan it doesn't list is
   proposed as gone, and an admin approves. Other pages file nothing for
   that part. Replaces `keepUncovered`, `scheduleTakesPart` and
   `fileParts`' replace rules. This is what "usual times come from the
   shul's regular-schedule page" (Nov 19) says.
   **Built Dec 3.** `speaksFor` (`timesParts.ts`): of the pages that
   gave a part on their last read, one that isn't the home page first,
   then the most of it, then the first by address. That page's usual
   read is compared as complete for its parts (`compareTimes` with
   `parts`), so a minyan it doesn't give is proposed gone; any other
   page's note says "Shabbos times are left to …". Admin's Reads
   (`partPages`) names the same page. One more fix on the way: a usual
   time a page gives for the other season only ("Winter: Mincha 4:15")
   no longer takes this season's Mincha off (`compareTimes` keeps it),
   which `keepUncovered` used to catch for the watch and nothing caught
   for the paste box.
   Dry run Dec 3 over Philly's 14 watched shuls (read only): one new
   finding the old path held back. B'nai Abraham's minyans page gives
   weekday Shacharis and Friday night only, so it proposes their
   "Call to Confirm" weekday Mincha/Maariv and the Shabbos Mincha/Maariv
   gone; `keepUncovered` kept them because the page never names Mincha
   those days. An admin decides. Three shuls' pages couldn't be fetched
   from this machine (406/403), as before.
4. **Newsletters onto the new path.** A newsletter's week goes through
   `withFindings` as a whole part, as the website's does. It already ranks
   first, so what it gives doesn't change. What it leaves out does: a
   missing day in a part it gives becomes "no minyan" instead of keeping
   the old times.
   **Built Dec 3.** `readShulText` (`shulWeekReading.ts`) reads it as
   the website's pages are read (shape, heading, what it cancels), and
   `newsletterWeeks` (`shulWeekFiling.ts`) turns it into weeks: the week
   it was sent for, Sunday to Shabbos (the next one once Shabbos is over),
   plus a week of its own for each later week it names dates in. Each
   goes through `weekFrom` and `withFindings`, as the website's do, and is
   filed as This week's part. What changes, besides the missing day:
   - A newsletter never changes the usual times. One that gave times
     without dates used to be compared with them and could change them.
   - Its week takes the place of any week already held for the part,
     whoever posted it, rather than being merged in day by day.
   - A week that differs only in a note, or only on days gone by, files
     nothing (`weekChangesTimes`), as the website's doesn't.
   - A time or two it mentions (a highlight) is checked against the usual
     times and takes nothing off.
   `timesWereRead` went with it (no times read now simply files nothing).
   Looked back over Oct 20 – Dec 3 first, as planned: no newsletter
   schedule left a day out. The weeks with days missing were one-item
   mentions an admin had already rejected (the Shtiebel Oct 28, BZBI
   Nov 10, Society Hill Nov 9) or the website's own weeks. So nothing
   already filed would have come out differently.
5. **"+ Add", forwarded posts, the paste box and Add a minyan onto the new
   path.** A person's whole week is a whole part. One day ("Mincha
   Tuesday is at 2") isn't, so it's sorted against the usual times and
   goes to an admin, as the new path already does with a short source.
   Then the old week code goes (the table above). Likely the largest
   step, a few hundred lines out.
   **Built Dec 3.** `withPersonsTimes` (`shulWeekFiling.ts`): the usual
   times a person changed go through the trimmed `applyUpdate` (usual
   times only now); their dated times become a source of their own,
   filed through `weekFrom` and `withFindings` for each week they touch,
   as a newsletter's are. `readShulUpdate` replaces `readShulWeek`. What
   changes:
   - Their whole week takes the place of the week held for the part,
     whoever posted it, every day of it; a day it leaves out is no
     minyan.
   - A time or two isn't a week: it goes to an admin as a question
     ("Read as a highlight"), and the rest of the held week stays. Before,
     a held week's other days could be taken off (a bug, fixed here).
   - A time or two that only agrees with the usual times files nothing,
     and the paste box says there's nothing to change. A whole week the
     same as the usual times is still filed as that week's schedule (the
     Oct 23 call stands for a whole week).
   - A one-off in a schedule (Thanksgiving in a winter schedule) is a
     question for that week, not an "add" schedule of its own.
   - Sign-up ("only if enough sign up") and the group link a week's own
     text gives now carry through the new path, for the website's weeks
     too; before, only the old path kept them.

## Before building

- Step 3: a dry run over Philly's shuls (`scripts/shul-times-dry-run.mts`)
  showing which page each would pick, before and after.
- Step 4: look through the last six weeks of newsletters for one that left
  a day out, so the user sees a real case before it changes.
- `docs/shul-watch-rebuild.md` step 6 and `docs/watches.md` get updated in
  the same PR as steps 4 and 5.

Not part of this: `GenericDirectory` and `ListingView` (split when work
lands in them), and the reader's prompt (it's general already).
