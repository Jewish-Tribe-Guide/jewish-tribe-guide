# Where things stand

The running list of what's outstanding, kept in the repo so it survives a
change of Claude account (artifacts and Claude's own notes stay with the old
account). Update it in the same commit as the work that changes it. How
the user likes to work is in `docs/how-we-work.md`.

Last updated: Dec 7, 2026.

Finished work moved out on Nov 21: every "Done …" section is in
`docs/history.md`, in the order it was here. On Nov 22 the long sections
behind the open list followed it, so this file is the open list and what's
decided. Look there for why something
was built the way it was; this file is what's open.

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
never seen (82), then a rehearsal with a real second city (86).

## Everything open (thinned with the user, Nov 23)

On Nov 23 the user and Claude went through the list and kept only what
someone will act on. Everything else is in `docs/history.md` ("The open
list before thinning, Nov 23"), word for word with its number, so an
old number can still be looked up. When an item is done, move it to
`docs/history.md`; the rest keep their numbers.

### Dated checks

82. **Reviewed Dec 2: take out the old shul path. All five steps built
    Dec 2–3** (branch `claude/shul-rules-review`, not merged); the user
    OK'd running 3–5 straight through (Dec 2). Every way shul times
    arrive (the website, newsletters, "+ Add", forwarded posts, the paste
    box, Add a minyan) now goes through `shulTimes.ts` and
    `withFindings`; `readShulWeek`, `mergeReadWeek`, `ownWeek`,
    `guideWeeks`, `withoutWebsiteDays`, `datesHeldOverWebsite` and
    `datedAsWeeks` are gone, and `applyUpdate` handles usual times only.
    `docs/shul-rules-review.md` has each step and what changed:
    (1) one Friday rule; (2) usual and dated stay apart (changes the
    Oct 22 Sons of Israel call); (3) one page per usual part (B'nai
    Abraham's Mincha/Maariv now proposed gone, for an admin); (4) a
    newsletter's missing day is no minyan, and it never changes the
    usual times; (5) a person's whole week replaces the held week, and a
    time or two goes to an admin as one, keeping the rest of the week.
    It answers 31 too: the new path isn't patches, the old one was.
    GenericDirectory and ListingView get split the next time work lands
    in them.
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
83. **About Nov 30:** Sentry's quota resets, so `sentry:check` should go
    green and real errors show again. Then two weeks of policy reports;
    if only known noise, switch the security policy to enforce (one
    word in `next.config.ts`, **mid-December**). Inline scripts stay
    allowed (a nonce would end prerendering).
90. **Monthly, next about Dec 24:** the health review (the user, Nov 24).
    `npm run health` (`scripts/code-health.mjs`), `npm run sentry:check`
    and the last Sundays speed email; compare with the numbers below and
    bring the user only what changed or got worse, with a recommendation.
    Then write the new numbers here. Nov 24 (after the hooks audit):
    139,238 app lines, 14 files over 800 lines (largest ListingView,
    1,552), 73 `as unknown as`, 26 `any`, 24 rules switched off (13 of
    them hooks), no TODOs, 102 files naming Philly-only sources, 4
    packages a major version behind (TypeScript 7 among them), no
    advisories.
81. **About Dec 6:** speed from real visitors again (Sentry, or Vercel
    Speed Insights with your sign-in), after two weeks on today's code.
    Last read: iPhone category pages slow to draw and tap, before the
    Nov 16 and Nov 22 fixes; home taps 400–456ms (target 200ms).
    And the Watches tab's admin reads (2.2s for the combined one before
    Nov 24's change, 1.7s in Dec 2's email; the admin gate and main-dish
    fixes of Dec 2 are in `docs/speed-targets.md`), against ≤ 1s. And CLS
    (0.19 before Nov 24's footer fix), against 0.1.

91. **When typescript-eslint supports TypeScript 7** (its issue 10940;
    TS 7.1 brings an API back): drop the `typescript` →
    `@typescript/typescript6` alias and make `typescript` 7. Until then
    `npm run typecheck` is TypeScript 7 (`@typescript/native`, ~4s) and
    lint and `next build`'s own check use 6 (~19s), as TypeScript's 7.0
    announcement recommends (Nov 24). Both run in CI.

### Building now

115. **Tell us: one way in to add, fix or say anything** (the user, Dec 6:
    "S1 and S2 are for sure better … we're good with the other things").
    BUILT Dec 6 on `claude/events` (84eb5dba: pill, box, S1/S2, E6–E8;
    063ee3f4: one path for every Add, D4b, no phone Feedback; 21cc9292:
    A1). No migration: feedback is a sent message the reader left only as
    "Not an update" (`sentFeedback.ts`). One change from board A1: To do
    keeps its Show menu (All, Changes, New places, Broken checks,
    Feedback) and its row look, with no chips or tags; a Feedback row's
    name is the message, as A1 draws. The admin's "Button in the footer"
    setting went (the footer's link is a fixed Tell us); its column stays,
    unread. The computer home's and What changed's "Suggest a listing"
    card is a Tell us card (board D5 A, the user's line, Dec 6): "Tell
    us / Know something we don't? / Add a place, fix one that's wrong,
    or tell us what you think of the site. A person reads every one." and
    a Tell us button with the header's icon. The heading stays the
    footer's (the user, Dec 6, after weighing "Share your thoughts").
    Canvas "Tell us" (claude.ai/artifact/DgnP4MteAR3c6Qh4MKq5hi).
    Reverses Nov 27's search-first Add (96 and 99: R3b, V1b): Add no
    longer opens on a search, and "Update a place" is no longer its own
    way in.
    - A labelled **Tell us** button replaces the round "+" on a phone (P1)
      and "+ Add or update" in the computer header (D1).
    - It opens one box (P2, D2): Photo (a word with the camera glyph, not
      a "+") and Send, both inside the box; an example that changes every
      few seconds, one of them about the site. Sent as written, the AI's
      reading never shown, then "Sent. Thank you." (P3, P4).
    - The AI sorts each message into To do (a change, a new place, a
      removal) or Feedback, with a Feedback filter on To do (A1).
    - Under the box, a quiet row **"Add a place yourself"** (renamed from
      the board's "step by step"): the kind of place first, as icons,
      "Not sure" back to the box (S1, D3); a line under each name not
      decided (my view: drop it, less reading); then
      "What's it called?", the guide's places ("In the guide" opens Edit
      listing) and Google's, Next (S2). On a category page it starts at
      the name. Then today's Add form, unchanged: board S3 is not to be
      built (Dec 6). Two fixes, Dec 7: with an open listing's chip
      taken off, the row is "Add a place yourself" (the page's own Add),
      not "Edit it yourself" (the user, Dec 7); and the first swipe on
      its list of kinds scrolls on a phone (a `fit` sheet taller than
      the screen opens full height, and `MobileSheet` used to spend that
      swipe growing it by nothing).
    - A listing keeps **Edit listing**; the Remove circle goes. No Tell
      us pill (board L1's is dropped): Tell us on an open listing brings
      the place along (L2). Since Dec 11 no Tell us floats over an open
      listing on a phone (the user: "we also don't need tell us in the
      listing now that we have it up top"); Edit listing changes it, and
      a computer's header Tell us still brings the place along. BUILT.
    - Removing moves into Edit listing as its own outlined red button,
      **"Ask to remove it"**, under Send, not a row among the fields
      (the user, Dec 6: "it's either you submit an edit or report
      closed"). It opens "Ask to remove <place>": choices, a note box,
      Send, filed straight to To do as a removal (E6). The choices:
      **Closed for good**, **Lost its hechsher** (only on a page with a
      hechsher field, E7) and **Other**, which needs a few words in the
      note (E8); otherwise the note is optional. Moved isn't a choice: a
      move is an address change in Edit listing. A Tell us message
      asking to remove a place works too.
    - Feedback: on a phone, the "Feedback" link at the foot of the home's
      category list goes (the user, Dec 6: "fine without it for mobile").
      The footer is computer-only (`SiteChrome.tsx`). Under "Know
      something we don't?" it has one link, **Tell us →**, opening the
      same box (board D4b, the user, Dec 6). The "Tap Edit listing on any
      listing, or + Add" line goes (it named ways the footer didn't
      give), and so does the bottom-right "Send a note" (FeedbackButton).
    - Today's "+" sheet ("Add or update") and "What kind of place is it?"
      go.
    - **One path for every Add** (the user, Dec 6: "the same path, not
      duplicating and not missing one"). Each starts at S1, or at S2
      where the page already says the kind, with what was typed filled
      into "What's it called?":
      - the home search's "Add it to the guide", when nothing is found;
      - a category page's search: its nothing-found card and the "Add
        <typed>" row under its results;
      - the home and What changed "Add or fix a place" card
        (`SuggestListingCard`), which today opens its own kind list
        (`ContributePicker`, to go): it opens the Tell us box instead;
      - the Map's search, which today has no Add when nothing is found:
        it gets the same one.
      The box's "Add it as a new place" card (a store it couldn't find)
      goes with the AI's reading.

113. **Friday afternoon, a shul's Shabbos read again** (the user, Dec 4,
    after Lower Merion's Shabbos was filed only on Saturday). BUILT on
    `claude/friday-shabbos-reread`. Every hour on a Friday, from noon
    until an hour before candle lighting where the community is, the
    shuls still without this Shabbos are read again
    (`/api/cron/shabbos-times`, `shabbosReread.ts`): only those whose own
    pages gave a Shabbos before (Lower Merion and Kesher Israel on Dec 4;
    not Society Hill, whose weeks come from its newsletter), and none
    whose Shabbos already waits in To do. The AI reads a page only when it
    changed. What one files is emailed to the admins at once. **Needs
    Vercel Pro**: an hourly cron is refused on Hobby; check the deploy.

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

117. **Security review, second pass** (the user, Dec 7: "I'm pretty
    worried about security vulnerabilities"). Everything added since the
    Aug 19 review: admin and site-owner routes (every per-id read and
    write checks the community), public writes (rate limit, Turnstile,
    honeypot), cron and the email and WhatsApp hooks (signatures), the AI
    readers (they only ever file proposals), outbound fetches (every
    watch's address checked against private networks, redirects
    included), rich text (sanitised on save) and sign-in links (only the
    site's own hosts). Two found and fixed, each with a test red first:
    - **An eruv's status could be set by a forged email.** The match
      took To and Cc, which a sender writes, and the check of who sent it
      is by domain, so anyone posting through a groups.io list of their
      own could Cc the Northeast Eruv's list. Now only From and the
      list's own List-Post/List-Id (`eruvEmailRun.ts`). The Dec 2 JCOR
      post that needed To is read from the original's headers since
      Dec 3. Newsletters still match on To; they only file suggestions.
    - **A "+ Add" or WhatsApp file was stored as the type it claimed**,
      so a page of HTML labelled image/png was kept on the site's own
      storage. Its bytes decide now (`messageFiles.ts`).
    Left as is, minor: subscribers/manage has no rate limit (its token
    is 24 random bytes); public photos are on a public bucket before
    review; the Mekor and KCL list addresses are fetched unchecked (only
    a site owner sets them). For you, not code: two-step sign-in or
    passkeys on GitHub, Vercel, Supabase, Namecheap, Resend, Upstash and
    the admin Gmail accounts (the user has it on, Dec 7).
    - **Done Dec 7: the security policy is enforced.** Its Sentry
      reports were quiet (the last, Dec 1-2's eval in /admin, was a
      polyfill already removed), so `Content-Security-Policy` replaced
      the report-only header; previews also let Vercel's toolbar in.
      `e2e/csp.spec.ts` checks the header (red 2/2 on report-only).
    - **Done Dec 7: a read-only key for the live database.** Migration
      134 makes a `site_reader` role (reads every table, writes none);
      `scripts/mint-read-key.mjs` makes its key into `.env.local` as
      `PROD_SUPABASE_READ_KEY`. Sync, backups and every `--prod` dry run
      use it; only `--prod --apply` asks for the write key, given for
      that run (`prodKeys.test.ts`). 134 is on dev and live, the key is
      minted and the write key is out of `.env.local`. Two things live
      refused the key, found on the first runs: its gateway takes only
      its own keys as `apikey` (so scripts send the read key beside the
      public anon key, `scripts/liveReadKey.mjs`), and it serves the
      table list (`/rest/v1/`) to the service key only and refused 134's
      storage grant. Migration 135 lists tables and stored files for the
      read key; backup downloads public files by their public address.
      **Done Dec 7:** 135 on dev and live; `backup.mjs --prod` with the
      read key copied all 32 tables (1,436 submissions included) and 186
      stored files.

### You decide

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
108. **Watches, part 1: a tab of its own** (the user, Nov 28). DRAWN,
    not built, waiting on the user: canvas "Watches tab, part 1"
    (https://claude.ai/artifact/K1cEQ8ECRiwCqeJrkR73v9), boards W1–W7.
    Watches leaves Reports for the sidebar and the phone's bottom bar; the
    tab is one list with a search ("Is it watched?"). A watch is a switch,
    one line on what it does, and what it watches (search, Add, rows that
    open one place: Read now · Change · Stop watching). A place nothing
    reads isn't in the watch (Places' Not checked has it), and read
    problems and a watch that didn't run go to To do. Kosher shows its
    lists and the places they matched, with "Not this place" and no Add
    (item 107). Hospitals gets Add a hospital.
    Second pass (W8–W10, same canvas): remove from the watch's own list
    (Edit on the heading, a swipe on a phone, Undo instead of a confirm);
    a row opens the place in Places; one watch per kosher list; the
    Watches list as names with a count on the right.
    Third pass (W11–W12): the list grouped by what visitors see (Every
    place, Shuls, Food, Mikvahs, Hospitals, Eruv, Links), each row with
    its coverage ("12 of 16 shuls", "All 4"); a watch opens with the
    places it doesn't watch first, marked Not watched. Not built.
    W11b: the list quieter, a note only where something needs the admin
    ("4 not watched", "Off"); full counts live inside each watch.
    W11c: names only (and "Off"): the tab is for setting up and looking
    up, not a queue. Gaps live inside each watch, a broken watch goes to
    To do.
    W11d + W13: seven rows (Hours and phone, one row for Google and
    the website reads; Kosher certification opens its three lists; Eruv
    "Status").
    W14: Hours and phone opened: "127 of 137 places", Edit, search, then
    Not watched, Its own website, Google (first 8, Show all).
    W14b, W12b, W15: no Not watched on a watch's page; the heading is a
    plain count ("127 places", "12 shuls") and Add lists what isn't
    watched yet (W15 for Hours and phone, W4a for shuls).
    W14c + W16: Hours and phone opens its two watches (Google, Their
    own websites), as Kosher certification opens its lists; Google has
    a page and switch of its own. The Watches search should match watch
    names too.
    Compiled Nov 28 on the canvas page "Going with" (earlier boards
    moved to "How we got here"): 28 boards, 1-18, the set to build
    from, gaps drawn (Their own websites, Menus, Mikvah hours, Eruv
    status, Links, Edit with a grey bin, swipe, Undo, Add steps). Not
    built. Still open: a new community's first day, kosher
    certificates (107).
    Places as the list (J1–J10, Nov 28, canvas page "Places as the
    list", now where it opens): Watches holds only the jobs (what each
    reads, its switch, its settings: Newsletters' senders, Kosher's
    lists); a job's page links to Places filtered ("Shuls it reads 12
    ›") instead of listing places. Places' Checked by gains Newsletter
    and splits Certifier's list into each list, and its rows show their
    sources. A place gets "Kept current by" (Edit, a grey bin each,
    "Watch a page or a newsletter"), where a watch starts and stops.
    Minyan times' Add opens Places, Synagogues, Not checked. Newsletter
    senders are stand-ins (the seed has none). Not built; replaces the
    place lists on g04, g05, g08–g11, g13 if the user goes with it.
    K1–K2 (same page, Nov 28), simpler still, replacing J1–J6: a watch
    is a switch and one line, all on the Watches tab, grouped; no
    watch pages, Add, lists or count rows (a new kosher list is a new
    watch, built by us; a newsletter sender is the shul's, added from
    its "Kept current by"). Places' Checked by becomes "Kept current
    by", its choices are the watches' names with the same one line,
    and "Not checked" becomes "Nothing". Not built.
    K3–K5 (same page, the user: K1 "too noisy"): Watches is names
    only, grouped ("Off" the one word on a row); each opens its own page
    with its one line and its switch. Places' menu keeps the names under
    the same headings, with a line only on Nothing. Not built.
    L1–L4 (same page, the user's idea): a watch is a job, named by what
    it keeps current, and its sources are how. Eight jobs: Hours and
    phone (Google, its own website; open or closed inside it), Minyan
    times (website, newsletter), Menus, Kosher certification (three
    lists), Mikvah hours, Bikkur Cholim details (Refuah), Eruv status, Broken
    links. One switch per job, sources named on its page with none of
    their own; the Watches search finds sources too. Places' menu lists
    jobs with their sources indented ("Minyan times: Newsletter"
    answers which newsletters), rows name jobs only, and a place's
    "Kept current by" is grouped by job. Not built.
    The model, agreed: Watches are jobs, a job has several sources,
    and sources belong to places; admins add sources, never jobs. M1–M5
    (phone): a place's "+ Add a source" asks what it keeps current
    (only that kind of place's jobs), then from where (only that job's
    sources), then the page or the sender's email. Open: the user finds
    the one menu with sources indented under jobs confusing, and
    suggests two filters, a job and a source.
    L1 and L2 approved. L3b (drawn Nov 28) replaces L3: Places has two
    menus, Watch (the jobs, plus Nothing) and Source (Google, Website,
    Newsletter, each kosher list, Refuah), each narrowing the other; on
    a phone, one Filters sheet. Dropped: L4, M1–M5 and J9's "Kept
    current by" box. A place already shows each field's source with
    Read now · Change · Remove, so adding a source stays there. Not
    built. L3cp (phone, Nov 28) replaces L3bp: the chosen filters are
    not written beside Filters (its count says how many), and Add sits
    at the end of that row.
    Going with (user, Nov 28): L1, L2, L3b and L3cp. The canvas now
    holds only those ten boards on one page, "Going with" (version 37);
    the earlier rounds are in its version history.
    L2b (drawn Nov 28, beside L2): the switch leaves the phone header
    and the computer title row for the page's first card, "Watching",
    with the job's one line under it in the same card. On with nothing
    to read shows "Waiting for a place". That needs nothing stored:
    every job starts on today (jobOff.ts keeps only the offs), and a
    job with no places reads nothing.
    L2c (Nov 28): "Waiting for a place" (unclear: it didn't say why)
    becomes "Runs when…", naming what starts the job, with the job's
    line left out in that state. Most: "Runs when the first place is
    added"; Minyan times: "…once the first shul has a website or
    newsletter"; Bikkur Cholim details: "…the first hospital" (Refuah is read
    per hospital); Kosher certification: "Runs when a kosher list is
    added" (a list's run files every place the site lacks to To do, so
    Food needn't have any). Kosher certification's From ends with
    "+ Add a kosher list".
    L2d (Nov 28, the user): a list has no switch and opens nothing.
    Its row is name, site and last read, then Read now · Change ·
    Remove, as a place's source has; Remove shows Undo. Today's page
    (/admin/watches/job/kosher) has "Stop" per list and "Turn off this
    job" at the bottom: Stop becomes Remove, Turn off becomes the
    Watching switch.
    L2e (Nov 28, the user), replacing L2d's row: no Read now (Change
    reads the new address straight away). On the computer, Change and
    Remove sit at the right of each list's row; on a phone the rows are
    plain and a swipe shows them. Open: whether a place's source drops
    Read now too.
    L2f (Nov 28, the user): in "Runs when…" the job's own line stays,
    so a new admin sees what the job does before it has run.
    L2g (Nov 28, the user): "Edit", not "Change". The phone swipe is
    today's SwipeRow: round buttons with a caption, Edit (blue, a new
    pencil glyph) and Remove (red, ×). Computer: Edit · Remove as words
    at the right; L2h replaces that.
    L2h (Nov 28, the user): on the computer each list's row ends in a
    grey pencil and ×, always shown; hovering one darkens it in a circle
    and names it.
    L2i (Nov 28, the user): a place's source line ends in the same
    icons, ↻ Read now, pencil Edit (was Change), × Remove, on the
    computer and the phone. Read now stays on a place's sources (the
    user: "those sources should have read now"); kosher lists have none.
    **The user OK'd building all of it (Nov 28: "this all sounds
    good"):** the Watches list by what visitors see, each job's page
    (Watching card, line, From, Runs when…), the kosher page, the
    source icons, and Places' Watch and Source filters.
    Hover labels (Nov 28, the user: "sometimes your hovers take a long
    time"): the browser's own `title=` labels wait ~1s. (Counted again:
    3 in the admin, not ~45 as first said, the rest being other props.)
    **Built:** `HoverLabel` shows after 0.15s, at once between
    neighbouring icons, on keyboard focus too, never on touch; the
    rich-text toolbar, the drag handle and Save without updating use it.
    `IconAction` is the ↻ / pencil / × button, and a place's and an
    eruv's source line (and Add a place's) end in it (L2i).
    **Built Nov 28 (all of it):** Watches is its own sidebar item and
    phone tab, between Places and Site (gone from Reports), grouped as
    drawn with a search for jobs and sources (`watchList.ts`). Each
    job's page is the Watching card (switch, line, Off · last read, or
    Runs when…) and From, what it reads, on every job (plain rows, not
    links: the user, Nov 28; Broken links' is "Links on each listing"). Kosher certification's lists have Edit and Remove (pencil
    and × on a computer, a swipe on a phone), Undo and "+ Add a kosher
    list" (`KosherLists.tsx`). Places has Watch and Source in place of
    Checked by, each row saying its jobs, and on a phone one Filters
    sheet with Add beside it. Renamed on the way (the user, Nov 28):
    Hospital details → Bikkur Cholim details; Hours and phone → Basic
    information, its line naming name, hours, phone and website. Minyan
    times' Newsletter → Email, and Places' Source: Email is a shul's
    emails and an eruv's (an eruv read only by email had counted as
    watched by nothing). Where
    the build differs from the boards: From rows are plain (the boards
    drew links); the Watches rows are links, with a chevron only on a
    phone (the admin's rows lift on
    hover on a computer); the community email card stays at the top of
    Watches while the email isn't set up; job pages no longer list
    places (Places does, filtered).
    Source fields, one look (the user, Nov 28: "take the good from
    each"): a place's, an eruv's and Add a place's source field are the
    kosher list's box (`sourceFieldClass`, a whole border on focus,
    nothing cut off) and have its Done and Cancel; a click away no
    longer closes one. While a field is open the row's own Done hides
    ("one Done"), so closing a row after changing its source is the
    field's Done, then the row's.
    For later, with the next pass at making watches clear (the user,
    Nov 30): show the admin plainly what is filled in and watched on
    its own and what isn't, eruvs included. "There's no issue with any
    of this, it's just making it very clear to the admin how this
    works." Drawn for eruvs on canvas G7NtovVqphmQZT9HSWueT9: H1 (Add
    an eruv from its website, each part saying in a sentence what we do
    with it, no "watch") and H2 (the Eruv page's fields as Every eruv,
    Most eruvs and Your own, each saying where it's kept current from,
    or "Not checked"). Not built. Redrawn Dec 1 for any page, since F8
    made Status and Boundary ordinary fields: H3 (a page with no Address
    field gets "Its website" and Find it in place of Google's Find the
    place; found rows filled on today's step-3 form, each naming its
    source; Places rows say in a sentence what we read and when) and H4
    (every page's Fields rows say where each is kept current from, or
    "Not checked"). H4 misdrew today's page (kind labels, Boundary under
    Where it goes), so H4b redraws it from the real computer page: one
    line under each row's name, a short form of the field screen's
    "Watched:" (which keeps its word), and Hotline and Email alerts gain
    a "Watched:" line they lack today. H1/H2 and H4 stay to compare.
    **Changed Dec 1** (the user: "a tag that says watch instead of that
    whole green line"): the line under each row's name is gone. A row a
    watch keeps current carries a Watched tag beside Filter, and where
    it's read from is on the field's own screen. No "Not watched" tag:
    a field that can be watched is, unless someone switched it off on
    its screen or on the Watches tab, and then it has no tag; whether a
    given place is read is that listing's business (`FieldBoxes.tsx`).
    Dec 2 (the user): the Under the name tag went too, since Before it's
    opened shows the card's lines; a row's tags are Filter and Watched.
    Dec 2 (the user, wording theirs): each watch's Watching card says
    what it does and what it needs from an admin, never how it works
    (`about` in `watchList.ts`), and what every watch has in common is
    said once at the top of the Watches tab (`WATCHES_IN_COMMON`), with
    its two exceptions, Google's own facts and an eruv's up-or-down
    email. Menus suggests taking a dish off as well as adding one.
    H5 (Dec 1, the user: "these are sources, not values"): a field holds
    what it says, and where it's read from is a source of the place.
    Today an eruv's Status and Boundary fields hold the status page,
    email and map, and what was read sits in hidden state, so Places
    shows the domain as their value. Drawn: those move to the place's
    source rows (`watch`, like a shul's schedule page), the fields hold
    Up or Down and the line, Places rows show the answer, and Status
    opened gets the shul's source line (Read now, Change) with a
    visitor's word inside it. Shuls stay as they are; adding an eruv
    stays source-first (H3). Needs a migration on dev then live.
    H6 (Dec 1, the user's corrections to H5): an admin's add goes live,
    so it reads the site first (H3's Find it); a visitor's waits for an
    admin, and the queue reads it. Corrected by the user: the visitor's
    Add stays today's form ("leave it how we have it today and not add
    that front screen for the main site"). The queue card shows Status
    as read and the map drawn (today it shows the map file's address,
    so an admin approves a line unseen), an edit's map before and after,
    and "not found" with a paste box. **Queue card BUILT Dec 1**
    (`SuggestionLinksRead`, the eruv route's `preview` action,
    `eruvSiteRead.ts`): it reads the links given, or for a new place
    that gave none, looks on its website; a link found or pasted (read
    on the card first) goes in with the yes unless the admin changed
    that field in the editor. It reads when the card opens, not when the
    suggestion arrives. Found by field kinds (Status, Boundary), on any
    page.
    **H3 BUILT Dec 1** (`AddFromWebsite.tsx`): an admin's Add on a page
    with no Address field but a website field asks Its name and Its
    website; Find it reads the site once (status page, map, phone,
    alerts link, by field kinds) and fills step 3's rows, each saying
    where it came from. What wasn't found opens first with "We didn't
    find it on <site>." and its paste box; nothing is added until Add
    listing. Pages with addresses keep Find the place. Checked on dev
    against centercityeruv.org (status read Up; no map on the site).
    Status opened loses "Its page dates each week's post" (worked out
    from the post) and keeps Remove Status (every row has one). A link
    row shows its address, not the field's name ("Email alerts").
    **All of H3–H6 BUILT Dec 1**, Status and Boundary taking Add a field
    included. Two differences from the boards, left for the user: the
    queue reads a new place when its card opens ("Reading its
    website…"), not when it arrives; and H5's storage move (sources as
    `watch` rows) wasn't made, since the rows show the answer from what
    the fields hold today, so no migration. Locally every row says Not
    checked because the seed has every job off; on dev and live, where
    the eruv job runs, Status shows "Its status page" with when.
    After H6 (Dec 1, the user's questions): an open listing's name is no
    longer a link to the listing's own page, on every screen (the user:
    "open to taking that off"); Share still gives the address. And
    (the user's yes, Dec 1): Center City read "Not posted yet this
    week" because H6 counted a page as posting weekly once a read found
    any date on it (its page says "Last updated: Friday, August 28…
    Next update: As needed"). Now only a date seen to move to a later
    week counts (`weekly` in the read; H6's `dated` is no longer read,
    so no data change). The Status box's "From centercityeruv.com,
    9:30 PM" sits at its foot beside Edit, like every box's source,
    without "every 15 minutes…".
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
  are not events, for now (the user: "Let's not count weekly classes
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
  list reads calmer than a stack of cards). The live site shows only the
  list; previews and local dev keep the Cards/List switch (RowLookSwitch),
  starting on List. BUILT Dec 5. The switch starts on Cards since Dec 11
  (the user: "can we default to have card view instead of list?"); the
  live site still shows only the list. DECIDED Dec 11, TO DO AT LAUNCH:
  the live site shows Cards too (the user: "yes, but can that wait until
  we go live with this?"). Do it when this branch's work goes live, not
  before: `ROW_LOOK_SWITCH` in `RowLookSwitch.tsx` keeps live on the list.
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
- **Tiles: one grid, no group headings, every category** (Oct 17). Under
  headings, groups of one or two left tiles alone in a row. No "Also:" line.
- **Right now:** on a weekday, what's open in Food and Grocery (Grocery says
  how many kosher items are tracked); on Friday, the candles card with the
  eruvim's status on it and Before candles; on Shabbos, the card with the
  eruvim. Never weekday minyanim on Philly's (Nov 15: an admin can choose
  the next minyan or the eruv instead, boards V1/V2).
- **Trust sheet ("How this guide stays right"):** the idea in three lines,
  naming only the checks that ran that week, by what they check, never by
  source (Oct 23). No reading
  schedules beyond "every day" (Oct 18).
- **Search box** on the phone home is the category pages' blue-edged box.
- **Try asking keeps the minyan questions** (Oct 17). On a phone, up to six
  in one row that swipes sideways, running to the screen's edge so the last
  one shows cut off; a computer shows the three that fit.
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
