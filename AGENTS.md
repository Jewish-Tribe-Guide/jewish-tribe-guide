<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# What's outstanding

`docs/where-things-stand.md` is the running list of open work, decisions
waiting on the user, and what's already decided. Read it before picking up
redesign work, and update it in the same commit as anything that changes it. Finished work is in `docs/history.md`
(moved out Nov 21): look there for why something was built the way it was.

# Local admin access

Default to the **local** admin console (`npm run dev`, then `http://localhost:3000/philly/admin?devToken=<DEV_ADMIN_BYPASS_SECRET>`) instead of the deployed one — the secret is in `.env.local` as `DEV_ADMIN_BYPASS_SECRET`. This hits `/api/admin/dev-login`, which signs you in instantly and works only when `NODE_ENV !== 'production'` (so it's a no-op against a real deployment — see that route's own comments). No magic-link email needed. `/admin` (no community segment, `?devToken=` works there too) is a different, standalone page — the superadmin console (`src/app/admin/page.tsx`), gated by the global `SUPERADMIN_EMAILS` list rather than any one community's `admin_email` — for cross-community actions like creating a new community. It no longer redirects to `/philly/admin`.

# A screen of its own is an entry in the browser's history

Anything an admin (or a visitor) would call "a new page" has to be one to
the browser: its own address, so Back, Forward and a reload land on it. A
screen that is only React state looks fine when clicked through and breaks
the moment someone uses the browser's own buttons, and the user has hit
that in more than one place (Nov 9: "I feel like that issue keeps
happening in other contexts").

- Put the screen in the address (a path, or a query parameter as
  `src/lib/editorScreenUrl.ts` does), read it on mount and on `popstate`.
  A step inside a place (a row, a minyan in it, a source's Change) uses
  `useStepsInAddress` (`src/components/admin/useStepsInAddress.ts`): the
  screen keeps its own state and says where it is as a path; the hook
  writes it, and asks the screen to reopen it on Back, Forward or a
  reload. One screen is one path level: a level for something already
  showing is an entry Back seems to skip.
- Write it through Next's router (`router.push`/`replace`), never
  `history.pushState`. An entry written behind the router's back carries
  the router's copy of the page before it, and after a reload, Back to it
  from another page changes the address and draws nothing.
- A `replaceState` that must change the address without a navigation
  passes state *without* Next's `__NA` key. Next's patched
  `replaceState` treats a call carrying it (as `window.history.state`
  does) as its own and leaves its router on the old address, which its
  next commit writes back (Nov 17, Back from a listing's own page).
- `router.push` writes the entry only once its navigation lands, and
  drops one a quicker click overtakes. Queue the moves
  (`src/components/admin/useScreenHistory.ts`).
- A `popstate` listener added in an effect runs after Next's, capture or
  not: Chrome runs window listeners in the order they were added, and the
  router adds its own in an effect that runs after every effect beneath
  it. Only module code gets in first (`src/lib/backGuard.ts`, loaded from
  the root layout). jsdom runs capture listeners first, so a unit test
  can't show this; prove it in a real browser
  (`e2e-admin-write/editor-screens.spec.ts`).

# Never write to production without being told to, every time

`.env.local` carries `PROD_SUPABASE_URL` and `PROD_SUPABASE_READ_KEY`, a
read-only key (role `site_reader`, migration 134, made by
`scripts/mint-read-key.mjs`), so `sync-dev-from-prod`, backups and every
`--prod` dry run can READ production and nothing else. Live's gateway
refuses a key it didn't issue as `apikey`, so a script calls
`readLiveWithReadKey()` (`scripts/liveReadKey.mjs`), which sends the read key as
the bearer beside live's public anon key (`PROD_SUPABASE_ANON_KEY`);
`liveReadKey.test.ts` fails on a script that reads live without it. The
read key can't have the API's own table list or the storage tables there,
so `backup.mjs` lists both through migration 135's functions. The write key,
`PROD_SUPABASE_SERVICE_ROLE_KEY`, is not kept there: a script's `--prod
--apply` refuses without it. It waits in the owner's Mac Keychain
(`jtg-prod-write`, stored with `-T ""`, so `liveWriteKey()` in
`scripts/liveWriteKey.mjs` makes macOS ask them Allow on every read; Dec 7),
or the owner gives it on the command line for that one approved run. Use
the secret key (`sb_secret_…`): a pasted legacy JWT came across cut off.
Ask before running anything that reads it, and say an Allow box is coming.
`src/test/prodKeys.test.ts` fails if a script asks for it outside
`--apply`. If you ever find the write key in `.env.local` anyway, nothing
technical stops it being used.

So the rule is behavioural, and it is absolute: **do not write to production
without an explicit go-ahead in the same exchange.** That covers running a
migration script with `--prod --apply`, editing rows through the Supabase
client, and any "while I'm here" follow-up to a write that was approved
earlier. Approval is per-action, never standing. Show the dry run, say plainly
what will change, and wait.

Reversibility is not authorisation. Taking a backup first is right and does not
substitute for asking — that mistake has already been made here: a category
colour rewrite and three edits to the live privacy policy went out on inferred
intent because a backup existed and the change looked obviously wanted.

Two failure modes worth naming, both of which have happened:

- **Ordering.** Content written for code that hasn't deployed yet renders as
  raw markup on the live site. Deploy first, verify, then migrate the content.
- **Invalidation.** A write made straight to the database bypasses the cache
  invalidation every admin save performs, so the site keeps serving the old
  copy for a day and it looks like the write silently failed. Redeploy, or
  `POST /api/admin/revalidate`.

Reads are fine. Dry runs are fine. The moment it writes, ask.

# Tests

```bash
npm test                    # unit — pure logic, fast, run constantly
npm run test:e2e            # end-to-end — builds and starts the app, ~1 min
npm run test:integration    # store-level reads/writes against a disposable test Supabase project
npm run test:cache-roundtrip  # proves an admin save actually reaches the cached page (e2e-cache/)
npm run test:form-roundtrip   # fills in and submits a real intake wizard (e2e-form/)
npm run test:admin-write      # signs in and drives /admin for real: approve/reject, category/form CRUD (e2e-admin-write/)
npm run test:all            # unit + e2e only — the four suites above need `npm run test:db` first and run separately/in CI
npm run test:e2e:seed       # e2e on the local seeded database, as CI's shards run it (starts and seeds it; extra args go to Playwright)
npm run test:everything     # every suite above, on the seed, reseeding between them; a summary at the end (~20 min)
```

The last four run against a **local Supabase of their own** (`npm run test:db` starts one; CI starts one per job), specifically so they're free to write and delete real rows — unlike everything in `e2e/`. See each suite's own `e2e-*/auth.setup.ts` for the mechanism.

`e2e` itself is read-only, so it used to point at the real production project in CI on the theory that reads are harmless. In practice that made a required PR check depend on production's current data/config instead of on the PR's own code — a branch adding a new admin-configurable content kind failed `e2e` in CI because production's data hadn't been migrated to match, even though the code was correct (see git history around 2026-09-10 for the incident). `e2e` in CI then pointed at the shared `TEST_SUPABASE_*` project, and since Nov 23 each shard (and the build) starts a database of its own from the committed seed, like every other suite (below). A separate `e2e-prod-smoke` CI job runs the identical suite against real production instead — but only on push to `main` (never on a PR) and with every step `continue-on-error`, so it surfaces production data/config drift without ever gating a merge.

## Which suite covers what you just touched

`test:all` is unit + e2e **only**. The four write suites are not in
it, not in `npm test`, and not in `test:e2e` — so a change to something they
cover passes everything you'd normally run and fails in CI. That has already
happened: the Pages tab got a rich-text editor, every local check was green,
and `test:admin-write` broke on a locator the editor had made ambiguous.

Look up what you edited before calling it done:

| If you touched | Run |
| --- | --- |
| `src/components/admin/**`, `src/app/admin/**`, `src/app/api/admin/**` | `test:admin-write` |
| `SubmissionCard`, `fmt()`, `FieldType`, the `Minyan` type — anything changing what the moderation queue renders | `npx vitest run src/components/admin/SubmissionCard.test.tsx` (see below) |
| The moderation queue, category editor, form editor, Pages tab specifically | `test:admin-write` |
| `src/components/wizard/**`, `src/components/intake/**`, form submission or its API | `test:form-roundtrip` |
| `src/lib/cacheTags.ts`, anything `use cache` or `revalidateTag`, a store's cached read | `test:cache-roundtrip` |
| `src/lib/submissionStore.ts` (the only store with an `*.integration.test.ts` today) | `test:integration` |
| `src/app/about/**`, `src/app/privacy/**`, `src/lib/pagesStore.ts`, `src/lib/richText.ts` | `test:admin-write` **and** `test:cache-roundtrip` (they split the `page` singletons between them — admin-write owns `privacy`, cache-roundtrip owns `about`) |
| Routing, data loading, caching, metadata, page shells | `test:e2e` (see below) |

Running one locally needs Docker running and `npm run test:db` first. All
four take their database from `scripts/testDatabase.mjs`, which refuses any
address that isn't on this machine, so no local run can write to dev (which
the previews read) or production. `testDatabase.test.ts` fails if a write
suite's entry point stops asking it.

**A database per job (Nov 23).** No CI job uses the shared test project
any more. Each suite (`integration`, `cache-roundtrip`, `form-roundtrip`,
`admin-write`, and e2e's build and every shard) starts Supabase on its own
runner from `supabase/migrations` and loads the starting data committed in
`supabase/seed` (`.github/actions/own-test-database`), so it needs no
queue, no row claims and none of the test project's keys. A local
Supabase always has the same address and keys, so the address fixed into
e2e's build is each shard's own database too. The seed is public content
only, scrubbed, built by `scripts/make-test-seed.mjs` from a backup;
`make-test-seed.test.ts` fails if a real email or a test leftover is ever
committed in it, and `ciWorkflow.test.ts` if a job gets the test project's
keys again. What only sharing needed (row claims, the hidden `e2e-writes`
community, a 20s `TEST_PROJECT_TIMEOUT` on admin waits) went with it.

Locally it's the same database, made by the same command
(`scripts/test-db.mjs`, which the action runs too). Needs Docker and about
3 GB:

```bash
npm run test:db
```

starts it if it isn't running and loads the seed (about 15 seconds once
the images are pulled). `npm run test:db -- seed` loads the seed again, for
a clean start; `npm run test:db -- stop` removes it. The write suites find
it on their own. For e2e, `npm run test:e2e:seed` (`scripts/test-e2e-seed.mjs`)
seeds the database, then builds and runs against it with what CI's shards
set: its address and keys, `NEXT_PUBLIC_SUPABASE_STORAGE_URL` (the one host
the seed's photos are on, read from the seed by `scripts/seedStorage.mjs`,
which ci.yml must match) and `E2E_SEEDED=1`, so a test missing its data
fails rather than skips (below). It refuses while a dev server holds port
3000. Seeding comes before the build on purpose: the build prerenders What
changed from whatever the database held.

### A wait can never outlast the test budget above it (closed)

This section used to say `cache-roundtrip`'s `/about` test failed "roughly one
run in thirty" for reasons intrinsic to stale-while-revalidate, and told you to
re-run before believing a failure. **That was wrong, and following it meant
re-running a real, deterministic bug until it went away.**

The measurements it cited still stand — invalidation converges in 1.2–1.6s
cold, STALE → HIT on every observed run — which is precisely why the diagnosis
should have been suspect: a thing that always finishes in under two seconds
does not intermittently need more than sixty. The poll asks for 60s. The
config set no `timeout` at all, so Playwright's 30s default applied, and the
poll could never reach the budget the comment beside it spends a paragraph
justifying. CI failed with `Test timeout of 30000ms exceeded`, exactly on the
ceiling. The "one in thirty" was a 30s cap under a 60s allowance.

Generalising the check found the same shape twice more:
`e2e/helpers.ts` fetched content on the 30s request default inside a 30s test,
and `e2e-admin-write/community-editor.spec.ts` has three
`toPass({ timeout: 30_000 })` revalidation polls under the same default. The
last two pass today only because their conditions resolve quickly; the retry
headroom written into them was fictional.

Every Playwright config now sets a test `timeout` above the largest wait
beneath it (e2e 60s, cache 90s, admin-write 60s), with `expect` left at 5s so
a genuine regression still fails in five seconds rather than a minute.
`src/test/e2eTimeouts.test.ts` derives this for every `playwright*.config.ts`
by scanning its `testDir`, so a poll that asks for more than its config allows
fails the unit suite instead of surfacing as a flake months later.

The general rule, since this cost three separate investigations: **when a test
"flakes" only in CI and the failure lands exactly on a round number, suspect a
budget, not the system under test.**

### …and `/about` had a second problem underneath it (root cause found 2026-10-17)

Raising the budget did not make the `/about` test pass on its own. It kept
failing — `Timeout 60000ms exceeded`, every poll `HIT/old`, the row provably
holding the new body — and for months never reproduced on demand (warm server
15/15 and 12/12 clean, cold builds 5/5 clean). A `revalidatePath` per
community was added as belt-and-braces, a 7/7 clean streak was read as the fix
holding, and it came back on 2026-10-18 (CI run 39083904874, PR #324, a PR
that touched no caching code).

**The cause is a race inside Next, not the tags.** Next stamps a route's
cached page entry with the time it is *written* (`incremental-cache`'s
`set()` records `lastModified: Date.now()`), and treats an entry as stale only
if a tag was invalidated after that stamp. So a background regeneration that
*starts* before an admin's save — reading the old row — and *finishes* after
the save's `revalidateTag`/`revalidatePath` is stored as newer than the
invalidation, and served as a fresh HIT for its whole `cacheLife` (days).
`use cache` entries don't have this bug: they are stamped with their
generation's start time. Still the same in Next 16.4.2 and the 16.5 canary.

Why the suite hit it only sometimes: the site-settings test's restore PATCH
leaves `/philly/about` stale (the page carries `site-settings:philly` through
its layout and metadata), so the `/about` test's first GET started a
regeneration right before its PATCH — and whether that regeneration finished
before or after the PATCH's invalidation was a coin toss on Supabase latency.
Running the `/about` test alone never set the race up, which is why every
"run it 15 times" attempt came back clean.

Reproduced deterministically by a probe that does exactly that on purpose
(make `/about` stale, GET it once, save straight away): **6 of 8 saves never
appeared** on the old route, 0 of 5 with no regeneration in flight, and 0 of 12
once the save lands 300ms or more after the regeneration starts (the in-flight
window locally is under ~0.6s). Ruled out on the way: the build-time prerender (its
stored entry carries `pages`, `_N_T_/philly/about` and
`_N_T_/[community]/about/page`, so invalidation does reach it), and the
`revalidatePath` "fix" (it hits the same race; it never helped).

**The fix** (`src/lib/revalidateAfterInFlightRenders.ts`): after the pages
PATCH's own invalidation, an `after()` callback waits
`IN_FLIGHT_RENDER_GRACE_MS` (5s) and invalidates the route once more, which
catches any regeneration that was mid-flight at the save. Two silent traps it
steps around, worth knowing before touching it:

- **Next drops a revalidation repeated within one request.** `after()`
  callbacks only execute revalidations whose tag+profile was not already
  pending (`diffRevalidationState`), so calling the same
  `revalidatePath('/philly/about')` or `revalidateTag(TAGS.pages, 'max')`
  again in `after()` schedules a second pass that does nothing. The second
  pass therefore uses the dynamic pattern, `revalidatePath('/[community]/about',
  'page')` — a different tag (`_N_T_/[community]/about/page`) that every
  community's copy carries.
- It narrows the race to renders longer than 5s; it cannot close it from
  outside Next.

The per-community `revalidatePath` stays, for a different, real reason:
immediate expiry, so the admin's own next load is the new copy rather than
one stale view (measured: `MISS/new` on the first poll with it).

Proved by `e2e-cache`'s **"an admin save lands even when /about is
mid-regeneration"**, which sets the race up three times per run and asserts
STALE before each save so it can't silently stop testing it: red 3/3 against
the old route (round 1 every time, `HIT/old` to the end), green with the fix.
`pagesRevalidation.test.ts` asserts the second pass is present and uses the
pattern; `revalidateAfterInFlightRenders.test.ts` checks its timing.

Twice more on Oct 19, again all `HIT/old`: run 39291586172 on `main` (the
push merging #331) and run 39295495574 on PR #332. Neither touched caching
or `/about` (#332: the shul box's fold and week sign-ups). That is two of
that day's three completed CI runs, so it is no longer rare. It is not a
required check, so a PR still merges past it. Both ran on code without the
fix above (`main` did not have `revalidateAfterInFlightRenders.ts` yet).

Guarded structurally too, so this can't silently regress if someone
"simplifies" the route later: `src/app/api/admin/pages/pagesRevalidation.
test.ts` asserts both the tag and the path invalidation are present in the
source, and that the path is derived from `PAGE_SLUGS` rather than
hand-listed (so a third page can't get one and not the other).

**Every other admin save had the same exposure, and has the same fix
(2026-10-17).** `revalidatePublicContent` invalidated the same way, so a
regeneration in flight at, say, a listing approval stored a page without that
listing for days — most plausibly two approvals in quick succession while the
site is being browsed. It now schedules the same second pass, as
`revalidatePath('/[community]', 'layout')`: every public screen sits under that
layout, any of them can show what its tags hold, and `_N_T_/[community]/layout`
is a tag no first pass uses (it is on every page entry's `x-next-cache-tags`;
checked in the build's `.meta` files). `revalidateRouteAfterInFlightRenders`
takes the type now — `'page'` for the pages route's one route, `'layout'` for
this. **Since Nov 20 that is only the all-communities path** (the site
owner's routes, cron jobs, the manual revalidate). A community admin's save
names its community, and its second pass expires `community-pages:<slug>`
instead (`communityPagesTag`, set by `getSiteSettings`, so every page of that
community carries it and no other's does), through
`revalidateTagsAfterInFlightRenders`. A concrete `_N_T_/philly/layout` tag
doesn't exist to target: page entries carry the pattern tags and their own
exact path only. Why the pattern and not the alternatives:

- `revalidatePath('/', 'layout')` would also reach `/`, `/offline`, `/inbox`
  and the `/icons` route's cached renders, none of which show admin content
  beyond the root layout's settings. Per-route `'page'` patterns would have to
  list every screen under `[community]` and miss the next one added.
- Any path revalidation is an immediate expiry, not stale-while-revalidate,
  and it also discards — once — every `use cache` entry read inside the routes
  it reaches (they are checked against the route's implicit tags). The first
  pass already marked those stale, so the cost is one more refetch each, and
  the first visitor to each page after it waits on a render.
- `after()` keeps the function alive for the 5s grace. So the second pass is
  in `revalidatePublicContent` only, whose callers are admin routes and cron
  jobs — `revalidateContent.test.ts` fails if anything else imports it. The
  public write routes (`/api/resource/[id]/confirm`, `item`, `item/gone`)
  invalidate `resources:<community>` directly and keep the race: a visitor's
  confirmation can, rarely, not show until the next admin save or the
  `cacheLife`. `/api/votes` invalidates nothing.

Proved by `e2e-cache`'s **"two admin saves in quick succession both reach a
category page mid-regeneration"**: rename the fixture category, GET the page
(asserted STALE — a regeneration is reading the first name), rename again,
poll for the second name; three rounds. Red 3/3 against the old
`revalidatePublicContent` (round 1 every time, `HIT/a` on all 22 polls, the
stored row holding the second name), green 3/3 with it (9/9 rounds, converging
`MISS/b` about 5.8s after the save). On failure it names which layer holds the
old name — stored row, `use cache` data, or only the page entry. Two traps hit
while writing it: `--repeat-each` spreads the copies over several workers, so
check it with `--workers=1` or they rename the one fixture over each other;
and read a fixture's original value from the uncached admin route, never the
public API, which is stale-while-revalidate straight after a save and hands
back the value the last restore replaced.

The `/about` race test above no longer isolates the pages route's own pass:
its setup save (site settings) now schedules one too, which reaches `/about`.
It proves the outcome; `pagesRevalidation.test.ts` pins the pages route's
wiring. Whether Vercel's own ISR cache stamps entries the same way is unknown
(`/about` is served there as `x-vercel-cache: PRERENDER`), so if an admin edit
is ever reported as not showing up on the live site, treat this as the first
suspect.

**A direct database insert is invisible to the cached reads, in tests too.**
`e2e-admin-write/main-dishes.spec.ts` inserts its listing straight into the
test project and then reads the Main dishes tab, which lists places through
`listApprovedResources` (`cacheLife('hours')`). It passed only while no test
had cached that list yet — on a warm server it failed four runs in five
before any of the above, and the second pass (public pages re-rendering
sooner) made a cold server fail too. It now calls `POST /api/admin/revalidate`
after the insert and reloads until the card shows. Any test that writes rows
directly and then reads them through the site needs the same.

**A test that uses an existing row must put that row into a known state first, and restore it after.** Two of the write suites create their own fixture (a category, a form) and delete it again, so nothing an admin does can reach them. The suites that edit a singleton — the `page` rows, `site_settings` — have no such luxury and must borrow the real record, which makes them the ones that break. `e2e-admin-write/pages-editor.spec.ts` broke three times this way: on a page being retitled, on its body gaining headings (which changed which HTML element the editor's caret landed in), and on a locator that matched a newly-added toolbar. Read what you need from the row, overwrite it with something known, then restore it in `finally`. Never assume what a real page contains.

**The write suites work in philly, as the seed has it** (`TEST_COMMUNITY`, `scripts/testCommunity.mjs`). Until Nov 23 they worked in `e2e-writes`, a hidden copy made on the shared test project so e2e could read philly beside them; with a database per job that copy had nothing left to protect. The test server adds both suites' own admins to philly's list (`ensureTestAdmins`), so each signs in as itself. The `page` rows (About, Privacy) have no community.

**Never pick a page a test made.** A test that wants "a listing category" picks from the seed, through `categories()` in `e2e/helpers.ts` or a `madeByTests` filter (`e2e/testMadePages.ts`): admin-write's files run two at a time, so a page one test made may be mid-rename or mid-delete under another. PR 389 lost three CI runs on Nov 16 to tests that took "the first listing category" and got `cache-roundtrip-seed` mid-rename. `src/test/testMadePages.test.ts` reads every suite's source and fails on an unfiltered pick, or a page a suite makes under a label not in `TEST_MADE_PAGES` (it finds them from `createCategory` calls).

**Suites no longer claim rows from each other (Nov 23).** While every suite shared one hosted test project, each claimed the existing rows it changed in `e2e/suiteRows.ts`, and CI queued copies of a suite in `test-db-<suite>` groups so a PR's run and main's never renamed the same fixture at once (PR 400, Nov 19). With a database per job, and locally one from `npm run test:db`, nothing else writes beside a suite, so both went. Locally it is still a habit: run one write suite at a time, and check for another run on port 3213 first.

## The moderation queue must show what an edit actually proposes

The queue is how an admin sees what the public is suggesting, so a field it
renders *identically* before and after is a change someone approves blind.
That has already happened: minyanim were summarised as
`"5 minyanim: Shacharis, Mincha"`, so editing a time, a day, a note — or the
`season` field added later — produced a byte-identical string and the diff
reported the field as unchanged.

`SubmissionCard.test.tsx` is keyed on `Record<FieldType, …>` and
`Record<keyof Minyan, …>`, so **adding a field type or a minyan property is a
compile error until you classify it there**. That is deliberate, and it is the
guarantee — not a convention anyone has to remember. When it fails:

- a new `FieldType` needs a before/after sample in `SAMPLES`, and usually a
  branch in `SubmissionCard`'s `fmt()`; the test asserts the change renders as
  a change, stays readable, and never comes out as `[object Object]`.
- a new `Minyan` property needs an entry in `MINYAN_FIELD_VISIBILITY` — either
  `shown` (add it to `formatMinyanimSummary` and to `MINYAN_CHANGES`) or
  `deliberately-hidden` with the reason in a comment.

Don't satisfy the compiler by marking something hidden to make the build pass.
Anything a person authored is content a moderator needs to see.

**When you fix a bug or change behavior, add or update a test that would have caught it, in the same change.** Not a separate follow-up, not only when asked — the default. If the behavior genuinely can't be automated (an OS-level gesture, a real trackpad swipe, a visual judgment call), say so explicitly instead of silently skipping coverage.

**And confirm it goes red first.** A test written against code that already works proves only that the code still works — it does not prove the test would have caught anything. Put the old behaviour back (a `sed` on the one line, a scratch copy of the file), watch the new test fail, restore, watch it pass. Say in the commit how many failed against the old code.

This is not a formality. Tests that would have passed against the broken thing have shipped here more than once — see the e2e notes below, where an offline test passed because the page was simply still online, and the server-rendering tests certified the exact bug they were written to prevent. Both looked green the whole time.

Do NOT use `git stash` to swap the old behaviour back in. Pathspec `git stash push` silently stashes nothing when the paths are untracked, and an unconditional `git stash pop` after it then pops whatever unrelated stash was on top — which has already happened here, applying someone's months-old work-in-progress into a clean tree as a merge conflict. Copy the file aside and copy it back.

**Stop the dev server before running `npm run test:e2e`, and read the
summary block, not the tail.** Two separate traps, both hit in one session
(2026-09-24):

- `test:e2e` runs `npm run build`, which shares `.next` with a running
  `npm run dev`. With a dev server live on port 3000, `budgets.spec.ts`
  measured the home screen's initial JS at **610 KB** against its 400 KB
  ceiling; with the dev server stopped, the same commit measured **329 KB**.
  Nothing warns you. The symptoms look like a real regression and are
  wonderfully misleading — the same assertion passed on mobile and failed on
  desktop in one run, and two other budget tests flipped between two runs of
  identical code.
- Playwright prints `N failed` ABOVE `N passed` in its summary. Reading the
  last few lines of the output shows only the pass count, so a run with 13
  failures reads as green. `npm run test:e2e` also exited 0 with failures
  present, so the exit code is not a substitute either. Grep the whole
  summary block: `grep -E '^\s+[0-9]+ (failed|passed|flaky|skipped)'`.

**No e2e test fails on every local run, and none is known flaky.** The
last one listed here, server-rendering's list count ("two copies of the
count text mid-transition", noted Sep 25), was fixed four days later by
reading the visible heading only; the note stayed until Nov 24, when 40
runs on the seed came back clean. `offline.spec.ts:109` desktop failed
once with two `<main>`s mid view transition (Nov 16; 0 of 10 on a
repeat). A test for a kind of day pins its clock and zmanim
(`e2e/fixedDays.ts`) rather than skipping on the real one. `offline.spec.ts` used to be the other, written
off for two months as "the service worker not taking control in time". It
was a test bug: its wait for an active worker was `page.waitForFunction`
with an `async` predicate, which Playwright never awaits (the Promise is
truthy, so it returns at once), and the reload behind it raced the
worker's install. Fixed Nov 15 with `navigator.serviceWorker.ready`;
161/161 under `--repeat-each=20 --workers=5`, where the old helper failed
3–5 in every ~88. `src/test/e2eWaitForFunction.test.ts` now fails on any
async `waitForFunction` predicate in any suite. `saved.spec.ts` missing its
Saved chip in CI (Nov 5, Nov 9, Nov 16) was not a flake either: Google
refuses the Maps key on localhost, its code then threw inside our pin
redraw before it had said so, and the error replaced the whole Map page
(the trace's snapshot is the "Something went wrong" screen). Fixed Nov 16
with `MapBoundary` around the Map page's map, as the category page had.
When a test can't find something, look at the failure's page snapshot
before calling it slow. Anything else red is worth taking seriously.
Before concluding you broke something, get a baseline:
`git worktree add --detach <tmp> <pre-change-sha>`, `npm ci` inside it (a
symlinked `node_modules` makes Turbopack panic with "points out of the
filesystem root"), then diff the two failure lists.

**A "standing" failure is a lead, not a fact of life.** This list used to
be 11 tests, measured at `d8ccd8b`, and none of them were environmental.
Six of them —
`accessibility.spec.ts:148` (Add dialog), `budgets.spec.ts:174` and
`csp.spec.ts:73`, on both viewports — were never environmental: `d8ccd8b`
itself renamed the Add button to "Add a listing" and missed
`categoryAddButton` in `e2e/helpers.ts`, so every test that opens Add failed
to find the button. Writing them off as the baseline meant the Add dialog's
accessibility check, the CSP check on Turnstile and the Turnstile budget ran
against nothing for months. Four more, `pins.spec.ts:62` and `:91`, pinned
the first listing of the alphabetically first category with any listings —
a test fixture with no coordinates, or on the real site Cemetery, which has
no address — and the map's Pinned chip only counts places it can plot.
(`mobile.spec.ts:189` stopped failing on its own.) When a failure is on this list, read its error
once in a while; "element not found" on a button is worth a grep of the
source before it's worth a shrug.

**Run `npm run test:e2e` before calling any change to routing, data loading, caching, or metadata done.** That is where the expensive mistakes have been, and every test in `e2e/` exists because something actually broke:

- `/` silently stopped being an HTTP redirect and became a JavaScript one, so crawlers and WhatsApp link previews saw a blank 200. Caused by wrapping `redirect()` in a `<Suspense>` boundary for Cache Components.
- The content was reported as server-rendered when only the shell was; every component still fetched after hydration. Only visible by fetching the HTML and looking for a listing name in it.
- The home-screen icon was the Next.js logo for the life of the project.
- A padded icon came out 513×513 for a manifest entry declaring 512×512.

None of those show up in `tsc`, `eslint`, or a passing build. Several looked fine in a browser.

## Writing them

- **Unit tests** (`src/**/*.test.ts`, Vitest, node environment) are for pure functions — time and hours logic, distance, validation, URL shapes. Every test file starts at one fixed moment, not the machine's clock (`src/test/testClock.ts`, Dec 28: four tests had failed that day because the calendar moved under them), so a test that reads `new Date()` reads the same Monday on every run; one about a particular moment sets it with `vi.useFakeTimers()` and `vi.setSystemTime`. In `e2e/`, a test whose page changes with the hour or the day pins the page's clock (`page.clock.setFixedTime`, or `onDay` from `e2e/fixedDays.ts`): the Map's "Open now" tests passed every night and failed by day.
- **E2E tests** (`e2e/*.spec.ts`, Playwright) run against a **production build**, deliberately: prerendered HTML, Cache Components and the service worker all behave differently under `next dev`, so testing the dev server would test a different application.
- **Don't skip a test by screen size or by data (Nov 23).** A test for one
  size is tagged `{ tag: '@desktop' }` or `'@mobile'`, and the other
  project leaves it out (`grepInvert` in `playwright.config.ts`); a
  `test.skip` still counts when CI splits the suite into shards. A test
  that needs something in the data calls `needs(found, why)` from the
  helpers: on the seed (`E2E_SEEDED=1`) a missing one fails, and only
  `e2e-prod-smoke`, on real data, skips. When the seed lacks it, add it to
  `scripts/seed-test-fixtures.sql`, never to `supabase/seed`, which is
  real content. The write suites always run on the seed, so they `expect`.
  `src/test/e2eSkips.test.ts` fails on any other skip unless it's listed
  there with its reason (the day, the build, the browser).
- **Derive expectations from the running app**, don't hardcode content. `e2e/helpers.ts` reads the real categories and listings from the API. An assertion on `"ACME Markets"` fails when an admin edits a listing, and a suite that cries wolf gets ignored.
- **Assert on server HTML** (`request.get()`) when the claim is about server rendering. A `page` assertion passes either way, because the client would fill it in.
- **Don't wait out a timer; move the page's clock** (Nov 24). A throttle, a pause or a debounce in the page is a `setTimeout` or a `Date.now()`: `page.clock.install()` before the page loads, then `fastForward` or `runFor`. The timer is the real one, so the test still proves it. Something arriving (a response, a script) is waited for, not slept through. `src/test/e2eFixedWaits.test.ts` fails on any `waitForTimeout` over 4s; five such waits had made two of the seven CI shards twice as long as the rest.
- Don't use `waitForLoadState('networkidle')` — the map, zmanim and geolocation keep connections open, so it never settles. Use `ready()` from the helpers.
- **Open an admin page with `openAdmin()`** (`e2e/helpers.ts`): it waits until the page says who's signed in and has loaded, so a test's checks start on the page. Admin waits keep expect's 5s: with a database per job, sign-in takes ~0.1s (on the old shared project it took 3–4s, and the suites carried a 20s `TEST_PROJECT_TIMEOUT` for it until Nov 23).
- **Nothing in `e2e/` may write to the database.** The suite runs against whichever project `NEXT_PUBLIC_SUPABASE_URL` points to — its own seeded local database in CI's required `e2e` job, dev locally, or real production in the separate, non-blocking `e2e-prod-smoke` CI job — so a test that submits a listing leaves a row in that project's moderation queue for a human to clear either way. `api.spec.ts` posts to the write endpoints deliberately, but only unauthenticated and only with ids that cannot exist — a pass means each one was refused before it reached the database.
- **`e2e/budgets.spec.ts` counts what a page downloads** (initial JS gzipped, image bytes, head preloads, whether a phone fetches the desktop hero, whether browsing loads Turnstile). Every budget guards something that shipped broken while passing tsc, lint, the unit suite and a look in the browser. It counts requests and bytes, never timings — a timing assertion on a shared CI runner is what makes a suite flaky. When it fails, the message names the offending request; check whether the page really got heavier before raising a ceiling. Two traps it already hit: Playwright's `request.sizes()` reports -1/0 for chunked responses (so bytes are measured from the body), and a warm browser context defeats `loading="lazy"` (Chrome loads lazy images already in its memory cache), so use the fresh context each test already gets.
- **The Content-Security-Policy is report-only, and `e2e/csp.spec.ts` is what makes that safe to change.** `src/lib/csp.ts` builds the policy and `next.config.ts` ships it as `Content-Security-Policy-Report-Only`, so a wrong allowlist reports instead of breaking the map or the forms. The spec loads the pages and opens the interactive states that pull in third parties (map, Add form/Turnstile) and fails on any `securitypolicyviolation` — including report-only ones. A new script or API host goes in `csp.ts`, never as an exception in the spec. What it cannot cover locally is PostHog and Sentry (both initialize only on the real production deployment), so production violations are reported to Sentry via `report-uri` — read those before enforcing. To enforce, rename the header to `Content-Security-Policy` and drop the frame-ancestors-only one. `script-src` keeps `'unsafe-inline'` on purpose: a nonce would make every page dynamic and give up prerendering, so inline-script injection is NOT stopped yet (hashes are the way to close that).
- **Check that a new test fails.** Several here would have passed against a broken app: an offline test passes when the page is simply still online, and a "not cached" assertion passes when the header is absent for an unrelated reason. Break the thing on purpose, watch it go red, put it back.
- **Never assert content against the raw HTML string.** A React Server Components response serializes every listing name into a `<script>`, so `expect(html).toContain(name)` passes on a page that rendered nothing — which is how the server-rendering tests came to certify the exact bug they were written to prevent. Use `serverMarkup()` from the helpers, which strips script contents.
- **The content is client-rendered, so `<main>` is empty for a moment.** `ready()` waits for the header, and the header is part of the shell that was always there. A one-shot `innerText()` read after it caught an empty string roughly two runs in three. Use auto-retrying assertions (`await expect(locator).toContainText(...)`) instead of snapshotting text.
- **The `warmup` project runs first, and everything depends on it.** Every
  public content read is `use cache` with `cacheLife('days')`, so it costs one
  real Supabase round trip against the freshly-started `next start` CI uses and
  microseconds thereafter. Without the warm-up, a dozen parallel tests reach for
  `/api/categories` at the same instant, all wait behind the same in-flight
  miss, and the round trip gets charged to whichever test ran out of its 30s
  budget first — which is exactly how `pins.spec.ts` failed in CI while the test
  beside it, calling the same helper, passed. `e2e/warmup.setup.ts` pays that
  read once, with its own 120s budget. It is not a retry: it re-runs nothing.
- **Run a new e2e test several times before trusting it**, and under the full suite rather than alone — the parallel run is where the timing-dependent ones fall over. Both flakes found here passed in isolation.

## Caching

Cached content reads are wired in three places that have to agree: a `use cache` + `cacheTag` store, the tag in `src/lib/cacheTags.ts`, and `allCommunityTags` (which `revalidatePublicContent` iterates). Miss the third and the admin's save appears to work while the site serves the old content for a day, with nothing failing anywhere.

`cacheTags.test.ts` derives the expected tag list from `TAGS` itself, so adding a store without wiring its invalidation fails the unit suite. `caching.spec.ts` then checks the pages really are served from the cache (`x-nextjs-cache: HIT`), since `use cache` that has quietly stopped applying looks identical to one that works.

`/inbox` **is** prerendered and CDN-cached, correctly — it's a `'use client'` shell that fetches its data in the browser with an `Authorization` header. That stops being safe the moment anyone moves that fetch to the server, and the symptom would be invisible: the page still works, the headers don't change, and one admin's moderation queue gets served to whoever loads the page next. `caching.spec.ts` guards it.

**Server-side invalidation being correct does not mean an open tab ever sees it.** These are two separate problems and the second one was missed for a long time. `[community]/layout.tsx` loads categories, site settings, home sections, forms and hospitals once (`loadCommunityContent`) and hands them to `ContentProvider`; an App Router layout does not re-render on client-side navigation between the screens under it. So all five were pinned to whatever the tab loaded with, for as long as it stayed open — an admin's rename, a newly published form, a hidden category, none of it arrived. Not on the next navigation, not an hour later, only on a full document load.

Measured rather than assumed, because the two halves look identical from the outside and it is easy to blame the wrong one: after an admin save the server converges in **2–4 seconds** (`x-nextjs-cache` goes `STALE` → `HIT`), while the same tab kept showing the old value indefinitely across ~100 client-side navigations. An earlier attempt at this chased React `<Activity>` route preservation instead and was wrong — a revisit does issue a real RSC request either way; the stale data was coming from the layout above it, not from the page.

`RefreshContentOnReturn` (mounted in that layout) fixes it by calling `router.refresh()` on the moments the content could have gone stale unnoticed — `visibilitychange`, `focus` and `online`. That is the set SWR and React Query revalidate on by default, minus polling, which is deliberately omitted: a background request on a loop costs battery and mobile data for content an admin changes a few times a week. `online` matters more here than it looks — this is used on hospital wifi, where losing signal and regaining it is an ordinary part of a session. The first two follow the same reasoning, and the same trigger pair, `useNow.ts` already uses to resync the clock. It matters most in the case this app is actually used in: an installed PWA that gets backgrounded rather than closed, and desktop tabs left open for days. Two things to know if you touch it: reading `Date.now()` during render fails the production build under Cache Components (`next dev` won't tell you), and **Playwright's `bringToFront()` fires neither event in headless Chromium** — instrumenting the page recorded an empty array across a full background/foreground cycle, so a test built on it would pass for the wrong reason forever. The test dispatches the events directly and says so.

`/admin` used to be the same single shared console, but became per-community (`/philly/admin`, `/ues/admin`, …) once a second community needed its own admin — see [[project-multi-community]]. It went through two designs before landing here: first a shared console with an `ADMIN_COMMUNITY_COOKIE` switcher (needed `cookies()` in the layout, which Cache Components treats as a genuine per-viewer runtime read, so the layout carried `export const instant = false` to opt out of prerendering). That's gone now — `src/app/admin/[community]/layout.tsx` resolves the community from the URL segment itself, the same way the public `[community]/layout.tsx` does, with no runtime API involved and no `instant = false` needed. `caching.spec.ts`'s admin-shell check still runs; it just finds nothing cached to check for `/admin` and still means something for `/inbox`.

## The content is not server-rendered (closed)

`[community]/page.tsx` and `[slug]/page.tsx` wrap their screens in `<Suspense>` so `useSearchParams` doesn't block prerendering. The intent was that only the part reading the query string waits for the request; for a while, the whole content subtree sat inside the boundary instead. What shipped was a shell — `/philly`'s `<main>` was `<div class="flex-1"></div>`, the literal fallback, followed by an unresolved `<template id="B:0">`.

Fixed by narrowing the boundary to just the piece that actually calls `useSearchParams()`. `Landing` (home) and `FindResources` (category directories) no longer call it directly — each has a thin `'use client'` wrapper (`LandingConnected`, `FindResourcesConnected`) that does, supplying the query-string-derived values as plain props. The `<Suspense>` around each wrapper uses the *same component with no query-string props* as its fallback, so the static/prerendered render and the "no query string yet" render are provably the same JSX call, not two hand-maintained copies that can drift. Everything else in the tree (the category grid, listing rows, home cards) no longer touches a Dynamic API at all and prerenders for real.

The data was already loaded on the server and arriving with the document even before this fix, so "a category page makes no API calls of its own" was passing the whole time — that part of the work always stood. Titles, metadata and Open Graph tags render server-side too, so link previews were fine even during the bug. The fix's actual payoff is no-JS clients, first contentful paint, and lower-tier crawlers, which were the cost of the boundary being too wide.

The two tests that used to assert this were marked `test.fail()`, per the same pattern as the "Coverage that used to be missing" section below — the suite stayed green, the bug stayed visible, and the fix is what turned them into an *unexpected pass*, Playwright's own signal that a `test.fail()` needs its marker removed. Both are plain `test()` now.

This was the same mechanism as the `/` redirect bug: a Suspense boundary added for Cache Components silently changed what gets delivered, and the test meant to catch it didn't — until `serverMarkup()` (stripping the RSC payload from raw HTML) made the check actually mean what it claimed to.

## Coverage that used to be missing (closed — see the suites above)

These were all real gaps at one point and are named in old commit history / memory. **All three are now closed** — don't re-report any of them without first checking `ls e2e-*` and the `test:*` scripts in `package.json`, since this exact section went stale before and misled a later session:

- **The admin console's actual behaviour** — closed by `e2e-admin-write/` (`npm run test:admin-write`): signs in as a real disposable admin and drives approve/reject, category create-and-delete, form create-and-delete.
- **A real invalidation round-trip** — closed by `e2e-cache/` (`npm run test:cache-roundtrip`): a real production build against the test project, proving an admin's save actually reaches the cached page.
- **Form submission end-to-end** — closed by `e2e-form/` (`npm run test:form-roundtrip`): fills in and submits a real intake wizard against the test project.

**If you close a gap like this, update this section in the same commit** — this file is read as authoritative instructions, so a stale "still missing" claim here is actively worse than no claim at all.

# The exam

`npm run exam` runs today's reader over saved, judged pages and marks it
(`exam/README.md`): how many of the lines a person judged right it still
reads, how many judged wrong it still gives, and what changed since the
accepted run. **Run it before calling a change to the reader done**
(`src/lib/listingPageRun.ts`, `shulPageRead.ts`, `scheduleReader.ts`,
`schedulePages.ts`, `renderPage.ts` and what they call), and say the score
before and after. It asks the AI afresh each run, so two runs can differ by
a line: run it twice before believing a small change. It needs
`OPENAI_API_KEY` and never touches a database. After judging a trial,
`npx tsx scripts/exam/marks.mts` copies the marks into `exam/judged/`.

# The watches

`docs/watches.md` says how each watch decides where it applies (field
types and category kinds, never names), what nothing watches, and what is
Philly-only. Update it when a job, a source or a coverage rule changes.

# Running the site

`docs/operations.md` lists what watches the live site (uptime, the nightly
email, Sentry's cron monitor, backups) and the owner's short checklist.
Update it when a watch is added or changes.

# Checks

`docs/checks.md` lists each standard, what checks it and who hears when
it's missed, with the gaps. Update it when a check or standard changes.

# Speed

`docs/speed-targets.md` holds the targets (≤0.1s to a visible response, ≤1s to
the answer on a phone, Core Web Vitals at p75) and where each is checked. CI
checks order and counts, never time.

# Sentry

```bash
npm run sentry:check   # read-only — lists unresolved production errors
```

**Run `npm run sentry:check` before calling a change done, same as the test suites above.** Investigate and fix what turns up alongside whatever you're already touching, rather than leaving it for later — that's how this turns into tech debt. If a listed error is ambiguous (needs a product decision, or you can't reproduce it), say so explicitly and describe it instead of guessing at a fix.

Needs `SENTRY_API_TOKEN` in `.env.local` — a separate, read-only personal auth token (org:read, project:read, event:read; see `.env.example`), distinct from `SENTRY_AUTH_TOKEN` which is build-only and can't read issues. Without it the script just skips itself, so it's safe to run unconditionally.

Sentry only reports from the real Vercel production deployment (`VERCEL_ENV === 'production'`) — `npm run dev`, a local `npm run build && npm run start`, and every suite above run against the exact same DSN in `.env.local` but never report anything, so an unresolved issue here is a real visitor, not local noise. If that ever stops being true — a "ReferenceError: X is not defined" for an `X` that plainly exists in current source, or an event tagged `environment: development` or a `localhost` URL — the gate in `src/instrumentation.ts`/`src/instrumentation-client.ts` regressed; fix that before chasing the phantom bug.

**A ✓ from `sentry:check` means nothing while Sentry is over its quota.** The
plan's monthly error quota is shared with CSP violation reports, and from
Nov 13 to Nov 22 the map's reports (dozens of Google font loads per visit)
had used it up, so Sentry dropped every event, real errors included, while
this script said "No unresolved production errors". It now checks Sentry's
own stats first and exits 1 with "dropped N event(s)" when that is happening,
and lists CSP reports separately (they carry no environment, so the
production query never showed them). A new CSP report is either a host
`src/lib/csp.ts` should allow or something to block; fix it there, because
a noisy one eats the quota again.
