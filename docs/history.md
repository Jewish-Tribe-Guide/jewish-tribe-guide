# History

Finished work, moved out of `docs/where-things-stand.md` on Nov 21, 2026,
in the order it was there (newest first, mostly). What's still open is in
that file.

## The phone's home search takes the screen (built Dec 14, boards S4–S7)

Tapping home's search box on a phone opens a screen of its own
(`?sheet=search`, so Back closes it; `SearchScreen.tsx`, rows from
`src/lib/searchScreen.ts`). A grey band with a back chevron and the box.
Before typing: the category tiles (kept from S4; S7 had dropped them by
accident), Right now's heading and its rows in Right now's order, three
each. Typed: the rows of the page the search would land on, drawn as that
page draws them, with no answer card and no "Dairy" match chips (the Food
page shows none). An eruv in general lists every eruv, as the Eruv page
does. A minyan search with none left says "No more Mincha today.", as
Minyanim by time does. Nothing found: grey words, Ask in a WhatsApp group
and Add as pills (`SearchNothing.tsx`). Closing it empties the box and
gives focus back to the home box without reopening the screen; the screen
reader's count is read inside the screen. Desktop is unchanged. Tests:
`e2e/search-screen.spec.ts`; the older search specs open the screen on a
phone through `homeSearchBox()` in `e2e/helpers.ts`. Not decided: three
rows each before typing.

How it was drawn (Dec 14):
The user (Dec 14): home staying under the box "feels weird", "not part of
the search"; most apps switch into a search screen. S: tapping the box
hides home and puts Cancel beside it; a sliding row of categories
across; open-near-you rows down (the category page's own rows); typing
shows the answer line and matching rows. No recent searches, so it
replaces H. Also fixed while drawing: a day's row hours said "11:59
PM" for till midnight; now "midnight" (`listingRow.ts`).
S2 (same day): Back on the left in place of Cancel, at the user's ask.
The user also wondered about one list of everything near you instead
of the per-category groups. S3 (same day, the user: "just follow what
we have"): only pieces the site already has (home's tiles, Right now
heading and answer card, a category page's Back and rows), one list.
S and S2's answer line ("15 Dairy places open on Sunday") was invented.
S4: a plain chevron on a shaded top band, as WhatsApp has it, and
"nothing found" on the screen itself (today's words, grey, centred;
Ask in a WhatsApp group and Add as pills), not in a card.
Typing clears the category tiles, as WhatsApp does.
S5: no answer card when typing; the rows are the answer.
S6: other searches show the rows of the page they'd open today:
minyan time rows for "mincha tonight", eruv rows with status, a
Hospitals row for "patient support". Reverses Oct 13's "nothing is
answered on home" (home showed only lines to pages); the user's call.
S7: before typing, Right now's rows in Right now's order (the admin's
picks; Food, Grocery, Mincha on dev), each kind using its page's own
row, so a change to the minyan row reaches search too.

## The shul weeks after Nov 29 come from the new watch (item 52, checked Dec 3)

Read on live, writing nothing. Of the 22 weeks from Nov 29 on, across 9 shuls,
21 were filed by the new website watch: one part each
(weekdays or Shabbos), the whole part. All but one: Mekor Habracha's
weekdays Nov 29 – Dec 4, from its newsletter on Nov 27, before
newsletters moved to the new path (item 82, step 4). Its times match
Mekor's usual ones, and it ends Dec 4. The weekday weeks with no
minyan (Leyv Ha-Ir, Kol Tzedek, Shivtei Yeshuron) belong to shuls whose
usual times have no weekday minyan either.

## Off the guide's Gmail (Nov 27–29, items 100 and 102)

Each community has an address of its own on the site's domain
(`philly@phillyjewishguide.com`, `src/lib/inboundEmail.ts`), received by
Resend and handed to `/api/inbound/email` within seconds. Set up in
Resend, Namecheap and Vercel by the user Nov 27–28. JCOR's list and every
shul newsletter (BZBI, Kol Tzedek, Mekor, the Shtiebel, Society Hill)
moved to it one at a time and were each confirmed there, and the Gmail
was unsubscribed from all of them (Nov 28–29). The user retired the Gmail
script on Nov 29 (trigger deleted, web app archived; the "Philly Guide
Script" project kept).

Then the old path came out (Nov 29, the user: "I really feel like we just
need the email… remove any of those things that… relied on the old way"):

- Team's Community email box is the address and Copy, nothing else
  (the script's status, the replies and shuls lines, and the link to its
  own page went). The Community email page (`/admin/team/email`) and the
  Newsletters page (`/admin/watches/newsletters`) are gone; their old
  addresses redirect to Team and to Places' email sources.
- Gone with them: the Apps Script, `/api/inbound/newsletter` (its
  endpoint), the stores and helpers that handed it out or asked it
  (`newsletterSetupStore`, `newsletterScript`, `communityEmailStore`,
  the senders lists), the setup checklist's "The community email" step,
  the Watches tab's card asking for it, and every "The guide's Gmail
  isn't set up · Set it up" line on Add, a place and an eruv.
- Read now for email looks only in what the site's address received
  (`src/lib/latestEmail.ts`, was `gmailNow.ts`). Confirmation emails
  reply to the site's address.
- Found on the way: turning Minyan times off only stopped shul emails by
  leaving them out of what the script was asked to send. The site's
  address receives everything, so the switch did nothing for emails;
  `receiveNewsletter` now reads it itself (1 test red against the old
  code).
- The `newsletter_setup` table and the `contact_email` column stay in the
  database, unread; no migration.

And a community always has an admin (Nov 29, the user: "you're not
allowed to remove every admin and… before you create a community you
need at least one admin"). The store refuses any write that would leave
`admin_emails` empty (`NeedsAnAdminError`, `src/lib/needsAnAdmin.ts`):
Team's Remove, the superadmin's edit, and making a community, which also
asks "Add who runs it." on the form and in `POST /api/admin/communities`
(a superadmin folded in doesn't count). With that, notifications no
longer fall back to the old Gmail: they go to the admins who haven't
muted them, or to every admin if all have; a community with no admin at
all (none can be made now) gets no email. 6 tests red against the old
rule, 2 against the old fallback.

## Kept current, on Add and the listing (Nov 25–28)

**A shul's week isn't filed for a note or a day gone by** (Nov 28, the
user: Sons of Israel's To do item). Its calendar's Mincha notes come
from the event text, which the AI words a little differently each
night, so a Teen Minyan note turned down on Nov 24 and 25 came back on
Nov 28, and a read at 2am Saturday "took off" Friday's Mincha. The
website watch now files a week only when a time on a day from today on
is added, taken off or moved, or the week's own terms change
(`weekChangesTimes`, `src/lib/timesParts.ts`); notes still go along with
a change that is filed. A newsletter's weeks are filed as before.

**Item 95, as it stood on the tracker** (agreed with the user Nov
    25, branch `claude/kept-current`, boards M1–M6 and N2–N4 on the
    design canvas). Watches stop being a chore the admin sets up and
    become something they can see and, rarely, change:
    - Stickers on rows: "Checked nightly" / "Checked weekly" (green),
      "Not checked" (grey), none where nothing can check the fact, and
      "Checking…" only while a read runs. Times found but not yet taken
      get no sticker; an email waited for is "Not checked".
    - An opened row keeps its sticker; inside its box, under a thin
      line, one small source line ("From Google", "From
      bethshalom.org/schedule · Change"). Where a source is needed, just
      a link to its field: "Add a page" (usual times; pages only), "Add
      a page or an email" (this week's schedule). Done saves it; an
      empty field changes nothing. An email reads "Sign up as … to get
      its emails", no Copy.
    - Picking a place from Google starts its website read straight away:
      times rows say "Checking…" with "Use a different page"; found
      times show with "Use these times"; nothing found is "Not checked"
      with Change. Add before it finishes sends the result to To do.
      Changing the website re-reads. No cancel. The screen after Add
      stays as it is.
    - Edit listing behaves the same. To do gets only what's broken or
      unclear. Watches moves into Reports.
    - Later, or not at all: an email from an unknown sender linked by
      its domain or postal address when exactly one place matches,
      otherwise To do with the guess picked; "confirm your
      subscription" emails to To do.
    - **Built Nov 25** (all pushed on the branch, no PR yet): stickers
      and the source line in the box (3d6e7d62); the field in the row,
      saved by Done, on Add and Edit listing (dc155bd1); the read on a
      Google pick, held for Use these times (b164d04c); Watches at the
      top of Reports (00a21438). A rejected reading ("Keep mine") needs
      nothing new: the page watch never files the same suggestion
      twice, approved or rejected (`filedBefore`, listingPageWatch.ts),
      so a kept value stands until the page says something else.
    - **Changed Nov 25, after the user's look at Kosher:** Remove is a
      small centred link under Done that names its row ("Remove
      Kosher"); a source field shows only once "Add a page" (or "Add an
      email", for a shul's second source) or Change is tapped; Kosher
      has no field at all, since the kept lists are matched by name
      every night, and a place on none says "Not found on Keystone-K or
      Mekor Habracha’s list · read last night" (the lists' last read).
      Then, from the user's look at usual Shabbos times: only this
      week's schedule offers the other kind of source, at the end of
      its line ("… · Change · Add an email"); usual times are pages
      only, so they no longer offer an email. An opened field closes on
      a click away while it's empty or unchanged, and on Escape. A
      field opened by Change or Add sits under its line (Nov 28: Change
      had covered the line). Every source line has Remove beside
      Change, a shul's email's included; it stops the source, kept so
      the morning's search doesn't add it back, and the line then says
      Removed · Read again · Change (Nov 28: it was Stop reading it,
      inside Change).
    - **Read from is gone from Edit listing (Nov 25, the user's yes):**
      its two jobs no row had moved onto rows. A place Google hasn't
      matched says so on its name row, "Not found on Google · Find it
      on Google". A shul's this week's schedule, while no email reads
      it, ends with the guide's Gmail to sign up with (Copy), "The
      guide’s Gmail isn’t set up · Set it up", or "An email from … came
      in · Link it" when a sender is waiting. The eruv listing still
      has its Read from box until its rows are done.
    - **Then (Nov 25, the user's yes):** Remove is on every row that
      opens in place and has something, not only one just added: it
      empties the row, which goes under "Not on the listing yet"; the
      save sends it. Never on the name, the address or a field the
      category requires, and not on rows that open a screen of their
      own (times, dishes, people). It's the shared editor, so a
      visitor's Suggest an edit has it too, as a proposal. And a read
      that failed is "Not checked", not "Checked nightly": on Add (a
      page, Refuah, the guide's Gmail not answering) and after a Read
      now that failed on Edit listing.
    - **Nov 26 (the user's yes):** on Add, a website read that has
      nothing for a row gets one link, not "Change · Add an email" (they
      opened the same field): "No minyan times on its website · Add a
      page" (usual times), "· Add a page or an email" (this week's). The
      field opens under the line. A read that failed keeps Read now and
      Change.
    - **Nov 26, guided Add (boards U1–U4, the user's yes):** Add on
      Places opens "What are you adding?", a screen of the categories
      as rows with their glyphs (`?add=`); a tap goes on, with no menu
      and no Next. Find and the rows say what's added ("Add a
      synagogue", "Find the synagogue") when the category has a plural
      of its own, else "Add to Food" and "Find the place"
      (`addingWords.ts`). Each says "Step N of 3". Back steps through
      them (`&from=pick` says the first step's entry is underneath).
      The rows use the admin's own grey glyph squares, as Site's
      category list does, not the board's dark circles.
    - **Nov 26, actions on the right (the user's ask):** a row's source
      line keeps "Checked nightly · From its menu · Oct 20" on the left
      and puts Read now · Change on the right, as the M boards drew it.
      On a phone with no room the actions drop to their own line, still
      on the right.
    - **Nov 26, the line says the sticker's words (the user's yes):** an
      opened row's line reads "Checked nightly from Google · last Aug 28",
      the sticker's own words in plain text, so a newcomer sees the line
      is what the sticker is about. A row on its own screen (Main dishes)
      has its sticker on the title's line, at its right (not up on
      Back's line, Nov 26). Add's rows say the same words. The date is
      when that source was last read.
    - **Built Nov 28, the last of it:** an email typed in a source field
      says "Sign up as <the guide's address> to get its emails" under it,
      no Copy; typed for usual times (or any page-only source), it says
      "This takes a page's link, not an email" and Done refuses it. The
      eruv listing and an eruv's Add take their sources in the row, as a
      place's do, with no Change or Add a source screen; its Read from box
      is gone (`ReadFrom.tsx`, `readFromFacts.ts`, `lib/readFrom.ts`
      deleted), its link-a-sender job now on the Status row ("An email
      from … came in · Link it"). Red first: the field's test 2 of 3, the
      eruv listing's 3 of 10, the eruv Add's 1. Email linking and
      confirmation emails stay on the tracker as "later".

## Four from the open list (Nov 28)

The user: "let's do all of them".

- **101, the kind from Google.** Adding a place from a screen with no
  category asks "What kind of place?". When the place came from Google
  search, the kind its Google types point to (`kindFromGoogleTypes`,
  placeKinds.ts: a restaurant, Food; a synagogue, Shuls; a hotel with a
  restaurant, Hotels) comes first and filled; the person still taps it.
  The types come with the search suggestion, so nothing more is fetched.
- **103, the first two gaps.** A "+ Add" post the AI couldn't file whole
  emails the admins (`sendPostLeftNotification`, through "Something new
  to decide", once per post). Marking it Done emails the visitor who
  ticked "Email me when it's on the site" (`sendPostDoneEmail`, reply-to
  the community, no copy to the admins). The reason field and Reply stay
  open on the tracker.
- **104, the Friday jump.** Right now drew a weekday's rows until the
  zmanim came, then the candles card: the tiles dropped about 260px on a
  phone (0.164). It now waits for the zmanim, and a script in the built
  page gives its placeholder Friday's height on a Friday before 4pm where
  the community is (`placeholderDayScript`, RightNow.tsx). After 4pm it
  stays a weekday's: candle lighting can be any time from then, and
  Shabbos's card is about a weekday's height. Erev Yom Tov isn't guessed.
  Friday joined `e2e/layout-shift.spec.ts`'s days as a plain test.
- **105, the e2e shard that hung.** Both times (shard 4 Nov 27, shard 6
  Nov 28) every test had passed and Playwright never exited. CI's
  Playwright containers ran without `--init`, so npm was PID 1 and
  nothing reaped what Playwright killed when it stopped the web server.
  All five `docker run`s have it now; `ciWorkflow.test.ts` fails on one
  without.

## The community email, and Watches as what's kept current (Nov 25)

Boards E1–E3 and W1–W4 (canvas TXWUmY6wTJyDKsB27Q6XV4), the user: "Build
it all", then "Build as described" for adding a source from W3.

- **The community email (E1–E3).** A community has one Gmail of its own
  (`community.contact_email`, migration 116), not any admin's. Replies to
  the site's emails go to it, then the first admin. Settings › Team has
  its box; `/admin/<c>/team/email` walks through making it and setting up
  the newsletter script (moved there from Watches › Newsletters). Until
  116 runs or an address is saved, the Gmail the script runs in stands
  for it, so Philly's replies go there once that script has checked in.
- **Watches (W1, W2):** one row per job, saying what it keeps current
  (`src/lib/keptCurrent.ts`). The old "needs fixing" sentence and the
  Look again, Add a watch and How watches work links went; their routes
  still exist.
- **A row, opened (W4):** "Nothing to read" (why, in amber) and "Read"
  (what from), from `src/lib/jobPlaceRows.ts`. Minyan times lists only
  shuls as missing a source: a restaurant with minyanim is listed once
  read, never as missing (dev listed 88 places before). A job turned off
  shows "Turn it back on".
- **A place's Read from box (W3):** on the Places listing and an eruv's
  page, a row per source (`src/lib/readFrom.ts`, `ReadFrom.tsx`). An
  empty row adds its source: the website and menu link inline, emails by
  signing up as the community email (Copy address) or Link it for an
  email already in, Google with Find it. Kosher lists and Refuah are
  shown only; they are added on their Watches row.
- **Adding a place, two fixes (the user, Nov 25):** "+ Delivery" opened
  an empty card, since both its fields wait on Store Type being Scheduled
  Deliveries; a row whose fields all wait on another answer now isn't
  offered until it's given. And a row opened from "Not on the listing
  yet" stays there while open, instead of jumping up the list the moment
  something is picked; Done moves it.
  Such a row also has **Remove** beside Done: it takes back out what was
  put in and closes it. A row already on the listing has no Remove.

## Set up your guide, after New community (Nov 25)

The user, once New community picked the name: "Name was already decided
on set up… There is no big line under header… I think email set up is
big." To do's checklist (`src/lib/setup.ts`) is now:

- **Your logo**, not "Name and logo": the name is chosen in New
  community.
- **A second admin**, unchanged.
- **The newsletter inbox** (closes item 93): opens Watches ›
  Newsletters, and ticks once the Gmail script has checked in
  (`newsletter_setup.checked_at`). Read, never made: the Newsletters page
  makes the row and its key. A database without the table counts as not
  done.
- **Your first category**, unchanged.

"The home page's words" went: the phone home has no big line, the
computer's has no line under it, and New community writes the big line
from the city.

On dev, Philly now shows 3 of 4: dev's `newsletter_setup` row has no
check-in. Live wasn't read; if its script has never checked in there,
Philly's admins will see the checklist again with that one step.

Tests: `setup.test.ts`, the To do checklist's in
`ModerationQueue.test.tsx` and `useTodo.test.ts`; 9 failed against the
old steps.

## New community: pick the city, and a starter pack (Nov 25)

Boards 1, 2f and 3 of the new-community drawing, as the user approved
them ("Yes, build it"). The site owner's New community (`/admin`):

- **Which city?** Google's cities as you type, through our own
  `/api/admin/cities` (`src/lib/googleCities.ts`, the Maps server key;
  the browser key is refused on localhost). Picked, the city fills in
  the rest: a card ("Baltimore, Maryland · Eastern Time · map starts
  downtown") with Change, the name ("Baltimore Jewish Guide"), its
  address with Edit, the time zone (`tz-lookup`) and where the map
  starts. The old form's More details (mission, region, colours,
  lat/lng) went: the mission is written from the city, the colours are
  the site's own, and all of it stays editable in the community's
  Settings.
- **Who runs it:** a list with Add and ×, instead of a comma-separated
  box. An address typed and not added still counts.
- **Starter pack,** on unless switched off (`src/lib/starterPack.ts`):
  Synagogues, Food, Grocery, Mikvah, Eruv, Candle Lighting and the Map,
  copied from the default community (Philly), with its home (Right now,
  Suggest, the email signup and the groups trimmed to those pages), its
  tabs and desktop menu, and its food words. Left behind: places,
  forms, the logo and photos, the outside links (mikvah.org at
  Philly's coordinates), and the hechshers (the user: "hechshers should
  be empty"). Schools, Hospitals and Hotels are out ("Not every
  community has hospitals like that"). The headline's "Philadelphia"
  becomes the new city. It replaces Clone from, which copied a whole
  community's pages and home.
- **A change to an earlier rule:** the old clone never copied
  crowdsourced vocabulary. The pack copies the food words (slugs and
  labels only, not which places carry them), so item search knows
  "challah" on day one.
- **The list after Create** (board 3): the new community at the top,
  outlined, Hidden, "/baltimore · 1 admin · 0 places", with Open its
  admin, Copy preview link and Publish. The default community is one
  row to its admin. Delete stays, quietly, on the others; the
  "Change who can sign in" link and the hidden-community note went
  (Open its admin, then Team).
- **The list reads the communities fresh** (`readCommunities`): the
  cached list is stale-while-revalidate, so its first read after a
  create could leave out the one just made. The public reads stay
  cached.
- Migration 115 deletes the home rows nothing draws any more and
  narrows the kinds. The user ran it on Nov 25 (item 92), before the
  PR reached live, which is safe: no code reads or writes those kinds.

Not as drawn: no "Communities" heading over the list (the page's own
heading and tab say it); the city list shows Google's "MD, USA" where the
board wrote "Maryland" (the card says "Maryland"); Create lands on the
list rather than in the new console. The grocery page's description
("…near the hospital") is copied as Philly wrote it.

Tests: `CommunityManager.test.tsx` rewritten (21 of 23 failed against
the old screen), the route's (7 of 8 against the old route, and the
fresh-list test 1 of 1 against the cached read), `starterPack.test.ts`
(2 of 7 without the clearing and the retired-row filter),
`googleCities.test.ts`, the cities route's (2 of 4 without the time zone and the 502); `community-editor.spec.ts` drives it with
Google answered at our route, the pack included. Checked in the browser
on desktop and phone against the boards.

## Suggest a listing opened Add only the first time (Nov 25)

The user, on the computer: Suggest a listing, then a category, opened
that page with Add; the second time it opened the page and nothing.
Next keeps a page alive between visits, so `FindResources` didn't mount
again and its `?form=` seed ran once. Closing the form took `?form=`
off with a raw `replaceState` that kept Next's `__NA` mark, so the
router still read `?form=create`, and the link back to it was no change
it passed on. Closing now tells the router (`setParams` with
`router: true`, through `replaceAddress`), and a `?form=` the page sees
arrive opens the form. Searches and Filters still change the address
without telling the router, as before. Checked in the browser: three
rounds of Suggest, Food, Close, Back, Add opened each time.

## Shul watches: what Nov 25 read wrong (Nov 25)

The user: Lower Merion's and Sons of Israel's findings "still seem
wrong", and the nightly email said 51 changes for Lower Merion. The AI's
answers kept on the watches showed it had read the pages right; the
code after it lost or merged what it read. Each fix is a general rule,
not a shul's:

- **Several times on one line.** "Shacharit: 7:00 AM/8:00 AM": the AI
  quoted the second as "Shacharit: 8:00 AM", words not in the text as
  written, so the check that a time is beside its own words dropped it
  (Wednesday's 8:00, Thursday's 8:30, Friday's 8:00). A quote now
  passes when it is one line's words in order (`quotedIn`).
- **Two minyanim at one time.** A calendar's "9:00am Sephardic Minyan"
  and "9:00am Main Sanctuary Minyan" were taken for one time given
  twice, and the Teen Minyan's 4:00 Mincha and the shul's 4:00 Mincha
  were joined as a Mincha & Maariv. Two lines of one date stay two, and
  one with no note takes its name from its line (`namedApart`); two of
  one tefillah are never a Mincha & Maariv (`joinEvening`).
- **Friday's early Mincha is a weekday's.** "Mincha Gedolah: 12:18 PM"
  went in the Shabbos part. A Friday Mincha at a clock time before 2:00
  PM is the weekdays' (`fridayIsShabbos`), as how-we-work's "the
  weekdays (Friday morning included)" means.
- **A weekday evening time isn't Friday's when Friday night has its
  own.** "Weekdays: 15 minutes before shkiah" came back Monday to
  Friday beside the page's own Friday night (`fridayOnItsOwn`).
- **A usual time in words isn't filed.** "Within 5 minutes of
  candle-lighting" and the Teen Minyan's "concurrent to the main
  sanctuary's schedule" took the place of the listing's times from
  candle lighting, Havdalah and sunset. A usual time the watch can't
  read as a clock or a rule from a zman is left out, and the listing's
  minyan for that tefillah that day stays (`keepUnread`).
- **51 changes.** Lower Merion's week was split, its Shabbos half kept
  over the whole week beside the new weekdays, and the email set each
  against the old week whole (26 + 25). A kept half now spans its own
  days, and the email counts a week's changes across its schedules
  together.
- **To do showed a part's times all new.** It found the listing's copy
  of a week by its id or the very same dates, so a Shabbos half (Fri–Sat)
  against the listing's Sun–Sat week had none, and every time in it was
  "New", and the old week was listed as taken off (Sons of Israel's).
  Lower Merion's halves kept the old week's dates, matched it whole, and
  the other half's days showed taken off. A week now compares with what
  the listing's weeks hold on its days, for its part (`ownCopy` in
  `timesProposal.ts`). Replayed on the two pending findings: Sons of
  Israel's Wed–Fri shows nothing to change, its Shabbos two changes.

Replayed from the readings kept on the watches (no AI, read-only):
Lower Merion's homepage files one weekdays week with every time, and
leaves Shabbos alone; Sons of Israel's Tefillot page files nothing; its
calendar's Shabbos keeps four minyanim, named. The three findings filed
that night were made by the old code.

## TypeScript 7 beside 6 (Nov 24)

The package updates: TypeScript 7 (Jul 8) checks the whole project with
no errors in 3.7s against 6's 19s, but has no API yet, and typescript-eslint
needs one (it refuses 7.0). So both, as TypeScript's 7.0 announcement
says: `typescript` is `@typescript/typescript6` (lint, Next's build
check, anything importing the API) and `@typescript/native` is 7, whose
`tsc` is `npm run typecheck`. Item 91 collapses it. The rest stayed:
the Playwright family is held for the menu reader's Chromium (no
Playwright release matches a `@sparticuz/chromium` build yet: 1.64 wants
156, 1.65 wants 159, Chromium has 153 and 158), `@types/node` follows
`.nvmrc`, and the minor updates are Dependabot's weekly PR, most of them
under a week old.

## The hooks audit (Nov 24)

63 places switched React's hooks checks off (50 `exhaustive-deps`, 13
`set-state-in-effect`), most with no reason given, and each could hide a
screen holding an old value. All 63 were read: none was a stale value a
person could hit. 50 now use React's own patterns instead (an effect
event, `useEffectEvent`, to read the latest values without re-running;
state adjusted while rendering when a prop changes; plain values pulled
out as dependencies) and 13 stay, each with its reason: reading the
browser's storage or address after the first render so it matches the
server's HTML, the history steps' sequencing (`useStepsInAddress`,
`ModerationQueue`), a map made once. Lint now refuses any switch-off
without a reason after `--`, or for a whole file
(`@eslint-community/eslint-plugin-eslint-comments`). Small differences:
Add a place's kosher lookup sends the phone as it is when the request
leaves; "Saved." and a closed listing form clear before paint, not a
frame later; the location controls' `start`/`stop` are stable.

## Item 2 closed: dev's tile photos not copied (Nov 24)

"Copy dev's photos for Eruv, Hospitals, Childcare and Schools to live?"
The dry run found the difference is only `icon_image_url` (and Hotel's),
the category-wide icon photo, which no screen reads any more: rows show a
place's own photo or its initials. Live's tiles already have photos
(`card_image_url` or `card_band_image_url`). Closed with nothing written
(the user, Nov 24). Still true and not decided: Mikvah's tile and Eruv's
band on live are iStock preview links, Cemetery's a Google thumbnail
(licence, and they can vanish); Childcare's photo is the whole card on
dev and a band on live.

## Lint fails on a warning (Nov 24)

Lint passed with 10 warnings, so a new one went by unseen (one had sat in
`googleJobRun.ts` since Nov 1). `npm run lint` is `eslint --max-warnings 0`
now, which CI's `unit` job runs. Seven were names kept on purpose with an
underscore (a stub's parameter, a key taken out with a rest): the config
allows `_` names, the usual way, and four `eslint-disable` lines for the
same thing went. One was a comma expression in a test. Two were hooks:
Add a place's reopen of a Change screen on Back moved into
`useEffectEvent`, still checked after every render (a line records its
screen as it renders), and the moderation card's `before` keys on the
listing rather than the whole submission. Lint with one new unused name
exits 1; admin-write 60/60.

## The "+" over the tiles (Nov 24)

On a phone the floating "+ Add" sat over half a tile in the home's
right-hand column, and a tap there opened Add (tracker item 27). The user
chose "Hide while scrolling": on a phone every "+ Add" (`AddButton`: the
home's, a category page's, the Eruv page's, admin Places) goes as you
scroll down and comes back as you scroll up, with the header
(`useScrollShowHide`), and at the end of the page, where nothing is under
it. A computer keeps it. `e2e/add-button-scroll.spec.ts`: both phone tests
failed against the old button.

## Page jumping (Nov 24)

Sentry read CLS at 0.19 against 0.1, from too few visits to say where.
`e2e/layout-shift.spec.ts` loads the main screens on a phone and a
computer and adds up every shift: on a computer a category page jumped
0.18 and a listing 0.41, both the footer, pushed off the screen when the
content arrived under an empty Suspense fallback that only the form needed
(`docs/speed-targets.md`). The boundary is around the form alone now. 2 of
the 8 tests failed against the old code, none in 40 runs after.

Main dishes' list was asked for about 5,700 times in two weeks (Sentry,
sampled), against ~100 for each other admin read (tracker item 89). Its
reader marks a menu "being read" and gives up after 6 minutes, but the
list built every reading with `rows.map(fromRow)`, which hands `fromRow`
the row's index as the time, so nothing was ever too old. Three reads that
never finished on Nov 4 stayed "being read", and every admin screen that
opened asked for the list every 6s, To do for 7 minutes at a time, the
Watches screens for as long as they were open (one tab: 17 hours). The
list passes the time now; on live those three show as stopped, to read
again. `watchJobPlaces.test.ts`'s Main dishes test failed against the old
code.

On the same list, Sentry's quota: the CSP reports that used it up were
fixed by PR 432 (live Nov 23), and since then the events it turns away
fell 54, 25, 1 a day. Nothing left to fix in code; it takes errors again
when its billing month turns over.

## The Watches tab's reads (Nov 24)

Sentry had the Watches tab's combined read at 2.2s p75 and its screens at
1.0–1.6s, against the proposed ≤ 1s. It waited on the database five times
in a row; now twice. Every job's places come from one read of the
community's listings, started beside its categories, and its findings
start at once and take the places they name from that read
(`docs/speed-targets.md` has the detail). `watchJobPlaces.test.ts` drives
the jobs and the hours and sites routes on the committed seed: 4 of its 5
tests failed against the old code.

## Checks that tell someone (Nov 24)

The user, Nov 24: "we should be making sure our CI and tests are testing
what we want and notifying us when our standards aren't met." Written up
as `docs/checks.md`, then its seven gaps (the user's "Yes, all seven"):

- CI's **All checks passed** job passes only when every PR suite did
  (`ci.yml`'s `all-checks`). `ciWorkflow.test.ts` fails if a suite is left
  out of its `needs` (5 new tests failed against the old workflow, 1 with
  form-roundtrip left out). Requiring it is the user's ruleset change.
- A production smoke failure opens a GitHub issue, or comments on the
  open one (`prod-smoke-report`).
- Sundays' speed email to the site owners (`src/lib/speedReport.ts`):
  web vitals and admin request times from Sentry, against
  `docs/speed-targets.md`, which now proposes ≤ 1s at p75 for an admin
  screen and a save. Vercel's Speed Insights has no read API. New code,
  so its tests had nothing older to fail against; the nightly run's
  outcome test failed against the old outcome (no speed warning).
- admin-write's 15s and 20s waits are gone: 60/60 on three runs with
  expect's 5s. They dated from the shared test project.
- Sentry's two N+1 issues turned out to be fixed already, by PR 442.

## Shul watches: the same page reads the same way (Nov 24)

The user, Nov 24: the shul watches "came back with new information" and
changed things wrongly; Sons of Israel and Lower Merion said times were
new that the listing already had. Four causes, each fixed with a test
that failed against the old code:

- **A page "changed" every night.** ShulCloud prints today's date on
  every page ("Tue, November 24, 2026 14 Kislev 5787"), so Sons of
  Israel's Schedule of Tefillot had a new fingerprint daily and went to
  the AI again. A line that is only today's date (or the day either
  side) is now left out before the page is fingerprinted or read
  (`todaysDateLine.ts`). A line with anything else on it stays.
- **The AI read the same words differently.** Four nights, four
  readings: Thursday's 8:15 Shacharis there and gone, Sunday's 8:00
  dropped, the Sephardic minyan at 8:30 or 9:00. Each one that differed
  was filed; the Nov 23 approval of one took Thursday 8:15 off the live
  listing (not restored: a production write). A shul page's readings
  are now kept on its watch, keyed by the exact words sent and the
  model, and the same words get the kept reading (`readingMemo.ts`,
  `WatchCheck.readings`, read by `getReadings` and kept out of what the
  store hands a browser, like a kosher list's read).
- **A week read mid-week was set against the usual times.** A calendar
  read on a Tuesday shows Tuesday on, so it wasn't "whole", and its
  times came back "Not usual" even when they were exactly the week we
  held. With a week held, a source showing every day of the part from
  today on is whole and is compared with that week on the days it shows
  (`isWhole`, `due` in `shulTimes.ts`). With none held it is set against
  the usual times as before, so a week is never stored with its first
  days missing. And a short source no longer reports what the held week
  already has (Lower Merion's Friday Kabbalas Shabbos).
- **A change on To do lost its day.** Only changed rows are shown, and
  they lost their day heading, so Sunday's 8 AM going read "Shacharis
  8 AM · Going", like the weekdays' and as if nothing changed. A changed
  row now keeps its heading beside its note (`lit` in `TodoReading.tsx`).

Deploying this changes the fingerprint of every page with a date line
once, so each is read one more time; after that they stay quiet.

## Detail behind the open list (moved Nov 22)

The sections that followed the open list in `where-things-stand.md`,
as they read on Nov 22. The open items in them are all in that list by
number; what's here is their background and what was done along the way.
Headings are one level down from where they were.

### The branch

The redesign was merged into `main` on Oct 17 at 7:24 PM (#322, at
7d5fead6) and is live. Work since is on `redesign/oct18-fixes`, which goes to
`main` a PR at a time. The last, #379 (the Category pages redesign, Nov 5–9),
merged Nov 9 at 2:38 PM (ffb6ca63), so as of Nov 9 the branch holds nothing
`main` doesn't. Keep building on it, and merge `origin/main` into it before
the next PR.

**Moved to a new Claude account on Nov 9.** What didn't come along:

- **The drawings.** Every canvas and artifact linked in this file
  (claude.ai/artifact/…) belongs to the old account. The new one can open
  them only if the old account shares them. The decisions they settled are
  written here, so the text is what to go by. The latest is the Category
  pages canvas, ThgexAyY2q6o6YDxg21RBM.
- **Auto-fix on PRs.** The app's PR watcher was switched on per session.
  Turn it on again for the next PR from the new account.

Small open items from Nov 9:

- "How it looks" isn't built for the phone (nothing sits beside a field
  there).
- The Denomination/Nusach change is on live (Nov 22, the user's yes).

**Nov 16, the user's notes after the release:**

- Fixed: coming back to the app re-rendered the whole page on nearly every
  return, and a tap made then waited for it. Live, the server's content
  fingerprint flipped between two values (instances with different cached
  copies) and pages cached hours earlier carried a third, so it never
  matched. Fixed at the source: the answer is one stored stamp
  (`content_stamp`, migration 100, `src/lib/contentStamp.ts`) that every
  admin save, approval and nightly job moves on and every server reads
  fresh. A page still behind after a refresh gets at most two tries per
  change, and the refresh waits until the visitor has been still 1.5s
  (RefreshContentOnReturn). Migration 100 is run on dev and live (the
  user, Nov 16). Visitors' one-tap confirmations don't move the
  stamp (they only change "checked" dates). Not covered: a
  phone that throws the page away in the background reloads it, and taps
  do nothing until it has loaded; not measured.
- Food's band photo and Mike's Chicken's photo pointed at dev's storage on
  live; copied to production's (the user's yes, Nov 16). Live has no eruv
  photo pointing at dev. Dev alone has photos for Eruv, Hospitals,
  Childcare and Schools (iStock links) and Hotels; not copied.
- Open question, not a decision: should a visitor order their You page?
- Fixed Nov 16 (PR 389's CI, then 4 of 10 locally, on main too): in the
  admin, a category page's editor started over whenever its list arrived
  with ANY page changed, so a screen just opened (Add a field) closed
  itself while another admin, or another test, changed some other page.
  Now only a change to the open page starts it over. editor-screens went
  from 8 failures in 20 to 1 in 34. That 1 is still open, as a lead:
  "See the whole page" showed the preview but the address stayed at
  `?field=hours` (no trace; it didn't come back in 25 more runs).
- CI, Nov 16 (PR 389): e2e's listing-detail Back test picked
  `cache-roundtrip-seed` and its address went back to the listing after
  the click, while the cache job (a separate CI job, same test project)
  was renaming that fixture. 21/21 locally on a real category. The e2e
  pickers in helpers.ts now skip other suites' fixtures
  (now changedByTests). A lead, not proven: closing a listing opened
  from its own link changes the address with history.replaceState,
  which a later Next update can overwrite (AGENTS.md's rule).
- Done Nov 16 (the user: "Yes, fix it here"): the suites that share the
  test project no longer pick each other's rows. `e2e/suiteRows.ts`
  lists every existing row each suite changes (cache: its seed category,
  the About page, Philly's site settings; admin-write: `e2e-…` pages,
  Privacy, Philly's team list, a watch job). `categories()` in the e2e
  helpers skips them, and so do the eight pickers that read the list
  themselves. `src/test/suiteRows.test.ts` fails on a write to a row its
  suite hasn't claimed, a row two suites claim, or a pick that doesn't
  skip them (8 picks flagged against the old code). Still open: two CI
  runs from different branches at once each run the same suite, and
  rename the same fixture over each other. Not seen yet; one branch at a
  time is the usual case.
- Admin saves were slow, not the tests (Nov 16, the user: "if we just
  keep relaxing rules what are we even testing"). The 15s waits put in
  that morning are gone again; the tests are back on expect's 5s.
  - Nov 17, not reproduced: `places.spec.ts:77` and
    `read-questions.spec.ts:80` failed together in run 43994304148. The
    runner's own direct Supabase calls in the test hooks took 2–3.8s in
    that 40s window, against 100–450ms elsewhere in the same run. So the
    test database was slow, not the app. The test project is also dev's
    and every preview's database; separating them is the user's call.
  - Open, not reproduced: `category-editor.spec.ts:116`, the Delete
    question vanished 6s after it was asked (run 43937547841), with the
    editor still open. 0 of 18 locally (4× CPU slowdown, and beside the
    community tests on two workers). Ruled out: the clone writing to the
    source, cached reads, sort-order renumbering, triggers. The trace from
    the next failure (retained since cc591c7a) should name what remounted.
  - Moderation's 15s waits (from Nov 3) are the approve request itself,
    about ten database round trips in a row; left as they are.
  - Open: CI at 76ee5be9 (Nov 16 evening) failed two admin-write tests on
    a server stall over 5s: Places stuck on Loading… (its read is 0.4s
    locally) and a Dismiss still busy (one database delete). Nothing else
    used the test database then, and the walk-routes job skips in CI (no
    key). Cause not found; the waits were not raised. Failures now keep a
    trace with every request's timing (`trace: retain-on-failure` in
    playwright.admin-write.config.ts; it was a final snapshot only), so the
    next one names the request that hung. Read that before guessing.
  - Seen in that trace check: one Places load makes two combined jobs
    reads. Not looked into.
- One e2e flake seen once (Nov 16), 0 of 10 on a repeat:
  `offline.spec.ts:109` desktop, `locator('main')` found two `<main>`s,
  one with React's `vt-update` (the server copy, mid view transition).
  Same family as `server-rendering.spec.ts:127`. Not chased.

**Nov 16, later: the map from a category on a phone (the user: "Yes,
build it"; canvas 6wPoB3zuQiwGfWu3QUKcpH, rows D, G and the built row H):**

- Built Nov 17, for the user to try on the preview: the listing's map
  tile (B1). A phone's listing (its sheet on a category page, and its own
  page) has a small Google map, 120px tall, at the top of the address box,
  "On Food's map"; a tap opens the Map tab on the place, ‹ back to the
  listing. The user switched on the Maps Static API for the site's key
  (Nov 17). One picture a view, fetched when it scrolls into sight, at the
  tile's own width; none where Google refuses it (CI's localhost), so the
  e2e suites can't see it (unit-tested). **One change from the board:** the
  pill is top left, not bottom left, because Google's logo and credit sit
  along the bottom and must stay visible. Not on a computer (the map is
  beside the list there), nor in the map's own sheet.
- Found Nov 17, not fixed: `FindResourcesConnected`'s `replace` sync (the
  search box, Open now, filters, `?item=`) writes the address the same
  way, so Next never learns those either: by the same mechanism a refresh
  (coming back to the app) should drop them from the address. Read from
  Next's code, not yet seen in a browser. Left alone for now: telling
  the router re-renders everything reading `useSearchParams`, the cascade
  that sync was written to avoid.

**Nov 14, on this branch (appearance, held for its own PR):** the header
Categories menu and the Add a listing picker list categories by name only,
with no icons. The computer home's Suggest a listing card lifts on hover
like the other cards, and a click anywhere on it opens the picker.
(The picker has no Escape-to-close; small, not done.)

Board Q1 (Nov 14, built): on the phone home, Right now's rows are photo
rows, the category's picture filling the row with the words white over a
dark fade, and no chevron (the user, Nov 14). The phone's Try asking row
shows only while the search box has focus; tapping a chip keeps the box
focused. The computer keeps Try asking under its box as before. Still
drawn only: N1, N3, O1–O3, P1/P1b.

**Drawn Nov 18, parked by the user the same day** ("maybe it's fine the
way it is now idk" → "Park it for now"; today's home stays). If it comes
back, my recommendation was Flip C plain (the weekday board with small
square pictures); the full-pictures board got an "uch". (Canvas
https://claude.ai/artifact/AR8hb7s66iPhAdqsqhbQsU, "Phone home: boxes and
rows"): the user asked whether Right now should be a box and the
categories rows ("these bunched up boxes and pictures"). Three boards:
Today as built; Flip A, Right now as one white box of lines (the same
words as Q1, no photo, chevrons) and the categories as one white box of
rows with a 40px picture each; Flip B, the same rows with Right now as
one box split in two halves. Would undo Q1, R3 and Oct 17's tiles. Rows
come out about 70px longer than tiles. Then Flip C, the user's own
("truly reversing the way it is today"), a weekday and a Friday: Right
now as two separate boxes side by side, each category its own row 8px
apart, pictures held as small squares for a later round. On Friday the
two boxes are Shabbos (candles) and Shabbos shopping, white; the eruv
line becomes its own row under them; the cards' Minyanim/Zmanim and item
buttons are dropped (each box one tap). The user OK'd Flip C's layout
("Yes, no coding yet"), then asked for pictures: "Flip C: full
pictures" draws the weekday with every Right now box and category row a
full photo, white words over a dark fade. Not built until the user picks.

Boards U1 + U3f/U3g (Nov 14, canvas
https://claude.ai/artifact/1L9Ep2cBxk84xQ2BePNbzL, built Nov 15): the
computer home has Right now under Explore by Category, the same answers as
the phone, two photo rows side by side on a weekday; on Friday the candles
card and **Shabbos shopping** side by side (stacked on the phone). Shabbos
shopping replaces Before candles: the grocery picture, how many stores open
now have any of the admin's items, the closest, and a button per item
(Challah, Wine, Chicken) opening Grocery with Has and Open now on. Left off
the board: "· until candles" (a store can close before candles). No "Right
now" label on the computer (the user, Nov 15: "let's actually take off the
right now label"; may come back, they'll see); the phone keeps it and says
"Saturday" after havdalah instead of "Shabbos".
  - Right now is a card kind (`rightNow`) in Home page › cards. Next
    minyan and Jewish Times stay as cards an admin can add (the user: other
    communities may want them). A community with no card rows gets Right
    now by default instead of those two.
  - Migration 097 (allows `rightNow`): run on dev Nov 15, **not on prod**.
  - **Waiting on the user:** add Right now to Philly's cards and take off
    Next minyan / Jewish Times, on dev in the admin; on prod after 097,
    each with a yes.

Boards V1/V2/V3 (Nov 15, same canvas; the user: "yes, but I'm worried
about that admin cage getting cluttered"): an admin chooses what Right now
answers on a weekday, two at most, from the categories that can say
something about now: places with hours ("25 open now"), the minyan page
(the next minyan, to that day's davening times), the eruv (up or down).
With no choice made it's the first two categories with hours, as before
(Food and Grocery on Philly's). Built on the site Nov 15:
  - **The choice** is `site_settings.right_now_categories` (migration
    **098, not run anywhere**). Before 098 a save that changes it says
    it isn't set up; every other save still works.
  - **Computer home: anchors, drawn only, paused Nov 15 (the user's
    call to come back to it).** The problem: "too many fragmented pieces
    and not enough anchors". Liked but not yet approved to build: Explore
    on a white band from edge to edge, and the map as a band edge to edge
    too (W7c/W7d on the desk canvas 1L9Ep2cBxk84xQ2BePNbzL; the user: "we
    really nailed the category and map going full screen"), with Right
    now back under Explore, today's order, so no section-order write
    on live. Not settled: the middle piece between the bands, Right now.
    Drawn: W7e (one bar split in two), W7f (one box cut in four, pictures
    on a diagonal), W7g/W7h (a faint blue tray with a lead like the trust
    band's and raised white cells, two or three). The user picked
    neither ("not sure we've hit the middle pieces"). Also raised: You and
    What changed as extra cells only when they have something to say,
    not as sections (my view; nothing decided). Earlier boards in the
    row (W2b, W4-W4c, W5a/b, W6a/b, W7, W7b) are older options; the
    W7c-W7h boards use today's pictures and map from the dev site.
    Later Nov 15: someone the user showed it to liked Explore in two
    rows, so W7i/W7j redraw W7d with the tiles seven across (Philly's
    13 in two rows), the map at 540px (W7i) and at 420px (W7j, my pick,
    so the two bands weigh about the same). The user's worry: a shorter
    map leaves Suggest and Stay in the Loop under it too close to its
    size. W7k (drawn): W7j with those two quieter, about 135px instead
    of ~260 (21px headings, a small button, Stay in the Loop white
    instead of solid blue, the same words). The user: not seven across,
    five across with the All categories tile, so W7l (drawn) is W7k with
    two rows of five, the first nine and All categories last (the built
    tiles show 14 and the tile, in three rows). W7m (drawn): W7l for
    someone with saved places, three white cards across the top with
    what each is doing now and You's blue dot on one that changed;
    nothing saved, W7l. The user, Nov 15: the phone isn't much of a
    landing page and its tabs are what people use, so the phone home
    stays and its You tab gets the dot (PhoneYouDot). The user dropped
    W7m's Saved row ("if it's going to be this small... we don't need
    it at all"). **W7l and the You dot BUILT Nov 15**: Explore two rows
    of five with All categories on a white band edge to edge, Open now
    under it as it was (asked; left), the map a 420px band edge to edge,
    Suggest and Stay in the Loop small and white; a blue dot on the
    phone's You tab and the header's You link when a saved place changed
    since You was last opened (`/api/changes`, `useYouDot`). Dev's home
    rows were swapped so Explore comes before Open now. **Live needs
    the user's OK when it ships**: production's home rows are still the
    old order (browse, davening, listings, ... no Right now), so they
    want setting to browse, rightNow, map, suggest, subscribe. Dev's
    change log is all test-suite churn (its newest 400 rows are on test
    listings), so the dot never lights on the preview without a real
    edit to a saved place; production's log is real.
  - **What changed is live** (Nov 21; the code switch is gone). It shows
    wherever an admin adds it: Site › Home page › Phone › Tabs › Add a
    tab › What changed, or a header link on the Computer side. Its page
    (`/<community>/changes`) answers only while a tab or link has it
    (`changesLinked`). On live, Philly links it (checked Nov 22). The
    admin's own What changed screen (hiding a change) opens from a row
    on Reports. The user's view (Nov 15): an activity feed is the first
    thing after testers' feedback; my view was to lead with new places,
    closures, hechsher and minyan changes and fold small edits into one
    line. **Decided Nov 22: the feed** (the user: "I like my way"). The
    page already is one: every change, newest first, by day, with each
    night's run among them.
  - **What changed reads past deleted listings (Nov 15).** The log read
    took the newest 400 rows and the page then dropped any whose listing
    was gone; on dev the write suites' fixtures (4,307 rows in two weeks)
    filled all 400, so the page was always empty there. It now reads only
    rows on listings the community has. Dev has the 16-row seed
    (`scripts/seed-dev-activity.mjs --apply`, dated from today; `--remove`
    takes it off), so the preview's What changed shows something. Dev
    still has a leftover write-suite listing, "E2E Admin Write 6eabdb10-…",
    which shows there as new.
  - **W11 BUILT Nov 15** (the user: What changed and You should "look a
    little less boring"; canvas v90, row "What changed and You"; "leave
    out search and filter and if we need it we can add it"). On a
    computer, What changed, You, About and Privacy have the category
    pages' photo header (`PhotoHeader`, the community's home photo) with
    the title on it.
    - **Not drawn, not built:** a "Recent changes" box on each listing
      (raised Nov 15, undecided).
  - **About and Privacy, rewritten and redrawn (Nov 15)**, from the
    review page "About and Privacy" (artifact 8XRGFGqR1HXc9MWeJajwwj, v6:
    About v2 and Privacy and terms, both approved: "let's build this").
    BUILT. This replaces the "white box per section" pass and its two
    pending content changes (`promote-page-headings.mjs` is no longer
    needed: the new text has real headings).
    - **On the dev database for the preview.** Live still has the old
      text, which renders as a lead with no sections (readable, plain).
      **Writing the new text to live needs the user's go-ahead, after this
      deploys.**
    - **PostHog replays are mentioned** (the user, Nov 15, after asking
      whether sites usually say so): "and recordings of some visits, with
      anything typed hidden". The code records whenever Session Replay is
      on in PostHog's project settings (`src/instrumentation-client.ts`)
      and leaves PostHog's default of hiding typed input
      (`src/lib/deferredPostHog.ts`); the project settings themselves
      were not checked.
    - **Open question for the user:** is one contact email right for
      every community (the page rows are shared by all communities, and
      the email is Philly's)?
  - **Feedback, redrawn (Nov 15)**, from the same review page (v7, board
    Feedback; the user: "Yes, build it"). BUILT.
    - The computer page's "Rather email?" card gives the address About's
      text gives (one shared row, so Philly's for every community), and
      is left out when there is none. No per-community contact setting
      was added; same open question as above.
    - The heading and thank-you words stay admin-editable; the drawn words
      ("Feedback", "We read every note. If you left an email, we'll write
      back.") are the new defaults. Migration 099 changes the column
      defaults and any row still holding the old words. **Dev rows
      updated (Nov 16); 099's column defaults not run on dev; nothing run
      on live — live still says "Send feedback" until 099 runs there,
      which needs the user's go-ahead.**
  - **Fixed Nov 16: a new community's site could 404 at first** (CI on
    PR 387). Creating one marked the community list stale, so the first
    load of its address could read the old list. It's now expired outright
    on create. Same CI run: two admin-write tests waited too little on a
    slow runner, and RightNow's tests assumed the machine was in
    Philadelphia. **Not fixed, seen in that log:** the test project's
    moderation queue read failed once with "Failed to load current rows:
    Bad Request" (`submissionStore.ts`); the suite still passed, cause
    not looked into (the test project has no pending suggestion pointing
    at a place, so it isn't leftover data).
  - **Fixed Nov 15: the admin's campaign and banner photo on a phone**
    (the user: "don't seem to appear great on mobile"). The campaign's
    Ends date ran ~4px off its card, and the banner preview lived only
    in the computer's side column, so a phone saw a thumbnail and the
    word "Photo"; it now shows the banner as it will look under the
    dates. A category's banner photo (280px wide) kept Upload, Paste and
    URL beside it, off the card's edge, and the page moved sideways; the
    row now wraps them under the picture when there's no room.
    `e2e-admin-write/phone-photos.spec.ts`, 2 of 2 red on the old code.
    In the full admin-write run `category-open.spec.ts` failed once (it
    fetched `cat:cache-roundtrip-seed`, a category another test makes);
    it passed twice alone. Watch for it again.

### The health sweep (Nov 20; fix-first 1-8 merged in PR 403, Soon built in PRs 404–411, Later not started)

#### Report: the Soon list (Nov 20, an unattended run)

Found and not fixed:

- admin-write `main-dishes` "Use this" (local, full suite, Nov 21): fixed
  Nov 21. The place screen's one jobs read took over expect's 5s and each
  retry reloaded it away; the load now gets 15s (red on the old test with
  that read slowed 8s).
- e2e `listing-detail.spec.ts:537`: fixed Nov 21. A test race: it pressed
  the browser's Back as soon as Request removal showed, before the
  router had written its address, so Back left the listing. It now waits
  for the address (4 of 4 red on the old test with router requests slowed).
- e2e `search-reader.spec.ts:102` on the map (mobile, full suite, Nov 21):
  fixed Nov 21. Its "nothing read at 1.5s" check ran late on a loaded
  machine and caught the 2.5s pause's rightful read. Reads are timed now
  (red 4/4 with the pause cut to 1s).
- 25 of 104 older migrations can't be told run or not from what they
  made (a policy, an index, a data fix).
- 5 moderate `npm audit` findings, all `glob`/`minimatch` in Sentry's
  build plugin, build time only; they wait on Sentry.
- The readers that find a time inside running text (hours, calendar
  titles, the shul page and schedule readers, ask) weren't merged with
  the clock reader: they answer a different question.
- Watches' days are on New York's clock in three files: right for Philly
  and UES only.
- Rebuilding a fresh project from the migrations folder, and a restore
  drill: **done Nov 21** (`docs/backups.md`, "The drill"). All 104
  migrations rebuilt it; `scripts/restore.mjs` put the first live copy
  back, every count exact; the site ran on it. Files and sign-in weren't
  tried (no Storage or Auth in the drill). **For the user:** run 107
  (drops live's leftover `site_settings.map_zoom_radius_miles`), dev
  then live.

For the user:

1. **Turnstile and Upstash keys on Vercel's Production.** PR 404 (merged)
   makes a missing key refuse on live: contributions and the AI readers
   stop. Sentry shows nothing unresolved, and a refusal would be
   reported there, so they're probably set. Worth a look.
2. Run migrations 103, 104 and 105: dev, then live. 067 (Today's
   settings) waits on live until Today comes back (decided Nov 21).
3. Run migration 106 (drops the unused `site_settings.contribution_note`):
   dev, then live.
5. Check Database → Backups on live, and run the first live copy
   (`npm run backup -- --prod`, read-only).
6. Sentry cron monitors: the plan has one (checked Nov 21), so set
   `SENTRY_CRON_MONITORS=nightly-email` in Vercel's Production and
   redeploy. The nightly email already tells of the other jobs.
7. The next production build's log should say Node 24.
7b. ✓ An outside uptime check (set up Nov 21): nothing said if the whole
   site was down. UptimeRobot (free plan), signed in with the Jewish Tribe
   Guide GitHub account, watches `https://phillyjewishguide.com/philly`
   every 5 minutes and emails the Jewish Tribe Guide Gmail. Philly
   only: Washington is hidden, so it answers 404 to a monitor. **When a
   community is made visible, add one for `/<slug>` the same way.**
8. A design call: on a phone, You's saved places and searches can only
   be removed by a swipe.
9. Merging 411 brings in 405–410 too. 407's and 410's red runs predate
   the preview test's fix; 411 carries it.

- Live is missing migration 067; dev has everything but 105.

The user (Nov 20): use the lull to check the site is "actually being
built/run the right way". Six read-only reviewers (dead code and
structure, security, database, running the site, accessibility and
robustness, dependencies), each finding checked before it went on the
list. Marked **checked** where I confirmed it myself; the rest are read
from code by a reviewer. The user's order (Nov 20): fix-first 1-8 as
listed. All eight built (PR 403), then the Soon list (the report above).
Later waits for the user to pick.

Fix first:

1. **The public key reads every community's admin emails and preview
   tokens** (checked on the test project: all four communities, hidden
   ones included). Migration 027's `public reads communities` policy is
   `using (true)` and later columns joined it. **Built Nov 20**: migration
   103 drops all twelve public policies (nothing in the site reads with
   the anon key; it only signs admins in), which also closes hidden
   communities' listings and the anon subscriber insert (an earlier
   "refused" test of that was wrong: it asked for the row back, which
   needs a read policy). `noPublicPolicies.test.ts`, red 1/1 without 103.
   **To run: dev, then live (the user).**
3. **No backups or restore procedure** in the repo; the plan's backups
   and PITR need the user to check in Supabase. Photos in Storage too.
   **Built Nov 20**: `docs/backups.md` (the two copies, what to check,
   how to get things back) and `npm run backup -- --prod`, a read-only
   copy of every table and stored file (tried on dev: 29 tables, 152
   files, ~2 min). `backups/` is in `.gitignore` now. **For the user:**
   check Database → Backups on live (plan, how far back, PITR) and say
   what's there; run the first live copy. No restore has been tried.
4. **A broken alert path is silent**: the nightly email is the only
   alert and runs on what it watches; caught errors (AI reads, after()
   work) never reach Sentry. Fix: an outside heartbeat per cron, and one
   `reportError()`. **Built Nov 20**: every caught error in `src/app/api`
   (180 places, after() work included) goes through `reportServerError`
   (`src/lib/serverError.ts`): logged as before and sent to Sentry, one
   issue per place. A job that throws or says it failed is reported too,
   and the nightly email counts a send that failed as a failed run (it was
   a warning). The heartbeat is Sentry's cron monitors
   (`src/lib/cronHeartbeat.ts`), one per job, **off until the user sets
   `SENTRY_CRON_MONITORS`** in Vercel's production settings. The plan
   has one monitor (Nov 21), so the setting now names jobs too
   (`on` is all of them): `nightly-email` is the one to watch, since
   that email already tells of any other job that failed or didn't run. Red
   3/3 against the old code (the route guard, the job report, the email).
6. **`community_id` still defaults to 'philly'** on 9 tables; 027 says
   to drop it once a second community exists (checked). **Built Nov 20**:
   migration 104 drops it. Every insert in the site already named its
   community; the setup, seed and import scripts didn't, and now all go
   through `scripts/seedCommunity.mjs` (`COMMUNITY=<slug>`, default the
   config's). Also fixed on the way: their upserts keyed on `id` alone
   (already failing against the composite keys), and `FORCE=1 npm run
   seed` deleted every community's listings, now only its own. The form
   round-trip's test form names Philly. `noDefaultCommunity.test.ts`, red
   3/3 against the old code. **To run: dev, then live (the user), after
   this deploys.**

Soon:

- Migrations: nothing records which ran where; `contribution_note`
  drift; 16 "table missing" fallbacks hide a missed one; a fresh project
  can't be rebuilt from the folder (no grants since 056 was removed).
  **Built Nov 20, the code side** (`claude/health-migrations`):
  - Read Nov 20: dev, everything seen except 105. **Live: 067
    (`today_home`) not run**, its three `site_settings` columns missing.
    Harmless while Today is parked (the read is `select *`, and only a
    save of Today's settings needs them, which says so), but it is the
    one older migration live doesn't have.
  - **For the user:** run 105, dev then live.
  - **Decided Nov 21:** 067 waits on live until Today comes back. Run
    it on live in the same change that turns Today on in
    `src/lib/features.ts`, before that deploys.
  - `site_settings.contribution_note` was still there on dev and live
    (read Nov 20): migration 033 was deleted with the feature (Aug 27),
    but nothing dropped the column. Migration 106 drops it (written
    Nov 21; nothing reads it). **For the user:** run 106, dev then live. Rebuilding a fresh project from the folder (grants, and the
    restore drill) is untouched.
- Focus in dialogs and sheets, drag handles keyboard can't use, search
  results silent to screen readers, swipe-only actions. **Built Nov 20,
  the first two of four** (`claude/health-a11y`):
  - Done Nov 22 (item 61): the sheet's "Drag to resize" handle and the
    Nearby sheet's take Tab, Enter or Space, and the arrows, as the
    category split and the map sidebar's handles already did.
  - **For the user:** on a phone, You's saved places and searches are
    removed only by a swipe (the bookmark is computer-only, on purpose by
    its comment). Each can still be unsaved where it was saved (a place's
    listing, the save beside a search's box on its page), but not from
    You's list without the swipe. Whether a phone gets a visible remove
    there is a design call. Every other swipe (category rows, the map
    list) is a shortcut to actions the opened listing also has.
- Spend: no site-wide cap on the AI photo readers; Turnstile and rate
  limits fail open when their keys are missing. **Built Nov 20**: the
  two photo readers share a day of 300 reads (`PHOTO_READS_A_DAY` in
  `rateLimit.ts`), and past it answer as reading off, so the box offers
  typing. On the live site only (`VERCEL_ENV=production`), a missing
  `TURNSTILE_SECRET_KEY` refuses every check, and missing Upstash keys
  make the shared ceilings (this one and the question reader's) refuse;
  per-visitor limits keep counting in memory. Each is reported to Sentry.
  Local, previews and tests are unchanged. Red 6/6 against the old code.
  **Needs the user**: confirm both keys are set on Vercel's Production
  before this merges, or contributions and the readers stop on live.
- Dependabot's one group can't pass CI (container tag) and has blocked
  updates since September; Playwright held at 1.63 for production's
  Chromium (PR 402); `npm audit fix` is free; Node declared four ways.
  **Built Nov 20** (`claude/health-deps`):
  - `npm audit fix`, no `--force`, lock file only: Sentry 10.75 → 10.78
    (the critical one, a tunnel-route bypass), undici, zod,
    typescript-eslint, dompurify. 15 findings down to 5 moderate. All 5 are
    `glob`/`minimatch` inside Sentry's build plugin, used at build time
    only, and they wait on Sentry moving its pin.
  - Node: `.nvmrc` (24) is the one place now. `engines` was `>=20.9.0`,
    which lets Vercel take the newest major it has; it's `24.x`, so live
    runs what CI tests. CI's two `setup-node`s read `.nvmrc`, and
    `@types/node` went from 26 to 24. `versionsAgree.test.ts`, red 7/8
    against the old files. **For the user:** the next production build's
    log should say Node 24. Live's Node couldn't be read from here: the
    Vercel token can't open the project, and Sentry had no recent server
    events. This Mac runs Node 26; `nvm use` picks up `.nvmrc`.
- Two time parsers disagree ("8am" is Infinity in `parseTimeToMinutes`,
  checked); date helpers copied 8–9 times; `partDates` twice. **Built
  Nov 20** (`claude/health-cleanup`):
  - Not merged, on purpose: the parsers that find a time *inside* running
    text (hours, calendar titles, the shul page and schedule readers,
    ask). They answer a different question. `nightKinds.ts`,
    `watchJobList.ts` and `openedPlaceBoxes.ts` still hard-code New
    York's clock for the Watches page's days: right for Philly and UES,
    wrong for a community in another time zone.

Later or bigger:
~~foreign keys~~ (written Nov 21, below); ~~`details`
holding app state~~ (done Nov 21, below); ~~an old-iOS floor
decision~~ (below); ~~the parked Today
features~~ (stay parked, the user Nov 21); ~~`/inbox` per community~~
(left as it is, below); ~~this file's size~~ (finished work moved to
`docs/history.md` Nov 21, 8,039 lines to about 2,200); Partial
Prefetching before Next 17 (tried Nov 21, below; not on).

The user's calls on this list, Nov 21: Today stays parked, not deleted.
`/inbox` stays as it is: it's for forms, there are none yet, and forms
will get something better than `/inbox` when they come. What changed
is on the live site, as the user said: an admin's tab or header link to
it (`changesLinked`, Nov 15) turns the page on. The code switch
`features.whatChanged` is gone (the user, Nov 21): it had kept the
admin's What changed screen out of the console, so an entry couldn't be
hidden from a page visitors saw. That screen now opens from a row on
Reports (Reports stays one page), and the category list's foot has no
What changed link; where it shows is the admin's tabs and header.

Oldest iPhone (left to me, Nov 21): **iOS 16.4, so the iPhone 8 and X
(2017) and every one since.** That's what Next 16 builds for (Safari
16.4), and the site already holds to it: `browserSupport.test.ts` fails on
a JavaScript built-in past 16.4, and the three newer browser APIs in use
(`requestIdleCallback`, `checkVisibility`, `scrollbar-gutter`) each fall
back where they're missing. Going lower (iOS 15, the iPhone 7 and older)
would mean overriding Next's targets, more code rewritten for old phones
on every visitor's download (the home's JS budget is 400 KB), and React
and Next aren't tested there. Revisit only if analytics show real visits
from iOS 15 or older.

Partial Prefetching (live Nov 22, PR 427):
`partialPrefetching: true` sends an address that wasn't prerendered its
App Shell at once, before the page knows the address is real. That broke
two things: a made-up address answered 200, not 404 (7 e2e tests), and a
community made after the build bailed out of its prerender
(`NEXT_STATIC_GEN_BAILOUT`) or, read inside a boundary, had its stream cut
off (React #412). `ensureStatic = 'navigation'` on both community
layouts fixes both: such an address renders whole on its first request,
so `notFound()` runs before anything is sent. It needs
`generateStaticParams` on every screen with an id in its address, so the
admin's seven are each a server `page.tsx` and a client `Screen.tsx`.
`partialPrefetching.test.ts` fails if either layout loses the line.
(The proxy's list of real addresses, built and reverted first, commit
55ae2dc6, isn't needed.)

The gain is small today: a production build sends the same prefetches
either way (phone 3 requests, 225 KB, all the Map; computer 70 KB, What
changed), since the category tiles and most links have `prefetch={false}`,
and a category arrives on the click in about 0.4s with the flag on or
off. It is done for Next 17, which turns it on for everyone.

Foreign keys (Nov 21, `claude/foreign-keys`): migration 113 **run on
dev and live Nov 21** (the user). Every table's `community_id` points at
`community` (deleting a community deletes its rows), a listing's category
must exist (a category with listings can't be deleted; `delete_category`
takes them first), and a listing's menu readings and watches, a form's
responses and a category's banners and taught words go with it. History
keeps no key on purpose: `activity`'s ids and `submission.target_id`
outlive a deleted listing (live has 111 such approved removals).
`anchor_id` holds 'all'/'community' too, so it has none. Each key is added
NOT VALID and then checked against the rows already there; where old rows
break it (dev has test leftovers: 13 categories of deleted communities, 5
listings in gone categories, 50 menu readings of gone listings), it's
skipped with a notice and still holds for new rows. Surveyed (read only)
Nov 21: live clean. Checked on local Postgres 17: runs twice clean; a
listing in a missing category, a row for a missing community and deleting
a category with listings are refused; `delete_category`, `delete_form`,
`delete_community` and a direct community delete all leave nothing
behind.

Log retention, measured on live Nov 21 (read only): activity 447 rows,
daily_count 709, job_run 142, question_reading 53, submission 1,385,
night_note 0. job_run and night_note already prune themselves
(`KEEP_DAYS`). Nothing else needs a limit yet: at this size every read
is milliseconds. Revisit when daily_count passes ~50,000 rows (the
Missed searches tab reads all of a community's search misses, every day
ever) — then read the last year only, rather than deleting anything.

### `details` holding the site's own state: started Nov 21 (the user's yes)

**Changed again while building (Nov 21), to fewer steps and no change to
any reader.** `details` keeps a copy of the site's keys for good, kept by
the trigger, so nothing that reads a listing changes, and the copy can't
go stale. What changes is who may write those keys:

1. **Built**: migration 110 adds `state` and a trigger that copies the
   site's keys (`SITE_STATE_KEYS`, `syncFields.ts`; `site_state_keys()` in
   the migration, held together by `resourceState.test.ts`) from every
   write of `details`, and copies every row once.
2. **Built**: migration 111 adds `patch_resource_details`, which changes
   only the keys it's given (and an approved edit's columns) in one
   statement, with an optional "only if still" guard. It and the SQL
   functions that already write the site's keys (confirm, unconfirm, item
   marks, approved dishes) turn on `jpc.writes_site_state` around their
   update (re-created in 111 from their latest migration, the flag lines
   the only change). The first version attached the setting to each
   function instead (`alter function … set`), which Supabase's SQL editor
   refuses ("permission denied to set parameter"), so it rolled back on dev
   and live on Nov 21; `resourceState.test.ts` now fails on that, and on
   an update of a listing in a function without the flag around it. Every site
   writer of a listing's details goes through `patchListing`
   (`listingPatch.ts`): Google's job, the nightly sync, menu links and
   dishes, source dates, a category's field clean-ups, and approving an
   edit. So a save landing between a job's read and its write is no
   longer wiped. Where 111 hasn't run, `patchListing` writes the whole
   `details` as before. `siteStateWriters.test.ts` fails on a new whole
   write. **111 (fixed) needs running on dev and live** (dev is also the
   test project; 109 and 110 ran on both Nov 21).
3. **Run on dev and live Nov 21**: migration 112 turns the trigger round. A write not
   marked as a site writer keeps the listing's `state`, and its `details`
   gets the site's keys from it, so an approved week-old edit, an admin's
   save or a script can no longer wipe or roll back a confirmation, an
   item date or Google's record. A write that sets `state` itself keeps it.
   Checked on a fresh Postgres 17: a stale whole write, the patch,
   `confirm_resource`, an unrelated update, an explicit `state`.
   After it ran, the scripts caught up the same day: the seven in
   `scripts/` that write a listing's details and name a site key
   (`backfill-place-ids`, `backfill-verified-directions`,
   `migrate-mismatched-placeids`, `sync-google-hours`,
   `reconcile-google-provenance`, `migrate-davening`, and
   `merge-food-categories` while there) write through
   `scripts/patchListing.mjs`, and `run-test-project-server.mjs`'s fixture
   upserts send `state: {}` so they keep resetting a listing's
   confirmations. `siteStateWriters.test.ts` covers `scripts/` too.

The earlier order, kept for the record: reads merging `{...details,
...state}`, every writer writing `state`, then removing the keys from
`details`. Dropped because each reader would have changed for no gain
once only the site's writers can touch the keys.

The plan as first written:

A listing's `details` jsonb holds what people wrote (hours, notes, the
fields an admin set up) and, beside it, about 26 keys the site keeps for
itself: Google sync state (`googleSyncedAt`, `googleKept`, `notOnGoogle`,
`businessStatus*`, `lastSyncError`, …), confirmations
(`confirmedAt/From/By`, `sectionConfirmed`, `sectionFrom`), item marks
(`itemSeen`, `itemGone`, `itemMenu`), `googleFields`, `verifiedPlaceId`,
`legacyId` (`SYNC_INTERNAL_FIELDS` and `DIFF_ONLY_HIDDEN_FIELDS`,
`syncFields.ts`). Measured: 53 source files name them, and 10 SQL
functions write them in place (057, item marks, 065, the five
section-confirm migrations, 091's visitor confirm).

Why it matters: every write of a whole `details` has to carry those keys
through, or it wipes them. That is how save-survey item 2 could erase a
listing's Google state and confirmations, and why `prepareSubmission`,
the moderation diff and the editor each keep their own list of keys to
strip, hide or keep.

The move, in steps that each ship alone and leave the site working:

1. Migration: `resource.state jsonb not null default '{}'`, and a
   backfill copying the 26 keys into it (`details` untouched).
2. Reads: one `listingFromRow` merges `{...details, ...state}`, so every
   screen and test reading `item.confirmedAt` keeps working unchanged.
3. Writes, one writer at a time: the Google sync, the confirm and
   item-mark SQL functions (new versions writing `state`), the menu
   reader. Each writes `state` and still mirrors to `details` until 5.
4. Submissions and approvals stop carrying site keys at all: a payload's
   `details` is people's words only, and the strip/hide lists shrink to
   nothing. Approval writes `details` whole without reading it first.
5. A second migration removes the 26 keys from `details`.

Decision for the user before starting: whether it's worth it now. It
removes a class of bug (a whole-`details` write wiping the site's
state) that today is guarded case by case, and it touches most of the
listing code; roughly a week of steps, each needing a migration run on
dev then live at the right moment (step 1 before 3's deploy, 5 only
after 4 is live).

### The speed and scale sweep (Nov 20, on `claude/bands-and-search`)

Measured and dropped: leaving admin-only data out of the listings sent
with each page. The home is 90 KB compressed, and the admin-only keys are
about 5% of it; the bulk is schedules and hours. A slim index for the
home's search would be the real saving, later.

- **A morning watches run per community** (Nov 20, the user: "if that's
  something we could do now"). `/api/cron/watches` starts a call per
  community (`?community=slug`), each answered at once and run in
  `after()` with its own 300s; the run lives in `src/lib/watchesRun.ts`.
  Each run is saved under its community (`job_run.community_id`,
  migration 101, run on dev and live by the user Nov 20). The Watches
  tab, look-again, main dishes, the nightly email and Activity read
  their community's runs and the whole site's.
  To check on the first live morning after deploy: each community's run
  shows in its own tab, and Vercel's log has no "run didn't start" (the
  call reaches the site through its own address; a 401 or a Vercel
  protection page there would show as that). Two communities' runs can
  each read a site they share at the same moment; within one run, never.

Flakes seen this batch, to watch: `category-open.spec.ts` (a click asked
the server once, the re-run passed), the mobile prefetch budget (once).
`todo-scroll.spec.ts` has passed every run since its fix.
The test database was slow once since step 2 (run 44798511406, Nov 20,
19:05): integration's `rejecting a create submission…` timed out at 25s,
and cache-roundtrip's /about race test waited past 15s for a HIT, in the
same minute; both re-ran green. Integration takes 40–175s across the day
on old code too, so one slow run says nothing yet. But every suite now
hits the one test project at once, so watch for it: if it repeats, size
those waits to the database's slow spells, or separate the test project
from dev's (the user's call, see Nov 17 above). Not retries.

For the user: two home tiles link straight to a Google image thumbnail
and an iStock photo (Mikvah's is the iStock one, on live). Either can vanish,
and an iStock photo may need a licence. Left as they are.
Left as they are, on purpose: the inbox link is Philly's (one inbox, by
design), and notifications for a community with no admins go to the
site's own address.

### The admin review (Nov 18, on `redesign/suite-rows`)

- Mekor watch: one place on Google is filed once. The Brodsky Center was
  filed twice on Nov 4 (two names on Mekor's list, one Google place).
  The user rejected the longer-named copy Nov 18; checked on live Nov 21,
  read only: one copy waits, and nothing came back. 6 Mekor new places
  wait (Cinnaholic, Nothing Bundt Cakes, Magical Sweet Shop, Penn Hillel's
  Dining Commons, Temple's Kosher Corner, the Brodsky Center).

Still open:

- **Shul watches, to be rewritten rather than patched** (the user, Nov
  19: "I don't want patches anymore"). The plan:
  `docs/shul-watch-rebuild.md`. Nov 19: the nightly run is switched to
  the new rule on `claude/next-round` (PR 399); still to do there: the
  live data cleanup (look again in a week or two; any live write needs
  the user's yes). The listing's four boxes are BUILT Nov 20 on
  `claude/shul-listing`, stacked on PR 399; the changes it makes to
  earlier decisions (no waiting box, a row a day; candle
  lighting and havdalah left out though the board drew them, Nov 20) are listed in the plan's "The listing". Decided Nov 20: once a newsletter gives a week,
  it wins that part; a website change later that week files nothing ("No,
  newsletter wins"). Decided Nov 20 too: a calendar or newsletter week
  that matches the usual times still goes to To do, marked "The same as
  their usual times"; if those prove accurate, it may become the first
  thing the watch posts on its own. Kol Tzedek's and the Shtiebel's newsletters stay
  watched as a backup. What follows is the history. A dated week is still compared
  with and filled from the usual times (`keepUncovered`, `dropListed`,
  `compareTimes` on weeks), because a week replaces its day and the
  reader takes one highlighted time as a week. Decided Nov 19: we post
  schedules, not highlights (see `docs/how-we-work.md`). A week only from
  a whole-week source (calendar or newsletter); a highlighted time is
  ignored (Mekor's homepage "Fri 4:25" box); usual times are compared
  only with the shul's regular-schedule page. Found the same day: Lower
  Merion's full calendar (lowermerionsynagogue.org/calendar, every
  minyan every day) is never read; the watch reads its homepage. Mekor's
  site has no calendar, so its week is the newsletter's. Approvals (about
  40 a week for 14 shuls) left alone for now, to see if this brings
  them down. Newsletters read Nov 19 (a month of each, in the guide's
  Gmail): Society Hill, BZBI, Mekor and Kol Tzedek give the week; the
  Shtiebel's gives Shabbos only, which is taken (decided: Shabbos and
  weekdays are separate parts, and a source changes only what it covers); Sons of Israel
  has sent nothing. Details in the plan.
  **The shul listing is approved** (Nov 19, boards 5e–7e on canvas
  KYnj9bnY5aY5qg7bp6ty5M: "ok so this is what I want"): four boxes,
  This week (weekday grid) / This Shabbos / Usual weekday times / Usual
  Shabbos times, each part shown once, the other folded; Shabbos first
  after the last weekday minyan. The watch rebuild goes first (the user,
  Nov 19: "watch first"), then the listing. Spec in the plan's "The
  listing". Short sources decided Nov 19: less than a whole part is
  looked at only when nothing whole covers that part that week; then
  one matching every usual minyan is taken, and anything extra,
  different or missing goes to the admin. Each admin
  answer is kept so the watch can learn to propose it ("Admins are
  really just there to validate, not to answer"). Also agreed Nov 19:
  board 4's one-time setup is dropped; the watch picks one source per
  part (calendar, newsletter, schedule page, then anything else) and the
  admin checks it; and seven cases from live To do items go in as
  tests (plan, "Cases from live"). Dry run done Nov 19 (plan, "Dry
  run"): four wiring faults found and fixed. The user handed the rest to
  Claude (Nov 19, "take it from here"): newsletter before calendar, and a
  short source matching the usual times files nothing. Switch being built;
  live data cleanup still needs the user's yes.

### The public site review (Nov 18, on `claude/public-review-46a065`)

Left out on purpose:

- Forms are hidden (Oct 31), so the intake wizard's findings wait until
  they come back: answers to questions a branch hid are still sent, a form
  ending on a single-choice question has no Submit, a failed Turnstile
  says "refresh" and loses the answers, the steps are raw `pushState`, the
  "✅" and section emoji, and Support/Volunteer as the generic wizard.
- The parked Today home stays parked (the user, Nov 18).

Done:

- Speed and phones (items 35–41):
  - `/` redirects with 307, not 308: it follows a remembered community,
    and a browser keeps a permanent redirect after the visitor switches.
    **Your call:** the installed app's name and icon are Philly's for
    every community (`manifest.ts`).
- Tidying (items 33, 42–44, 47):
  - A community's own admins set its default location (Nov 19), the
    place a visitor is taken to be until they set their own: Settings ›
    Default location, one place picker labelled "Until a visitor sets
    their own location, we use", a small map of it, its time zone, Save.
    It starts as the city picked when the community was made. Only a
    place picked from the list saves; the time zone follows the place
    (`tz-lookup`); the community's name and region don't change. The
    picked place's name is kept in `map_center` (`label`), so no
    migration. `PUT /api/admin/default-location`, any of the community's
    admins, then `revalidatePublicContent`. Checked locally on the test
    project: the home's zmanim moved to the new spot, and the row was put
    back. Not seen locally: the map and the picker's suggestions (Google
    refuses the key on localhost) — check them on the Vercel preview.

### Open from the boxes and fields work (Nov 10)

The user's answers on Nov 10, evening, and what was done with them:

- **The listing is back to how it was before round 3** (the user: "I like
  it the way it was before. The only thing we were thinking of changing is
  just grouping fields together. Experience shouldn't change."). The
  hechsher under the name, the amber "What isn't kosher" box after the
  buttons, Delivery's own box and the Certification button are all back.
  Only the admin's grouping (a hechsher's caveat, note and certificate as
  parts of it; Delivery's WhatsApp link as a part of Delivery) stays.
  - **Every box takes every field** (the user: "Yes, anything takes
    anything"; then "I can not for the life of me understand why we're
    still having existing boxes not being editable and those add a fields
    not showing every field"). BUILT Nov 10:
    - **Editing follows the listing; admins arrange it** (the user: "an
      admin should have customization power to organize the website how
      it works for them", with simplicity for visitors first; 8bdf3495).
      The rule, whole: the add/edit screen follows the listing's boxes
      (their order, their names, where each field sits, the address and
      phone included), and anything that is a screen of its own gets its
      own section right where its box is: davening (as usual weekday,
      usual Shabbos, this week, next week), an item list (Main dishes),
      a list of people to call, and hours (Oct 11). Also not a box: the
      top keeps name and photo first, then the kind and the kosher row,
      as the listing's top does (the amber "What isn't kosher" box is
      edited in that kosher row); adding, sections still empty wait under
      "Not on the listing yet". A hospital's Shabbos section is named
      "This Shabbos", as its box is. Not yet true in the code: hours are
      broken out only from Contact; in an admin's own box they're edited
      inside that box's section (proposed fix, waiting on the user).
- **Computer home: the hero centred** (BUILT Nov 11, the user's yes to
  board C on the desk canvas: "much calmer and more directs my attention").
  The headline, the big search and what to try are centred over the photo,
  now full width and dimmed; white type. Named changes: Browse Categories
  and View Map are gone from the hero (the header has Categories and Map),
  and the header no longer goes see-through over the hero (dark header
  text can't sit on a dimmed photo; the board draws it white). No line
  under the headline (the user, Nov 11), and the admin's "Line under it"
  field is gone (the stored value is left, unused). Everything below the hero is unchanged, and the
  phone home is untouched. Held off for a look with real people: the
  showcase sections, search in the header.
- **Open from Nov 11's home review** (the user's notes on the built hero):
  - Explore by Category showing every category instead of "More": held,
    to ask visitors.
  - Explore by Category as photo tiles (board H1 on the desk canvas, the
    user: "soooo much better. let's do it"): BUILT Nov 11. Five across, the
    name under each photo, no counts; the first nine and an "All
    categories" tile (was "More"), which expands to every tile. A tile's
    photo is the category's own picture, else its wide card photo, else its
    line icon on grey, else its initial (never its emoji). Changes to
    earlier decisions: the 64px circles with listing counts are gone on the
    computer. Fixed with it: the eruv card never found Philly's eruv
    category's picture (its id is `eruv-information`; the card is always
    `eruv`), and the trust band's point text ignored its two-line clamp.
    Open: the phone's category tiles still mix photos and tinted icons;
    H1 didn't cover them. Networking's and Eruv Information's pictures
    don't work as tiles (generic tech art; a blurry thumbnail).
  - **"Everything on one map" card** (board G3, the user, Nov 11: "let's
    build this and let's have it in the admin too with room for
    adding/changing the photo"): BUILT Nov 11. A wide card, a row of its
    own like Categories: a photo on the left, "One map / Everything on one
    map", the community's five biggest categories by name, and "Open the
    map"; the whole card links to the map. No map is drawn in it (the
    drawn one in G "looks very fake"). Its photo is set in Site → Home page,
    under "Cards under the search", while the card is in that list ("Map
    card photo"); with none it shows the plain map glyph. It is the old
    'map' card kind come back, offered again in "+ Add", and the default
    for a community with no cards saved, after Categories. Computer only.
    Named changes: the map card was retired (it embedded the map); it is
    back as a link. City Hall moves from the hero to this card, and the
    hero gets a photo of the community, still to find (the user's call,
    in the admin). Needs **migration 095** (`site_settings.desktop_map_image`)
    to save a photo: not run on dev, test or live yet. Without it the card
    still shows (glyph), every other setting still saves, and choosing a
    photo says it isn't set up. **On live, Philly already has an old 'map'
    row** (after Suggest a Listing, before Stay in the Loop), so the card
    appears there once this deploys; move it in the admin. Fixed on the
    way (found on dev): the card moved by keyboard could land inside a row
    of two and be squeezed to a third of the width; it now passes rows.
  - **Computer home, one thing at a time** (board G5b on the desk canvas,
    the user, Nov 11: "Let's first build out the drawing with no
    picture"): BUILT Nov 11. Top to bottom: the photo, the trust strip
    (no chevron, lifts on hover), Explore by Category in three rows of
    five (14 tiles and "All categories"), two white answer cards side by
    side ("Next minyan / Maariv 7 PM / the shul · distance" and "This
    Shabbos / Candles 4:28 PM / Friday · Havdalah Saturday 5:28 PM", each
    one link, no chevron, lifting on hover), the map card 540px tall, a
    plain "Know a place we're missing?" card with "Suggest a listing", and
    a navy "Stay in the Loop" box (email and Sign up only: every category,
    new places and closures). Named changes: the minyan and Shabbat cards
    lose their photos, headings and buttons ("View Times", Minyanim / All
    zmanim / Eruv); the Shabbat card is white, not night ink; Suggest
    loses its photo; Stay in the Loop loses its category picker and
    switches on the home page (they stay on the manage page every email
    links to); the "Jewish Times card heading" setting is removed (no
    migration; the column is no longer read). The default order for a
    community with no cards saved is the G5b order; **Philly's live order
    is the admin's** (Categories, Davening + Suggest, Map, Shabbat, Stay in
    the Loop), so it needs moving in the live admin to match (dev is
    moved). Differs from the board: "This Shabbos" (the site's word) not
    "This Shabbat"; a small source line under the Shabbat time (Hebrew
    date, place, Hebcal.com), kept for visible trust. Fixed on the way:
    the minyan card linked to (and drew the glyph of) the first category
    with a minyan field, Food on dev, instead of the shuls page the
    schedule reads. The map card's picture came after (below).
  - **Map card picture: an OpenStreetMap street map** (the user, Nov 11:
    "OSM, farther out", picked over a close-in Center City view and over
    Google's Static Maps). BUILT Nov 11. `scripts/map-card-picture.mjs
    <slug>` makes one saved picture from the community's map centre,
    framed about as wide as the map page opens, centre 70% across (right
    of the words), and sets it as the card's photo with the credit
    OpenStreetMap asks for; the card shows "© OpenStreetMap contributors"
    small in the corner. An admin's own photo replaces both. It differs
    from the Google map page in colour (pink and orange main roads, more
    green), not framing; the user accepted that. The picture fades to the
    card's ground under the words (180 KB on the home before, over the
    150 KB image budget; 110 KB after), and waits until the screen
    measures as a computer: fixed on the way, phones were downloading
    the card's picture, any picture, though the card is computer-only
    (since G3; unseen until a picture was set). **Dev has it. Live needs
    migration 095 first, then the script with `--prod --apply`: both need
    the user's go-ahead.**
  - **Phone home as board K1c, computer footer as K2** (the user, Nov 11:
    "I like it" to K1c; K2 "I like the footer for desktop"). BUILT Nov 11:
    - The tiles sit in one white box under a small "EXPLORE BY CATEGORY"
      label, the same label and box as Right now's, so the home reads
      label, box, label, box.
      Changed Nov 12 (board M1, the user: "Build M1"): the white box
      round the tiles is gone. The photo tiles are cards themselves, so
      it read as a box in a box. The tiles sit on the grey page under
      their label, as wide as Right now's card, which keeps its box.
      Drawn, not built: M2 (white page) and M3 (white page, Right now as
      bare rows).
    - No icons on the phone home ("It feels childish"): a Right now row
      shows its category's picture, the same as its tile, and none when it
      has no picture; a tile with no picture is its tint and its name.
      Changes this morning's "small badges stay icons" for these two spots.
      The search lines keep their icons; not asked yet.
    - Drawn, not built: K1 (names at the bottom in the box) and K1b (K1c
      with icons and the heading inside the box).
  - The big map: G2 on the canvas, a card in words only (map glyph, "ONE
    MAP", "Everything on one map", one line, "Open the map"), the whole
    card tappable, under the categories. The user didn't want a drawn
    map. Not built: waiting on the user's go-ahead.
  - A category's own picture ("Or use a picture instead") now shows on
    every home badge of it: computer tiles, search rows, phone tiles,
    Browse, Right now, the Add picker. It used to show only in the search
    dropdown, so Food's new picture never appeared. BUILT. Change to an
    earlier decision: the search rows had dropped photos because the wide
    home-screen photo turns to mush at 32px; this is the separate picture
    chosen for the icon spot. Open: pictures for the other categories
    (Food is the only one so far, so it stands out among icons).
- **"Synagogue | Minyan" (first "By synagogue | By time") replaces the green Minyanim card** (BUILT
  Nov 11, the user's yes to D1/D2 on the desk canvas, "Plain switch, as
  drawn"). The list's heading is a two-part switch on phone and computer;
  By time is the Minyanim view at `?davening=1`, a history step as before.
  The page title stays the category's name in both (it used to turn into
  "Minyanim by time"). No count beside it in the view (the user, Nov 11:
  "we don't need to say how many minyanim left today"). The days are small
  pills across the top of the white box, as board D1 drew them (the user,
  Nov 11); a Yom Tov keeps its name on the pill, a plain date is only its
  hover title (changes the two-line day + date tabs). No number in the
  switch either (the user's yes, Nov 11: "By synagogue instead of the
  number"), so the list no longer says how many places it holds. Named change: on Oct 6 the user
  dropped a toggle because "if we need a sign the toggle isn't
  noticeable"; reminded of that, they still chose plain. Held off for a
  look with real people: next minyan in rows, one map switch, side by side.
  Renamed later on Nov 11 to "Synagogue | Minyan", no "By" (the user:
  "take out 'by' and replace time with minyan"). Then as tall as Filters
  beside it, 40px (was 34px; the user: "Yes, match it").
- **To do's week box marks only what changed** (Nov 11, the user on the
  Shtiebel item). A week read again comes with every minyan under a new id,
  and the box matched the site's by id, so all of them said "New". It now
  pairs by id, else by day, tefillah and time (`pairWithListing`, also in
  the change count): an unchanged minyan has no mark, and a note-only
  change says Changed with the old note crossed out under the new one, the
  way a changed time shows what it was. Two admin-write flakes seen while
  running it, each green alone: todo-scroll's resize line and
  category-open's no-request check. todo-scroll's "keeps the row you
  clicked" failed once more on Nov 19 (562px off), green 3 of 3 alone,
  and again Nov 20 under the full run ("the list came back somewhere
  else"), green 4 of 4 alone. Third time: worth a look of its own.
- **A shul's week read again with its notes only reworded files nothing**
  (fixed Nov 11, South Philadelphia Shtiebel). Its calendar is read twice
  a week, and the AI wrote "until 8:00 AM" one time and "until 8:00 AM;
  coffee and learning" the next, at the same times, so the queue held a
  change the same as the site. A note that only drops or rewords words
  the listing's note has now keeps the listing's (`keepListedNotes`); a
  new word still goes to the queue. The Nov 11 Shtiebel item in the live
  queue predates this and is the user's to reject.
- **One nightly email instead of one from every watch** (built Nov 12,
  as drawn in N7-N9 of canvas S7uB4KuZQtdF6bJywzUZBd). After the last
  job (`/api/cron/nightly-email`, 9:45 UTC), each community's admins get
  "Philly Jewish Guide · Nightly watches: 5 to check": the night, a
  sentence put together by code from the counts, Waiting for you (a row
  a place, opening it in To do, "Also in To do: N from earlier nights and
  N from people", Open To do), Stopped working in red (a watch's place in
  Watches, or the Watches tab for a job), Changed on its own (Google).
  None on a night with nothing at all. Waiting for you is read from the
  queue at send time; a watch that broke from its `failingSince`; a job
  from its runs; Google from `night_note` (migration 096). Gone: the
  emails each website, newsletter, Keystone-K, Mekor, Refuah and eruv
  website watch sent, the watch broke / working again emails, the job
  broke / working again emails, Google's status digest from the nightly
  sync and its immediate "permanently closed" email (now a row). Kept as
  they were: a person's submission emails, the eruv-map line alert, and
  the status email after an admin's own Google refresh. Not in the email,
  on purpose: the times themselves, and "working again". With nothing
  waiting but something broken, the subject says "1 stopped working".
  Phone, computer and quiet renders checked against N7-N9. Migration
  096 is on live too (checked Nov 19). Not seen in a real inbox yet: the
  first one goes out the night after this reaches the live site.
- **A line turned down in a shul's week isn't filed again** (fixed Nov 12,
  prod queue). A read week is filed whole, so a line the admin rejected
  came back whenever anything else in that week changed: Kol Tzedek's Bar
  Mitzvah note (rejected 3 times, back as #1347), TBZBI's Sat 9:30 and
  Zoom links (twice, back as #1352), Rodeph Shalom's Thursday note
  (twice, back as #1351). Each day's tefillah is now weighed on its own
  (`leaveOutTurnedDown`): one the page gives exactly as a turned-down
  suggestion of this watch gave it, with no approval for that week since,
  stays as the listing has it and leaves the note. The page giving that
  day something else still files, and so does the rest of the week. The
  items already waiting in the live queue predate this and are the
  user's to decide.
- **+ Add opening on Find the place, with AI a tap away: drawn, waiting
  on the user** (Nov 10, canvas
  https://claude.ai/artifact/5PNWucNyGPpCgnVRs6Rw9H, boards 1-4). The user
  asked whether the box should start with AI; the recommendation was no.
  The boards: the box opens on today's Find the place search, titled "Add
  or update a place", with one row under it, "Paste a post or photo",
  which opens today's reader (its own step, back chevron, "See what
  changes"). "Not on Google? Fill it in yourself" shows only once
  something is typed. The Eruv page's box is unchanged. Not built.
  The user found that "a lot going on" (Nov 10: "I liek to stick to one
  thing at a time that any customer is seeing"), so boards 1b-3b redraw
  it as one box: the search with a camera button inside it, one list
  while typing (the guide's places first, a Google place the guide has
  shown once, "Not listed? Fill it in yourself" as its last row), and a
  pasted post turning the same box into the reader with "See what
  changes". Both rows wait on the user.
- **Later (the user, Nov 16): + Add might start by hand, with AI as the
  option**, the opposite of today. Not now ("that's for later"); nothing
  drawn or built.
- **Mekor's Shabbos 9:15 PM couldn't be found to change.** This Shabbos's
  times came from two posts, a person's "Nov 8 – Nov 13" and the website's
  "Nov 14", and Edit opened only the first. Now Edit opens every post the
  box shows a time from, and Edit listing's "This week's schedule" lists
  them all and saves them into one.
  - **The live times are fixed** (the user's yes, Nov 10): Sat Nov 14
    Shacharis 9:15 PM → 9:15 AM, Fri Nov 13 Mincha 7:00 PM → 4:30 PM.
    Backup of the row before: the session scratchpad's
    `mekor-prod-backup-nov10.json`. Mekor's own site says "9:15PM", so the
    website watch may file it again: reject it on To do.
  - Dev's Mekor holds the live times (copied to reproduce it).
- Still held or open from before: boxes fold in Fields (held), a box's
  trash can on no board (held), big fields as rows inside any box, "Within
  a walk" and "Before it's opened" on no board, Mikvah sections not drawn,
  "How it looks" on a phone not built.

### Waiting for a yes to change the live site

The rule (AGENTS.md): nothing is written to the live database without a yes
for that exact change, in the same conversation. Show the dry run first.

1. ~~Philly Synagogues' "Minyan" field and rename~~ Dropped (Nov 19, the
   user: "that just feels like an extra question"). No listing asks for
   missing weekday or Shabbos times any more, shul or not, so nothing has
   to say which places are shuls; the `minyanOnly` field setting is gone.
   Later, if a minyan that isn't a shul ever comes in: where it shows (the
   user could hear it not being on the Synagogues tab at all).

1b. **Eruv status by email (6c):** migration 084 is run on both databases
   (the user, Oct 19). Northeast's address is set on live and its emails
   arrive (checked Nov 19: one kept that morning). Elkins Park's sender is still unknown.
1c. **"Candle Lighting & Zmanim"** (decided Oct 20): the user renamed it
   on live Oct 20 (label and plural). Its description there is empty,
   and nothing waits on it (Nov 19): search finds the page by its built-in
   words ("havdalah" included), the admin has no description field, and
   the only thing it fills is a shared link's preview line. Idea for later,
   not now (the user): the site writes that line itself from what the page
   is, and stops storing a description. Until the three-line tiles are
   live, the phone home cuts the name to "Candle Lighting &…".

### For the user or the community

2. **Every live place has a date** (checked Oct 17, 11 PM: 155 of 155).
   80 were stamped confirmed on Oct 17 with the user's yes (`confirmedAt`
   2026-10-18T00:00Z, backup in that session's scratchpad); the last
   undated one, The Brazillian BBQ (spelled so on live, off Keystone-K's
   list), was confirmed by someone that evening. The trust line now says
   "every listing dated" once the live cache refreshes (any admin save).
   Shtetl, Rita's, New York Bagel Bakery and Sababa Falafel (checked on
   live Nov 19): Shtetl is archived. Google says three of the four live
   Rita's and New York Bagel Bakery are closed temporarily (Rita's is
   seasonal). Sababa Falafel is marked Not on Google (since Oct 26,
   checked on live Nov 21): nothing to do.
3. **Check the menu reader's browser on the preview** (Oct 20): Admin →
   Main dishes → Insomnia Cookies → "Read again" should come back with
   cookies, brownies and ice cream within about 20 seconds. It's the one
   part that can only run on Vercel (see "a menu page built by a script").
   Oct 21: it ran there, but Insomnia came back as a cookie notice. Now
   "Read again" on Ben & Jerry's, Center City Pretzel, Insomnia and
   Diane's says why each fails (see "a menu that can't be read says why").
4. **Go through the menus read, after that** (the user, Oct 21): for each
   place read, what the reader got right and which dishes it missed.
   Dishes added by hand are now looked for on each read after (see
   "dishes added by hand are checked"), so "Read again" after adding
   them shows which the reader finds.
   **Oct 26, "is the reader picking up what I added?"** On the live site
   5 places had 33 dishes added by hand (Espresso Cafe's Bagels, the 8
   flavours on each of the 4 Dottie's Donuts). None had been looked for:
   all were added after the Oct 22 reads, and a menu whose words don't
   change was never read by the AI again. Asked locally (nothing saved),
   the reader found all 33 ("Cream Cheese Bagel", "chocolate, vanilla,
   …"): not a missed dish, a name mismatch or the wrong page. Now:
   - Each dish no read has found yet says, on its place's Dishes box on
     the kind page (and on its Dishes line under "more checked"): On its
     menu, Not found on its menu, or Not looked for yet.
   - The daily run reads an unchanged menu again when its listing has
     dishes the last read never looked for, from the run's 3 AI reads
     (`dishesToLookFor`). One it names gets its menu date; one it doesn't
     waits on the kind page.
   - Fixed Nov 19 (`claude/next-round`, not live until it deploys):
     branches that share a menu page share one watch, on the first
     branch, and an unchanged menu was read again only for that branch's
     dishes, so a dish added by hand to another branch alone was never
     looked for (Dottie's (4), Rita's (4), PLNT Burger, Playa Bowls, LUHV,
     Insomnia on live). Now every branch's unlooked-for dishes are looked
     for, each by its own reading (or the first branch's, if it has
     none). A dish any branch lists is asked about and isn't proposed as
     new to the others; one the menu lacks waits on the branch that lists
     it, and isn't looked for again.
   **Oct 26, "why does HipCityVeg say Oct 17, and Goldie?"** Two causes,
   both fixed on `redesign/oct18-fixes` (not live until it deploys):
   - Menus are checked last each night, and the shul and mikvah pages
     spent the run's AI reads first: on Oct 26, 1 of 22 reads was a
     menu. A changed menu (Goldie, Sweet Box, Roling's, Nanas, Sweet
     Trading, Gelbstein's) kept its old date night after night. Menus now
     have 8 reads a night of their own (`MENU_READS_PER_RUN`), taken
     first, then the shared ones. Not ordered by who waited longest: with
     8, every changed menu found on Oct 26 is read in one night.
   - 7 places never read (HipCityVeg, Lipkin's, PKS, Center City Pretzel,
     Star of David, The Brazilian BBQ, The Kosher Grill) had dishes dated
     by the Oct 17–18 reads, before readings were kept. Dated dishes kept
     them out of the morning first read (they looked "sent through the
     site"), and with no reading and no menu link they had no watch. The
     morning read (`/api/cron/read-menus`, 5 a morning) now reads them
     too; one that agrees with the listing dates its dishes, one that
     doesn't waits on the kind page, and from then on the place has a
     watch. A place whose website menu can't be read now says so ("Menu
     can't be read") instead of nothing.
   - **"Seen today" on a menu never read** (Charlie was a sinner., Oct
     27): an unchanged page dated again every dish already dated, and 17
     live places had dates from the Oct 17–18 reads but no reading. So
     their dishes said "seen" each morning the page (Charlie's home page)
     didn't change, while the Menus line said never read. An unchanged
     page now dates only after a kept reading found dishes on it. Their
     dates stop moving; the morning first read reads them.
   - Mike's, Bar Bombón and Mama's need a browser to draw their menu,
     1 a night. Tasty Twisters isn't stuck (checked on live Nov 21, read
     only): its watch dates all six dishes each morning (07:02 that day);
     Oct 22 is its menu's last AI read, which rightly stays while the page
     doesn't change.

### Getting the branch live

4. **Migration 083 (`confirmed_by_visitor`) is run on both databases**
   (the user, Oct 18): a visitor's Yes on a whole listing says "Confirmed
   by community".
   077 and 082 are on live too (checked Nov 21 with the user's OK, by
   writes that keep nothing): an eruv suggestion got past the type rule
   to the community key, and confirm_section took 'contact' and answered
   from its cooldown without writing. 067's
   columns (Today) are missing too, harmless while Today is held back.
6. **Shul newsletters** (built Oct 18 on `redesign/shul-newsletters`, not
   merged; no migration). The guide's Gmail (phillyjewishguide@gmail.com)
   is subscribed to shul newsletters. A Google Apps Script in that account
   (`scripts/newsletter-apps-script.js`) runs hourly: it asks the site for
   the newsletter senders on the Watches tab and sends only their new
   emails to `/api/inbound/newsletter` (since Oct 18, the user: "every email
   seems excessive"; it used to send the whole inbox and add each stranger
   as an unlinked row). The AI reads each for the shul's times, from the
   words or else its PDF or picture, and for anything it says about other
   places in the guide. It reads from the day the email was sent, so an old
   one's "this Shabbos" is never filed as next week's. Each change goes to
   the queue as "Shul newsletter (automated)", from "<shul>'s newsletter",
   and approving it dates the listing "Confirmed by <shul>". Each sender is
   a row on the Watches tab ("Newsletter from …"), added there by address
   with its shul; a new subscription is picked up on the next run, from the
   last two weeks. A paused one isn't sent. The daily watch run flags a
   newsletter that hasn't come in a month.
   **For the user:** `NEWSLETTER_SECRET` is in Vercel; redeploy Production
   so it applies (the 503 on Oct 18 was the old deployment). Once the
   senders-only change is live, paste the new script over the old one in
   script.google.com (the secret property and the hourly trigger stay),
   then run `readNewsletters` once.
6c. **Eruv status by email** (the user, Oct 19; built on
   `claude/zen-golick-e5ddec`, migration 084 run on dev and live). Northeast
   (a groups.io list) and Elkins Park announce up and down only by email.
   Each eruv's status source (its page, or the address its emails come
   from) is set on the admin Watches tab since Oct 19 (it was on Eruvim). The Gmail script that sends shul
   newsletters sends these too, since the site lists them with the
   newsletters' senders. No script change is needed.
   Each email is read by the status page's own sentence reader, never the
   AI (`src/lib/eruvEmail.ts`), and goes live at once with no approval, as
   a page read does. It reads the subject and the body, leaving out a
   quoted reply and the list's footer. It is dated by when it was sent.
   **How long it counts (decided here; tell the user):** through the
   Shabbos of the week it was sent, Sunday to Shabbos. After that, Sunday
   to Thursday say "Up last Shabbos" (or "Down last Shabbos") in grey, and
   Friday and Shabbos say "Not posted yet this week" in amber, as Lower
   Merion's dated post does. A down expires the same way, since nothing
   reads it again. Until the first email: "Not posted yet this week". A
   Shabbos followed by Yom Tov on Sunday shows "last Shabbos" on Yom Tov.
   Not handled yet.
   An email that says both up and down marks the status "Couldn't read
   their status", as such a page does. One that says neither (other news)
   changes nothing. Either way the email is kept on the eruv's row on the
   Watches tab, where
   an admin can say "It says up", "It says down" or "Not about the
   status". Up or down goes live at once.
   An eruv has a status page or a status email, not both: a page is read
   again all day, while an email stands for its week.
   A mailing list sends each email from whoever posted it, so a list is
   matched by its own address: the Gmail script searches `list:` too and
   sends each email's List-Post address, and the site matches an eruv (or
   a shul newsletter) by it. groups.io's owner and sign-up addresses
   (`…+owner@groups.io`, what its page shows) are kept as the list's.
   **Northeast:** `jcor-ne-philadelphia@groups.io`, set on dev Oct 19.
   **For the user:** subscribe phillyjewishguide@gmail.com to the list;
   after this branch is deployed, paste the new Gmail script over the old
   one (the secret and trigger stay); Northeast's address on live is set
   (checked Nov 19). The script talks to the live site, so the preview can't receive
   a real email.
   **Open: Elkins Park.** No sender yet: how YIEP announces its status
   isn't known (ask 267-415-6760, yiep.org, whether there's an email
   list). Once the user sends its sender address, it's Add a watch → Eruv
   status on the Watches tab, no code: dev first, then live with a yes. Until then it
   shows "No status online".

6a. **Mekor Habracha's kosher list** (mekorhabracha.org/center-city,
   78 places, "Last Updated 2026-10-12"; the user, Oct 18: stay in sync,
   and flag a hechsher we show that they don't). Compared with the live
   guide Oct 18, read-only:
   - **Every IKC place we list is on Mekor as IKC except two.** Zevi's
     Bakery: not on Mekor, but its own site says IKC. **Magical Sweet
     Shop: we say IKC, Mekor says Keystone-K, Keystone-K's list doesn't
     have it, its site says only "Certified Kosher".** Nothing records
     where our IKC came from (there since at least July), and its
     certificate link points at one of our own preview pages. Needs a
     person to find out (call 856-309-1100, or ask Mekor).
   - **On Mekor, not in the guide:** Cafe 613 at Temple Hillel, Shevy's
     Babka Paradise (Chabad at Penn; Spring Garden St), Z Candy Bar,
     Mike's Chicken (KCL, Lakewood delivery), La Chic N Sweet (Rabbi
     Amiram Gabbai, no address), Cinnaholic (Cherry-K; Mekor's address is
     Tasty Twisters'), Kosher Experience x2 (Cherry-K). Kosher Corner,
     Penn's kosher dining and the Brodsky Center are already in the live
     queue from Keystone-K's watch.
   - **Archived here, still on Mekor:** Shtetl, Rita's Roosevelt Mall,
     Nothing Bundt Cakes Springfield (none on Keystone-K's list now, so
     likely Mekor is behind), and PLNT Burger Jenkintown, which Mekor
     lists as IKC while ours said Keystone-K: may belong back, as IKC.
   - **Smaller:** Nothing Bundt Cakes Cherry Hill and Marlton are
     "Cherry-K" on Mekor, "Keystone-K" here (Keystone-K's list has both).
     Mekor calls Lipkin's "Best Cake Kosher Bakery" (same address, phone
     and Keystone-K page).
   A daily Mekor watch, shaped like Keystone-K's, is proposed as its own
   piece of work; its first run would file the above in the queue.

### Up next: Site → Category pages, organised and cleaned up

**Built Nov 9: a field, how it looks** (canvas boards 33c and 34, row "A
field, how it looks"; the user, Nov 9: "build it, but with 33c"). Beside
an opened field, and beside a field looked at in Add a field, in place of
the Page / A listing / Adding preview (FieldLooks.tsx, fieldLooks.ts): In
the list, In Filters (only while it's in the filter), On the listing and
When adding, on a made-up place that answers every field by its type, the
field outlined in blue and its neighbours faded. A field off the row says
so, with Show it on a row (the card's picker for its line; Back returns to
the field). See the whole page opens the full preview, on Page. The page's
own screen keeps the Page / A listing / Adding preview. Not as drawn, from
the site's own rules: the listing's facts are a line ("Meat · IKC"), not
pills; Delivery Details is in its Delivery box, and Hours in Contact; the
row before the field when adding follows the add form's order (Type comes
before Food Type). The add form's picked choice is now the filter's filled
blue with a tick (ListingEditor's ChoiceButtons, the user's OK, Nov 9), on
the site's own add form too. Hours, minyanim, contacts and a photo show their answer as
a line when adding, not their full editor. Phone not built (nothing beside
a field there).

The user, Nov 4, after Home page became one screen: Category pages is next,
"organized better and just cleaned up in general". **Seventh draw Nov 5,
waiting on the user** (canvas https://claude.ai/artifact/ThgexAyY2q6o6YDxg21RBM,
cleared Nov 5 to the screens going ahead: 1-6 a category page, 7-16
adding a field, 17-19 a listing's boxes, 20-23 a place before it's opened; earlier drafts and the field map are off the canvas;
reviewed Nov 5 at the user's ask: the Denomination board shows the one
list as one choice, Nusach is on Synagogues and in the ready-made list,
the page's "Kind" tag is gone (a copied page brings its kind, one made
from scratch is Plain), and the question says "recommend", the word
visitors see). Board 16, Nov 5: "Remove this field" opens its own step
when places have filled it in ("Remove Kosher Certification from Food?",
71 places lose their answer, the filter loses it; Remove it / Keep it).
Today the same removal waits for Save and an amber warning, then wipes the
answers. With no answers, the field just goes.
Boards 17-18, Nov 5 (the user: dragging fields, but a listing has boxes;
then: make it work like the header editor's tabs and headings). Fields
is a list of the opened listing's boxes, in the order a visitor sees
them, drawn on Hospitals: Top (Photo), Who to call, Kosher food, A place
to stay, This Shabbos, Rides, Also, Contact (Address, Phone, Hours,
Website, Refuah Link). Each is a row with its fields as its line; a tap
opens it in place, its fields as inner rows, then "+ Add a field" with
the boxed trash can right beside it (as the header editor's RowActions
does); its name is text until tapped, then edits in place, like a
heading's. Board 19: "+ Add a box" lands an open "New box" before
Contact, its name selected to type over, "Nothing in it yet", "+ Add a
field" and the trash. Top and Contact stay first and
last, with no handle or trash, like Categories' "Other". "+ Add a box"
at the foot. Dragging is within one list only, as in the header editor:
a field moves to another box by dragging it onto that box's row (board
18; the user, Nov 5: a field goes in the box it was added from, so no
field screen has a Box list). The preview's "A listing" shows the
same boxes. Within a walk (Food, Synagogues, Hotels, Mikvah, 30 min) is
its own box below Fields, since those aren't fields. Boards 4 (Food) and
6 (Synagogues) redrawn the same way, Nov 5, Top open on each. Food: Top
(Photo, Short Description, Food Type, Store Type, Kosher Certification,
its URL as the Certification button), Delivery, What isn't kosher, Main
dishes, then Contact (Address, Phone, Hours, Website) and About
(Description). Synagogues: Top (Photo, Denomination, Nusach), Davening
times, Contact (Address, Phone, Website). A fixed box (Top, Contact,
About) opens to its fields and "+ Add a field", with no handle, rename or
trash. Neither page has saved listing parts live today, so these are the
order the listing already shows.
Board 20, Nov 5 (the user: a section for how the card looks before it's
opened, built from the fields already added). "The card" sits between
Fields and Questions, drawn on Food: First line (Photo, Name · where it
is, recommends), Second line (Open or opens at and Distance, both
automatic, then Food Type, Kosher Certification, Store Type, each with a
handle and a trash can, "+ Show a field"), Third line, the first that
applies (Not everything here is kosher, Not confirmed by anyone yet, both
automatic, then Short Description). The preview's Page tab shows two
cards. Boards 4 and 6 have the section with its lines closed, and their
fields lost "In the list" (Filter stays). Today the card is set on each
field (listingRow.ts): a choice shows only as a badge that's also a
filter, Short Description by "in the header", order by field order;
building this separates "on the card" from "a filter". A restaurant's
dishes stay off the card (the user, Oct 10); a store's items line would
be its own line when a page has one. Then (the user: what does First
line do, and make clear it's the listing before it's opened): the section
is "Before it's opened", with a sample card at its top (on boards 4, 6
and 20); First line opens like the others to Photo (trash: initials
instead), Name, Where it is, Upvotes, all but Photo automatic, and no
"+ Show a field" (the line is full). The user, Nov 5: people know
"upvote", not "recommend", so the admin boards say "Can visitors upvote
places?" and "Upvotes". The visitors' button says Upvote too (the user
changed their mind, Nov 5): its label and hover were "Recommend Goldie,
12 recommend it" / "Recommend", now "Upvote Goldie, 12 upvotes" /
"Upvote this place", like the inline button (UpvoteButton.tsx). On
screen it was only ever a thumb and a count. Boards 20-23, Nov 5 (the
user: what happens when you click First line, Second line): each line
opened on its own board with its part of the sample card lit; Third
line's "+ Show a field" picks from the page's fields (board 23). Same
day, four boards brought in line: Make your own page (3) starts with Top
and Contact, "Nothing in it yet", and Before it's opened (First line
Name, Third line Not confirmed by anyone yet); Food's listing preview (5)
follows the boxes' order; the field screens (13-15) lost "Show it before
a place is opened?" and gained a Box list (Top ticked), and board 18's
list has Top and Contact too. Then (the user) the Box lists came off
every field screen, and taking a field off a card line is an x, not a
trash can. On the phone the page opens folded (board 6b): Basics, Fields,
Before it's opened and Questions are rows with what's in them; the
computer keeps them open beside the preview. The user's rule, Nov 5: admins
shouldn't reinvent the wheel, and visitors shouldn't see different things
between communities, so ready-made comes first everywhere. The user: design it as it should be, not as the settings are
today. Read on live Nov 5: Add, Correct, Take off and Search bar are on for
all 16 pages; Map is off only on the three with no address (WhatsApp,
Networking, Cemetery); no page sets Groups. On the drawing:

- The list is rows: line glyph, name, places count, "Hidden" when off,
  chevron; "+ New category page" beside the heading. Candle Lighting &
  Zmanim is back in the list as a row, like Eruv.
- "+ New category page" opens **What kind of places?** as its own screen:
  a search box, then one scrolling list of every listing page live today
  (Cemetery, Childcare, Food, Grocery, Hospitals, Hotels, Mikvah,
  Networking, Schools, Synagogues, WhatsApp Groups), each with its real
  fields as the line; one the community already has says "Already a
  page". "+ Make your own page" sits under the list. Either opens the
  page's screen, filled or empty ("Don't make this page" until it's
  saved). Today only six kinds have templates and live `place_kind` is
  unset on every page, so building this means copying a page's fields.
- Three sections on every page, and on every field: **Basics** (a
  page's icon, name, banner; a field's name), the details (a page's
  **Fields**, renamed from "Each place" Nov 5; a field's choices), and **Questions**, each a No / Yes. The
  user's idea, Nov 5.
- A page's Questions: "Can visitors upvote places?" (the round thumbs-up
  with a count on each place; it also adds a "Most upvoted" sort and
  answers "best ..." searches) and "A link for places not listed here?"
  (Hospitals → Refuah, Mikvah → mikvah.org).
- Gone from the page: Search bar (always on), Add / Correct / Take off
  (the "+ Add" box is site-wide; always on), the Map switch (a page is
  on the map when its places have an address), Groups, web address (set
  from the name when the page is made), link-preview words.
- Each place: every field is the same row, the five ready-made ones
  (Address, Phone, Hours, Website, Photo) included: drag to reorder, tap
  to open, Remove inside (the user, Nov 5: they shouldn't look
  different). Each row says where it shows:
  "Filter · in the list", "In the list", "When a place is opened".
  Today only Address and Phone are switches (`has_address`,
  `has_phone`); Hours, Website and Photo are ordinary fields (live: no
  Hours on Synagogues, Hotels, Cemetery; no Website on WhatsApp).
- "+ Add a field" is the same shape: a search box plus one page menu
  ("All pages", or one page: Hospitals shows only the fields Hospitals
  has), then one scrolling list of every field live on any page, once
  each, alphabetical, each with the pages it's on and its choices or
  kind. Each row opens the field first (board 11): the pages it's on, and
  how it looks in the list, in the filter and on Add a place, then one
  button, "Add to <page>". No "+ Add" on the rows. Kosher Certification
  brings "Everything here is kosher" with it. "+ Make your own field"
  sits under the list, then "What kind of field?" (Choices, Yes or no, A
  list of items, Text, Link), then the field's screen. When nothing
  matches, the list says so and offers "Make your own: <what was typed>".
- Drawn Nov 5 (boards 14, 15), waiting on the user: a ready-made field
  is one shared definition. Opened after adding, it says "Ready-made"
  beside its name, and nothing more (the user, Nov 5: no "same
  everywhere" or "Philly's own" labels; the choices box shows which by
  having + Add and × or not); name, note and questions show as answers,
  not inputs; "Remove this field" stays. Its choices are one of
  two, decided per field by the ready-made definition, never split
  inside one field (the user, Nov 5: a split by choice felt wrong;
  hechshers are local, but Kosher Store's choices are what every admin
  wants kept):
  - **Each community's own** (board 14, Kosher Certification): the whole
    list is the community's, drag, ×, "+ Add a choice", and the Other
    switch. Live, only Kosher Certification and Hospitals' Eruv are like
    this.
  - **Same everywhere** (board 15, Kosher Store: Kosher Store, Kosher
    Items, Other): a plain list, nothing to change. Every other live
    choice field: Food Type, Store Type, Denomination, Services,
    Cemetery's Type.
  - Denomination gets one list (agreed Nov 5). Four differ today: Philly
    Synagogues (Orthodox (Ashkenazi), Other, one choice), Philly Schools
    (Orthodox, no Other, several, key `d`), Washington Synagogues and the
    template (Orthodox, Other, no Non-Denominational, several).
    One field on every page, since it's the same question everywhere. The
    user, Nov 5: for shuls, Ashkenazi/Sephardic is really nusach, and
    schools don't have one. Recommended:
    - Denomination, every page: Orthodox, Conservative, Reform,
      Reconstructionist, Non-Denominational, Other; one choice.
    - Nusach, a ready-made field only Synagogues use: Ashkenaz, Sefard,
      Ari (Chabad), Sephardi (Edot HaMizrach), Other; may be left empty.
    Live, Philly's 8 "Orthodox (Ashkenazi)" shuls (7 shown, Vilna
    archived) and Mikveh Israel's "Orthodox (Sephardic)" become Orthodox.
    Mikveh Israel's Nusach becomes Sephardi, from its own value. The 8
    get no Nusach: "Ashkenazi" there isn't a nusach, and both Chabads
    are among them. The schools' key `d` becomes `denomination`. A saved
    search filtered on either old value would stop matching.
    Dry run ready Nov 5 (`scripts/denomination-nusach.mjs`): live is 17
    rows, 3 pages (Philly Synagogues, Philly Schools, Washington
    Synagogues), 13 places, and the pending edit #1315 (South Philadelphia
    Shtiebel, which carries "Orthodox (Ashkenazi)"). Template and seed match
    already. Applied on live Nov 22 (the user's yes): 22 rows, and a re-run
    finds nothing to do. Shows once live's cache is cleared (a deploy or
    any live admin save).
  The ready ones ask nothing, so "required" goes for them: live, only
  Networking's Website is required among the five.
- Each kind of field asks only its own questions (was a map board,
  now just this list): required (not Photo; Yes or no can be since Nov 8,
  meaning someone has to pick Yes or No), part of the filter (Choices, Yes or no, Hours as "Open
  now"), show before opened (Choices, Yes or no, a list's count, Text's
  line, Link's button; Hours, Address, Photo always show), both X and Y
  and the "Other" row (Choices only), note under it (all but Photo),
  button words (Link). A field's screen shows only its kind's questions.
- Notes under a field, live: Store Type ("Pick Scheduled Deliveries
  if ..."), Delivery Details (an example), Grocery's Kosher Store and
  Kosher items available. Grey words inside the box instead: WhatsApp
  Description, "What isn't kosher?", Hotel Notes. One "Note under it"
  replaces both.
- A field's Questions, in the user's words (Nov 5): "Is it a required
  field?", "Should it be part of the filter?", "Show it before a place is
  opened?", and for choices "Can a place be both Meat and Dairy?" (built
  from its first two choices).
- "Other" is a row at the end of the choices with a switch ("A box to
  type in"), not a question. The hint is "Note under it, on Add a place"
  in Basics, shown in the Adding preview.
- Off the community admin's field screen: "Only for some places" (live:
  Food's two delivery fields and "What isn't kosher?"; they keep working,
  superadmin sets it).
- Not a field question any more: "a place can note exceptions". Used
  once, on Food's kosher certificate ("Everything here is kosher" plus
  "What isn't kosher?", the chip turns amber); it's set by the Food kind.
- Make your own kinds: Choices, Yes or no, A list of items, Text, Link.
  Short and long text are one; Number (unused) is gone; Phone and Hours
  are ready-made (a second set, like the Mikvah's Women's Hours, comes
  with the kind); Davening times and Contacts come with the Shuls and
  Hospitals kinds.
- The question card is chosen by the site; the four listing options are
  set by the kind (superadmin can adjust).
- Preview has Page · A listing · Adding. On a phone, Preview is the
  full-width round button, as on Home page.
- Not decided: whether "Can visitors upvote places?" stays as asked, or
  the button is renamed on the site so admin and visitor use one word.

**Building, the user's go-ahead Nov 5** ("Yes, start building"), in five
steps, each tested and pushed: 1 the list and a page's layout, 2
ready-made pages and fields first, 3 fields in boxes (Address and Phone
become rows, drag between boxes, ListingParts goes), 4 Before it's
opened (built without a DB change, on the fields themselves), 5
removing a filled-in field. The Denomination/Nusach prod change comes
after the deploy, dry run first, and needs its own go-ahead.

- Not on the drawing, in step 2: a ready-made field is copied as it is,
  choices included, until boards 14-15 (shared or local choices) are
  decided. A new page's icon is its emoji until it has a line glyph.
  Test pages in the shared dev/test project show in the list on dev.
- Not on the drawing, in the field screen: a superadmin also gets "More",
  the old form as it was (only for some places, an audience, a link's own
  box, a badge in place of another, What isn't kosher, the order), so
  nothing a saved field uses is lost; it repeats Name and the choices. A
  community admin can't reach those settings now. Kept that way (the
  user, Nov 5: "Keep under More"). The Adding preview
  doesn't outline the field being edited. Boards 14-15 (a ready-made
  field, fixed or local) are still waiting on the user, so no
  "Ready-made" pill yet.
- Done Nov 7, from the user's notes on the review page: a choice called
  just "Other" is left out wherever typed-in Other is on (the Add form and
  the field screen), so Denomination says Other once. A place that picked it
  keeps it, as typed-in text. The stored choice is still in the data; taking
  it out of live data needs the user's go-ahead, and nothing needs it.
  Kosher Certification's screen now says it comes with "Everything here is
  kosher?" and "What isn't kosher". Those two Food fields were never hidden
  from visitors (the listing's What isn't kosher box). They're the
  hechsher's own questions and come with it when it's added.
- The user's field-by-field review (started Nov 8) on the review page
  (artifact TdzYKX4Y3tRFEhFpEjUspn, 47 fields on dev, 34 only described by
  their kind). Per-field rules live in `fieldRules` (src/lib/fieldAbout.ts).
  Done so far, BUILT Nov 8:
  - Open: Hospitals' Eruv is a plain choice field with the eruv names typed
    in by hand ("University City Eruv", "Center City Eruv", "Not inside an
    eruv"), shown in the hospital's This Shabbos box. The user asked whether
    it should take its choices from the Eruv page. Recommended: yes, the
    choices are the community's eruvim plus "Not inside an eruv", and the
    listing links to that eruv. Not built; waiting on the user.
  - "Type" (Restaurant / Bakery & Cafe / Ice Cream) was an old copy of
    Store Type (same key, `foodType`) from the starter Food page
    (src/data/categories.js, categoryTemplates.ts). Only dev's Riverton test
    page had it, nothing filled in. Removed there Nov 8 (dev only). Live's
    Cemetery has a different "Type" (Cemetery / Funeral Home), all 5 places
    use it: it stays. The starter Food page carried the old Type until Nov 22;
    it has today's Store Type now.
  - BUILT Nov 9 (the user: "I like your recommendations in general"):
    - Each ready-made field's "What this is" lists "Kept up to date by",
      each source saying what a place needs for it (reworded Nov 9 after
      the user asked "how do I enable that?"): "Google, for places found on
      Google", "The place's website, once its page is added in Places",
      "The shul's emails, once they're signed up for in Places", "Its
      menu, once its menu link is added in Places", "Refuah, for hospitals
      on Refuah", the three kosher lists by name, and "A weekly check that
      the link still works". Fields nothing watches say nothing. The jobs
      are on for every community unless turned off on Watches.
      Recommended, not drawn (the user chose a reword for now): a "Kept up
      to date" box with, per source, whether it's on here, how many places
      it covers, and a link to fix what's missing.
    - Partners (src/lib/fieldPartners.ts): Kosher Certification URL comes
      with Kosher Certification, Delivery WhatsApp Group with Delivery
      Details. Each has a switch on its field's screen ("Link to the
      certificate", "WhatsApp group"); on puts it right after its field,
      off takes it off (Save still asks if places lose an answer). On the
      Add list a partner isn't its own row; it comes with its field unless
      switched off. The page's own field list shows it with its field,
      not as a row of its own (Nov 22).
  - Answered, not built (the user's questions, Nov 9):
    - UES Grocery's "Kosher" yes or no (dev only) says less than Kosher
      Store (fully kosher, or some kosher items). Recommended: replace it
      with Kosher Store.
    - Shabbat friendly (Hotel): a "What makes it Shabbat friendly?" note
      that comes with a Yes, like the kosher questions (the user's yes,
      Nov 22). On dev: `shabbatFriendlyNote`, a textarea with showIf on
      `shabbatFriendly`, in the Shabbos friendly box after it; the listing
      shows it under the tick with no label. Live waits on a yes. Found
      building it: the box's Edit sheet asked a showIf question whatever
      the answer (fixed, BoxEditSheet). The admin can't add such a
      question to a field itself; only the kosher-style exceptions pair.
  - The rest of the fields: the user's, later.

### Small open decisions

7. The "+" button covers part of the third tile in a row on the phone home.
9. To look at some time (flagged Nov 20): the drawing session "Draw:
   asking for location when it helps" (branch `claude/eager-nash-317067`,
   started from the public site review) is waiting on the user's look at
   its boards. Nothing built until a board is approved.

### Planned: the admin redesign (started Oct 28, brief agreed Oct 28)

The user wants the whole admin console redesigned so a new community's
admin finds it clear. The minimum: it looks good, it's organized, and every
field is accurate and works. Lighter than the public site's process: a
brief, one round of drawings, then the build in pieces.

4. **Drawings: ALL DRAWN Oct 28, waiting on the user.**
   https://claude.ai/artifact/9yEZYDSSXt88jyu38tFvWm, 21 boards: To do
   (desktop, and phone with a search opened), deciding a change (The Kosher
   Grill's hours), deciding a new place (Kosher Experience - Marlton Tpke),
   Places, a category page (Food, and 6b with the Computer/Phone switch),
   the home page, a new community's first visit with the setup checklist,
   Reports, Settings · Team, Site on a phone, Header and menus, a form
   opened, a new campaign, a field opened (Kosher certification), About and
   Privacy, and adding a place (from the search "trader joe's").
   One change from the brief on purpose: To do groups by what you decide
   (New places, Changes), not by who sent it, so suggestions and watch
   findings sit together.
   Changed Oct 29 (the user: there will be too many searches for an admin
   to keep up with): Searches nobody found is no longer a group beside New
   places. It is a row at the bottom of To do, with Watches and Responses
   ("37 different searches"), that opens in place, and it isn't counted in
   "N to decide" or the nav's number. The full list is still under Reports.
   Also Oct 29: every list cut short ("18 more", a form's questions,
   Places' "Show all") now has "Show fewer" to fold it back.
   What the drawings add that the site can't do today:
   - Forms get a real "On the site" switch. Support and Volunteer are
     still tied to a code flag. Both are live (tiles in the category list)
     but production holds no responses to either.
   - Oct 28 revision (boards 12b, 13b, 13c, beside the old 12 and 13):
     Feedback moves from Header and menus to Forms. Forms is a short list
     (Feedback, Patient & Family Support, Volunteer for Patients), each
     opening to its wording and an on/off switch. No new-form builder.
   - A campaign picks its own photo. The desktop banner always shows the
     sukkah photo.
   - Reports drops the approval-rate and time-to-approval tiles. It shows
     views by day, most viewed places, and what was taken and left.
   - Header items and phone tabs get an on/off switch and drag order.
   `category.kind` already exists (listing, map, eruv, zmanim, medical), so
   the agreed kinds extend it rather than adding a column.
5. **Build, step 0 (clean-up): BUILT Oct 29** on `redesign/oct18-fixes`.
   Gone from the admin and the code: the tagline (site and new-community),
   the Browse, Davening and Map card headings, the width toggle on the two
   cards that always share a row, the card text colour (categories and
   forms), a form's card photo, the dead photo home tile, the "group at the
   top of the form" checkbox, a tags field's "only when opened", and Read
   questions' approve (old approvals still answer; prod has 2). Developer
   text ("migration 0xx", "Supabase", model names) is now plain words.
   `src/lib/settingsReaders.test.ts` fails on any setting nothing on the
   site reads. The database columns are still there: dropping them needs
   the user's yes on production (site_settings tagline and desktop_browse,
   desktop_davening and desktop_map eyebrow/heading; card_text_color on
   category and form; card_image_url on form).
7. **Build, step 2 (To do): BUILT Oct 29.** One list, grouped by what you
   decide (boards 1 and 2): New places, Changes (edits, removals, new
   categories, eruv fixes, each saying what it changes), Searches nobody
   found, and new Responses. Four rows a box, the rest behind "N more"; on
   a phone New places, Changes and Responses fold to one row each. The two
   search lists are one: a missed search brings the AI's suggested words
   along, and a reading with a word to teach and no search of its own is a
   row too. A search opens in place to Add a place, Dismiss, or Teach.
   Read questions is gone (`/admin/questions` goes to Searches, which now
   holds Taught words). A suggestion opens to be decided, with "‹ To do",
   "1 of 13" and Next; a removal, new category or eruv fix opens to its
   card. The nav counts the same list (`src/lib/todo.ts`, one store in
   `useTodo.ts`), in the sidebar and as "To do · N" on a phone. Watches
   says how many pages are read and when they last ran.
   Not as drawn: a Responses row (when none are new) sits under Watches,
   since To do has no tabs and that page holds the handled responses. (A
   Searches row sat there too until Oct 29; every search nobody found now
   opens from Reports, under it like History, with "‹ Reports".)
   **Drifted from the drawing, fixed Oct 29:** what a watch found (new
   places off the kosher lists, a shul newsletter's changes, a website's
   hours) is drawn in To do's New places and Changes, and the brief agreed
   they sit with people's suggestions. The build left them out (the
   queue's read dropped them, so they waited only on Watches' pages), and
   the count did too: live had 16 waiting that To do didn't show. Now
   they're in New places and Changes, counted, and open to be decided
   like anything else ("1 of 22", "from Mekor Habracha's list"). They
   still wait on their kind's page on Watches too, with Compare.
   Small, seen on the way: on a new place with no hours, the deciding
   screen draws every day as "Closed". Approving it unedited saves no
   hours (only what's edited is sent), but it reads as if it says closed. The opened
   suggestion's wording (boards 3 and 4: "Update the listing", "Edit, then
   update", "Leave it") is still the old card's; its heading still says
   To do.
10. **Build, step 4b (a category's page, around kinds): BUILT Oct 29.**
   Making a category starts with "What kind of places?": Shuls, Food,
   Groceries, Mikvahs, Hotels, Hospitals or Plain. A kind brings its
   template's name, fields and look; Plain starts empty. The icon, the
   hidden search words and the link-preview type follow the kind
   (`placeKinds.ts`), and every category saved before this takes its kind
   from its address, so nothing changes for Philly. A category's page
   (board 6b): its name, how many places (opens Places narrowed to it), an
   "On the site" switch, its kind, Name and look, What each place shows as
   rows that open a field's own screen, Map, and the "Not listed here?"
   line, with the page itself beside on a computer (click it to try it full
   size). One Save bar; after a save it says "Saved.".
   Migration 088 (`category.place_kind`) is run on dev and live (Oct 29).
   Not as drawn: a field's own screen still has the old field settings
   inside (not The answer / Where it shows with switches); Icon, Banner
   photo and Pin colour open the old pickers under "Change"; "Every place
   has" (address, phone, hours, website, photo) is kept as checkboxes;
   The list, Places within a walk, On each listing and What visitors can
   do are kept below, not drawn; the web address can still be changed.
   A kind can't be changed after it's made, as drawn.
   Still going by address, not kind: the kosher watch, the hospital
   watches and question reader, and the map's pins.
13. **Build, step 6 (Setup): BUILT Oct 29.**
   To do starts with "Set up your guide · N of 4 done" and a bar: Name and
   logo, A second admin, Your first category (made, with a place on the
   site), The home page's words. Each row opens the screen that does it and
   ticks itself from what's saved. It goes away for good once all four are
   done, and the nav's count includes the ones left.
   The home page's words count only once they differ from the starting
   words (saving the name and logo writes the starting words too).
   Walked through on dev with a pretend hidden community, "Riverton Jewish
   Guide" (`/riverton`, dev only, safe to delete from Communities). It got
   every step done but the kosher lists from the checklist alone. Fixed on the way:
   - A hidden community's own admin saw "Not found." in every Site preview
     and on "View the site". Its admin now gets the preview pass when it
     opens.
   - Picking a plain address in Add a place replaced the typed name with
     the street's ("Cedar Lane").
   - The browser tab said the first community's name on every community's
     admin. It now says "Admin · <name>".
   - Phone boxes showed a Philadelphia number as the example. Now
     (555) 555-0100.
   - Making a category with a kind, before migration 088, showed a raw
     database error. It now says to use the kind's own name as the web
     address (088 has since been run on both, so this no longer happens).
   **Kosher lists to watch: dropped for now (your call, Oct 29).** A new
   community couldn't finish it: only Keystone-K and Mekor lists can be
   read, and Watches has no way to add one. It comes back if "add a kosher
   agency's list" is ever built (each agency's list needs its own reader).
   The three small leftovers (a new community's admin saying "Not found."
   once, the preview map on Philadelphia, the nav count) are done: item 65.
   Not as drawn: the kosher lists step (above).
14. **Newsletters set up from the console: BUILT Oct 29** (drawings 18
   and 18b). Watches → Newsletters (the Newsletters line on What's tracked
   opens it) hands out the Gmail script with the site, the community and
   that community's own key already in it: make a Gmail, Copy the script,
   open script.google.com, Run install. Once it runs, the page says
   "Checking <gmail> every hour · Last checked …" (or "Stopped checking"
   after 3 hours quiet), with Set up again. Newsletters are listed there
   with their shul and when the last one came in; "+ Add a newsletter"
   takes the shul and its email. A sender with no shul is linked (or
   skipped, Not a shul) here now, not on What's tracked.
   Each community's key is in `newsletter_setup` (migration 090, run on
   dev and live; checked Nov 1). Without it the page says
   newsletters can't be set up yet, and everything else works as before.
   `NEWSLETTER_SECRET` still works for every community, so Philly's script
   carries on unchanged; a community's own key works for it alone.
   Beyond the drawing, kept: the unlinked-sender row and the "Stopped
   checking" line. Not built: making a new key (if one leaks, delete the row and open the
   page again).
15. **The admin on a phone: BUILT Oct 29** (boards 19 to 21c, drawn after
   the user's phone notes: "more phone oriented… the back chevron", "editing
   minyan times looks like the old version", "Setting icon looks like
   brightness", "Why does site need to open on computer?").
   - Settings is a gear (19).
   - A screen one level down (Watches → a kind, Newsletters, a category,
     a form, a campaign, History, Searches nobody found, an opened To do
     item, a Site screen) has a bar with a back chevron and its name on a
     phone, and "‹ Up one level" over one heading on a computer (19b, 19c).
     The frame's own heading steps aside for a screen that heads itself
     (`AdminBack`, `AdminOwnHead`).
   - A change in To do opens what the listing says now beside what it
     would show, the changed lines marked; a shul's times as the listing
     lists them, by the box they changed in. Under it, where it came from
     and the original, then Update the listing, Edit, then update, and
     Leave it (asks why, for whoever sent it), pinned over the tabs on a
     phone (20, `ChangeReview.tsx`). Edit, then update opens only the
     rows the change touches in the site's own editor, from what was sent:
     a shul's times in the minyan editor (20b, 20c).
   - Site works on a phone: the Site tab opens a list of its screens
     (`/admin/site`; its old redirect to Home page is gone), each with the
     chevron back to it. A category's page and a form's have a Preview
     button where the page beside doesn't fit, and "On the site" with the
     place count over it (21b). The home page's cards move with up and
     down on each row (21c), and Preview opens the page full size with
     what isn't saved. Save bars sit over the phone's tabs.
   Not as drawn: a home-page card row keeps its open chevron (it opens in
   place). Site's rows got their lines Nov 22; "Edit, then update" was
   folded into the change's own editor screen (Nov 2).
   Not drawn, fixed in passing: the Category pages list's buttons go under
   the name on a phone (it was squeezed to one word a line); its look is
   otherwise the old cards.
   **Gone from a change, decided Oct 29 (the user: "leave it out"):** the
   old review's "Keep … as it was" per field and "Change another field".
   Edit, then update covers both by hand. A new place still opens the old review (board 4
   not built).

### Building: the Watches tab by kind of place (drawings settled Oct 24)

Canvas: https://claude.ai/artifact/VBDTZ5Zm7wR1R6FVQaKaMS. Every revision
is a new board beside the old one. Only the latest board for each screen,
nothing superseded: https://claude.ai/artifact/NDNpGaksvhsFk5beuX5ZWA
("Watches: what we're settling on"); a new settled board goes on both.

**Building in five pieces** (agreed Oct 24, on `redesign/oct18-fixes`):

2. **Up to date, opened in boxes: BUILT Oct 25.** An up-to-date row opens
   under itself on a computer, on its own screen on a phone, as drawn
   (FinalShuls3, FinalPhoneShul3, FinalAddSource3, FinalFoodMenus3). A
   box per part a source keeps, each footed "Same as <source> · read
   <day> · Change":
   Not done, on purpose:
   - Dishes come in one list: a menu reading keeps one page, so the
     drawing's heading per menu page needs the reader to keep its pages.
3. **Not checked, opened by what's wrong: BUILT Oct 25.** A not-checked
   row opens in place too, as drawn (FinalFood3, FinalPhonePlace3,
   FinalStopped2, EruvNotChecked): its pill, then a group per problem,
   lit, each "<page> · <what's wrong>", the fields it leaves unchecked,
   and its own button. Then "N more checked", a line each (what, the
   listing's value, its source and when, Change), and Open its listing.
   Not done, on purpose:
   - The pills are piece 1's ("Google stopped answering Oct 17"), not a
     count of the fields in the groups.
4. **Waiting for you by source, in the agreed order: BUILT Oct 25.**
   - **4b, a waiting place opened in place: BUILT Oct 25**
     (`waitingGroups.ts`). A group per source, "From
     mekorhabracha.org/davening · Oct 25", what it would change lit with
     "Was …", its own buttons, then "3 more up to date" and Open its
     listing. Each group decides what its job page would, by the same
     calls:
     Not done, on purpose:
     - A waiting place with nothing a group can show (a page that
       differs, nothing filed from it yet) has Read it again, to file
       what it says. It linked to its job page until Oct 26. None seen on
       the test site.

Settled with the user so far:

- Rows are the site's categories. A place's card shows only what needs
  the admin. Tabs: Waiting for you, Not checked, Up to date.
- **Not checked** holds only what won't fix itself: a field no source
  covers, a source that stopped answering, or a source never read or not
  read for over 36 hours (with Read it now). A source not yet read stays
  off it for its first night. A place with two problems shows one group
  per problem, each with its own buttons (Mix 7).
- **Waiting for you** groups a place's changes by source, each group
  with its own Accept / Edit / Keep as is (Mix 5). No Check now there.
  Under one checker per field, two sources never disagree on a field.
- **Nightly runs** is one line per kind of source (Google, Kosher
  certification, Hospitals, Eruvs, Minyan times, Websites, Menus), its
  run time on the right and what was read under it. Every line opens to
  what it reads, last night's misses, and its last 14 nights. Walks are
  not on it.
- **The 3 AM watches run stays one job** (the user, Oct 24), not one
  run per kind. Each kind's last night comes from its watches'
  `last_check` times. Those times keep only the latest read, so a kind's
  14 nights need the run to save its count per kind in its `job_run`
  row (a new column, so a migration). Google's hours already have a job
  and rows of their own.
- **Not on Google** (`notOnGoogle()`, googleJobRun.ts) changes nothing on
  the listing: it saves the date, and every field nothing else checks
  becomes the admin's ("You · Oct 24"), so the place moves to Up to date.
  Picking a Google match later clears it. A "You" field goes back to
  Not checked after a year, and Not on Google on a place whose match has
  died drops the dead match (both agreed Oct 24, built Oct 25 with
  piece 3; a live match is still refused). Since Oct 25 it first adds
  and reads the place's own website, where its kind reads one, so only
  the fields that page doesn't give become the admin's. Before that,
  CKids Philly came out all "You" with nothing reading its site until
  the next morning's run (`readOwnSiteNow()`, hoursJobRun.ts).
- **Minyan times come in every kind the live site already keeps**: the
  usual weekday table and Shabbos, this week's times (including "No
  minyan this week" and a whole posted week), Yom Tov schedules (replace
  or add), zman-based times with limits, summer or winter only, minyanim
  that need ten, minyanim at another place, and join links. The drawings
  show only a one-off clock-time change. Built change lines say each one
  the way the listing does: a zman rule as the rule, and a Yom Tov
  schedule as one item ("Chanukah schedule, Dec 4–12"), not dozens of
  times.
- **A place with two sources** (a shul's website and its newsletter):
  each finding is filed with its source and the page or email it came
  from, so each source is its own group in Waiting, accepted on its own.
  The website usually gives the usual times; the newsletter gives this
  week's, as a week beside the usual times. For the same days a week from
  the newsletter or a person wins over the website's (the user, Oct 20;
  `postedBy` in schedules.ts), unless the website's page changed after
  that week was posted: then a time it gives corrects the week's
  (`correctOlderWeeks`, the user, Nov 11). An agreeing website read confirms and
  clears older findings; an approved newsletter change shows "Confirmed
  by <shul>".
- **Waiting for you, in order**: a place off a certifier's list first
  (red pill), then Google closures, then new places, then changes. Drawn
  Oct 24, accepted as drawn:
  - **Off a kosher list** (Stephen's Cafe, made up): Hechsher "None, was
    Keystone-K", Remove the listing / Keep it / Edit. That is what the
    Keystone-K watch's `gone` finding already proposes (archive when it
    was the only hechsher). Never filed yet.
  - **Closed for now, says Google** (Rita's, Grant Ave, real since Oct
    12): a closure is on the site at once today, so the card is Keep
    closed / Show as open, and it reopens by itself when Google says so.
    Three such places in Philly now (two Rita's, New York Bagel Bakery).
  - Agreed Oct 24: a person's fix wins over a website that still
    contradicts it, and that source stays quiet on the field until the
    page's text changes. One place in two categories (House of Kosher)
    gets one finding, shown in both rows, cleared by one approval.
  - The settled canvas's row 1 still shows Food's Waiting as 13; the new
    boards count 17 (13 new places, 3 closures, 1 drop).
- **A Google match failing for more than a few nights** (agreed Oct 24):
  the card offers only Find it on Google and Not on Google. Check again
  (the same paid call on the same place) goes. Redrawn as Sababa, no
  Check again, on both canvases.
- **Up to date shows where each field comes from** (drawn Oct 24, not
  reviewed; Synagogues, real Philly data): each row has a grey sources
  line ("Google · its website · its newsletter"), so a shul with a
  newsletter is told apart from one without (6 of 14 have one). An
  opened place groups its fields by source, each with its link or
  email and when it was last read: Mekor Habracha's Google fields, its
  usual weekday and Shabbos times from mekorhabracha.org/davening, and
  this week's from its newsletter. Change sits on a source you chose,
  not on Google's.
  **Redrawn Oct 24 in the live job pages' style** (the user preferred
  it): an opened place is one box per section, laid out as the job
  pages' `job-box` already does (day headings, what left, time right,
  Summer/Winter under), with the source on a line at the box's foot
  ("Same as mekorhabracha.org/davening · read Oct 23 · Change"). Boxes:
  This week's schedule (from its newsletter), Usual weekday times, Usual
  Shabbos times, Name and contact (its Google listing). No "Same" pills
  in Up to date. "Add a source · Read them now · Open its listing" under
  the boxes, replacing the job page's Reads box and "Add a page". Every
  kind of place opens this way, with the box its job page already has.
  B'nai Abraham (Add a source open) and Playa Bowls redrawn the same
  way Oct 24; on the settled canvas they replace the grouped-look boards.
  **Agreed Oct 24:** Add a source and Read now stay once per place
  (Change is the one per source, on each box's foot). Read now says
  "Read it now" for one page and "Read them now" for several. On a phone
  the three links sit on one row. Agreed, not drawn: no Read now on
  a place with only Google and a newsletter (nothing to read on demand).
  The Final page of the original canvas shows only the latest boards;
  earlier ones are on "Final, earlier versions".
- **Add a source** (agreed Oct 24) sits at the bottom of every opened
  place. One box takes a web page or the email a newsletter comes from;
  an email also needs the guide's inbox subscribed, and the box says so
  in one line. Drawn on B'nai Abraham Chabad. Only kinds that fit the
  place are taken (newsletters for shul times and eruv status, as
  `watchPurposes.ts` already allows).
- **More than one menu page** (raised Oct 24, not decided): reading
  already merges up to 3 menu pages (`readMenus`, `MAX_MENU_PAGES`), but
  the nightly watch fingerprints only `details.menuUrl` and the Dishes
  line shows one page. Recommended: watch each page that gave dishes and
  list each on the Dishes line. Drawn Oct 24 as Playa Bowls, Wynnewood
  (Food, Up to date): "From its menu: Bowls · Smoothies · Surf Quenchers
  · Oct 22", one link per page. Those are the three pages `findMenus`
  really finds on its site. Dishes holds ten in all, and today the first
  page fills them (`readMenus` tops up from later pages only below ten),
  so Bowls gives all ten and the other two pages add nothing. **Agreed
  Oct 24: take a few from each page.** Redrawn with the Dishes field one
  line per page (Bowls 4, Smoothies 4, Surf Quenchers 2, real names off
  the pages). For the build: split the ten across the pages that gave
  dishes, keeping anything already on the listing. In the boxed look
  the Dishes box has a heading per page and its foot links all three
  ("Same as its menu: Bowls · Smoothies · Surf Quenchers · read Oct 22").

### Building next: the job pages, as drawn (agreed Oct 21)

**Gone Oct 26**: these pages were removed once the kinds' pages held what
they did (piece 6 above). Kept for the history of what was decided.

3. Shul times. **Built Oct 22** (compared with its drawing on dev, computer
   and phone, with the shul's updates stubbed in the browser; dev's own
   are older, unsplit filings):
   - The page with a date wins (the user, Oct 22: "since calendar has date
     and 9am we go with that"). Sons of Israel's calendar gives this
     Saturday's Shacharis at 9:00, its Tefillot page 8:30. A usual time a
     page gives is no longer filed where a date from today on (a week on
     the listing, one waiting in the queue, or the same page's) gives that
     weekday's tefillah another clock time, and its check says so
     (`yieldToDated`, listingPageRun.ts). Relative times and one season's
     times aren't held against a date. Its 8:30 suggestions already in
     production's queue (37673a26, f113d578) and the home page's "Off:
     9:00" (b5dde002) are still there for the user to decide.
4. Mikvah hours. **Built Oct 22** (compared with its drawing on dev,
   computer and phone; Lower Merion's update stubbed in the browser, Moishe
   Zvi's two from a real read on dev):
   - **Waiting on the user:** a mikvah's section phones and emails
     (Women's Phone, Men's Phone…) are checked in its Contact box, not in
     the Women's / Men's boxes. The drawing doesn't say which; tell me if
     they belong in their sections.
8. Watches tab tidy-up. **Built Oct 22** (the user's go-ahead):
   - Shul times: the South Philadelphia Shtiebel's calendar is read from
     its "Add our Calendar" link (`calendar/u/0?cid=…`); its embed is drawn
     by a script. It still needs its page: Add a page,
     southphiladelphiashtiebel.org/calendar.
   - Main dishes: menus read better (the user, Oct 22). A menu page's
     pictures that say they're the menu are read beside words that name
     dishes, and add what only they name (LUHV: four products in words, its
     menus as pictures). A holiday's menu link comes after the everyday
     one (House of Kosher's Thanksgiving PDF came first). House of Kosher's
     menu link is still the Thanksgiving PDF: set it to the catering menu.

Each page is compared with its drawing, side by side, before it's called
done. All of it is on dev. Anything live (Refuah watches, hospital fields)
waits for a yes.

### Planned: keeping listings current (agreed Oct 21, not built; to be drawn first)

The user, Oct 21: Main dishes needed no watch set up. A food place's
Google website was enough: the reader found its menu and the tab listed
it. The same should hold for everything the site keeps current.

**Drawn Oct 21:** https://claude.ai/artifact/RLGXHudw7AjUC3FKmyor14 (a
page of its own; the design canvas couldn't be opened from this login).
The main page, Mikvah hours with three sources, Hospitals, a finding to
compare, and one it can't read, on desktop and phone.

**Settled with the user, Oct 21 (after the drawing)**
- **The tab stays "Watches".** Main dishes folds into it as the Dishes job.
- **A switch per job, and Off per place.** A job is switched on per
  category, for what the reader can read in it (named hours fields, times,
  a menu); "Mikvah hours" is Philly's name for one, so it fits any
  community. With a job on, any place can be turned off. Every reason a
  place isn't read (no menu, no hours online, not on Refuah, turned off)
  is one Off section saying why, with "Turn back on", which reads it
  straight away and puts it back where that read belongs.
- **"Compare"** opens a finding: in place on desktop, its own screen on
  the phone. **Approve line by line,** a tick per line, like dishes.
- **"Nothing on Refuah yet"** is its own quiet section on Hospitals (a
  match with no contacts: nothing to do).
- **A newsletter is one of its shul's sources.** An email from a sender
  nobody has linked shows at the top of Shul times ("Which shul is it?" /
  "Ignore"). An eruv's status email stays set on the eruv.
- **A finding a visitor also sent in** says "also sent in by a visitor, in
  the queue"; approving either settles both.
- **A source says which fields it's for,** so a hand-added one can be
  instead of or as well as a found one; for its fields it wins. When two
  sources disagree, the finding shows both.
- **Every hand-added source says what the reader did,** worked out on its
  own: "On its website, but the reader didn't find it there on its own" or
  "Not on its website", rechecked each time it searches that website again.
  "The reader gets smarter" means the user brings a miss back to a
  session and the reader's code changes when it's a pattern (with a test
  on that real page); it never learns on its own.
- The user expects few findings a day once everything is connected; an
  admin validates them.
- Kosher certification when the two lists disagree: built with step 5
  (each list's line beside the listing's), not drawn.

**The idea**
- **Every listing is connected to its source automatically,** from what
  we already know. Food places, shuls and mikvahs start from the website
  Google gave us, and the reader finds the right page on it. Hospitals are
  matched to Refuah by map position. An eruv is found from its website.
- **A manual source is the fallback,** for when it can't find one or
  finds the wrong one, as "Give its menu link" is on Main dishes.
- **One admin page, a row per job:** Dishes, Shul times, Mikvah hours,
  Hospitals, Eruv status, Kosher certification. Each row has its counts
  (checked, to check, can't be read, a source that didn't load today).
  Each opens a Main dishes-style page with every place in that category:
  where it's read from and why ("Found from its website's Menu link",
  "Matched to Refuah's Pennsylvania Hospital, 800 Spruce St", "Added by
  you"), when it was last read, what it says next to what the listing
  says, and for one it can't read, why and the ways out.
- **No Watches tab.** A source covering many places becomes a job of its
  own: Keystone-K's list is "Kosher certification", with each food place
  on it or not. A shul's newsletter is one of that shul's sources. A
  broken source shows on its job's row, and the email alert stays.

**Decided (the user, Oct 21)**
- **Findings go to the job pages,** next to what the listing says, not the
  moderation queue. The queue keeps what people send in. Today the shul,
  mikvah and Refuah watches file to the queue.
- **Refuah: build it now;** the user asks Refuah afterwards. Checked Oct
  21: its data service can be searched from a server, with no browser
  (`hospitals:list` by map position, nearest first, and `hospitals:search`
  by name, both with addresses and map positions). It's the service its
  own site uses, not a published one; its robots.txt allows everything;
  its terms weren't read. Match by map position, not name: searching
  "Pennsylvania Hospital" put HUP first. Penn Presbyterian and
  Pennsylvania Hospital are on Refuah now but empty (no liaisons, no
  services).
- **The eruv works the same way:** its status found from its website, and
  where it can't be, the user says on the Eruv page how to find it. Status
  is already read by code from a page or an email (6c above), and goes
  live with no approval; that stays. What moves is where its source is set
  (now the Watches tab). It matters most on Friday afternoon, so it's read
  more often then.

**How sources work**
- **A place has a list of sources, not one link.** A mikvah may have a
  women's hours page, a men's and a keilim page, each saying what it's
  read for, with its own last read and problems. Found ones and ones an
  admin adds sit side by side. **And one source can serve several
  places** (Refuah, Keystone-K's list, one page for two mikvahs).
- **It remembers where it found things.** Next time it goes straight to
  that page rather than searching the whole website. It searches again
  only when that page breaks, stops having the thing, or once a month.
- **It watches the page with the link, not only what it links to:** a
  restaurant uploading "menu-fall-2026.pdf" under a new name each season
  is noticed that way.
- **A source an admin added is never replaced by the search.** One it
  found itself can be, and the page says so ("Its menu moved: now read
  from …"). No learning beyond remembering: the page can always say why
  it reads where it reads.

**Build order**
1. **Finish menus:** BUILT Oct 21 on `redesign/oct18-fixes`. What it does
   and doesn't do yet:
   - **Not done yet:** the monthly re-search, and searching again when a
     page still opens but no longer has the menu. Both need somewhere to
     keep when a place was last searched. Watching the page that links to
     a PDF (a "menu-fall-2026.pdf" renamed each season) is also not done.
2. **Hospitals:** BUILT Oct 21 on `redesign/oct18-fixes`. What it does
   and doesn't do yet:
   - **Not done yet:** the per-category job switch isn't built.
     (Differences wait on the page with Compare since step 6.)
     "Off" here is the hospitals' own (a paused watch, or a "not on
     Refuah" marker watch).
3. **Mikvahs:** one dry run first (read each website once, save nothing,
   count how many it reads right), then connected.
   - **Not done yet:** no "Add photos"; no "Read it for" per page
     (every page is read for all the named hours); "What the reader did"
     isn't shown for a page added by hand; there's no monthly re-search
     (it's every morning, cheap since it's fetches only).
4. **Shuls:** the same dry run. Its count decides how far this goes for
   shuls, or whether newsletters are the real source.
   - **The newsletter stays the source** for the three shuls whose
     websites turn the reader away (Lower Merion Synagogue, Sons of
     Israel 406, Chabad of the Main Line 403) and for the Orthodox shuls
     whose times move each week.
5. **Eruv and Kosher certification** move onto job pages. **BUILT Oct 21
   (not merged).** The Watches tab stays, under that name: it is the page
   of job rows, and the one-off watches below them.
   - **Elkins Park stays "No source":** its website in the guide
     (yiep.org/eruv-map) answers 404. Its website or status page is the
     user's to give.
6. **Findings on the job pages: BUILT Oct 21** (the user: "let's do step
   6"; on `redesign/oct18-fixes`, not merged). What a watch finds waits on
   the job page that reads the place (Mikvah hours, Shul times, Hospitals,
   Kosher certification), on its row, beside what the listing says, not in
   the moderation queue. "The queue keeps what people send in."
   - **Not built:** "also sent in by a visitor, in the queue" (planned as
     a follow-up). A place with a visitor's suggestion waiting is still not
     filed, and its row says so with a link to the queue. Also not built:
     Undo (not planned); a check on a real phone; and a per-minyan view of
     a schedule's change. A whole week's minyanim show as two blocks, so
     finding the one changed time is by eye.

7. **One page for every job: Shul times and Mikvah hours BUILT Oct 21**
   (on `redesign/oct18-fixes`, not merged). The user, after seeing six
   pages that each looked different: "Each listing is there, showing the
   source reading from, the results, how it compares to what we have... A
   way to have it check again, a way to replace the source or add a
   source." So a job page is one list (`JobPage.tsx`), in tabs (the user:
   "can the to check, can't be read, not read yet be tabs so the page
   isn't so messy"): **To check · Can't be read · Not read yet · Checked**,
   and **Off** when there are any, each with its count, A–Z within. It
   opens on the first with anything in it. A row stays in its tab for the
   visit, so one just checked doesn't vanish; its pill says what it is now.
       Of the 27 pages on dev, 16 are now stopped (3 had been stopped by
       hand already) and 11 are still read. Production has no found
       pages yet, so nothing there changes. The Rosenbach is archived on production; dev's copy is
       stale and still approved. The morning search takes away found pages
       it no longer finds, so it would have dropped them anyway.
       Open: the Shtiebel now has no page. Its home and calendar pages
       show no times the reader can see (production also reads its
       newsletter).
       The page is still stopped on dev. "Read it again" on the Shul times
       page starts it again. Production has no found pages, so to use this
       there, give the page by hand.

### Building: admin for a newcomer, and watches that work (started Oct 31, on `redesign/oct18-fixes`)

The user's 21-point braindump, agreed Oct 31. Goal for the week: admin simple
and fully usable for a newcomer, and watches that work. Order: the week rule;
back buttons and false "none" changes; the one-list change view; draw Watches
and Places, then build them; category switches, home wording, hiding forms.

**One rule for a week: it holds dated rows only, never a usual time.**

- Done: editing a week goes by its dates. The row shows only the times dated
  in that guide week, so a post running across two weeks (Mekor's Oct 23 – 31)
  no longer shows Oct 24's 9:15 as this Saturday's, and a time set there goes on
  that one date. Nothing posted opens empty: this replaces the Oct 23 drawing's
  "starts from the usual times". Admins now have the row in Places and in "Edit,
  then update", plus "Next week's schedule". Not changed: when two posts cover a
  week the row edits the one that wins, though the listing can show days from
  the other, and the To do board's week Edit (`BoxEditSheet`) still edits a post
  whole.
- Not confirmed: why Mekor's 9:15 on Oct 31 was never filed. With the fix, a
  read 9:15 on that date is posted (tested). There's no AI key in `.env.local`
  to replay the real read, so if it happens again, the reader dropped it.

**One list for a change.** Done: "On the site now" and "Would show" are gone from
`ChangeReview`. A change is one list, new highlighted and old crossed out. A
dated schedule goes day by day, only the days that differ, as the listing would
pick them (`changeLines.ts`). A new place still uses the old review.

**Built Nov 1 (the rest of the newcomer batch):**

- Jewish Medical Resources is gone from admin and isn't cloned. Its public code
  stays, unreachable; Philly's row stays hidden. Deleting that row needs a yes.

**To do for the user:** Washington has no Map, Candle Lighting or Eruv rows, so
after this deploys its switches show off. Flip them in its Category pages.

**Read now for email, built (the *14 boards).** The Gmail script can be deployed as
a web app: two more setup steps (Deploy it, Paste its link), the link tried at once
and kept only if it answers with this community's key. An email line says Read now
and looks in the Gmail for that address's latest email within the script's 14 days.
The result fills the rows, or says no email yet with the sign-up line, or that the
email had no times. If the Gmail doesn't answer, the hourly check still looks. Add
listing looks too, filing what it finds as the hourly run would. The Newsletters
page is now called Shul emails. Migration 091 is run on dev and live (the user; checked Nov 1, no link saved on
either yet). **Next, in this order:** merge this branch, so the live Shul emails page
has the steps; then the user re-pastes Philly's script from that page, deploys it as
a web app and pastes its link. Saving the link writes `web_app_url` on Philly's
`newsletter_setup` row and nothing else. Until then Read now for email stays off and
says "The guide's Gmail isn't set up".

**Untried:** Read now by email, until the user re-pastes Philly's Gmail script,
deploys it as a web app and pastes its link. Read now was never drawn on a computer;
it's the same code at the wider width, and I only tried it on a phone.

**To do's look is next, not built.** Canvas "To do screens"
(https://claude.ai/artifact/EmkcJDi4XaA9rPgXTMFhsH) shows what each kind of item looks
like today, from dev's 66 items: no proposal on it yet. Next is one layout, drawn and
tried on the worst examples before any code. None waiting on dev, so not on the
canvas: visitor edits and new places, removals, eruv fixes, new categories, searches
and questions, Refuah and kosher findings.

**After this, once the user follows up, not before:** step back and assess
whether the synagogue admin logic is patches on patches and can be rewritten
simpler ("it really shouldn't be that complicated").


## Done Nov 22: closed items from the open list

Taken off `where-things-stand.md` with their numbers, as they read there.

- 48. Done Nov 23 (the user: "Washington is a test, delete it", then a
  yes to the dry run): Washington deleted from live with the site's own
  `delete_community`: the community, its one category (Synagogues, no
  listings), one watch marker and 3 nightly run records. Live has Philly
  alone (171 listings, untouched). Last night's backup still has it.
  Item 13 (the installed app is Philly's for every community) went with it.
- Nov 23, the watches checked hard: the three menus unread for 5–7
  days (Shlomo's, LUHV Deli, Center City Pretzel) are the ones drawn in
  a browser. A drawn page comes out changed every time, so it needs an
  AI read, and the quick menus spent the reads while it drew: skipped,
  and the night's one draw lost with it, the same menu every night.
  It now takes its read before it may draw (`menuWatchRun.ts`). The
  rest of the watches were fine: 123 of 129 read in the last three days.
- Nov 23 (the user: Activity is "pretty wordy" for davening times; yes
  to one line per thing, for every kind of place): a short fact keeps its
  value ("Phone (215) 917-0209"); a field changed in several places or at
  length is only named ("Hours updated", "Women’s Notes updated"). A
  shul's edit now saves the box that changed ("Usual Shabbos times
  updated") and the weeks posted, once each by their dates, instead of
  every minyan and every week the shul had (Sons of Israel's was eleven
  lines, Lower Merion's named five weeks for one). Shortened when shown
  (`shortParts`), so entries saved before shrink too: their minyanim read
  "Usual times updated", since they never said which box. Changes the
  Oct 2 agreement that text a person wrote is said in full in Activity.
- Nov 23 (the user's yes, changing board 5e): a shul's This week box
  has a row only for a day with a minyan. Rodeph Shalom's one Thursday
  Zoom Shacharis had drawn five rows of dashes. The box's dates still say
  the whole week, Sunday to Friday, and Today is tinted only when today
  has a minyan. A week whose minyan days have all gone by shows no box,
  as a week with every day gone by already did.
- Nov 23 (the user: a 9pm Maariv shown before Mincha/Maariv): the
  evening now goes Mincha, Mincha & Maariv, Maariv everywhere a shul's
  times are ordered (the listing's weekday columns, the box editor, Add
  a minyan, the watch's lines), one change to `TEFILLAH_ORDER`.
- Nov 23: `npm run dev` answered 500 on every page since Nov 22's phone
  layout (db64ea0d): Tailwind split the `phone` variant's query at its
  comma. The production build happened to be right. Now in the block
  form, and `src/test/customVariants.test.ts` fails on a short form with
  a comma.
- Nov 23, Sons of Israel's usual Shabbos times kept flipping: its home
  page's box of usual times (a summary: Sephardic 9:00, where the
  Schedule of Tefillot says 8:30) and the Tefillot page each filed a
  change undoing the other, and an approved one only set the other off
  again. Now a home page leaves a usual part to another of the shul's
  pages that gives it, and that page replaces anything the home page has
  waiting, whatever its size. This week's schedule isn't held back (it
  goes by date, not page). On live only Sons of Israel has a home page
  and another page both giving usual times; Society Hill's two pages
  split Shabbos and weekdays and are untouched. The reader's prompt was
  left alone: the home page really does say "Friday Night… Summer:
  7:00pm" and "Weekday Mincha, approximately 15 minutes before shkiah",
  so the reading was a fair one of a vague page.
  Its home-page watch was then stopped on live (the user's yes), as
  Places → Stop reading does: it read as changed every night (the page
  shows the date), an AI read each time.
- Nov 23, a To do unit test failed CI on three unrelated PRs ("says which
  one of how many is open"): its two new places were each dated "now",
  and To do sorts newest first, so when the clock ticked between making
  them the second sorted above the first and the opened one read "2 of 2".
  The app was right. The test fixture now has a fixed date. Caught by
  logging the screen at the failure (1 run in ~25 under coverage, 3 at
  once); a clock ticking 1ms per submission failed it every time.
- Nov 23, the week's CI failures sorted (the user: lots of GitHub emails):
  57 failed runs Nov 16–23, 72 failed admin-write and e2e jobs over ~40
  tests. Many were a branch's own break, fixed before it merged; one run
  on `claude/foreign-keys` failed five tests on a real 500. The repeat
  ones were mostly one thing: every CI job signs in to the one test
  project at once, and its sign-in check (`/api/admin/whoami`, Supabase's
  auth server) took 3–4s in the failing traces, where a single check
  takes ~0.1s and thirty at once ~1s. The admin Home page tests (3),
  To do's reload and Teach/Unteach each gave it expect's 5s. Admin pages
  now open through `openAdmin()`, and waits on a save or a re-read get
  `TEST_PROJECT_TIMEOUT` (20s). `phone-map-row` had walked into another
  suite's leftover categories ("Timing …", "Integration Test …"), already
  claimed or gone. Approve (15s) and Main dishes' locator were already
  fixed one by one.
- Nov 23, admin-write got a database of its own in CI, the standard
  way (Supabase's CLI on the runner), not one shared with every other
  job, dev and the previews. All 112 migrations built it; the test
  project's rows were copied in, leaving out 64 that point at nothing
  (13 categories of long-deleted test communities, and what hangs off
  them: `restore.mjs --skip-broken-links`). Two things the move found:
  a restored copy keeps its ids but not its id counters, so the next
  `activity` row collided with a copied one (`reset-sequences.sql`, now
  in `docs/backups.md`'s restore steps too); and Main dishes' "Use this"
  test waited for "Main dishes · 3", true before the save as well, so
  it passed on a page the cache still served from before and failed on
  the menu link (it now waits for the added dish: failed once in two
  full runs before, 4 of 4 after).
- Nov 23, cache-roundtrip moved too, and both jobs now start from a
  seed committed in the repo (`supabase/seed`) instead of a copy of the
  test project: PR 441's admin-write copied the integration suite's
  half-made "Integration Test" category mid-run and failed on it. The
  seed is the three communities' public content (159 listings, 17
  categories, pages, forms, eruvs, watches, settings), every email
  replaced by a made-up one, submitters and preview tokens emptied, test
  leftovers dropped (`scripts/make-test-seed.mjs`). The jobs no longer
  get the test project's keys at all, and `ciWorkflow.test.ts` holds
  them to that.
- Nov 23, form-roundtrip moved to a database of its own too, loaded from
  the seed like admin-write and cache-roundtrip; its test server adds the
  form it fills in. No queue and no test-project keys for it any more.
- Nov 23, integration moved too: its own seeded Supabase, run on the
  runner itself (no browser). Locally 24 passed. Only e2e still uses the
  shared test project in CI.
- Nov 23, e2e moved last: its build and each of its seven shards start
  their own Supabase from the seed, the build and the tests in the
  Playwright image at one path. A local Supabase's address and keys are
  always the same, so the build's fixed address is every shard's. No CI
  job uses the shared test project now, and the `test-db-*` queues are
  gone with it.
  Three things the seed lacked, found by running it locally: philly's
  admin (e2e now signs in as the community's own first admin, not a
  superadmin), the activity log (the 60 newest shown changes on kept
  listings, nobody named, moved to end at load time by
  `seed-fresh-dates.sql`), and the photos' host: they are dev's uploads,
  so `NEXT_PUBLIC_SUPABASE_STORAGE_URL` tells the image rules where
  uploads live when it isn't the database's project. Unset, it is the
  database's, as on the live site.
- 4. Done Nov 23 (the user: "best practice, not just green PRs", and
  "local Supabase, like CI"): the sharing workarounds came out. Local
  runs of the write suites now use a local Supabase too (`npm run
  test:db`, the same script CI's action runs), and `testDatabase.mjs`
  refuses any address not on this machine, so no local run writes to
  dev, which the previews read. With nothing else writing beside a
  suite, the row claims (`e2e/suiteRows.ts`), the hidden `e2e-writes`
  community and its minimal listing, the fixture's owns-it flag and the
  20s `TEST_PROJECT_TIMEOUT` went. The write suites work in philly as
  the seed has it; the test server adds their two admins. What's left
  is within one run: admin-write's files run two at a time, so a test
  still never picks a page another test made (`e2e/testMadePages.ts`).
- Nov 23, after 4 (the user: "anything else that we used as
  workarounds?"): the skips came out. A test for one screen size is
  tagged `@desktop` or `@mobile` and the other project leaves it out
  (`grepInvert`), so it no longer counts toward the 7 shards (one shard
  had skipped 46 tests, another 15). A test that needs something in the
  data calls `needs()` (`e2e/helpers.ts`): with `E2E_SEEDED=1`, as CI's
  e2e shards run, a missing one fails; in `e2e-prod-smoke` it still
  skips. What the seed lacked is in `scripts/seed-test-fixtures.sql`
  (a second visible community, a grouped category, a validated night),
  loaded after the seed. The write suites
  `expect` their data; the home-card drag tests add and join cards in
  the editor (unsaved) instead of skipping on the seed's layout. The
  migration checks for long-applied migrations and the 20–30s admin
  waits sized for the shared project went too. `src/test/e2eSkips.test.ts`
  fails on a skip by size, or any skip not on its short list (the day,
  the build, the browser). The 7 shards stay: they're for wall-clock
  time with one worker each, not a sharing workaround. Running what
  used to skip found two bugs: the community switcher's
  `aria-label="Switch community"` hid the name it shows (axe's
  label-content-name-mismatch, on any site with two visible communities;
  it's "Philly Jewish Guide, switch community" now), and routing.spec's
  own copy of the fixed views still had hospitals, a month after the view
  went (`routes.test.ts` now checks the copy).
- Nov 24 (the user: "Yes, both"), the last of the test gaps:
  - budgets' phone prefetch check skipped from Friday afternoon to
    havdalah (a candles card's link prefetches the same page), so for a
    day and a half a week a PR merged without it. It now runs on a fixed
    Tuesday, clock and zmanim pinned through `e2e/fixedDays.ts` (shared
    with phone-home.spec); pinned to Friday, its phone half fails. The day
    is off `e2eSkips.test.ts`'s allowed list.
  - The "known flaky" `server-rendering.spec.ts` count test was already
    fixed on Sep 29 (visible heading only). 40 runs on the seed, 0
    failures; AGENTS.md's note came out.
- Nov 24 (the user: "do 1 and 2"), the test process:
  - One command each: `npm run test:e2e:seed` runs e2e as CI's shards
    do (seeds the local database, sets its keys, the seed's photo host
    and `E2E_SEEDED=1`; refuses while a dev server holds port 3000), and
    `npm run test:everything` runs all six suites with a reseed between
    write suites and a summary at the end. The photo host is read from
    the seed (`scripts/seedStorage.mjs`), and `ciWorkflow.test.ts` checks
    ci.yml against the same reading.
  - Even shards. Playwright has no public way to weight shards (they're
    slices by count), so the slow tests were made fast instead: their time
    was fixed waits. Refresh-on-return's 11s throttle (address-on-return,
    return-to-app, listing-detail, cache-roundtrip) is now passed with
    `page.clock.fastForward`; the reader's 2.5s pause (search-reader, 8
    tests) with `clock.runFor`; CSP's two 6s waits wait for the network to
    go quiet (2s, capped at 6s); category-editor's 6s waits for its
    delayed response. search-reader 23s → 4.7s, return-to-app 12.8s →
    1.8s, listing-detail's 14.5s → 3.1s, address-on-return 15s → 5s.
    search-reader also stops the clock while typing (an installed clock
    runs on in real time, and under the full suite read early once):
    80/80 at `--repeat-each=10`. Red first: search-reader 8 of 8 failed
    with a 1.5s pause, return-to-app
    failed with the throttle removed, csp 10 failed with a late request.
    `src/test/e2eFixedWaits.test.ts` fails on any `waitForTimeout` over
    4s (1 failed with return-to-app's old wait put back).
  - accessibility.spec's listing check on a phone ran before the phone
    layout drew the listing, 3 in 15 with no main heading; it waits for
    the listing's heading and an h1 now (40/40).
- Nov 23, two admin reads Sentry flagged as N+1s. Main dishes (and Look
  again) read all seven jobs' runs to show one job's: `listJobRuns` takes
  the jobs a page needs (`only`), so each reads one. The kosher job's
  findings were read a watch at a time, twice each (six reads for its
  three lists): `jobFindings` reads all of a job's watches in one
  `in('submitted_by->>name', …)` per state, sorted back into watch order.
  The Watches tab still reads all seven jobs' runs, one query each: it
  shows all seven, and "latest 14 of each" isn't one PostgREST query
  without a database function. 4 new tests failed against the old code.
- 84. Done Nov 23 (the user's yes): the menu watches of four sites that
  refuse the reader were turned off on live: 20th Street Pizza, Stephen's
  Cafe and Authentic Kosher Chinese (Cloudflare's "prove you're a person"
  page) and Ben & Jerry's (refuses the site's servers). Kept in the list,
  so the menu-link sync doesn't add them back; a changed menu link gets a
  fresh watch. No active watch failing after.
- 78. Done Nov 22: the 5 moderate npm audit findings went with Sentry 11
  (npm audit: 0). The four waiting major upgrades (Sentry 11, eslint 10,
  jsdom 31, unpdf 2) went in together on `claude/dep-upgrades`.
- 41. Done Nov 22: Supabase keeps 7 days of daily backups (the user
  checked), and our own copy, photos included, now runs weekly on this
  Mac by itself (`scripts/weekly-backup.sh`, `docs/operations.md`).

- 44. Done Nov 22: each community's watches run shows on its own
  (`job_run` on live has philly and washington rows since Nov 21), and
  every nightly job ran on each of the last four mornings.

- 53. Done Nov 22: the old admin columns are gone. Migration 114 dropped
  site_settings' tagline and seven old heading columns, community.tagline,
  category.card_text_color, and form's card colour and photo, on live and
  dev (the user ran it after PR 430 deployed the code that stopped
  writing them). The save's both-ways tagline code is gone too.
- 50. Done Nov 22: the Denomination/Nusach change is on live (the user's
  yes). Three pages share one Denomination list, one choice; both
  Synagogues pages gained Nusach. Eight Ashkenazi shuls became Orthodox,
  Mikveh Israel Orthodox with Nusach Sephardi, four schools' key `d`
  became `denomination`, and six waiting suggestions were rewritten to
  match. The script's re-run check now ignores the database's key order
  (it listed the three pages again after the write).
- Done Nov 22 (not on the list): a phone no longer paints the computer's layout first
    (the user: "it shows the desktop version for a brief moment"). Until
    the page has measured the screen it assumed a computer: the home
    page's map, Suggest and Stay in the Loop cards over the tiles, the
    site's name where "‹ Food" goes, a listing's link showing the whole
    list, the header over the map. CSS picks now, which knows the screen
    from the first paint; a listing's link also starts open, on a
    computer too.

8. Decided Nov 22: What changed is an activity feed, every change in
    order (the user: "I like my way"). Already built that way.
21. Done: "Can visitors upvote places?" is built (a page's Questions in
    the admin; checked Nov 22).
25. Done Nov 22: Hotels' "What makes it Shabbat friendly?" is on dev
    and live (the user's yes, after PR 428 deployed), asked after a Yes
    and shown under it in the Shabbos friendly box. Live shows it after
    its next deploy or any save in the live admin.
42. Done: 103 is on live (the site's public key reads nothing, Nov 22).
    104 can't be seen without a write; 105–113 ran after it.
51. Done: live has About and Privacy's new text (since Nov 16).
54. Done: live has the hospital fields (same as dev) and 7 Refuah
    watches (checked Nov 22).
56. Done: Partial Prefetching is live (PR 427, deployed Nov 22). Live
    answers 404 for a made-up category, listing, community and a shared
    question in a community that doesn't exist.
57. Checked Nov 22, not reproduced: a search (`?q=pizza`) stayed in the
    address through a refresh on coming back to the tab, opening a
    listing and Back, and Activity and Back. Left as is.
58. Checked Nov 22, not reproduced: the one failure (1 in 34 runs of
    editor-screens) didn't come back in 55 more. A lead only.
59. Stale (checked Nov 22): closing a listing opened from its own link
    tells Next's router the category's address (Nov 17, 14d8c056), and
    src/test/replaceStateMark.test.ts fails on a call that doesn't.
60. Stale (checked Nov 22): the Add a listing picker closes on Escape
    (Nov 16, 01caf0e7, with a test); so does the header's Categories menu
    (tried on dev).
61. Done Nov 22: the sheets' "Drag to resize" handles and the Nearby
    sheet's work from a keyboard: Tab reaches them, Enter or Space does
    what a tap does, the arrows open and lower them (tried on dev's Map
    at phone size).
63. Dropped Nov 22: on a Sunday that's Yom Tov, "last Shabbos" is still
    true, and those keeping Yom Tov aren't on the site that day.
64. Stale (checked Nov 22): a new place opens its own screen (board
    L3NewPlace, built Nov 2), its hours under "Not on the listing yet",
    not every day "Closed".
65. Done Nov 22. A new community's admin opens straight to its To do
    (walked on dev with a made-up community, since deleted; fixed by the
    Nov 16 and 18 community-list expiry); the preview map opens on the
    community's own centre (Nov 19, 60f1796b); and the nav's count now
    follows a save anywhere in the admin: any admin write reads the setup
    again (one small request, `onAdminWrite` in adminApi.ts).
67. Done Nov 22: the starter Food page has today's Store Type; a partner
    (a certificate's link) isn't a row of its own in a page's field list,
    and moves with its field.
    Found on the way, fixed: the admin's Home page preview (the site in
    a frame) broke the report-only security policy on every opening;
    `frame-src` now allows the site itself.
68. Done Nov 22: the kosher watch, the hospital watches, the question
    reader, "Ask"'s food/shul/hospital words and the map's pins go by a
    page's kind, not its address, so a community whose Food page is
    /eats or whose hospitals are /medical gets them too. Left on
    addresses on purpose: the Mekor and Keystone runners (Philly's own
    lists), and a new place the kosher watch finds still goes on
    /restaurant.
69. Stale (checked Nov 22): two posts covering one week was an Oct 31
    note, fixed Nov 10 (e881f48c): a box's Edit, To do's included, opens
    every post it shows a time from, and Edit listing's week row lists
    them all and saves them into one.
70. Done Nov 22: Read now tried on a computer (1280 wide, dev): Mekor's
    Usual weekday times, "Reading its website…", then "just now" with
    nothing changed. It sits on the row's source line, as on a phone; no
    drawing of its own needed.
74. Done Nov 22: one Places load makes one jobs read (two before, its
    list's and the nav's To do count's). The same jobs asked for while a
    read of them is under way share it, until a save in the community.
75. Done Nov 22: dev had six leftover test listings (five in Philly, from
    before the write suites moved to their own community on Nov 20, and
    one under a hidden category a cancelled run left); all deleted, with
    that category. Today's suite deletes its listings with the category
    it seeds.

## Done Nov 9: the Eruv page is a category page, eruvs are only in Places

The user, Nov 9: "a lot that doesn't need to be controlled by the admin."
The Eruv page held a second, older editor for every eruv (the Eruvim tab
moved there Oct 22), which Places had repeated since Nov 1.

- **Admin → Site → Category pages → Eruv** is laid out as every category
  page is (the user: "the same formatting as other category pages"): On the
  site with "5 places" (opening them in Places), Basics as icon + name +
  banner row (folded on a phone), the page beside it on a computer and
  Preview on a phone, the save bar (Undo · Save) at the bottom instead of its
  own Save/Cancel/Preview buttons, and Delete. Its Fields came later the
  same day (next section); its preview is the Page tab only. Its Preview
  has an address (`?preview=1`) through Next's router; it was a
  `history.pushState` entry before.
- **Places → an eruv → Map** holds what only an eruv has: its map drawn
  small, "Parts shown" (ticked is shown; marker names only while its markers
  show) and "Its markers". Saved with Update the listing.
- **Line colour is no longer an admin's.** A line too pale to see (contrast
  with white under 2, as Northeast's own `#ccffff`) is drawn in the default
  dark red, on the site and in the admin (`readableLines`, eruvLine.ts). Live
  values checked first: Northeast was the only eruv with a colour set, and it
  was that same dark red, so nothing visible changes. `line_color` is no
  longer read; the column is still there.
- **Order is gone.** Eruvim list by name everywhere, so the public order goes
  from Center City, University City, Lower Merion, Northeast, Elkins Park to
  Center City, Elkins Park, Lower Merion, Northeast, University City.
  `sort_order` is no longer read; the column is still there.
- The Eruvs job page's "+ Add an eruv" opens Add a place in Places.
- Kept on purpose (checked against live data): Center City leaves out ten
  border lines, Elkins Park its driving directions; Elkins Park and
  Northeast hide their markers (shuls), Lower Merion shows its crossings and
  reroutes.

## Done Nov 9: the Eruv page has Fields and boxes

The user, Nov 9: "keep what we have but just have it on that category page
that way someone can change it if they want. And an admin starting a new
community can add or change things as they apply. I don't think we need to
invent any questions or other things." (`src/lib/eruvFields.ts`)

- **Admin → Category pages → Eruv → Fields** starts with the four rows an
  eruv always had: Where it goes in its own box, then Website, Hotline and
  Email alerts in Contact. The name and status always come first and
  can't be moved or removed; since Nov 10 (no Top) they have no row. The four
  are ready-made (name locked), so they can be taken off, moved, or put
  back from + Add a field. Nothing visible changes until an admin does.
- **+ Add a field** offers those four, fields other communities made on
  their Eruv pages, and (the user, Nov 9: existing fields should show as
  options) every listing page's field an eruv can hold: text, a link, a
  phone, yes or no, choices. Not one tied to a listing's own boxes (a
  hechsher's caveat, a link's own box and its words, an audience's, a
  field that comes with another), and no photo, hours or website. The
  Which page menu has Eruv first. Make your own takes Choices, Yes or no,
  Text and Link. A field made or added there is kept on each eruv in a new
  `details` column (migration 094).
- **The preview** has Page · A listing · Editing, as other pages have Page
  · A listing · Adding: A listing opens the eruv holding the most of the
  page's fields, Editing its Edit listing. Beside a field, A listing and Editing only:
  a field isn't on the list of eruvim. These are the real eruv screens, not
  the drawn How it looks tabs a listing page's field has, so the field
  isn't outlined in them.
- **Places' Add a place for an eruv** has a row for each field made on the
  Eruv page, after its own rows, and adds what they hold with it (the
  user, Nov 9). Found on the way: typing the first letter in an empty row
  there (Hotline, say) moved it up to the filled rows and dropped the rest
  of what was typed; an open row now stays where it was opened.
- **Visitors can suggest a new eruv** (the user, Nov 9: "why can't a user
  add an eruv?"). It is in the regular + Add box, as every category is
  (then: "why didn't you just make an add an eruv as an option within the
  regular add button"): the Eruv page's + opens the box, whose "Fill it in
  yourself" goes straight to Add an eruv, and the site-wide box's "What kind
  of place?" lists the Eruv page when it takes additions. Add an eruv is a
  name, the page's rows, and
  where its status is posted (a page or an email address) and its map, if
  they know. It goes to the queue as a New place in To do, the card and
  the admin email listing what it gives. Approving adds it and reads its
  status page (or kept email) and map at once, not on Friday. It is
  refused when the name is already listed (hidden eruvim too), and where
  the community or the Eruv page takes no additions. On the live site it
  needs migration 077, the same as Suggest an edit (item 4 below). The
  Eruv page's admin preview still has Page · A listing · Editing, no
  Adding.
- **+ Add a field adds to the box it was clicked under** (the user, Nov 9:
  "I'll click add a field under a specific box and it gets added under a
  different box"). A field's box follows from its kind, so Contact's +
  used to offer a Text that landed in About. Now each box's picker is
  "Add a field to <box>" and lists only what lands there, then "In a box
  of their own" (contact lists, davening times, a lead link's box). Make
  your own offers only the kinds that land there; a Choices or Yes-or-no
  made from Top is a filter badge, so it stays in Top. The box is in the
  address (`in=`), so a reload keeps it. Changing a ready-made field's
  settings before adding it (turning In the filter on, say) can still
  move it, as it would after adding.
- **Any field goes in any box but Top** (the user, Nov 10: "I don't
  understand why all fields can't just go anywhere"). Contact, About and
  the admin's boxes take any field that isn't the header's: a long text in
  Contact, a phone or a link in About, hours in "Who to call". Saved as
  `listingParts.contact` / `.about` (fields put there by name); the
  listing, the admin preview and the place editor's rows draw them there.
  Top keeps its rule (photo, short line, filters). Fields that are a box
  themselves (davening times, a list of contacts or items, a lead link's
  box) are added from "+ Add a box", which now lists them first and offers
  "Make an empty box" second; "In a box of their own" is gone from each
  box's picker. Not changed: the page's own address, phone, hours and
  website are still added from Contact (they can be dragged after), and a
  mikvah section's fields come with their section (+ Add audience group).
- **"Under the name" on a field's own screen** (the user, Nov 10, board
  D2 of canvas Y4Cn6WNqe54xHQpYGY6dPH: keep today's field screens, no Box
  menu). A ready-made Choices, Yes-or-no or short-text field gets an
  "Under the name" switch in What you can change ("Shows on its row in
  the list"); a field you made gets "Show it under the name?" Yes / No.
  It sets the field's second line (`onCard`) or third line
  (`showInHeader`), whichever it is. How it looks switches to List when
  it changes. Not on the Eruv page, which has no rows.
- **Every box moves, any box comes off, + Add a box adds in place** (the
  user, Nov 10, boards A and B: "Can't we just have boxes and fields and
  an admin can arrange how they want?"; "Yes, build it" to removing a box
  taking its fields). Every box but Top and "Not on the listing" has a
  handle and goes anywhere between them, Contact and About included; the
  order is saved as `listingParts.order` and the listing draws its boxes
  in it (a box it doesn't name follows the one it usually follows; the
  Shabbos card still leads on a Friday). Every box has a trash can: its
  fields come off the page with it, Contact's address and phone too, and
  Save asks before clearing answers, as for any field. "+ Add a box" adds
  an empty box at the end, open, its name ready to type, with no screen
  in between; a field that is a box itself (davening times, a list of
  contacts) is offered by any box's "+ Add a field" and lands as a box of
  its own. Not built yet: big fields as rows inside any box (board A's
  Menu holding Main dishes). A listing's own sections that it draws as one (a mikvah's
  audience sections, the main thing) still render together, where the
  first of them is.
- **A field stays where it's put; a field with parts is one field**
  (the user, Nov 10, round 3 boards E1b, E2, E3b, canvas
  Y4Cn6WNqe54xHQpYGY6dPH; "let's build"). Built: no hidden rules move a
  field. Hechsher and Delivery Details are one field each: the hechsher's
  "Everything here is kosher?", what isn't, and its certificate link, and
  Delivery's WhatsApp group, are parts (`src/lib/fieldParts.ts`), never
  rows, and go wherever the field goes, in the admin list, the editor, the
  listing and How it looks. The "What isn't kosher" and "Delivery" boxes
  are gone; an unboxed hechsher sits in Contact, Delivery Details in
  About. The listing draws the hechsher with its amber note and
  Certificate button in whatever box holds it (Certificate is no longer
  in the action row), and no caveat line under the header. Times and
  items now outrank admin boxes as a listing's main thing, and box fields
  respect show-if. Food on dev was converted to boxes Kosher (hechsher,
  Food Type) and Delivery. **Food on the live site needs the same
  conversion, after this deploys** (dry run shown; needs the user's
  go-ahead, then revalidate). Still held, the user's call: boxes fold in
  the built Fields (one open at a time) while the boards draw them open,
  and no board shows a box's trash can.
- **No Top** (the user, Nov 10, board A; "Yes, build it"). Fields lists
  only boxes and fields. A field's own Under the name switch puts it under
  the name, and a listing (an eruv's too) shows it only there, not again
  in its box (its row in admin says "Under the name").
  The photo goes with the name and isn't listed (its switch is in "Before
  it's opened"). (Round 3 replaced how the hechsher is placed: see above.) A filter or
  short line that used to be Top's lands in Contact, and any box offers
  it. Not drawn on board 1b and still on the page: "Within a walk" and
  "Before it's opened".
- **A category page in admin opens without waiting on the list again**
  (the user, Nov 9: "Most noticable is lcikcing on a category page in
  admin"). Each Category pages screen is its own address, so every open
  fetched the list of pages before showing anything, and opened from its
  address the page then fetched its places after that. The list is kept
  between screens and refreshed behind it (a page changed in another tab
  starts again from the fresh copy), and a page opened from its address
  asks for its places beside the list. Locally a click from the list shows
  the page in 175ms, before the list's refresh comes back. Measured on
  the live site Nov 9: Supabase answers in about 0.1s; a preview
  deployment's API calls took 0.8–1.2s each, uncached.
  Still slow on the preview after that (the user, Nov 9): each page's
  address is rendered on Vercel's server the first time anyone opens it
  after a deploy (Synagogues 0.93s, Mikvah 0.66s, then 0.10s), and the
  click waited for it. The list now loads every row's address behind it
  (`router.prefetch`), and a page loads the list's, so the click asks the
  server for nothing (`e2e-admin-write/category-open.spec.ts`).
- **An admin's field is filled in** in Places (a row of its own after
  Website, saved with Update the listing) and by anyone through Suggest an
  edit, which goes to the queue; the queue and the admin email show it
  before and after, named as the page named it when it was sent. Use this
  takes it only when it's ticked.
- **The opened eruv** follows the page: its boxes, a field taken off the
  page isn't shown or offered in Suggest an edit, and a field set to show
  in the header goes after "Eruv" under the name. The Eruv page's list of
  eruvs is unchanged.
- **Not added, on purpose:** Questions, Within a walk, Before it's opened
  and audiences; an eruv has none today.
- Found on the way: the editor added a Photo field to every page it opened,
  the Eruv page included, which would have put a photo picker into eruv
  Suggest an edit. The Eruv page no longer gets one.
- Known edge: an Eruv page with every field and box taken off shows the
  four rows again (there's no way to tell it from a page never saved).
- A Text field lands in About, as long text does on every page. A
  listing's About is its description, with no heading; an eruv has none,
  so on an eruv a lone field there is headed by its own name ("Certified
  by"), and several are each named under About. Found on dev after 094.
- Opening "What kind of field?" from a pasted address, straight after
  another admin screen, and picking a kind goes Back to that screen and
  drops the draft. A reload there works. Every category page does this.
- **Migration 094 (`eruv.details`) is on dev (Nov 9), not live.** Checked
  on dev: a "Certified by" field made on the Eruv page, filled in from
  Places, saved to `details`, shown on the opened eruv and in Edit
  listing; then put back. Live needs a yes (see "Waiting for a yes").

The user checks work on each commit's Vercel preview, on their phone. The
preview reads the **dev/test database**, not the live one. A tab opened
before a deploy keeps the old code until it's closed and reopened.

**Preview and live differed by their databases, not code** (compared table
by table, Oct 17). The redesign's setup was built on the dev database and
never copied to the live one. **Copied Oct 17 with the user's yes** (group
A, 25 rows, backup kept): hospital and hotel boxes and "Within a walk",
Food's Main dishes, form sections and question card, WhatsApp off the map,
descriptions in headers (WhatsApp, Networking, Cemetery), shuls not grouped
by denomination, Grocery's "Kosher Type", phone tabs Home · Map · You and
You in the desktop menu, the desktop home order, five category card images
(copied into live storage). The live site shows it after any admin save
(Admin → Site → Save) or within a day.

Still different, each needing the user:

- **Group B, which side is right:** Cemetery (dev renamed it "Cemetery" and
  dropped its Cemetery/Funeral Home type; live has funeral homes), the
  Mikvah pin colour (live blue #1544ab, dev magenta #a11956), the hero and
  desktop wording (they differ; recommend keeping live's), the logo (live's
  is newer; keep).
- **Listing edits made on the preview, dev only:** main dishes and menus at
  six food places (Charlie was a sinner, Sweet Box, Bar Bombón, HipCityVeg,
  Say She Ate), minyanim at Mikveh Israel and Mekor
  Habracha, grocery items at GIANT, Costco, ShopRite and Trader Joe's,
  levels at Lipkin's, Sweet Box and Montefiore, Ohel Leah's keilim note,
  Hampton Inn's photo.
- **Dev is behind live:** 12 listings are only on live (Zevi's Bakery,
  cemeteries, schools). Dev writes need no yes.

## Done Nov 5 (on `redesign/oct18-fixes`)

- **Contact box** is dated by the website that checked the phone (5e2fbe3d).
- **A shul's week keeps its own notes.** A dated time never takes the note
  of the usual time it lines up with (Kol Tzedek's online-only Nov 13 came
  out "hybrid, tea and cookies"). A change to a note alone is one line:
  "Note added", "Note changed", "Note taken off".
- **The reader takes a minyan's links from the page.** It now sees the
  address behind a WhatsApp, GroupMe, sign-up form or Zoom button, on a
  shul's page and in a newsletter, and keeps one only if it's written there.
  Pages with such a button change fingerprint, so they're read again once.
- **No borrowing (the user, Nov 5).** A week's minyan never takes the usual
  minyan's sign-up group or join link: not in the reader, not in To do, not
  on the public site. A week without its own link shows none. A sign-up
  minyan with no group of its own is still marked sign-up, for an admin to
  give the group.
  - Why the links weren't found (checked on live, Nov 5): they are on the
    shul's site, just not on the page the week comes from. Mikveh Israel's
    two WhatsApp groups are on its home page, and its week is from its
    calendar. Mekor's group is on its davening page (the usual times).
    Rodeph Shalom's Zoom is on its calendar and was already read. BZBI's
    week's Zoom isn't on its worship page.
  - Weeks already posted on the live site may still carry a copied group or
    link. Cleaning them is a live write: needs the user's yes.
- **The reader keeps "Online only" and "Hybrid".** When a dated service's
  own line says so ("Online-Only Friday Night Kabbalat Shabbat Services"),
  its note does too. Kol Tzedek's Nov 13 and 14 had lost both.
- **Five live shul suggestions to file again** once this is live (Leyv
  Ha-Ir, South Philadelphia Shtiebel, BZBI, Kol Tzedek, Rodeph Shalom). Re-run the dry run first; writing needs the user's yes.
- **Admin Home on an iPhone jumped back to the top** while scrolling fast,
  with Phone picked (the user, Nov 5, live and preview). Fixed, and checked
  by the user on the iPhone. An on-screen log on a debug preview showed the
  cause: the short page was pulled past its bottom, the browser bar's height
  flickered a pixel during the bounce, and that resize dropped the scroll to
  0. No touch, click or script was involved. Admin pages no longer bounce past
  their ends (`overscroll-behavior-y: none`, admin only). The user finds it "a
  little stark", but it works. Pull-to-refresh in the admin probably goes with
  it. The hidden preview no longer loading on a phone (f6b64619) was not the
  cause, but stays.
- **Tapping away from a menu on a phone** (Show, Category, Sort): the tap
  only closes it. The click is swallowed until it comes, up to 0.6s after
  the finger lifts (`swallowClick.ts`); on an iPhone it comes later than the
  next tick, when the old swallow had already ended. That's a guess jsdom
  can't check: try it on the commit's preview. The home search's results
  (`HeroHeading.tsx`) still do it the old way.
- **Settings has no lone Team tab.** An area's tab row shows only with two
  tabs or more; the site owner still gets Team and Communities.
- **Citizens Bank Park's page check lost its Contact line.** The page is its
  website and its menu, read on one watch. On a night the page hadn't
  changed, the menu's check was saved as the watch's, so the page's own
  (its Contact line, what it last compared) was gone. The watch now keeps
  the page's check only (`sharedPageWatch.ts`); the menu's read is kept on
  the listing. The live watch holds the menu's check today, so the first
  nightly run after this deploys reads the page once with the AI and the
  Contact line comes back. Nothing to write on live.
- **Waiting for a yes:** the five shul suggestions waiting on live were
  filed before the note fix and carry usual-time notes. Refiling them is a
  live write.

## Done Nov 4, later: Site's Home page is one screen (on `redesign/oct18-fixes`)

Drawn first (artifact 2sssenojcQzzeHtHAT8gnp), built as drawn:
- **Home page** and **Header and menus** are one tab, Home page. A
  Computer / Phone switch at the top picks which version's boxes show and
  which the preview beside them shows; it runs full width on a phone, like
  the Preview button. Computer: Name and logo, Header, Top of the page,
  Search box, Cards under the search. Phone: Name and logo, Search box,
  Today home (while held back, not shown), Tabs. Boxes on both say "Also
  on a phone" / "Also on a computer". `/admin/menus` lands on Home page.
- **Not as drawn:** the drawing's "Header links" / "+ Add a link" is
  "Header" / "+ Add a tab", since header items are tabs holding links or
  headings (decided earlier Nov 4).
- **Line under it** wraps (a textarea).
- **The logo and the photo upload as a listing's photo does:** no hint under
  the buttons, and the image's address behind a "Paste URL" button instead
  of always showing.
- **The photo has no description to fill in**; it's decoration (empty alt).
  Replaces note 24 below.
- **"When the link is shared" is gone.** A shared link's description is the
  big line and the line under it (`shareDescription`), on every page that
  used the old description. Its Title was never shown anywhere a visitor
  could see (the shared title is the site's name). The phone's hidden page
  heading is the big line too.
- **Fix:** Watches' "N things need fixing" and "Broken checks" opened To do
  on All. A link from another admin page sets its address only after To do
  first renders, so `?show=broken` was missed, then stripped. It's read again
  after that first render now.
- **Cards under the search:** a card held over a box it can't join turns
  that box red with the reason under it: "Full: 3 cards at most", or
  "Categories has a row of its own" (Categories in or out of a box). A full
  box is still dimmed from the moment a card is lifted.
- **The preview beside:** on a computer it's as tall as the page, all of it
  (about 460px for Philly's home page, down to the footer), rather than one
  1,100px screen. The phone stays one screen, since the whole phone page
  would run past the window. Clicking either opens it full size, as
  Category pages' preview already did.
- **Fix:** the full-size preview had no history entry, so browser Back left
  the page and Forward after "Back to editor" did nothing. It has one now,
  as Category pages' and Forms' previews do.

## Done Nov 4: the bugs and small tweaks from the user's 33 notes (on `redesign/oct18-fixes`)

The user sent 33 notes on Nov 4, mostly about the admin screens, and said
"bugs first". Each fix has a test that failed against the old code.

- **13, the console "randomly reloads":** a renewed sign-in redrew the
  whole console. Now only a different person signing in re-checks access.
- **33, tapping away from a menu:** it closes the menu and does nothing
  else (it used to also hit what was under it).
- **17, a menu that failed showing a check on Watches:** a job with only
  last night's trouble says it in amber, with no mark.
- **12 and 29, Elkins Park eruv:** a website that doesn't open is "Website
  didn't load", in To do's Broken checks with Read it again and Stop
  reading it, not "No status". Look again counts a website that didn't open
  as a failed try ("1 try stopped with an error"), not "nothing found".
- **4, Chabad of Main Line in Broken checks:** a shul whose pages were all
  stopped leaves To do and shows as Not checked (stopped reading).
- **10, Forward:** Forward onto a screen that was closed steps straight back
  (it can't reopen it). To do's editors now add a history step per open
  row, as Places' editor does, so Back closes the row, not the place.
- **6, menus that "randomly" read:** dishes read from a picture say "from a
  picture" in To do's Main dishes box. The four menu links given on Nov 4
  that never finished (Insomnia twice, Shlomo's, Center City Pretzel) ran
  out of the route's 60s; it has 300s now. On the live site they say "Its
  read didn't finish. Read it again." Once this is deployed, Read it again
  on each.

Then "the small tweaks", each with a test that failed against the old code:

- **11, the Category menu:** on Places and To do it lists only categories
  with something under the other menus and the search, with counts
  ("Food (1)").
- **14 and 15, Watches:** "+ Add a watch" is a button at the top right,
  always; the Not checked box is gone (it's on Places).
- **16, broken checks on Watches:** a place's broken check is To do's. The
  Watches sentence counts them and opens To do on Broken checks, and Needs
  fixing has a "Broken checks" row beside a whole job failing.
- **30 and 3, To do:** opens newest first; when the last thing on a place
  is done, the list says "<place>: nothing left to do".
- **31:** tapping To do while on the list starts it over (filters, search,
  sort).
- **32, phone bar:** the tab you came from stays lit on a category page, as
  Spotify does (Home, You or Browse). A first load onto a category lights
  Home; a category with its own tab lights only that.
- **24:** the home photo's alt field is "Photo description, for screen
  readers".

### The menu reader, from the same notes (Nov 4)

- **5, typing dishes in by hand on To do:** "Save these dishes" once
  something is typed, saved as the menu's dishes, so the place leaves To do.
- **1, Nothing Bundt Cakes:** a menu's reading on To do has Edit, Read it
  again and Change (a new menu link, read in the background), as Places has.
  Its bad reading came from /find-a-bakery/, taken before Oct 22's fix.
- **8:**
  - Branches sharing one menu watch (Rita's, Dottie's, PLNT, Playa Bowls,
    Insomnia) count as checked.
  - A menu whose reading failed is "Not checked: menu (can't be read)" on
    Places, until dishes are given by hand.
  - To do's and the opened place's answer for a menu that can't be read is
    "Stop reading it" (saved as no menu is, noted "Can't be read"), not "No
    menu online".
- **2 and 9, one page that is both a place's website and its menu:** the
  guide keeps one watch per page, so only one reader ever ran. The run now
  reads both on that one watch, each with its own fingerprint
  (`sharedPageWatch.ts`); the hours sync takes a place's own menu watch on
  its website over as its website watch. No migration. On live this
  affects the Brazilian BBQ and the Citizens Bank Park Kosher Grill (menu
  now read) and Zevi's Bakery and the Xfinity Kosher Grill (hours and phone
  now read), from the first nightly run after this deploys.
  - Not built: Zevi's hours are pickup windows on /ordering, not its home
    page. Reading them needs /ordering given as a page (Add a source), and
    the reader putting pickup windows in a note.
  - Trade-off: stopping such a page's website reads stops its menu read too
    (one watch).
- **21, Ben & Jerry's:** nothing to build. Our run started from /upenn,
  whose menu link goes to an ordering site.
- **7, KCL:** built (`kclWatch.ts`, `kclRun.ts`). A website watch on
  kclkashrus.org's home page finds the list PDF it links ("See Complete
  Listing"; the file's address changes each edition) and reads its names
  with `unpdf` (pinned 1.9.1). A place that says KCL and is on the list,
  by the same name or one starting the other (at least 6 letters, one
  match only), is on "KCL's list": its Kosher row says KCL and its
  hechsher is dated, so it's off Not checked. Nothing is filed, since the
  list has no addresses. A name on the list never counts for a place that
  doesn't already say KCL. On dev: 207 names, all 4 KCL places matched.
  The Kosher box used to name every non-Keystone list "Mekor Habracha's
  list"; it now uses each list's own name, and "On neither list" became
  "Not on a kosher list".
  - Live: merged in PR 375 and deployed; the watch was added on live Nov 4
    with the user's yes (kind `website`, `https://www.kclkashrus.org/`,
    "KCL's list"). Its first read is the next nightly run.
  - Fixed Nov 4 (the user: "I don't see the KCL check in watches"): three
    copies of "is this a kosher list" named only Keystone-K and Mekor, so
    KCL's watch went under Other on Watches, ran with the plain websites
    and was counted as one. Now one test (`kosherListWatch.ts`) for all
    three; the Watches row reads "Keystone-K, Mekor Habracha and KCL".
  - Not done: Add's "Read now" lookup (`kosherLookup`) still only checks
    Keystone-K and Mekor.

Built Nov 4, from the user's picks:
- **22:** the site's name and logo are on Site → Header and menus, in a
  "Name and logo" box first. Settings is Team (and Communities for the
  site owner); the old Settings → Community address goes to Header and
  menus (10298b7a).
- **23:** the Eruv category has Delete. Its confirm says how many eruvim
  and website watches go with it, and deleting removes all of them. The
  Eruv stays on the list, hidden, to start again. This reverses the Nov 3
  Hidden only rule (e2de0cf9).
- **18/19:** Look again is one list, like To do and Places: a name search,
  a Kind menu with counts, and Still trying / Stopped trying. Each row
  names its kind while all kinds show. Watches is unchanged (4e65f1fd).
- **To do's Sort starts on Newest first unlit:** Newest first is now the
  menu's first choice, so the start isn't shown as narrowed (blue).
- **25-28, reordering:** built as drawn (KdHT8Tci1ufXSXobnnSfEm v4). All
  four lists (Cards under the search, Groups on the Browse page, Top of
  the page, Tabs on a phone) are one kind of row (`DragList.tsx`): a
  handle to drag, press and hold on a phone, arrow keys on the handle, and
  a tap opens the row. The arrows are gone. Groups and Top of the page are
  rows that open, with their cards or links as inner rows with an ×.
  Every "Remove" and "Delete" here is "Take it off".
  - Not in the drawing: a dropdown's links also open (Name, Opens), so
    they can still be renamed. Groups keep the "In More, at the end" line.
  - Only checked in Chrome, including a simulated touch. Not tried on a
    real phone yet.

- **Top of the page: tabs, links and headings:** built as drawn
  (KdHT8Tci1ufXSXobnnSfEm v15). Links and dropdowns are one thing, a tab
  (`navTabs.ts`): one link in it shows as a link, two as a dropdown.
  - What goes in first decides: "+ Add a tab" adds an empty "New tab", its
    name selected, with "+ Add a link" and "+ Add a heading". With links in
    it, only links; with headings, only headings, and links go inside
    each. Nothing goes deeper (the save route refuses it). An empty tab or
    heading says "Nothing in it yet" in its row and isn't on the site.
  - An open row edits its name in place, a trash can beside its chevron.
    The same row now on Tabs on a phone and Cards under the search (the
    user, Nov 4): no Name box, no Take it off button.
  - The groups are Categories' headings, and the "Groups on the Browse
    page" box is gone from the Home page (`HomeSectionManager` deleted).
    The leftover group is "Other" (was "More"), the last row, with no
    handle or trash; new categories land there.
  - Taking off a card or a Categories heading still asks once ("Its links
    move to Other"); a tab, heading or link goes at once.
  - The user's notes, Nov 4, same day: an open row drops its line (what it
    summed up shows under it); its name reads as text until tapped, then
    edits in a box; a tap anywhere else in the row closes it; the trash
    can is boxed, beside the name. Links don't open (as drawn): a name and
    an ×, named as the site calls it ("You", not "You (saved places and
    searches)"), with "Opens …" only for an older link named otherwise.
  - Later notes, Nov 4: typing a name, a press elsewhere only finishes the
    typing (no row opens or closes on that press); the trash can sits at
    the bottom of an open row, right after its Adds (not off at the far
    end), on all three lists; phone tabs don't ask where they go once
    added (take it off and add another) and have no count by their title;
    Stay in the Loop no longer lists or counts its subscribers (the user:
    "Don't say how many people signed up"). That list was the admin's only
    way to see or remove one (`SubscriberManager` deleted with its tests
    and its e2e spec); `/api/admin/subscribers` stays, unused for now.
  - A phone tab opens like a tab on a computer (the user: "Why would this
    work differently than the You tab"): its link inside, a name and an ×.
    The × empties it ("Nothing in it yet"), then "+ Add a link" sits by the
    trash can. An empty phone tab saves and isn't on the bar; a bar where
    no tab opens anything is refused.
  - Only checked in Chrome (computer and phone width). Not on a real phone.

  - The Categories card is named "Categories" in the admin (was
    "Categories and Search"; it has had no search of its own for a while).

Still open:
- **Home card rows: built, not live (artifact 8HpeQANzsQyGbyHVPsXrc5).**
  Every card is a real card, Suggest a Listing included. Cards in one box
  share a row on the computer home, up to three; Categories is always
  alone. Each card is a handle, its name and an ×; nothing opens, and the
  width and word fields are gone (the site still reads the saved words).
  Dragged up and down; the arrow keys step through the same places.
  - 093 is on the test project (dev), and the suites pass against it. Its
    first version wrote Suggest a Listing's `card_ids` as `'{}'` (jsonb's
    empty object), which broke every page build; the file now writes `'[]'`
    and a rerun repairs it, and the store reads a non-array as no cards.
  - 093 (the corrected file) is on prod too: checked Nov 4, `shares_row`
    is there and Suggest a Listing's `card_ids` is `[]`. Nothing to run
    before this deploys.
  - Taking a card out of a box and letting it go anywhere between two boxes
    gives it a row of its own (the user found that spot hard to hit): the
    drop lines are measured from where the rows sat when the drag began,
    and the gap between boxes is 12px.
- **20, asking visitors about something seen today: built (Nov 4).** The
  rule: a visitor is never asked about what a person or a watch checked in
  the last week, so questions go to what nothing else checks. A listing's
  Quick question counted only a visitor's "still here", not the nightly menu
  read, so a dish read that morning was asked about over "Last seen today."
  (`pickItemToAsk`). The list's "Been there lately?" asks about no place an
  outside source dated (`confirmedFrom`) either; box and item dates already
  counted.

## Done Nov 2: To do is one row per place, each place as drawn (on `redesign/oct18-fixes`)

The rest of the "one tap per place" boards (canvas RHnm5WvGCsVa86Dam8rtmL,
v26). Each place is one row: its name, the oldest waiting thing's date, and a
grey line of what's waiting ("Usual weekday times · Website didn't load"). A
new place, a new category and each piece of feedback get a row of their own.
Above the list are a search ("Find a place by name"), Show (pick any of
Changes, New places, Broken checks, Feedback; that choice also decides which
thing a place opens on) and Sort (Oldest first, Newest first, Name).

A tap opens the place. Switches across the top name everything waiting
there, and each answered one is ticked. Answering moves to the next thing.
When a place is done, a phone goes back to the list and a computer opens
the next place. On a computer the list stays beside the open place, and the
up/down arrows step through places. The "N of M" counter and the nav's
number both count places (`todoPlaceCount`). An open edit survives
switching between things. Leaving the place with one unanswered asks
first. With nothing left, To do says "Nothing to do / Every place was read
this morning".

Feedback opens with everything they wrote. **Done** marks it handled
(`status: 'handled'` through `PATCH /api/admin/responses/[id]`). **Reply**
opens an email to them, and shows only when they left an email. Checked on
dev: Done took the row off To do and the nav went from 64 to 63; the row
was then put back.

**The place screens are rebuilt as drawn (Nov 2).** Each was put beside its
board, on a phone and a computer:
- The menus read "All" and "Oldest first", and the filter has a tick box
  and a count per option (K1Sort, H2Open).
- Every row is dated (N1List, P1Every; the line stays grey, brown is only on
  a place's source card). A broken check by when it started failing
  (`troubleSince` in `todoWaiting.ts`), Google not found by when Google last
  looked, a job's reading by the day its line ended with.
- The frame (`PlaceFrame.tsx`, M2First, N6Desk): "Category · See the
  listing" and "N of M" under the name; the source as a folded card; the
  buttons pinned at the bottom.
- Broken checks fixed in place (`TodoBroken.tsx`; R3Site, R2Menu,
  R6Menu/R6Give/R6After, R2Google, G2Stopped): the field in its editor, the
  failure in the folded source ("didn't load since Oct 22"), and Read it
  again / Stop reading it, Give its menu / No menu online, Find it on Google
  / Not on Google. Not a link to the place.
- Changes in the listing's own editor (`TodoChange.tsx`; M2First, R1Women,
  R5Link, E1Times, E2Dishes): yellow, "Changed" or "New" pills and "Was
  6:45 AM"; buttons that name the change and follow an edit ("Change to
  6:40 AM / Keep 6:45 AM"); who sent it in the folded source.
- A new place as the whole listing editor, its fields filled in and
  "Not on the listing yet" beside the empty ones (`TodoNewPlace.tsx`,
  L3NewPlace). Add to the guide sends it as sent, or with the admin's fixes
  over it (its Google match kept); Leave it rejects it.
- A job's reading decided on the place (`TodoReading.tsx`; L4Eruv, R4Back,
  E2Dishes): a closure, Google's change, a menu's new dishes, an archived
  place coming back. Each changed thing its own yellow card with "Was …";
  a menu only its new and going dishes, "Add the 2 dishes / Don't add
  them". Its answers are the place screen's own (`waitingAnswers.ts`).
- Feedback (L5Feedback): the first line large and quoted, "name · email ·
  time" under it, Done pinned, Reply beside it when they left an email.
- Places no longer has "Check broken" in Checked by; an old
  `?checked=broken` link shows every place.
- A change's or a new place's unsaved edit asks before you leave.

Not as drawn, on purpose or not yet:
- L3NewPlace's red "Not on Keystone-K's page" row note isn't built.
- R4Back's editable Kosher select and "2 disagree" pill: a reading's
  changes are shown as lines, not editable fields. E2Dishes' "Add a dish"
  box isn't on a menu reading either.
- L5Feedback's grey line starts with the form's name; the header already
  says it, so the line starts with the person's name ("No name given").
- E1Times: the visitor's 6:40 is in the folded source, not beside the time.
- Field labels are the general editor's, not the boards' shorter ones.
- No "Leave it, and why". No chevrons on R2Google's rows. Cancel shows on a
  computer only.

Fixed after the user's Nov 2 notes (same branch):
- Opening a place keeps your spot: on a computer the list moves into its
  column with the row you clicked where it was on screen, and closing it
  (To do in the sidebar, Back, the screen's own back) brings the list back
  with that row where you left it; a phone returns to where you'd scrolled.
  It used to jump the page to the top. `todo-scroll.spec.ts`.
- Read it again's new reading opens next (Rita's menu): what an answer
  brings opens before the next thing in line (`shownThing`).
- Google stopped answering: "Use its website instead" when the listing has
  a website (it reads the site at once, which then keeps Google's fields),
  else "Stop using Google".
- "Not used" in a reading's original is rose, not the amber of a change.
- The menus' text starts 12px in, near the search box and rows (was 8px).
- Giving a menu link answers at once (0.7s on dev, was the whole read): the
  link is saved, the place's reading says "reading", and the menu is read
  after the reply (`after()` in the main-dishes route, `background: true`
  from Change / Give its menu page). Meanwhile To do shows no "can't be
  read" for it, the Dishes box says "reading it now", and To do and Places
  ask for the food places again every 6s until the reading lands (about
  40s for Chalavita on dev). Kept as a failed reading with a note, as "No
  menu" is, so no migration; a read that never finishes says so after two
  minutes. Add a place and Start reading still wait for the read. Not
  checked on a phone or on a Vercel preview, where `after()` runs inside
  the route's 60s.

- An X beside the open place's up and down (computer), and Esc, close it:
  the list goes back to full width with your row where it was. Esc typed
  into a box, or with a menu or dialog open, stays theirs.
  `todo-scroll.spec.ts`.
- Google's card shows "Short Description" only when Google gave the place
  one (most small places have none, so it read "Not on the listing").
- The line between To do's list and the open place drags (computer), so
  you set how much room To do takes; the browser keeps it. The list stays
  at least 300px and the place at least 480px; double-click the line, or
  Enter on it, for the usual 380px; arrow keys move it. `useTodoSplit.ts`,
  `todo-scroll.spec.ts`.
- To do has a Category menu, as Places does, between Show and Sort. It
  lists only the categories something waits in, with counts (dev: Food 43,
  Synagogues 10, Mikvah 2, Grocery 1, the cache test's 1, adding to 57).
  A job's finding takes its place's category; feedback and a new category
  have none and show only under All categories. The up and down arrows
  stay inside the category. `todoPlaces.ts`, `TodoList.tsx`.
- A row whose only line is a job's reading with no day in it ("Its menu
  has a change", "Google has a change") is dated by when it was read, so it
  sorts with the rest instead of sinking to the foot of To do (Rita's South
  St on dev: Nov 3, was undated at 54 of 57). Each waiting group carries the
  time beside its "Oct 17" (`waitingGroups.ts`).

## Done Nov 3: Look again (PR 373, live; 092 on dev and live)

Drawn Oct 27 (canvas XSuFCMdLQmBYNJqfWaEM3A). A nightly job, 4 AM, that
tries again what the other jobs couldn't find: an eruv with a website but
no status page or email (Elkins Park on dev), a menu reading that failed (11
on dev; "no menu online" is an answer, not tried), a place Google has no
match for. Each is tried a month after its last try, at most five a night,
never-tried first. A kind whose own job is turned off isn't tried.

- **Its page** (Watches → Look again): a group per kind, each row its
  name, why in a few words and when ("Oct 22 · next Nov 21"); a row opens
  with its last try in full, Read it now and Stop trying, and Open its
  listing. Stopped trying sits at the foot. Groups (WhatsApp,
  young-professional) are left out of Google, and it says how many.
- **What it finds waits on To do, never set on its own**: an eruv's page
  as "Status page found" (Use this page / Not this page), a place as
  "Found on Google" (Use this place / Not this place), which replaces that
  place's "Google not found". A page or place turned down is never offered
  again. A menu read again is a reading like any other, in To do as usual.
- Watches tab: a Look again row; a failed or late run goes under Needs
  fixing.

Checked on dev with real rows (092 run there Nov 3): the page against the
Main and Phone boards, a find in To do against the Found board. Read it now
found Leyv Ha-Ir on Google; Use this place matched it (phone and website
filled) and it left To do and Look again. Elkins Park and The Kosher Grill
found nothing. Fixed on the way: a found row said "Not found on Google";
"Left out: 10 groups" now opens to name them; the phone has no subline and
an opened row drops its repeated line, as drawn. Left as is: the subline
sits under the title on a computer, not beside it.

## Done Nov 3: To do is what to act on, Places is how things stand (on `redesign/oct18-fixes`)

The user's idea from Nov 2, agreed Nov 3. To do already filtered by what to
act on (Changes, New places, Broken checks, Feedback), and Places lost
"Check broken" on Nov 2. What was left:

- Places' "Not watched" is now **Not checked** (the Checked by menu, each
  row's line, and the Watches page's box). Old `?checked=not-watched`
  links still work.
- Each field says why it isn't checked, when it was stopped or can't be:
  "Not checked: menu (no menu online)", "phone (not on Google)", "minyan
  times (stopped reading)", "hospital contacts (not on Refuah)", "(its job
  is off)". A field nothing was ever set up for says nothing more.
- **No menu online now counts.** It left To do and was on no Places filter
  (Ben & Jerry's, Nov 2). On dev: Miss Rachel's Pantry, Savvati Gourmet,
  Stephen's Cafe, The Brazilian BBQ. `fieldCoverage.ts`.

A place still waiting in To do as "Google not found" (Chalavita, The Kosher
Grill on dev) shows under Not checked with no reason; it isn't settled yet.
Not built: a listing in Places saying "a check is broken" with a link to To
do (the idea allowed it, didn't need it).

## Done Nov 3: a list's new place fills from Google (on `redesign/oct18-fixes`)

The user's "for later" from Nov 2, approved. Keystone-K's and Mekor
Habracha's watches already asked Google whether a new place is open, then
dropped Google's answer of which place it is. Now they keep its place id
when Google's name for it is the list's (`namesOverlap`, the same rule as
everywhere else; a "Wawa" for "Sababa Falafel" is not kept). Approving
the new place then fills its phone, hours and website from Google at once,
as an admin's own add does.

The new places already waiting (about 20 on dev, from Oct 17-22) were
filed without one. Approving one of those looks Google up as it's approved
(`withListsPlaceId` in `submissionStore.ts`), by the same rule, so no
rows needed rewriting. A visitor's add is never looked up: it carries the
place they picked.

## Done Nov 2: a change is answered a part at a time (on `redesign/oct18-fixes`)

From the "one tap per place" boards (canvas RHnm5WvGCsVa86Dam8rtmL). A
change with more than one part shows switches at the top, one per part:
for a shul, its usual weekday times and its usual Shabbos times each; else
a field each. Update puts only that part on the listing (an approved copy
of the change carries it, `decidePart` in `submissionStore.ts`), Leave it
takes it out of the change, and the next part opens. The last part left is
the change decided whole, with its email as before; no email goes for a
part, and none for a rejection after a part went on. Checked on dev on
B'nai Abraham Chabad: Shabbos updated alone, phone left, weekday updated
last.

## Done Nov 2: our own browser failing isn't a place's broken check (on `redesign/oct18-fixes`)

Dev's runner has no browser for drawing pages, so two places showed "Main
dishes didn't load" when their sites were fine. A browser that won't start
is now said as ours (`no_browser`), and the nightly menu run leaves that
menu unread, as it does one it had no time to draw, rather than failing the
place. Failures recorded before this are not counted as "didn't load"
either. The dev runner still has no browser; that's its own fix, later.

## Done Nov 2: a trackpad swipe back goes back one screen (on `redesign/oct18-fixes`)

Found by the user: "we go into new screens and then I use the trackpad to go
back and it goes back two screens". The screens opened inside a page (an
editor's open row, a minyan inside it, a change's Edit, an eruv's row, a
place's "found on their website") were state only, so the browser's Back
skipped them and left the page. Each is now an entry in the history
(`useHistoryDepth.ts`): a swipe closes it, the screen's own Back takes the
entry off with it, and leaving Places by its Back steps over any left open.
Checked on dev: Places → a place → Main dishes, two swipes back to Places;
To do → a change → Edit, two swipes back to To do.

## Done Nov 2: approving a second edit no longer undoes the first (on `redesign/oct18-fixes`)

Found by the user. An edit carries the whole listing as its sender saw it,
and approving it wrote all of it. So when two people edited one place (one
the phone, one the hours) and both were approved, the second put the old
phone back, with nothing to show it had. Now an edit records, when it's
filed, which fields it changes against the listing as it is then
(`editedFields.ts`), and approving it puts only those on the listing as it
is now. The queue reads pending edits the same way, so the second edit
shows only the hours, not the phone going back. The website reader's times
and hours, read a part at a time, already worked like this.

Left as they were: an edit filed before this has no record of its fields
and is still approved whole. And someone who opens a listing, then sends
an edit after another was approved in between, still has the in-between
change counted as theirs. The window is minutes, not days. Closing it would
mean the editor sending what it loaded, too.

## Done Oct 29: deleting a community clears all of it, and works on the live site (on `redesign/oct18-fixes`)

Deleting a community (Settings gear → Communities, superadmins only) swept
the 9 tables it had when the delete was written, and none of the 12 added
since. A deleted community's watches kept being checked every night, its
subscribers' emails stayed, and a new community given the same short name
would have inherited its counts, searches, eruvin and newsletter key. Now
every table with a `community_id` is cleared (`COMMUNITY_SCOPED_TABLES`, 21),
a table whose migration hasn't run is skipped, and
`communityScopedTables.test.ts` reads the migrations and fails if a new
table is missed.

The user asked for delete on the live site too: it was refused there
outright. Now it works there, still superadmin only, still retyping the
short name, still never the default community or the last one. Uploaded
photos in storage are still left behind.

## Done Oct 28, evening: the queue's address fills the rest from Google (on `redesign/oct18-fixes`)

The user: picking an address while fixing a suggestion in the moderation
queue didn't fill the other rows "like it normally does". It never had: the
queue's form (SubmissionReview, Oct 5) had its own address box, wired for the
address and map point only. Now a picked place fills the name, phone, hours
and website, and a description where there's none, as Add and Edit listing
do (`placeSeed`); each row it fills opens (PR 367).

Then, the same evening: FINE WINE & GOOD SPIRITS, approved that way, went
live with no Google place, since the queue sent only the values. Its
submitter had picked the street address, so approval kept that place only
for Directions (verifiedPlaceId), Google owned no rows, and the nightly sync
skips it. Now the queue's pick sends its place too, with what Google filled
and its status, and approval takes them (reviewEdits.ts: only with the fill
record, so a bare place id still isn't a pick). The listing is linked,
Google owns the rows it filled, and the sync right after approval runs.

## Done Oct 28, later: every dish a read found gets its date (on `redesign/oct18-fixes`)

The user, Oct 28: HipCityVeg, Dottie's Donuts, Center City Pretzel and Playa
Bowls weren't "seen today" a day after Sweet Box's fix.

- **A read with a question still dates what it agrees on.** Every listed
  dish a read finds is dated from it, whatever else waits; one it finds
  missing isn't. Before, a single doubtful dish (Dottie's "Donuts",
  HipCity's "Philly Cheesesteak") held back every date, and skipping it
  dated nothing.
- **An unchanged menu dates what its last reading found**, not only dishes
  dated before. A dish people added, once found, is never looked for
  again, so it never got a date (Dottie's flavours).
- **Branches sharing a menu link share its dates.** One watch per link
  dated only its own listing: Playa Bowls' Penn branch, three Rita's, a
  Dottie's, a PLNT Burger and a LUHV. Each by its own names for the dishes.
- **Not read last night is Not checked**, on the Food page, saying why
  ("Not read last night · ran out of reads"), not Up to date, and not
  "didn't load" after two nights. What's tracked says "ran out of reads"
  for a run that had time but no reads left; "ran out of time" only when
  it ran out of time.
- **Why four menus missed two nights** (A La Karte, Espresso, Mike's,
  Gelbstein's): menus get about 11 AI reads a night (8 their own, 3
  shared), oldest waiting first. Oct 28's first five (Goldie, Nanas, Sweet
  Trading, Dottie's, Nothing Bundt Cakes) had waited longer and used them
  all. Mike's also needs the one browser draw a night. Nothing Bundt Cakes'
  page changes every night, so it takes a read every night.
- Open: a menu read from the kind page (Read it now) doesn't move its
  watch's fingerprint, so the nightly run reads it again as changed (the
  four above, read on Oct 28).
- Done (Oct 28, with the user's yes): Dottie's /shop listing (f52e1951)
  had a pictures-only reading ("Donuts"), so its flavours were never
  looked for. Its menu link is now https://www.dotties.com/, as its other
  three, which makes it a branch of that watch.
- Open: Center City Pretzel's first menu read timed out ("took too long to
  read"), so it has no reading and no watch.

## Done Oct 28: times and dishes in boxes again; a dish by another name isn't new (on `redesign/oct18-fixes`)

The user, Oct 28: "the way we displayed minyan times before we changed was
normal and good", "Why are we displaying some things side to side … weren't
dishes top down before", "didn't the reader used to say the words it got
their suggestion from?"

- **Waiting on a kind's page, a shul's times and a menu's dishes are the
  listing's box again**, as the job pages drew them before Oct 26: a row
  each, top down, the time on the right, what changes highlighted, the old
  time struck under the new one. What comes off is crossed out ("Taken off"
  is gone). Usual times show every minyan ("Unchanged: 6 minyanim" is
  gone). A week is by day, "New" beside one the listing hasn't got.
- **Each dish has the menu's words under it**, and "these words don't
  name it" when they don't. Every other field still reads as label and
  value.
- **A dish the listing has by another name isn't new**: spelled another way
  ("Philly Cheesesteak" is HipCity's "Philly Cheese Steak") or a kind of
  one it has (Goldie's "Hummus" beside its Hummus Platter, Dottie's "Donuts"
  beside its flavours). Checked on reading (`tidyMenuReading`), on filing
  (`newDishes`) and on showing (`dishProposal`), so Goldie's, Dottie's and
  HipCity's waiting readings change nothing now. The reader is also told
  so. More than a listed one is still new ("Pizza Bagels" beside "Pizza").
- **A new dish whose words don't name it is dropped**, not offered flagged
  (the user, Oct 28: "drop a dish whose quote doesn't name it"). Dottie's
  "Donuts" from "chocolate, vanilla, vanilla sprinkles" is one. A listed
  dish found that way is still kept, marked "these words don't name it".
- Open: Gelbstein's "couldn't read" isn't explained. Its last stored read is
  fine (all five dishes found). Note: its store is the Lakewood, NJ bakery.

## Done Oct 28: this week's schedule compares this week (on `redesign/oct18-fixes`)

The user, Oct 28: "Never fill this week's schedule with usual times …
This week compares this week. Usual compares usual." Lower Merion's
Wednesday read put the usual "10 min before sunset" on Tuesday and took
off its 9 PM Late Ma'ariv. Mikveh Israel's "Shabbat Vayera" came back as
a new week, holding the two times its calendar's week already had.

- **A week read off a shul's website or newsletter holds only what it
  gives.** A usual minyan it doesn't mention isn't put in it (that was
  added Oct 21 with the Mikveh Israel dated-times fix, not asked for). A
  day it gives nothing for shows the usual times, as usual times, not as
  this week's. What that costs: a page that gives Shabbos morning and not
  Shabbos Mincha shows only the morning that day.
- **It's compared with the listing's copy of that week, day by day**
  (`mergeReadWeek`, `scheduleUpdate.ts`), never with the usual times. A
  day before today is left as the listing has it: Lower Merion's page
  shows only the days ahead, so its words change every night and it's
  read every night. A day the read doesn't give keeps what the listing's
  week has, unless the calendar is the shul's whole week.
- **Nothing ahead changed, nothing filed.** A time the listing's week
  has that day, the same time under another name ("other" for
  Mincha/Maariv) or without a note the read left out ("Late"), is the
  listing's.
- **One week per week.** A week from the same place over the same days
  is that week, whatever the page calls it, so "Shabbat Vayera" goes into
  "Times for Oct 25 – Oct 31".
- **The admin's note compares with the listing's week too**: "Times for
  Oct 25 – Oct 31: mincha maariv · Wed Oct 28 · 6:00 PM, was 5:50 PM", not
  "usually 10 min before sunset".
- A person's paste or "+ Add" week is posted as they left it: they see
  every row it keeps, and can take one off.
- Live after the next deploy. Lower Merion's and Mikveh Israel's pending
  findings were read the old way: Reject them.

## Done Oct 27, at the end: the AI is off the live search (on `redesign/oct18-fixes`)

The user, after "trader joes" on Synagogues found nothing, then the AI's
reading ("near Trader Joe's") showed every shul: "feels weird to search,
get an answer, then see reading question, then get a different answer."
On the live site the reader had read 41 questions, 23 into nothing, about
15 of them half-typed words (it read after a one-second pause).

- **The home, category pages and the map never wait for the AI or use its
  reading.** No "Reading your question…", no "Read as" on the map.
- **A search that finds nothing is read in the background** on Enter, or
  once the typing stops for 2.5 seconds (`useLearnAfterPause`; the user:
  "I don't think most people click enter"), for the admin's Read questions
  tab. Words that find something aren't read; a shared link isn't read.
- **Read questions** has no Approve any more (a reading never answers),
  one list, and Teach, which is how the search learns.
- **Nothing found says so as it's typed, on the home and the map**, with
  the WhatsApp button, as a category page does. Not only on Enter (the
  user: "I don't think most people click enter"). The map shows it under
  the box while typing and in the list once searched, instead of "Turn on
  a category above". "Nothing" means nothing anywhere in the guide, places
  the map can't plot included.
- **The "+ Add" box on a phone** (the user, Oct 27): it opens tall enough
  to show "Fill it in yourself" (it sat under the screen's edge at half
  height), never shorter than half, and slides and fades away when closed,
  as a listing does, instead of vanishing with its dimmed backdrop in one
  frame (`MobileSheet`'s `fit`; the box stays mounted once opened).
- **Next, agreed in principle, not built:** typo matching for names
  ("Beth sholom", "bros medresh"), most of what was asked.

## Done Oct 27, last: a week waiting for you is shown whole (on `redesign/oct18-fixes`)

- **A week the listing hasn't got is shown whole, all of it new**, by day,
  under "New week · N minyanim". It is not compared with the usual times
  any more (the user: "This is a different schedule").
- **A week the listing has is shown whole too**, by day, with only what
  changes highlighted: "Was 6:45 AM", "New", "Taken off".
- **A note read off a website ends at a whole sentence**, not cut at 120
  letters ("…Shabbat Mincha at SOI. For"). Applies from the next read.
- **Three listings the user checked on live:**
  - Rodeph Shalom's whole week read "Oct 29", its one weekday minyan.
    This week's box is dated Sunday to Friday ("Oct 25–30") whenever a
    week the shul posted gives its weekdays, whatever days have a minyan.
  - BZBI's pasted week runs Oct 23–29, so it has no Friday. The user: a
    day the week doesn't have gets no minyan, never the usual times put
    in. (Built that way first, then taken back the same day.)
  - Shtiebel's week, approved from its website, didn't say who gave it. It
    says "confirmed by" the shul now.
- **No candle lighting on shul listings** (the user, Oct 27): it's the
  city's time, not the shul's, and the home page has it. This Shabbos no
  longer starts with it, and a Friday with nothing else on it (Kol
  Tzedek's) is gone. A minyan "at candle lighting" still shows its time.
- **Every filter choice counts** (the user, Oct 27): the Filters button
  counts each choice ticked, so Meat and Dairy are two, like Challah and
  Wine under Has, and Mincha and Maariv are two. The map already did.
- **Waiting on the user:** whether a shul whose newsletter is watched
  shows "Not on the guide yet" until this week's comes. Society Hill's
  hasn't come yet. Its site gives only the usual times, which agree.

## Done Oct 27, later: Waiting for you says what it changes (on `redesign/oct18-fixes`)

- **Two mikvahs no longer wait with nothing to decide.** Ohel Leah's and
  Lower Merion Community Mikvah's pages were read again only to compare
  (Oct 27), and each gave part of the notes the listing has whole. Such a
  read never files anything, so it now counts as dealt with.
- **The menu read can't hang the whole run.** On Oct 27 Center City Pretzel
  Co.'s menu never came back, the run was stopped at its five minutes, and
  the 16 places after it waited. Now each read gets 90 seconds (less when
  the run is nearly out of time). A read that takes longer is kept as not
  read, saying "Its menu took too long to read", and the run moves on. 17
  menus were unread on live that morning; they go through on the next runs.
- **The Links job says when.** Until its first run it shows its first check
  ("Nov 1, 4:00 AM · first check Sunday"), and it says "every Sunday
  morning". Each job's schedule now matches vercel.json, which a test checks.
- **Shul times name their part** in each group: "Usual weekday times",
  "This week's schedule, Oct 25 – Oct 31".
- **A week is compared with the listing's own copy of it:** each minyan
  new, changed or taken off, then "Unchanged: N minyanim". A week the
  listing hasn't got reads "New week, 24 minyanim", then only the ones that
  differ from usual ("Usually 15 min before sunset"). Usual times also say
  how many stay the same.
- **A part's finding is only its part.** Lower Merion's week came with the
  hours the listing had when it was read, so it showed as one big line.
  Now it shows the times alone. Approving it keeps every other detail the
  listing has now, including any added since the read.
- **This week's minyanim keep their usual sign-up group and join link.**
  Mikveh Israel's week, read off its calendar, lost their WhatsApp groups.
  Its waiting week fills in on its next read.
- **A menu's new dishes come with what's already listed** ("Already
  listed: Shawarma, Laffa", or "None").

## Done Oct 27: the week's days when the clocks go back (on `redesign/oct18-fixes`)

- **The Minyanim view's week no longer loses a day.** It was built 24 hours
  at a time. Nov 1 has 25 (the clocks go back), so just after midnight that
  week Sunday showed twice and Monday never did. Days are now counted on the
  calendar. The same fix covers the spring day that has 23.
- **An item seen the day before reads "yesterday" after the clocks go
  forward too.** It took away 24 hours, so just after midnight the morning
  after, it said the date instead.

## Done Oct 26, last: "+ Add" in light apricot, with an edge (on `redesign/oct18-fixes`)

- **The floating "+ Add" is light apricot (`#fdba74`) with ink text and a
  deeper apricot edge (`#f59e5a`), 1px on the phone and 1.5px on desktop**,
  on every screen that has it: the site's own and each category page's.
  Drawn as boards N (phone) and O (desktop) on the canvas
  `8qmL8PXNLN7qqfM7GK75ix`, after gold, ink, blue and brighter warm colours
  were turned down.
- **Smaller on the phone (48px), with the word "Add" there too.** Desktop
  stays 56px.
- **A named change to "colour only for meaning":** apricot (`--color-add`,
  `--color-add-edge`) means "you can add here" and is used nowhere else.
  Blue stays the colour of everything else you tap.
- Both buttons are one component now (`AddButton.tsx`).
- Not checked on a real phone yet.

## Done Oct 26, later: two small fixes from the user (on `redesign/oct18-fixes`)

- **A tap outside the home search's results only closes them.** It used
  to go on to what was under it: search "hospital", tap away, and Grocery
  opened. The next tap works as usual.
- **Each Has item counts as a filter.** Challah, chicken and wine show
  "Filters 3", not 1. Each one narrows the list again. A dropdown's
  choices (Meat or Dairy) widen it, so they still count once.
- **A "+ Add" that stands out** became light apricot, not gold (above).

## Done Oct 26: shuls' times read each week; an approval settles its finding (on `redesign/oct18-fixes`)

Found Oct 26 (read only, live): nothing from a shul's page had been filed
since Oct 23. Every finding from Oct 19–23 had been decided, and the
approved times are live. But a page whose text hadn't changed was never
read again, so a new week's times never arrived.

- **A shul's times page is read once each week, even if unchanged.** The
  week starts Sunday. A full read files what differs, like a changed page.
  The check keeps the week it read (`readWeek`). A compare after the
  listing moved doesn't count as the week's read. Mikvah and other hours
  pages are still read only when they change.
- **Shuls' pages get 20 reads a night of their own.** Past that, they share
  the run's 3, as before. Menus no longer hold them up. The cost is about
  45 shul pages × 1 extra read a week.
- **Compares go from 3 a night to 12.** About 45 pages are waiting to be
  compared after the Oct 23 approvals. At 3 a night, a listing like Mei
  Shalva's stayed dated Oct 18 for days.
- **A carried check keeps its own date.** A run that read only the phone
  used to re-date the old finding to that morning. So an approval made
  after the real read looked older than the finding, and Mikvah Ohel Leah
  and LMC men's kept saying "differs". They now settle once approved.
- **…and the two already stuck are read again (Oct 26, later).** Their
  stored checks were re-dated to Oct 26 07:49 before that fix, after the
  Oct 23 approvals they waited behind, so they'd never settle; the user saw
  them as two mikvahs "Waiting for you" with no change. Now a check that
  waited behind a suggestion is read again in full on the first night
  nothing waits for the listing (`stoodBehind`, `listingPageRun.ts`): what
  still differs is filed as a new suggestion, what doesn't clears. No
  database write. Also covers the Little Shul's home page (waiting since
  Oct 23). LMC men's "difference" was only spaces; notes ignore spacing
  since Oct 22, so its re-read should clear it.
- Reaches the live site with the next merge and deploy.

**Wrong place (built Oct 26, on `redesign/oct18-fixes`, PR 359):** a
Google change waiting for you has Accept, Keep as is and **Wrong place**.
Wrong place drops the match and everything it said: what Google wrote,
the check, Keep as is, its closure and its description, which shows on the
public listing. The listing's own values stay. Nothing checks its name
until it's found on Google or said not to be, so the place opens on Find
it on Google / Not on Google. The dropped place id is kept as
`googleWrong`; Find it on Google never offers it again, and the place-id
backfill script skips that listing.
- **Still open: BZBI Early Childhood** (matched to the temple's place id).
  It was decided with Keep as is before the button existed, so nothing is
  waiting, and only a waiting Google change shows Wrong place. Its Google
  phone is still read every night. Decided Oct 26 (the user): Wrong place
  stays on the waiting card only, not on an up-to-date place's Google box.

**Nothing skipped shows as read (built Oct 26, on `redesign/oct18-fixes`):**
the user: "really misleading that some things are skipped but shown as
read". A shul page or menu that loaded but needed the AI after the night's
reads were spent was recorded like a read: its read date moved, the run
said "Checked 108 of 108", and the tab counted it read. Now:
- **A watch skipped this way stays as it was.** Neither run date moves.
  The tab says Not reached, and the next night takes it ahead of those it
  read.
- **The run says so:** "Ran out of reads: N not read, for the next night".
- **The menus job** says "N couldn't be read" for a menu it couldn't find,
  and no longer counts that as read.
- **Enough reads for all of it:**
  - 40 shul-page reads a night instead of 20. All 32 pages are due the
    night their week starts, which would have left 9 on Oct 26.
  - The menus job gets 5 minutes instead of 1, and up to 20 first reads a
    night instead of 5. 18 places were never read on Oct 26; the old job
    managed about 2–3 a night.
  - The watches run starts watches until 250s instead of 200s. On Oct 26
    it did 108 watches in 143s with about 30 AI reads. The night every
    shul's page is read for its new week adds 32, which would have left the
    menus (checked last) for the next night. The slowest read seen is 34s,
    so one started at 250s still ends inside the 300s limit.
- Live: PR 360 merged Oct 26 (deployed 19:33Z), with Wrong place and the
  waiting-mikvahs fix. The mikvahs clear on the first nightly run after it.

**Found Oct 26, waiting on the user:**
- **Elkins Park Eruv's website page** (`yiep.org/eruv-map`) is gone (404
  since Oct 25). yiep.org now only links a Google map of the boundaries,
  from /our-community/. It has no status source, so its row says "Nothing
  gives its status" and the website failure (with its Stop) doesn't show.
  The user chose to change its website to `yiep.org/` in its listing: the
  next nightly run drops the dead page's watch and watches the new one.
- **Chabad of the Main Line's schedule page** answers every read with
  Cloudflare's bot check (403 since Oct 20). Stopped by the user Oct 26.

**Stop on a page that doesn't load (built Oct 26, own PR).** A page that
failed showed only Read it now; Stop was only under a working page's box.
Now its problem has Stop beside Read it now, asked first, for a shul's or
mikvah's page, an eruv's website, status page or map, a hospital's Refuah
page, and a food place's menu. Not offered when several pages of a site are
down together: that row stands for all of them, and Stop names one page.

## Built Oct 26: a shul's week, weekdays then Shabbos (on `redesign/oct18-fixes`)

Drawing: https://claude.ai/artifact/6piwThENnhVRoacWqEHBD1 (boards 1–6, and
1b, 3b, 4b, 5b beside them). Approved and built Oct 26: boards 1b, 2, 3,
3b, 4b, 5b.

Why: last week's week posts ran out after Shabbos Oct 24, and only shuls
whose page changed got Oct 25–31.

- **Shabbos goes first once the shul's last weekday minyan of the week has
  started**, for the dated boxes and the usual boxes alike
  (`shabbosComesFirst` in `schedules.ts`). Usually that's Friday's last
  Shacharis; a shul with nothing on Friday switches after Thursday's last;
  one with no weekday minyan at all, on Friday. After havdalah the week
  comes first again. Replaced the Thursday 6 PM switch.
- **A week post splits into two boxes:** "This week's schedule" (its
  weekdays) and "This Shabbos" (Friday night and Shabbos, with candle
  lighting from the shul's own times or the site's zmanim). Each box's
  Edit opens the post its times came from. When only the usual times are
  known there is no dated This Shabbos box; Usual Shabbos times stays.
- **The waiting card** is "Not on the guide yet" and "+ Add this week's
  schedule", with no footer.
- **Every shul page is read Thursday night and Friday night** (the 3 AM
  runs on Friday and Saturday), whether or not it changed, so this
  Shabbos's times and then next week's are in by havdalah. It used to be
  Sunday 3 AM (`weeklyReadDue` in `listingPageRun.ts`). The optional
  Friday-midday read on board 6 was not built.
- **A Shabbos post headed by a date alone** ("Fri Oct 30", from a shul's
  page) now goes by its dates; it showed "Fri Oct 30, Oct 30".
- **Differs from the boards:** dates use the site's format ("Oct 25–30",
  not "Sun Oct 25 – Fri Oct 30"); times that have started today are
  greyed; the dated boxes sit above the Yom Tov box and the usual boxes.
- **Not seen yet:** the first Thursday-night and Friday-night reads happen
  on the nightly runs after this deploys (Oct 30 and 31, 3 AM).

## Done Oct 24: every nightly job keeps a record; the watches all get checked (on `redesign/oct18-fixes`)

Found Oct 24: the live watches run checked 29 of 107 watches and stopped,
and the same the day before. 35 had never been checked. It had 60
seconds (copied from the AI routes on Oct 5, when it ran one watch) and
went through the watches in the order they were added, so it stopped in
about the same place every morning. Nothing showed it anywhere.

- **The watches run has five minutes, and an order.** Kosher lists first,
  then hospitals, eruv websites, shul times and mikvah hours, other
  websites, and menus last (the slow AI reads). A watch that missed a
  night (36 hours, since Vercel starts a cron any time in its hour) goes
  ahead of everything, and within each group the one checked longest ago
  goes first (`src/lib/watchRunOrder.ts`). No watch starts after 200
  seconds; what's left goes first the next night. The eruv maps now run
  alongside the start, not after every watch.
- **Six at once, kosher and hospitals always first (Oct 25).** The Oct 25
  run still read only 74 of 107: one at a time, six AI reads of a place's
  own page (10–34s each) took 2½ of its 3½ minutes. And the backlog went
  ahead of everything, so Keystone-K and the 7 Refuah pages, read the
  night before, were the ones left over. Now six are read at once, never
  two on one site (Refuah's go one after another) nor for one place
  (`runSideBySide`, `watchRunOrder.ts`), and the kosher lists and
  hospitals go ahead of any backlog. Replaying the Oct 25 night's own
  times: 179s one at a time, about 34s six at once (its slowest read), so
  the five minutes hold several times today's list; more at once is the
  lever if it grows past that. The AI read cap holds as it is (each read
  takes from it in one step). Not yet run live: the first proof is the
  night after this deploys.
- **Every nightly job records its runs** (migration 086, `job_run`;
  `src/lib/jobRunStore.ts`): Google hours, Watches, Menus and Walks. Each
  run saves a row when it starts and fills it in at the end with what it
  did in a line, a warning (ran out of time, not set up) or its error. A
  record that can't be saved never fails the job.
- **The Watches tab had "Nightly runs"** (`NightlyRuns.tsx`): a row per
  job with how it works, the last run's line, and, without opening
  anything, Failed, Cut off (started, never finished), Didn't run (no run
  in 30 hours) or Needs a look. Replaced Oct 25 by Last night, a line per
  kind (piece 5), which says the same per kind: "Didn’t run since Oct
  22", "Failed", "stopped before it finished".
- **Vercel allows the 300 seconds:** the preview of 23e02ab5 built and
  deployed with it.
- **An email when a job breaks, and one when it works again**
  (`jobAlert` in `jobRuns.ts`, `sendJobAlert` in `email.ts`), to every
  community's admins once. Nothing while it stays broken. A run that was
  cut off can't send anything, so the next run tells of it. A job that
  stops running at all sends nothing; only the tab shows "Didn't run".
- **Seen on dev:** a real Walks run, plus sample rows (failed, ran out of
  time, cut off) added and deleted again. The email itself has only been
  checked by the unit tests; no real one has been sent.

## Done Oct 23, later: the trust sheet's checks; a pasted week as this week's (on `redesign/oct18-fixes`)

- **"We check it every day" names minyan times, mikvah hours, kosher
  certifications and hospitals again.** It only read the places' box
  dates, and a check that reads a page and finds a difference dates
  nothing, so the sheet said "Menus and eruv status" while every shul's
  and mikvah's page, Refuah and both kosher lists were read that morning.
  It now also asks `/api/checks` (`src/lib/checksRun.ts`): each kind of
  check with when one of its pages was last read properly. Only the kind
  and the time leave the server. A kind named needs a proper read in the
  last week, as before. On live: shul pages, newsletters, Keystone-K,
  Refuah and Mekor were all read this week.
- **A pasted week the same as the usual times can be added as this week's
  schedule.** The box offered only "Mark them confirmed" (the usual times)
  and the server refused to file a week that changed nothing. Now the box
  says "The same as their usual times." with "Add as this week's
  schedule", and the queue reads "posted as this week's schedule". A
  schedule (not a week) that matches still just confirms.
- **A one-day time isn't shown again beside a week's own.** BZBI's week
  (approved from a paste) gave Shabbos 9:30, and the newsletter's one-day
  "Sat Oct 24 · 9:30 AM" was still stored: two 9:30 Shacharis on the
  Minyanim page. A one-day time that a covering week already has is left
  out (`resolveDay`), as one matching the usual times already was.

- **A week given by weekday goes on Sunday to Shabbos.** BZBI's "this
  week's schedule" (Sunday 9:00, Monday 7:45…), pasted on a Friday, came
  back dated Fri Oct 23 – Thu Oct 29 once and Sun Oct 25 – Sat Oct 31 the
  next: the AI chose. Now it's the guide's week, as in Edit listing: the
  week around the day it was sent, the next once Shabbos is over
  (`weekdaysOnGuideWeek`). A message that names its dates is left as read.
  The live week approved earlier (Oct 23 – Oct 29) stays as it is.

## Done Oct 23, after that: three small fixes (on `redesign/oct18-fixes`)

- **A one-day time that's just the usual one isn't "This week's
  schedule".** BZBI's newsletter gave "Sat Oct 24, 9:30 AM" (Oct 22, case
  1199) before BZBI had a usual Shabbos time. Once it had one, the box
  showed the usual 9:30 as this week's. The next-minyan line already left
  it out. BZBI is the only shul with a one-day time like this on live; week
  posts repeat usual times on purpose.
- **Map: with a place saved, All is lit.** Every category on is All, saved
  places included. Before, with anything saved, the map opened with every
  category lit and All not.
- **Map: Saved sits right of All.** Tapping All turns Saved off. It used to
  turn it on, so the address read `?pinned=1` and, opened again, showed only
  the saved places.

## Done Oct 23, at the end: every check dates what it checked (on `redesign/oct18-fixes`)

The user: "We're dating what we're checking. We're not dating a whole
listing." No exceptions by category. Going forward only: no live data was
rewritten, and each check dates its own boxes on its next daily run.

- **Each check dates only the box it read** (`details.sectionConfirmed`,
  with which check in `details.sectionFrom`; `src/lib/boxDates.ts`):
  Google the contact box, a menu read its dishes, Keystone-K and Mekor
  Habracha the certification, a shul's website its times (weekday,
  Shabbos, this week), Refuah the hospital boxes it gave contacts for, a
  mikvah's website the hours it read. The listing's own date is now only
  a person's.
- **A date a check gave the whole listing before today is no box's.**
  Mekor's read of a bakery's hechsher no longer dates its description. Until
  the next runs, those boxes show their older date or none.
- **Every date shown is the date of what's beside it:** a shul row's "Times
  not confirmed" goes by its times' boxes, the question cards by the times,
  the home's dated count by any box.
- **The certification's date is kept but not shown** (the user: there's
  nowhere to show it, and the hechsher already links its certificate).
- **An admin approving a check's suggestion still dates the listing** (as
  "From Keystone-K"). Boxes ignore that date, and the check's next agreeing
  run dates the box.
- **Trust sheet:** "We check it every day": what ran this week (minyan
  times, mikvah hours, kosher certifications, menus, hospitals, eruv
  status), then "Places on Google Maps are checked against Google." No
  sources by name. "People fill in the rest" now reads: "New places, kosher
  items at grocery stores, and Shabbos-friendly hotels. A person reviews
  every change before it shows." The third line reads: "Something wrong?
  Open the place and tap Edit listing." `/api/sources` is gone, since the
  sheet reads what was checked off the listings it already has.
- **Home trust line:** "· checked with Google" (was "hours checked with
  Google every night").

## Done Oct 23: Northeast's eruv email reads as up (on `redesign/oct18-fixes`)

- **Northeast's weekly "Eruv is UP" email was kept as unclear.** Its body
  says "Don't assume the Eruv is down if you don't get an email message",
  which the reader took as a "down". A status sentence that only supposes
  one ("assume", "if", "whether", "unless") is now left out.
- **Check now (Eruvim tab) and Read them now (Watches tab) read a waiting
  email again**, so one kept by a reader since fixed goes live without an
  admin choosing up or down. Still unreadable, it keeps waiting.
- This week's (Oct 23) was marked Up by hand on the Watches tab.

## Done Oct 23, last: this week's schedule from Edit listing (on `redesign/oct18-fixes`)

Drawing SwWk3BLEYTtVu2k3w2UJ5s v3. The user: "You should be able to add
this week's schedule from the main site… and that there's no minyan this
week."

- **Every shul's Edit listing has "This week's schedule"**, under "Not on
  the listing yet" until the week has a post, then a row ("Oct 18 – Oct 24
  · Shacharis 10 AM", or "· No minyan"). It opens the week's days from the
  usual times (this season's), with "+ Add a minyan" and Done. Opened and
  Done with nothing changed sends nothing.
- **"No minyan this week" is a plain link under Done.** It goes back to
  the list with the row Changed and "Send 1 change". Reopened, it reads
  "No minyan this week" with "+ Add a minyan"; adding one means just that
  minyan that week.
- **The week is Sunday to Shabbos**, the next one once Shabbos is over.
  Everything goes to the admin queue as a week post.
- **A weekly shul's page is unchanged** (board 1): its waiting box keeps
  its one "+ Add this week's schedule". No minyan is offered only in the
  editor.
- Not as drawn: the days are grouped as the box groups them ("Shabbos
  morning", not "Shabbos · Oct 31"); Rosh Chodesh and Yom Tov rows of the
  usual times aren't carried into a new week.
- A usual minyan's note is carried into a new week with its time, since
  the usual times are only where the week starts (the user, Oct 23, after
  briefly having it dropped). Each minyan's note can be edited there.

## Done Oct 23, later still: a monthly shul's home page gives its weeks (on `redesign/oct18-fixes`, #352)

- **The Little Shul's home page now gives this week's schedule.** It says
  "Next Shabbos Services will be: Saturday, November 7th, Saturday,
  December 5th" and "held the 1st Saturday of each month at 10:00 AM".
  The reader used to drop all of it as "not every week". Now it takes
  each date it names. A week with one of them is posted as that week's
  schedule, even at the usual time. A week between them goes to the
  queue as "No minyan this week", read as "No minyan Oct 23–24 (their
  website)". Checked against the real page with the AI: no minyan this
  week and next.
- **Only for a page that says the shul doesn't meet every week**, whose
  dates cover each usual minyan and reach past the weeks read. A weekly
  shul's page giving one changed date says nothing about the weeks around
  it.
- **A date has to fall on the weekday its words name.** The page's past
  "Saturday, October 3rd" came back as next year's Oct 3, a Sunday, and
  is now dropped. "1st Saturday of each month" also counts as not weekly
  now; before, only "first" did.

## Done Oct 23, after the PR opened: a website that agrees confirms (on `redesign/oct18-fixes`, #351)

- **A shul's or mikvah's own page that agrees with the listing now dates
  it**, as Keystone-K, Mekor and Refuah do. The line reads "Confirmed by
  <the shul>, <date>", the same line an approved website suggestion gives.
  (The user: "If the website shows it then the website shows it.") Before
  this, B'nai Abraham Chabad and Society Hill kept the date of their last
  approval while their pages agreed every morning.
- **An unchanged page that agreed dates the listing again each morning,
  with no AI**, while the listing stays as it was when the page was last
  read. If the listing changes (an approval, a newsletter, an admin's
  edit), the page is read once more to compare, from its own 3 reads a
  run, separate from the 3 a changed page gets. A difference found that
  way is never filed: the page said nothing new, so the listing is the
  newer one. Each page already watched is read once this way, since none
  had been compared yet.
- ~~**The whole listing gets the date**~~ (changed later Oct 23: only the
  boxes the page gave are dated).
- **The summer/winter line names the minyan and says "instead of"**:
  "In summer, Friday: Mincha 7 PM instead of 5 min before candle
  lighting." "Also" is kept only for a one-season minyan with no pair,
  which really is held as well ("In winter, also Mincha 12:20 PM,
  following Kiddush.").
- **A page that can't be read says why, when the site said**: "Couldn't
  read the page: it turned the reader away (403)", or "it didn't answer
  in time". Shivtei Yeshuron's two pages read fine at 8:31 AM on Oct 23,
  failed at 10:54 AM, and read fine from here afterwards (its calendar's
  next service is Nov 7). That points to the site, not the reader. The
  next run will say what it answered.

## Done Oct 23, last of all: summer and winter by the zman (on `redesign/oct18-fixes`, not merged)

- **A shul's summer/winter pair** goes by the zman. A pair is one clock
  time and one zman, for the same minyan on a shared day. It's summer
  while the zman is later than the clock time. Mekor's Friday is 7:00 PM
  in summer and at candle lighting in winter. With candle lighting at 5:48
  on Oct 23, and the clocks not back until Nov 1, it now shows candle
  lighting. Its weekdays (15 min before sunset, or Maariv 6:30 PM) and
  B'nai Abraham's Friday work the same way.
- **This applies everywhere a season is used:** the next minyan, the
  Minyanim list, the listing's weekday table and Shabbos list (with "In
  summer, …" under them), and the dimmed rows.
- **Anything else** (no pair, or a zman not known yet) keeps the clock
  change's season, as before.
- **Reading a newsletter or website** still compares against the clock
  change's season. A week's times are compared with every time the shul
  has, so this only affects a whole new schedule with no season named.

## Done Oct 23, last: "No minyan this week" (on `redesign/oct18-fixes`, not merged)

The user: "Not being able to read is different than reading and confirming
there is nothing."

- **A calendar that is the shul's whole schedule** is one that lists each
  of the shul's usual minyanim on a date, on that weekday, within 15
  minutes of its time. Shivtei Yeshuron's and Leyv Ha-Ir's list their
  usual Shabbos minyan on its dates. A calendar of classes and events
  beside a daily minyan never lists the minyan, so it never counts. A usual
  time set by a zman never counts either, since it can't be compared with
  a clock time.
- **A week of such a calendar** goes to the queue as the shul's whole week.
  A day it gives nothing for has no minyan, its usual time included, so
  Leyv Ha-Ir's Oct 25–31 (Friday night only) has no Shabbos morning.
- **A week with nothing in it** goes to the queue as "no minyan". The
  queue shows "No minyan this week" with its dates. Once approved, the
  listing shows a "This week's schedule" box saying "No minyan this week",
  with the usual times folded under "Not this week: no minyan this week".
  A week the newsletter (or a person) gave days of is left to it.
- **Shul times** says what was read: "No minyan Oct 20–24 (their
  calendar)". That's "agrees" or "differs", never "couldn't read".
- **On the live site**, this happens only when each watch reads its
  calendar again, and each week waits in the queue for approval.
  Nothing was written to production.
- **The risk** stays as agreed: a calendar not filled in yet reads the
  same as an empty week. The admin sees "No minyan" before it goes on.

## Done Oct 23, later: this week after Shabbos, and what an unconfirmed time says (on `redesign/oct18-fixes`, not merged)

- **This week's schedule** runs from today through Shabbos, so on Friday
  Shabbos is last. Once havdalah has passed on Saturday night (today's,
  from the zmanim), it is the week ahead, Sunday to Shabbos. With no
  havdalah known, Shabbos stays.
- **A minyan with no posted times that day** says "Usual time · last
  checked Oct 12" under it, in grey, on the Minyanim list and a hotel's
  walk list. The date is its own box's: the usual Shabbos box's for a
  Friday-night or Saturday row, else the weekday box's.
- **Every week a shul sent out** is "✓ This week's times" on the Minyanim
  list, a Shabbos-only one too. Mikveh Israel's "Shabbat Lekh Lekha" said
  "Shabbat Lekh Lekha times". The card's own heading still has the name.
- **The public times box, when nothing could be read** from what was sent
  (a bare link, which it never opens), says "No times could be read from
  it" and, for a link, "A link isn't opened here. Paste the times
  themselves, or add a photo of them", with Try again. Before, it showed
  the guide's own times as "How they'll show in the guide", then
  "Everything matches what the guide has" and Mark them confirmed. That is
  what made Chabad Mainline's link look read.

## Done Oct 23: sign-up minyanim and another shul's minyan, read off a message (on `redesign/oct18-fixes`, not merged)

From Mekor's newsletter of Oct 23.

- **"Held when there is sufficient interest"** marks that minyan "Only on
  days enough people sign up", in a week or as a usual time. Its WhatsApp
  group is the usual minyan's that day (the same tefillah, else Mincha &
  Maariv for a Maariv, and back); none yet when there's no usual one. Shul
  times and the queue show it ("Sign-up: chat.whatsapp.com/…", "· only if
  enough sign up").
- **A minyan held elsewhere** ("2:00pm Mincha at 1818 Market or Mikveh
  Israel") is left out only when the place it names is another shul in
  the guide that already has it: same tefillah, that day, within 15
  minutes. The finding's note says "Left out: Mincha 2:00pm, already on
  Kahal Kadosh Mikveh Israel." Anything else stays, with "at …" in its
  note, so a shul's own second location still comes through. Plain code,
  no extra AI read.
- Only new reads. Mekor's waiting findings (1230–1232) still have the
  2:00pm Mincha.
- **A calendar's monthly repeat** ("first Shabbos of the month", the
  Little Shul's Google Calendar) is laid out over the days, as a weekly one
  was. A date of a repeat moved on its own (Google's RECURRENCE-ID) is that
  event, not the repeat's too.
- **A calendar with no services in the weeks read** says so and names its
  next ("Their calendar has no services Oct 18 – Oct 31. Next: Sat Nov 7,
  10:00 AM, Sabbath Service."), not just "can't find times".
- **A dated time that's one of the usual times** isn't shown twice (BZBI's
  Shabbos 9:30). Every dated time on a day shows, not only the first.
- **Chabad of the Main Line's schedule page** can't be watched: it sends a
  "Just a moment" check to every program, which the guide gives up on by
  design. The public box doesn't open links for shul times either (only
  for menus); it reads the words sent.

## Done Oct 22: Google is a Watches job (on `redesign/oct18-fixes`, not merged)

Drawn and agreed: https://claude.ai/artifact/6gCnW6nVTDXySkcYENvAqF (v2,
"Google: who checks each field"). Compared with the boards on dev,
computer and phone.

- **Watches row:** "Google · N listings, from Google Maps", with checked /
  to check / can't be read (no "didn't load": it loads no pages).
- **Its page** (`/admin/<community>/watches/google`, `GoogleJob.tsx`):
  "N listings have a field nothing checks", tabs To check / Can't be read
  / Checked. Every approved listing in a category with an address.
- **Fields box:** Name, Hours, Phone, Website, each with who checks it:
  Google (it keeps the field), Its website (a page a job reads that
  loads), You (kept by hand, for good) or Nothing, lit. Worked out each
  load (`googleJobRun.ts`), nothing stored for it.
- **Check against Google** is one Places call, on a tap only. Changed rows
  show "was …"; Use Google's / Edit / Keep the listing. Use and Edit are
  filed as Google Maps and approved, like a sync change. What already
  matches is handed to Google to keep.
- **No match:** Find it on Google (a search sheet, This one) and Not on
  Google. **Can't be read:** "Not read since …", Find it on Google, Open
  its listing.
- **A closure** is its own Open or closed box, Show as open, on the site
  at once. Its read date is Google's latest answer on it (the closure
  check runs more often than the full sync).
- The Metrics tab's old Google sync coverage panel and its four routes
  are gone.
- **Live numbers (read Oct 22):** 141 listings, 122 checked, 18 to check,
  1 can't be read; the drawing had 123/17/1. Chalavita's hours and phone
  and Sababa's hours say Nothing on live, not Its website: their home-page
  watches (board 3, Dishes) come with this branch's next deploy and the
  morning run after it.
- Rita's has two listings on South St, one closed: maybe a duplicate.

## Done Oct 22: a minyan's join link (on `redesign/minyan-join-link`)

The user, Oct 22: Rodeph Shalom's watch "didn't pick up on … zoom link for
8:10 minyan".

- A minyan can have a join link (`joinLink`: Zoom, Google Meet, a YouTube
  or Vimeo live link, or any web link). The listing shows it on the
  minyan's own row: "Join on Zoom", "Watch on YouTube", the whole phrase
  the link. In the usual weekday table, whose cells hold times, it goes
  under the table and names the minyan ("Join Thu Shacharis on Zoom").
  Also on the tapped minyan's box. A week's time with none takes its
  usual minyan's link, the same tefillah that weekday at the same time.
- Anyone can set it in the minyan editor under More ("Zoom or livestream
  link"); a web link only. The queue, the admin's times proposal and the
  schedule summary all say it ("Online: upenn.zoom.us/j/…").
- The website reader fills it from a shul's calendar, by code (the reader
  prompt is unchanged and never sees the links): a feed's own join link
  (its URL, LOCATION, a Google Meet, or a short DESCRIPTION with one), or
  the event's own page, opened for services only (minyan, service,
  shacharit…), from today, at most 4 pages a read. A page gives its link
  only when it has one meeting, outside its header and footer; a channel
  link (Rodeph Shalom's footer YouTube) isn't one. The link goes on the
  website's week's time at the same date and time, and the admin's note
  says so. Its links are in the page's fingerprint, so a new one is read
  the next morning.
- Rodeph Shalom: its feed's URL and LOCATION are the minyan's page, and
  that page's one link is `upenn.zoom.us/j/97084263584`. It fills on the
  next read after this deploys: its fingerprint changes with the link.
- Not done: the usual (regular) minyan isn't given the calendar's link;
  only the week's time is. A person can add it to the usual minyan in
  the editor.

## Done Oct 22: the admin nav is five groups (on top of the Eruvim move, #343)

- The admin's one row of tabs is now two rows: the groups on top, the open
  group's tabs underneath. **To do:** Moderation queue, Watches, Read
  questions, Responses. **Listings:** Categories, Campaigns, Archived.
  **Look:** Site, Desktop, Mobile. **Insights:** Metrics, Missed searches
  (and What changed, when it is switched on). **Settings:** Team, and
  Communities for the site owner only.
- Every page keeps its URL; the open group comes from the address. A
  group's own link opens its first tab. History (approved/rejected, opened
  from the Metrics tiles) sits under Insights → Metrics.
- On a phone all five groups fit; the tabs row scrolls sideways.
- No counts on the To do tabs yet (Small open decisions, 8).

## Done Oct 22: the Eruvim tab is on the Eruv row

(Superseded Nov 9: the Eruv page no longer lists eruvim; see "Done Nov 9:
the Eruv page is a category page".)

- **Admin → Categories → Eruv → Edit** now holds what was the Eruvim tab,
  under the card's own fields: each eruv's name, order, where it goes,
  website, hotline, alerts link, map link, parts and markers left out, line
  colour, Check now, Remove, and Add an eruv. Each eruv still saves on its
  own. No category has a tab of its own now.
- The Eruvim tab is gone from the admin nav. `/<community>/admin/eruvim`
  redirects to Categories (`next.config.ts`).
- Fixed after merging: that redirect also caught `/api/admin/eruvim` (as
  community "api"), so the Eruv row loaded the categories instead and said
  "run migration 074". 074 was already on both databases. The redirects
  now skip `api`, and `nextConfigRoutes.test.ts` fails if any redirect or
  rewrite catches an API route.
- A community without the Eruv card has nowhere to edit eruvim until it
  adds one (+ Add Eruv on Categories). The site shows eruvim only with that
  card anyway.
- Unchanged: the public eruv suggestion box (EruvEditor) and the Watches
  tab's Eruv status page.

## Done Oct 20: "Check now" is the full check (on `redesign/oct18-fixes`, not merged)

- **A shul's, mikvah's or menu page is read by the AI on Check now**,
  changed or not. The daily run is unchanged: the AI only when the page
  changed. Check now sets the fingerprint, and files what differs as the
  daily run would, never the same suggestion twice. A listing that already
  has a suggestion waiting is shown what differs, and nothing is filed.
  Adding a watch checks it the same way. Rate-limited: 20 in 10 minutes.
- **The opened row shows what it read and from where** (the page, or the
  page and its calendar), as short lines ("Shacharis Mon–Fri 7:00 AM"),
  then "Agrees with the listing." or each difference, "in the queue".
  Or "Found no times on this page" / "The page wouldn't open". The
  row's line says it in one: "Read Oct 20: agrees with the listing".
- **Lists say what they compared:** "Read Oct 20: 78 on the list, 74
  match the guide, 4 suggestions in the queue" (Keystone-K, Mekor
  Habracha); Refuah says how many contacts it read. Opened, a list names
  each place it differs on and why one wasn't filed ("Rita's: IKC in the
  guide, not on Mekor's list (filed before)", "(closed on Google, not
  filed)"), kept from every daily run, so no Check now is needed to see
  them (the user, Oct 20). Until migration 085 is run, nothing is kept and
  the row falls back to "Read Oct 20: nothing new".
- **A page the AI has never read says so:** "Opens · not read yet", not
  a green "Working". One where it found nothing says "Reads nothing".
- **A mikvah's hours go to the right field** (the user, Oct 20, on Lower
  Merion Community Mikvah's homepage: "open from 7:30PM – 9:30PM every
  weeknight"). The AI put that under the plain "Hours" or gave it no days,
  and the check said it agreed with women's hours of 8:30–10:30. Now a
  page is read for a category's named hours (women's, men's, keilim), not
  the plain "Hours" beside them, and the AI is told what each holds now,
  only to tell them apart. 5 of 5 reads of that page now give Women's
  Hours 7:30–9:30 PM and the difference; pages with no weekly hours
  (Mei Shalva, Ohel Leah) still read nothing, and the AI didn't echo the
  listing's hours from a page that has none.
- **A read it can't compare is never "agrees":** hours with no days, a
  time that doesn't fit, one day only. The row says "Needs a look" and
  "couldn't compare it with the listing", with what it read.
- **Lower Merion Community Mikvah's women's hours are 8:30–10:30 PM on
  both databases; its page says 7:30–9:30 PM every weeknight** (and "call
  before 9:00 PM", where the listing's note says 10:00 PM). Check now on
  dev's watch (lmcmikvah.org) files it to dev's queue; live needs a yes.
  Men's and keilim hours are on their own pages (lmcmikvah.org/mens-mikvah,
  /keilim-mikvah), each needing its own watch; neither is watched yet.
  Read there (Oct 20), both agree with the listing: men's 6 of 6 once the
  AI was told to give every hours the page states, matching or not (told
  only what's listed, it gave only what differed, and twice of four gave
  just Friday, "until 1 hour before candle lighting", which weekly hours
  can't hold and it now leaves out); keilim 3 of 3. Ohel Leah's kelim
  page ("closes shortly before sundown") is left out the same way.
- Kept on the watch until the next check (migration 085, see 1d). The
  daily run's AI reads keep theirs too; a morning that only saw the page
  unchanged leaves the last one.
- Checked by tests (41 fail against the old code) and in the local admin
  console on dev, on Mekor Habracha's davening page (a watch added there
  on dev Oct 20). Its first read filed one difference to dev's queue
  ("New: mincha maariv · Fri · 7:00 PM"; the page gives Friday
  7:00 PM and dev's listing has no Friday time). Check now again read the
  same page and filed nothing, the suggestion still waiting. The AI read
  Friday as one "Mincha & Maariv" the first time and as Kabbalas Shabbos,
  Mincha and Maariv the second: the same page can come back worded a
  little differently.

## Done Oct 20: seven small fixes (on `redesign/oct18-fixes`, not merged)

The user's list of seven, all agreed.

1. **No gap under "N listings"** on categories with no map (Networking,
   Cemetery, WhatsApp): the toolbar's margin is gone when the heading sits
   in it.
2. **The trust sheet opens whole.** Which lists were read is fetched while
   the home is idle, so "Where there's a source, we check it…" shows with
   no loading bar.
3. **"Within 5 mi"** added to How far, for a short drive. Choices kept,
   not a miles box.
4. **"Candle Lighting & Zmanim"** for Prayer & Shabbat Times (dev; the
   user renamed it on live, see 1c). Home tiles show up to three lines of a name, so it
   isn't cut to "Candle Lighting &…".
5. **Phone home search: a tap away closes the results** (and Escape). The
   words stay; tapping the box or typing opens them again.
6. **Adding a food place by hand:**
   - What a choice brings up is in that choice's row. Picking "Scheduled
     Deliveries" showed the Delivery WhatsApp Group in the contact row; it
     now shows right under Store Type, in a row named "Store type and
     delivery" (the admin's section name).
   - A menu link alone counts as entered: Main dishes says "Menu link"
     and leaves "Not on the listing yet".
   - A new menu link is read for its dishes when you leave the box (the
     "+ Add" box's own menu reader, `mode=menu` with the place's name).
     The dishes go into the list to check, and on to an admin with the
     rest. Not in the admin console or its preview. Works in edits too,
     for a link that's new.
   - Not checked for real: Cloudflare's bot check fails in the in-app
     browser (error 600010), so no read went out locally; covered by tests
     (3 fail against the old editor, 2 against the old route).
7. **Paste a photo on a phone:** a Paste button beside Upload reads a
   photo copied from Google Images (or an image link). Needs an iPhone to
   check Safari's own Paste bubble.

## Done Oct 20: menus posted as pictures are read (on `redesign/oct18-fixes`, not merged)

The user, Oct 20: Unit Su Vege's menu couldn't be read on the Main dishes
tab, but a photo of it sent through the site worked. "If the reader could
also read menus posted as pictures on the website itself that would be
amazing … I want to see if that would have caught many."

- **The menu reader reads a menu's pictures** (`menuPictures` and
  `readMenu` in `src/lib/menuReader.ts`). A page's pictures that say
  they're its menu (address, alt text or link: "menu", "brochure",
  "flyer") are kept with it, and on a page that is the menu (its menu
  link, or a page its website links to as its menu) its other pictures
  too, four at most, never a logo, icon, SVG or GIF. They're read, as
  photos sent in the "+ Add" box are, only when the page's words name no
  dishes, or it has almost none. A menu link that is a picture works
  too. Same everywhere the reader runs: Main dishes' "Read its menu", a
  menu link sent in "+ Add" or typed in the editor, and the daily menu
  watch (which says "read from the pictures of its menu").
- Dishes read off a picture can't be checked against the page's words;
  Main dishes says so beside each ("from a picture of the menu: open the
  menu to check"), as it does for a PDF.
- **What it would have caught** (dev, every place whose reading had
  failed, 27, re-read with the real AI, nothing saved):
  - 3 now read from their pictures: A La Karte (9 dishes from its
    catering brochure), Star of David Kosher Grill (10, its menu page is
    only pictures), The Kosher Grill at Citizens Bank Park (3).
  - 2 now read from their words (their failure was the site not
    answering that day): Ben & Jerry's, Espresso Cafe & Sushi Bar.
  - 12 can't be opened at all, so pictures don't help: blocked, gone, or
    drawn by a script (Judah, I Want Moore, 20th Street Pizza, House of
    Kosher, Mike's Chicken, Stephen's Cafe, Insomnia Cookies ×2, Diane's,
    LUHV Vegan Deli, Shlomo's, Center City Pretzel).
  - 10 have no menu on the page read: Unit Su Vege (its menu is drawn
    by a script from an ordering service, MenuFreeZone, so it isn't a
    picture either), LUHV ×2 (its pictures are food photos), Savvati,
    Deluxe Catering, Slices and Rolls, Magical Sweet Shop, Miss Rachel's,
    Gelbstein's, and Shtetl, whose website now goes to a gambling site
    (the Main dishes tab already flags it as moved).
  So pictures fix a few; most failures need a person to give the menu,
  which is what's next.
- **Next (agreed Oct 20):** the failed row's options. Built later the
  same day, see "a menu that couldn't be read" below.
- Checked by tests (10 new, each failing against the old code; one
  caught Next.js images all counting as one picture, which hid Mordy's
  menu behind its header photo) and the re-read above.

## Done Oct 21, later: dishes added by hand are checked on every read (on `redesign/oct18-fixes`, not merged)

The user, Oct 21: "if I add something manually from a menu … will future
reads look for that and tell me if it's successfully finding/tracking it?"
Before this, no: a read only proposed up to ten dishes of its own, and a
hand-added one was dated once, at approval, and never looked for again.

- **Each read is given the listing's dishes** (the "sometimes" ones and
  hand-added ones too): the Main dishes tab's "Read again", "Give its menu
  link", photos, and the menu watch. For each, the AI points to the menu's
  words for it, checked on the page as every dish is, or leaves it out.
- **Found:** it comes ticked, marked "(on the listing)", on top of the ten.
  Approving dates it again ("on its menu" today). The listing's spelling is
  kept, so it never turns into a second copy.
- **Not found:** "Not on this menu any more? Hummus. It stays on the
  listing until you take it off." Never taken off by itself. Said only of
  a menu read whole (its words, or a PDF), and only when the read named
  some dishes: a few photos may be only part of a menu, and a cookie
  notice names none. The menu watch files a reading for a menu that
  changed and lost a listed dish, even with nothing new on it.
- **Not checked:** a listed dish a reading didn't look for says "Not
  checked against this menu" (readings made before this, a reading of
  photos, a dish added at approval). "Read again" checks them.
- **Kept without a migration:** the missing ones are stored among the
  reading's `dishes`, marked `missing` (`menuReadingStore.ts`). Approving
  can now send up to 60 dishes (was 15), for a listing with many.
- **Left out: an unchanged page counting as "still on its menu".** The
  page's fingerprint is the menu watch's, not kept with the reading, so
  there's no telling a page unchanged since an approval. A dish stays
  dated from the last approval until a read finds it again.
- Checked by tests: 5 in `menuReader.test.ts`, 3 in the new
  `menuReadingStore.test.ts`, 3 in `menuWatchRun.test.ts`, 2 in the
  route's, 2 in `MainDishes.test.tsx`; all 15 fail against the old code.

## Done Oct 21: a menu that can't be read says why (on `redesign/oct18-fixes`, not merged)

The user, Oct 21: 11 places still couldn't be read on the preview. Three
are ordering apps (Slices and Rolls and Stephen's on Toast, LUHV Deli on
Square) and one has no website (The Brazilian BBQ). 20th Street Pizza's
whole website is an ordering store, and it turns away anything that isn't
a person's browser (403 to the reader and the browser): an ordering app,
so a person's screenshots. Shlomo's is a market (No menu).

That leaves four that read on a laptop and not on the site:
- Ben & Jerry's (Ice Cream, Sundaes, Shakes, Sorbet)
- Center City Pretzel (Pretzels)
- Insomnia ×2 (Cookies, Brownies, Ice Cream, Cookie Sandwiches, Cookie Cakes)
- Diane's (Cakes, Cupcakes, Tarts, Rugelach, Macaroons, Cookies, Kugel,
  Challah, from her home page: no menu page, but it names them)

None of their `robots.txt` keeps readers off those pages. The likely
cause is that they turn away visits from cloud servers like Vercel's:
benjerry.com answers a server's request for its `robots.txt` with 403;
on the preview Insomnia's page was drawn but only its cookie notice came,
as if its menu's own request was refused; Diane's needs no drawing at all.
Not proved: the note said only "Couldn't read a menu on its website", and
there's no access to Vercel's logs from here.

- **Now the note says why:** the reader tells what it was told, page by
  page (`Trouble` in `menuReader.ts`): turned away (403, 401, 429, 999),
  not there (404), an error, no answer in time, not a public address, not
  a page, an ordering app, asked to prove it's a person, drawn by a
  script and too slow to draw, the browser's own error, drawn and still
  empty, or almost no words and no menu pictures. The Main dishes tab
  says it after "Couldn't read a menu on its website:" (and for a menu
  link, and "Give its menu link"); the menu watch's error too. The browser
  now also gives up on a page that answers it with an error (a site can
  let a plain fetch in and turn a browser away).
- **And a chain's ordering site is an ordering app:** an `order.`,
  `orders.`, `ordering.` or `online-order.` subdomain. Ben & Jerry's sent
  the browser to `order.benjerry.com` (its dishes came from its ordinary
  menu page anyway).
- **If it's cloud servers being turned away,** those places are like
  Toast: a person's screenshots. Sending the reader through a home
  connection to get past it would be getting round their block.
- Checked by tests: 5 in `menuReader.test.ts`, 4 in `renderPage.test.ts`,
  1 in `menuWatchRun.test.ts`, 1 in the route's; against the old code 12
  fail (the 9 new ones that test a reason, and 3 updated expectations).

## Done Oct 20, later: a menu page built by a script is drawn in a browser (on `redesign/oct18-fixes`, not merged)

The user, Oct 20: "build the failed-row options first, then the browser
fallback". Some places' own sites send an empty page and a program that
draws the menu in the visitor's browser; the reader downloaded the page
but never ran the program, so it saw nothing.

- **Now, when a page comes back with almost no words and no menu
  pictures, it's opened in a headless Chromium**, given four seconds to
  draw, and read as drawn (`src/lib/renderPage.ts`). An empty home page is
  drawn and the links it then has are followed; a menu page with nothing
  on it is drawn too. At most three pages a website. A page with its
  words already is never drawn.
- **Where:** Main dishes' "Read its menu" and "Give its menu link", and
  the menu watch. "Check now" always draws; the daily run draws one page a
  run (it has a minute for every watch), and one left undrawn isn't
  counted as a failure. Not the public "+ Add" box: a visitor's link stays
  a plain fetch.
- **Never a way round a block.** A site that refuses the reader is never
  drawn (20th Street Pizza's "prove you're a person" refuses the plain
  fetch, so it never gets that far); a drawn page that turns out to be
  one is given up on; an ordering app's page is never opened, even when a
  site sends the browser there. Every request a drawn page makes goes
  through the reader's own check (no private addresses), and pictures,
  video and fonts aren't loaded.
- **What it catches** (locally, real sites, nothing saved): Mike's Chicken
  (6 dishes), Insomnia ×2 (5 each), Center City Pretzel (Pretzels), about
  15 seconds each. Not LUHV Vegan Deli or Unit Su Vege (drawn, still no
  dishes). With the morning's changes, 18 of the 27 places on dev now
  read; the rest need a person (menu link or photos) or have no menu.
- **Corrected Oct 21, from the user's look:** Unit Su Vege's menu is
  pictures on its own site, at `unitsuvege.com/order/showNormalMenu.html`
  (8 pages); its "MENU" button is a script, not a link, so the reader
  never finds the page. The earlier "drawn from MenuFreeZone" was wrong.
  Given that link ("Give its menu link"), it reads 10 dishes from the
  first 2 pages (two small button pictures take the other 2 of the 4).
  LUHV Vegan Deli's menu is on its Square Online order page
  (`deli.luhvfood.com/s/order?location=…`), which shows the menu with no
  clicks once the location is in the address. Decided Oct 21: the reader
  stays off it. The site's own `robots.txt` asks every reader but
  Google's to keep out of `/s/`, and Square's buyer terms forbid robots
  and scrapers (the UK, Irish and Canadian ones say so; the US text
  wasn't found). A screenshot the reader took would be no different; one
  a person takes and adds ("Add photos of the menu") is fine. So a
  Square store's order page (`/s/order`, on any domain) now counts as an
  ordering app, which before it didn't: given as a menu link it would
  have been opened and drawn.
- **Done on dev, Oct 21:** Unit Su Vege given its menu link; 9 dishes
  waiting in "To check" for the user to approve. LUHV Vegan Deli needs
  a person's screenshots of its order page.
- **How it runs on Vercel:** `@sparticuz/chromium` 153 (a Chromium built
  for serverless functions, matching Playwright 1.63's) with
  `playwright-core` 1.63, both now production dependencies; locally,
  Playwright's own Chromium. `next.config.ts` lists both packages' files
  for the three routes that read menus (about 80MB; the limit is 250MB).
  `MENU_RENDER=off` (an environment variable, then a redeploy) turns it
  off.
- **Not checked yet: that it starts on Vercel.** It can only run there.
  **For the user:** on the branch's preview, Main dishes → Insomnia
  Cookies → "Read again" should come back with cookies, brownies and ice
  cream within about 20 seconds. If it says it couldn't read a menu,
  the Vercel logs will say "[renderPage] couldn't draw".
- Checked by tests: `renderPage.test.ts` (3: what a drawn page may
  request, the challenge check, never opening a browser for an ordering
  app or private address, or when off); 4 in `menuReader.test.ts` (3 fail
  against the reader without it; at most three drawn); 2 in
  `menuWatchRun.test.ts` (the run's budget, "Check now" always). Each of
  ten one-line breaks fails its own test.

## Done Oct 20, later: a menu that couldn't be read gets three ways on (on `redesign/oct18-fixes`, not merged)

Agreed with the user Oct 20 ("build the failed-row options first, then the
browser fallback"). On the Main dishes tab, each row under "Couldn't be
read" now has:

- **Give its menu link.** Saved on the listing as its menu link straight
  away (its "Full menu", and from then on what the tab reads first and the
  menu watch watches), then read. Saved even when it can't be read: an
  ordering app's link (Toast) is still a good "Full menu" for a visitor,
  and the row then says to add photos instead.
- **Add photos of the menu** (up to 3, or a PDF). Read as the "+ Add"
  box reads photos, and kept as a reading to check like any other, each
  dish "from a picture of the menu". The photos aren't kept and don't
  become its menu link.
- **No menu.** For a place with none to read (a butcher, a caterer who
  cooks to order). It leaves "Couldn't be read" for its own folded "No
  menu" group, counted on its own ("· 2 no menu"), isn't read again, and
  says who said so and when; Undo takes it back. Kept as a skipped
  reading with the note "No menu" (`isNoMenu`, `menuReadingStore.ts`), so
  **no migration**: this environment can't run SQL, and it works on both
  databases as soon as it's deployed. A later reading (a menu link,
  photos, the menu watch finding dishes) replaces it.
- **Dishes from a menu sent through the site say so.** A place whose
  dishes were approved from a menu sent in the "+ Add" box after the tab
  last failed (or said no menu) now says "Its dishes came from a menu
  sent through the site, approved Oct 20", under "Approved and skipped",
  instead of a stale "Couldn't read".
- The browser fallback came next: see "a menu page built by a script"
  above.
- Checked by tests: 5 new in `MainDishes.test.tsx` (4 fail against the
  old tab; the fifth guards the date rule, and fails when it's taken
  out), 7 new in the route's (6 fail against the old route; photos not
  marked as pictures, and Undo clearing any reading, each fail their own),
  and `e2e-admin-write/main-dishes.spec.ts` drives No menu, a reload,
  Undo, and a menu link saved on the listing, against the test project.

## Done Oct 20, later: menus on another page, or by another name (on `redesign/oct18-fixes`, not merged)

The user, Oct 20, of the menus still not read: "Some just aren't being
read right and some have their menu on toast … Is there an option for the
reader to maybe take a screenshot and then read it?"

- **The reader asks as the website watch does** (`MENU_FETCH_HEADERS`,
  `src/lib/menuReader.ts`), with the guide's name in it. Four places'
  sites refused its old "compatible; … menu reader" and nothing else:
  Judah, House of Kosher, Diane's, I Want Moore.
- **A menu by another name counts** (`menuLinks`): "Our Food",
  "Catering", "Shop", "Bakery", "Online Ordering" and the like, after
  the links that say "menu". So does a place's own store on its own name
  (store.gelbsteinsbakery.com). An ordering app's link still never is.
- **Up to three pages are read, best first** (`findMenus`, `readMenus`):
  the first link can be the wrong page (Diane's "Thanksgiving menu coming
  soon", I Want Moore's list of its shop's sections). The next one is read
  when a page names no dishes, the website itself last; within 30 seconds,
  so the request still answers. Main dishes' "Read its menu" and a website
  sent in "+ Add" both do this. A place's own menu link is still read as
  it is, alone. The daily menu watch is unchanged: it watches one page.
- **What it catches** (dev, the 27 places whose reading had failed,
  re-read with the real AI, nothing saved): 14 of 27 are read now, 9 more
  than this morning's pictures change.
  - Judah (10, from its pictures), Gelbstein's (5, its store), House of
    Kosher (5, a PDF), LUHV ×2 (its "Our Food"), Diane's (8), I Want
    Moore (9, its breakfast page), Deluxe Catering (9, its sealed-meals
    page), Magical Sweet Shop (only "Soups", from its catering page: a
    weak reading, worth a look before approving).
  - 13 still aren't: no menu on the site (Miss Rachel's, Savvati's
    pages name no dishes, Shlomo's is a meat and fish market, not a
    restaurant), a menu only on an ordering app (Slices and Rolls and
    Stephen's on Toast, Unit Su Vege's drawn from MenuFreeZone), a site
    that asks a visitor to prove they're a person (20th Street Pizza),
    a website gone (Shtetl, now a gambling site), and drawn by a script
    after it loads (LUHV Vegan Deli, Center City Pretzel, Mike's
    Chicken, Insomnia ×2).
- **Not done, on purpose: getting into Toast and the like.** A screenshot
  of an ordering app or a "prove you're a person" page would be getting
  round a block the site put there, which the watches already don't do
  (`websiteWatch.ts`), and ordering apps are never fetched (agreed Oct 6).
  For those, a person gives the menu (the "Next" below).
- **Tried, not built: drawing a page as a browser does.** Rendered
  locally in Chromium (each place's own site only), the script-drawn ones
  give 3 places, 4 listings: Insomnia ×2, Center City Pretzel, Mike's
  Chicken. Not LUHV Vegan Deli, Unit Su Vege or the rest. On Vercel it
  needs a headless browser in the function (`@sparticuz/chromium`, about
  50MB and several seconds a read) or a paid rendering service. Not worth
  it for 3 places while "Give its menu link" / "Add photos" cover them;
  worth revisiting if script-drawn sites grow. The user, Oct 20: build it,
  as a fallback only when a page comes back nearly empty, after the
  failed-row options.
- Checked by tests (5 new in `menuReader.test.ts`, all 5 failing against
  the old file; each of six one-line mutations (old headers, no other
  names, own subdomain not counted, one page only, first page only, no
  time limit) fails its own test).

## Done Oct 20, later: a calendar's week is this week's schedule (on `redesign/oct18-fixes`, not merged)

Replaces "the next three weeks" and "As well as their usual times" in the
section below (the user, Oct 20: "everything through the queue. ready to
build").

- **A calendar is read one week at a time**: this week from today to
  Shabbos, and from Thursday next week too, each on its own, each to the
  queue as that week's schedule ("Times for Oct 18 – Oct 24"). Every
  time it gives goes on, the ones that match the usual times too, and it
  goes to the queue even when the whole week matches: a week the shul's
  calendar gives is this week's schedule, which usual times aren't. A
  usual minyan the calendar doesn't mention that day stays. A week
  already on the listing as it would be files nothing.
- **One box, day by day** ("This week's schedule"), whether the week came
  from the website or a newsletter, with no "usual times" wording: each
  day from today to Shabbos with its times, a one-day service on its day,
  and a time given twice shown once. Edit opens the newsletter’s week when
  there is one. The newsletter still wins on any day both give: the box takes a
  newsletter's (or a person's) week over the website's, and the website's
  week leaves out those days before it's filed.
- **An events-only calendar** (none of the shul's usual minyanim in its
  week, as Leyv Ha-Ir's monthly Kabbalat Shabbat) only adds what differs,
  each on its own date, and the watch says so: "Their calendar for Oct
  25–31 has none of their usual minyanim, so only its other services go
  on…".
- **With a calendar, the page's own words aren't read for times** (still
  for hours). The text the watch fingerprints starts from Sunday, so it
  reads the same all week (it moved every day before) and changes on a
  Sunday, on the Thursday next week is added, and when the calendar does.
- **Gap, plainly:** from Thursday this week is read again. If an admin
  rejected Sunday's suggestion, Thursday's (the days left) can come back
  to the queue once.
- Checked by tests (each new rule fails against the old code: 23 in all,
  7 of them the box) and real-AI dry runs above. Not checked in a
  browser.

## Done Oct 20: one "Shul’s times", websites' calendars read (on `redesign/oct18-fixes`, not merged)

- **One choice for a shul's times, from its website or its email** (the
  user, Oct 20: "one Shul's times choice, website or email"). "Shul’s
  usual times" and "Shul’s weekly times" were two in Add a watch and two
  groups in the list; now both are "Shul’s times". An email address goes
  to the newsletter reader as before; a web address to the website reader.
- **The website reader takes dated times now** ("the website reader should
  also take dated services and calendars"). It used to drop anything but a
  shul's usual times, leaving a week's times to the newsletter. Now a
  week's times go to the queue as that week's schedule, and a dated
  service as that day's.
- **It reads a calendar on the page** (`src/lib/calendarFeed.ts`): an iCal
  feed the page links to (`.ics`, `?ical=1`, `webcal:`, an embedded Google
  Calendar), or the event list a calendar widget is handed in the page's
  scripts. The next three weeks become a line each, read with the page. A
  watch can also be given the feed's own address. Tried on Leyv Ha-Ir
  (events in its scripts) and Rodeph Shalom (an iCal feed).
- **A calendar's dates stay dates** (the user, Oct 20: "not to guess on
  anything a shul does"). A usual time is one the shul states, on a
  schedule page (Mekor Habracha, Chabad); a calendar's services go to the
  queue as those dates' times, however regular, and an admin can make one
  a usual time. This replaced, the same day, a rule that made a time a
  calendar showed on two same weekdays a usual one: it would have made
  a twice-a-month service "every Friday", and Leyv Ha-Ir's monthly
  Kabbalat Shabbat (Oct 30, Nov 20, Dec 11) missed that only by a day.
  The reader is told so too ("Each entry is for its date only, however
  often it repeats"). Dry runs, 3 each: Leyv Ha-Ir, Oct 30 that day only;
  Rodeph Shalom, Thu Oct 22 and Oct 29 each that day only (it was "New:
  shacharis · Thu"); Mekor Habracha's davening page still reads usual
  times. The month a calendar shows doesn't matter: Leyv's page carries
  every event to June 2027, and the watch takes the next three weeks of
  them each morning.
- **This week's dated times are in "This week's schedule", all week**
  (the user, Oct 20: Rodeph Shalom's Thursday minyan, approved on dev,
  showed nowhere). A one-day addition (a calendar's service, a one-off a
  message gave) used to show only that day and the day before, in a box
  of its own. Now every one from today to Shabbos is listed there, "As
  well as their usual times", under a week the shul sent out when there is
  one ("Also this week"). Checked on dev's Rodeph Shalom listing: "Thu Oct
  22 · Shacharis 8:10 AM". A Yom Tov schedule keeps its own box.
- **A one-day addition no longer pushes a Yom Tov schedule or a sent week
  off its day.** Each date took only the latest-starting schedule, so a
  calendar's Thursday minyan on Chol HaMoed would have put that day back
  on the usual times. It's added beside them now.
- **The newsletter wins when they disagree** ("the newsletter wins when
  they disagree"). What the website reads is marked as the website's. The
  website leaves out any day the newsletter (or a person, through Update
  their times) has given a week for, and a newsletter's week takes the
  website's times off its days. Changed Nov 11: the newer one wins a day
  (see "A website that changed after the newsletter corrects it").
- **Gaps, plainly:** if a website suggestion and a newsletter suggestion
  for one shul are both waiting in the queue, whichever is approved last
  wins (the website watch never files while anything is waiting, so this
  needs the newsletter to arrive after it). A calendar's lines move on
  every day, so a calendar watch asks the AI most mornings, within the
  run's three reads. A one-off on a day the shul has a usual time for
  that tefillah is shown beside it, not in its place, as one-offs from
  messages already are.
- `scripts/listing-pages-dry-run.mts` takes an address with `=` in it now
  (Leyv's has two).
- Checked by tests (21 of the new ones fail against the old code; the
  calendar reader's own tests caught a weekly repeat running a day past
  its end) and the dry run above. Not checked in a browser, as before.

## Done Oct 19: the Watches tab redrawn (#336, merged)

- **Add a watch asks what it's for first** (the user, Oct 19: "add url or
  email and then another to state what we're adding for"; built as drawn
  in the mockup they approved). Three questions: what it keeps current
  (Eruv status, Shul’s usual times, Shul’s weekly times, Hours, Kosher
  list, Hospital contacts, Anything else; the two shul ones are one since
  Oct 20, above), which place (only places that
  have what it reads: shuls with davening times, places with hours), and
  where it's read (a page or an email address, checked against the
  choice: weekly times only by email). Then it says in a sentence what
  will happen. `src/lib/watchPurposes.ts` holds the list; the server
  checks the same rules.
- **The list is grouped in the same words**, each row led by the place,
  with where it's read from, what it last found, and a pill (Working, Not
  working, To link, Paused…). Tapping a row opens what it does and its
  buttons. A summary line says how many watches and how many need you.
- **Eruv status moved here from the Eruvim tab**, first group: its page or
  email, an email it couldn't read (with It says up / down), Check now,
  Stop reading, and "Add its source" for one with none. The Eruvim tab now
  only says where the status is read from and links here.
- **Deviations from the drawing:** "Mikvah hours" is "Hours" (any place
  with hours, no category-specific code). Menus aren't offered in Add,
  since they're added on their own for each menu link (and, since Oct 20,
  a new link typed in an add or edit is read for its dishes there and
  then). No Name field.
- Not checked in a browser: the local admin sign-in was refused to this
  session, so it was checked by its tests only (35 fail against the old
  code).

## Done Oct 19: faster PR checks (#335, merged)

- **A PR goes green in about half the time** (the user, Oct 19: "PRs are
  taking a really long time"). It took ~20 minutes: everything waited for
  lint, typecheck and the unit tests (~4.5 min), then the end-to-end suite
  ran alone for ~10 minutes, one test at a time. Now every job starts at
  once and the end-to-end suite runs on four runners side by side, each
  still one test at a time. `src/test/ciWorkflow.test.ts` keeps it that
  way. Measured on #335's own run: every shard done 9 minutes after the
  start (lint/unit 4.3 min, the slowest shard 4.8 min after it). A shard
  re-run (2/4 there) adds its own ~3 minutes.

## Done Oct 19 (#333, merged)

- **A watch on a listing's own page** (from the parent session's brief,
  Oct 19): a shul's page of davening times, or a mikvah's page of hours,
  tied to its listing on the Watches tab (a tick box when adding; group
  "Shul and mikvah pages"). Read every morning; only when the page's words
  change does the AI read it (sharing the menu watches' 3 reads a run),
  and what differs goes to the queue as "Their website (automated)", noted
  "From their website, changed <date>", with the page beside it. Agreeing
  never dates the listing (changed Oct 23: it does now); the same suggestion is never filed twice; a
  listing with anything in the queue waits. Shuls use the schedule reader
  (usual times only, never one week's); mikvahs the any-field reader, hours
  only. What the live dry run taught it: a page's menus are dropped before
  reading; a time comes off only where the page gives that tefillah that
  day (Society Hill's Monday-minyan page); a time the listing already has
  that day isn't new, whatever its season or the name the AI gives it
  (Mekor's page gives both seasons); and the schedule reader now takes
  "around 15 minutes before sunset", "candle-lighting", "10 am", and a time
  given twice as one, which helps the paste box too.

## Done Oct 19, after #331 (merged in #332)

- **The usual times close the way they open** (the user, Oct 19: tapping
  anywhere opened them, only the arrow closed them). Opened, their whole
  top, title and "Not this week" line, folds them again.
- **This week's times keep the WhatsApp group.** A newsletter gives the
  times, not the group; each of the week's minyanim now takes the group of
  the usual minyan it stands in for (the same tefillah on that weekday,
  either season), in the week's box and on the Minyanim list.
- **The Minyanim list says "This week's times"** for a week that goes by
  its dates. It said "Shabbat Schedule times" on Mekor's weekday minyanim:
  that week was approved before weeks were named by their dates.
- **Why dates hadn't moved yet:** the dating went live with #331's deploy
  (Oct 19, 17:10 UTC), after that day's 07:00 run. Refuah agrees with five
  hospitals today, so they read "Confirmed by Refuah, Oct 20" after the
  next run; Penn Presbyterian and Pennsylvania Hospital have nothing on
  Refuah and keep theirs. The 20 places dated "Keystone-K's list" (older
  approvals) become "Keystone-K" as the watch dates them.

## Done Oct 19 (#331, merged)

- **A shul's week of newsletter times** (the user, Oct 19):
  - The usual box this week replaces folds **back** after it's opened
    (an up chevron beside its title).
  - Opened, it's a grey, dashed box with its times faded: still readable,
    plainly not this week's. The line saying why, and its Confirmed footer,
    stay at full strength.
  - "This week's schedule" ends in the usual "Confirmed by …, date" line
    with ✎ Edit, instead of "Posted Mon … Update their times".
  - That Edit opens this week's times in the same editor as the usual
    boxes, offering only the days the week covers. A changed row applies to
    that week's matching dates; the usual times aren't touched, and the
    queue shows the change like any other schedule edit.
- **Mekor's newsletter week** (the user, Oct 19: "it read the email as all
  for shabbos schedule"). The reading was right: one week, Sun Oct 18 to
  Friday night, weekday times and all. Two things around it were wrong:
  - It was named for the email's first heading, "Shabbat Schedule". A
    week's heading now names it only when the week is just a Shabbos;
    anything longer goes by its dates ("Oct 18–23"), when it's read and
    when it's shown, so the live post reads right with no data change.
  - Its Friday night folded the usual Shabbos times away, greyed, though
    Shabbos morning's still held. They fold now only for a week with
    Shabbos's own times.
  - One week per email, not a Shabbos post and a weekday post: decided.
- **A watch that agrees dates the listing** (the user, Oct 19: "I'm not
  seeing updated confirmations"). Both daily jobs were running; nothing
  dated a listing but an approved suggestion, so agreement, the usual
  case, left the date at the last approval. Now Keystone-K's list,
  Mekor's list (once its live watch has the user's yes, 6b) and a
  hospital's Refuah page date each listing they agree
  with ("Confirmed by Keystone-K, Oct 20"), daily (`sourceConfirm.ts`).
  Not a hospital Refuah has nothing for, and not a listing with a
  suggestion outstanding or rejected. Live from the first daily run after
  this is deployed (07:00 UTC); no migration.
- **Google's date is when its hours were last read** (decided, not
  changed): every night asks only whether a place is still open; hours,
  phone and website are re-read once a week, a seventh of the places each
  night (Sep 29, for the Google bill). Most places were read on Oct 17,
  so "Checked with Google, Oct 17" moves on, place by place, by Oct 24.
  The trust sheet said every source was read again every day; it says
  "Read again every day, hours every week." now (the user's yes, Oct 19),
  and "every week" alone when Google is the only source listed.
- **The daily test-project job keeps going once a watch dates a
  listing.** That job runs the watches outside Next, where refreshing the
  site's cache throws; the dates are written first, and the refresh is
  now skipped there with a note in the log.

## Done Oct 18 (on `redesign/oct18-fixes`, not merged)

- **Coming back to the app no longer slows the next tap** (the user: taps
  took seconds after switching apps, scrolling didn't). Coming back used to
  re-render the whole page on the server every time, and a tap made while
  that was out waited for it. Now the tab asks `/api/content-version`
  first and re-renders only when something changed.
- **A confirmed box stays confirmed** when the listing is closed and
  opened again in the same tab (the page's own copy catches up later).
- **Phone home:** no Hebrew date over Right now ("Right now · Sunday");
  examples under the search box lead with everyday things and things
  people wouldn't think to ask (Challah, Shabbos-friendly hotel, Young
  professionals, Ice cream, Kosher wine); chalav yisroel milk is gone. A
  search that lands on its places without a sentence counts as a good
  example now, which is what let the hotel and young-professionals ones in.
- **Trust sheet:** "Read again every day." without the eruv's Friday
  rhythm, which stays on the Eruv page.
- **Northeast and Elkins Park have their map lines on the live site**
  (the user's yes, Oct 18: "not seeing two of the eruvs on the map").
  They had been set up on the dev database only; their map links, lines,
  approval, Northeast's colour and Elkins Park's left-out directions were
  copied to live (backup in that session's scratchpad). The map reads them
  through `/api/eruv/maps`, which the CDN keeps for an hour, so they show
  within the hour with no admin save.
- **Lower Merion:** Sunday to Thursday, last Friday's post shows as "Up
  last Shabbos" in grey instead of an amber "Not posted yet this week"
  (Friday and Shabbos are unchanged). A read that gets no answer is tried
  once more straight away (live failed one on Oct 17, twice).
- **The Watches tab is grouped** (the user, Oct 18: "it's getting big and
  there are groupings to be had"): Kosher lists (Keystone-K, Mekor), Shul
  newsletters, Hospitals on Refuah, Menus, Other pages, always in that
  order (`src/lib/watchGroups.ts`). Each heading gives the count and what
  needs doing ("1 to link", "2 not working", "1 paused"). A group of more
  than four starts closed but still shows anything not working or waiting
  to be linked, and a row just linked or paused stays where it was. The
  per-watch buttons are unchanged. Still open: each menu row repeats the
  same paragraph, and on a phone a row's words squeeze into a narrow
  column beside its buttons (both were there before the grouping).

## Done Oct 17

- **The hospitals' Refuah watches are on the live site** (Oct 18, with
  the user's yes): seven website watches on `refuah.com/hospitals/<id>`,
  each tied to its live listing, copied from the test project's. The dry
  run found all seven matching Refuah, so the first run files nothing.
  Penn Presbyterian and Pennsylvania Hospital have nothing on Refuah yet.
- **Every date line says who gave it, with a verb** (the user, Oct 18).
  A person (a visitor's Yes, any approved edit, an admin's own):
  "Confirmed by community, Oct 17" (`details.confirmedBy`; a box's own
  date is always a visitor's; a Yes on the whole listing needs migration
  083). An authority: "Confirmed by Keystone-K, Oct 12", "Confirmed by
  Refuah" (`details.confirmedFrom`). Google, which isn't the source of
  truth for anything: "Checked with Google, Aug 28" (its own line, and an
  approved Google change). Plain "Confirmed" only on dates nothing records
  the giver of: the Oct 17 bulk stamp and the Aug 20 batch.
  **Retroactive, done:** dev (9) and live (24, the user's yes Oct 18: the
  listings whose date is an approved edit, the menus sent Oct 17–18;
  backup in that session's scratchpad). Live has no Keystone-K or
  Google-dated approvals to relabel. Live shows the new words once PR #324
  is merged and deployed.

- **A food place's menu link can be suggested.** Edit listing → Main dishes
  has a "Menu link" box (food places only; a grocery's items have none). The
  queue and the admin email show it as "Menu link", and approving it sets
  "Full menu". The Main dishes tab's Read starts from it, and falls back to
  the website.

- **Shorter search hint, live:** `site_settings.search_placeholder` is "Ask:
  challah, pizza open now" on both databases (the user's yes, Oct 17; was
  "Search — kosher food, mikvah, shuls, schools…"). The live site shows it
  after its cache refreshes: any save in Admin, or by itself within a day.
- **Every dated line says where it came from.** An approved change from a
  named outside source (Keystone-K's list, Refuah) dates the listing "From
  Keystone-K's list, Oct 12" (`details.confirmedFrom`); a person's later
  confirmation is "Confirmed" again. Eruv lines: "From centercityeruv.com,
  1:25 PM". Google keeps its own line. Changes approved before Oct 17 still
  say "Confirmed".
- **Refuah watch.** Refuah's pages build in the browser, so the watch reads
  the public data service the page calls (`hospitals:getWithReferences`).
  If Refuah renames that, the watch shows as not working and the admin is
  emailed; nothing wrong is filed.
- **The preview's watches run daily** (the user, Oct 17: watches yes,
  Google's check no, since it costs Places calls).
  `.github/workflows/test-watches.yml` runs `scripts/run-test-watches.mts`
  against the test database at 07:30 UTC: Keystone-K's list and the Refuah
  pages, no Google calls, no emails. GitHub runs schedules only from
  `main`, so the daily run starts with the merge. Until then the preview's
  trust sheet names Keystone-K until about Oct 24 (run by hand Oct 17), and
  Google's line goes when its Oct 17 run is a week old; Google's check on
  the preview stays a by-hand thing. A new place on Keystone-K's list is
  filed there saying "Google wasn't asked whether it's still open".
- **Maps key in CI:** repo secrets `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` and
  `_MAP_ID`, passed to the e2e and prod-smoke builds.

## Moved Nov 21, second pass

## The branch (finished part)

- ~~`e2e/saved.spec.ts` missing its Saved chip in CI~~ Found Nov 16 (third
  time, PR #388): Google refused the key on localhost and threw inside the
  Map page's pin redraw, which replaced the whole page with the error
  screen. Fixed: `MapBoundary` keeps a broken map in its own box on the Map
  page too, as on the category page. A real visitor whose map Google
  refuses now keeps the search, chips and list.
- ~~Dev's pretend Riverton community~~ Deleted Nov 20 (the user's yes),
  with philly's old `Cache Round-trip Seed` category and section.

**Nov 16, after #387 merged (on `redesign/speed-targets`):** speed
targets agreed and written down in `docs/speed-targets.md` (≤0.1s to a
visible response, ≤1s to the answer on a phone, Core Web Vitals at p75).
The first tap on a place on a phone no longer slides up an empty sheet:
its code loads once a category page is idle (`src/lib/preloadable.tsx`),
checked by `e2e/first-tap.spec.ts`. PR builds made faster
Nov 20 (PR 401): 10–13 min down to 5.6, see "The speed and scale sweep".

- Fixed: the Activity page slid sideways on a phone (a join link or long
  minyan line had nowhere to wrap; 421px on a 375px phone, live). Rows wrap.
- Fixed: the phone's "Kept up by the community" card was cut off with "…".
  It says the count only now ("· 158 places"); "every listing dated" and
  "checked with Google" are in the sheet it opens.
- Fixed: Feedback's Send has no paper-plane icon ("No emoji for send").
- The computer home's map photo: production lacked migration 095; the user
  ran it and set the photo, then it was copied to production's own storage
  (it pointed at dev's). The live home shows the copy once its cache
  refreshes (any Site tab save does it).
- Done: About and Privacy's new text copied from dev to live (the user's
  yes, Nov 16), refreshed by a Pages tab save; the live home shows the map
  photo from production's storage since the same save.
- Fixed: Activity says "A visitor updated Mei Shalva" for a visitor's edit
  (the user: "we can say visitor updated"). An admin's own edit and the
  checks' ("… (automated)") still say "Mei Shalva updated" (activity.ts
  `editedBy`, read from each edit's submission).
- Fixed: a search for a name several places share ("Rita's", five of
  them) listed three in alphabetical-tie order, the 1.2 mi one last and
  the 0.8 mi one not at all. Equal matches now come nearest first
  (`namedListings`, from the visitor or the community's centre).
- You has its own search (the user's yes after canvas "Search on You",
  boards 1-4 and 2b, Nov 16): a box under the title, "Find a place or a
  search to save" ("Find more to save" once something is), with the
  home's lines under it. Each line's bookmark is 2b's bigger round one
  (SaveButton `round`): a tinted circle, solid blue once saved. The line
  itself still opens what it names, and Enter goes to the first. On a
  computer the box sits on the photo, as a category page's does.
  Not drawn but built: "Nothing in the guide for "…"" when nothing matches.
  Fixed the same day (the user, a computer at phone width): a click away
  left You's results open. Now a tap or click away closes them as the
  home's do, opening nothing, and Escape too (useCloseOnTapAway, shared
  with the home's HeroHeading). And on a computer the Places heading
  started inside the photo, half hidden (36px under the box where the
  photo has 45); now what's saved starts 32px below the photo.
- Fixed Nov 16 (the user, on a phone): search "what time is mincha
  today", open Minyanim by time, tap the header's ‹, and Synagogues
  showed for a moment before the view came back. A minyan question in
  the box over the shuls opens the view after 0.7s, and the question was
  still there. Now leaving the view keeps it left for those words; new
  words or Enter ask again. The ‹ still goes to Synagogues, not home.
- CI, Nov 16 (PR 389): admin-write's category-open test picked the
  alphabetically first category, which was `cache-roundtrip-seed`, the
  fixture the cache suite renames while both run against the test
  project. It now skips other suites' fixtures (`e2e-…`,
  `cache-roundtrip…`).
- CI, Nov 16 (PR 389, next run): moderation's Reject test failed on
  "Rejecting…" at expect's 5s default on a slow runner (4.1 min vs 2.7).
  The approve test got 15s for the same thing on Nov 3; the reject,
  edited-approve and History waits never did. All four have 15s now.
  - Cause: every save on a place read all 13 watch jobs again and showed
    "Saving…" until the last came back (4.4s for one menu Accept on a
    laptop, over 5s in CI). Now a save waits only for the jobs its writes
    reach (`jobsChangedBy`), and the rest are read behind it. Turning a
    job off or on updates the remembered list at once (`noteJobSwitched`).
  - Places opened with its own read queued behind those 13 (the browser
    opens six connections to an HTTP/1.1 server, as in the tests). It now
    reads the jobs after its list is in, as To do already did.
  - A place's own screen showed nothing until all 13 were in, two or three
    rounds of reads on those six connections, and main-dishes' `openPlace`
    failed on it. Now every job comes in ONE request
    (`/api/admin/watches/jobs`, the 13 routes run side by side on the
    server; `?only=` for a save's). Unit tests answer it from each job's
    own route (`src/test/fetchJobsByRoute.ts`, mocked in vitest.setup.ts).
  - Turning a job back on could still show it off: a jobs read asked
    before the switch landed after it with the old list (job-off, once in
    two runs). A read from before a switch no longer sets which jobs are
    off, and every open screen takes the switch too.
  - CI's unit run failed on a timer left by `useScreenHistory` (a move's
    wait for its address) firing after a test's page was gone; it stops
    when there's no page now.
  - Every admin route checked the sign-in with Supabase on its own, so one
    jobs read made 14 checks; requests carrying the same token now share
    the check under way (adminAuth's `checking`), dropped once answered.
  - main-dishes' `openPlace` reloaded every 3s, so a load over 3s on a busy
    runner was thrown away and restarted until the test gave up. Each try
    now waits for the screen to finish loading (expect's 5s), then looks.
  - Closed Nov 17: `category-open.spec.ts` failed 2 of 8 full admin-write
    runs on Nov 16, then on main's CI and PR 392's (Cemetery each time).
    A test bug, not the site's: it clicked once the prefetch's *headers*
    arrived, but Next uses a prefetched route only once it has read and
    stored the whole thing (`EntryStatus.Fulfilled`,
    `segment-cache/navigation.js`); one still arriving counts as none. On a
    cold CI server the route rendered in 132ms and the click landed 64ms
    in. The test now marks in the page when the router has read the body
    and clicks a task after. Holding the body back 1.5s after the headers:
    old test 5 of 5 red, new 5 of 5 green. Also: the site's CSP refuses
    `waitForFunction`'s string eval, so it can never see a page flag; poll
    `page.evaluate` instead.
  - Closed Nov 18: `community-editor.spec.ts:61` (a new community's page
    404'd straight after Create), 1 run in 4 with two workers. Expiring the
    community list wasn't enough: Next hands a `use cache` read the result
    of a fill another request already started, without checking whether it
    began before the invalidation (`use-cache-wrapper.js`, "joining pending
    cross-request invocation"; 468 joins in one local run). A fill begun
    before the insert answered after the expiry. The create route now reads
    the list until it holds the new slug (two reads at most, five allowed)
    before answering. A real bug for an admin too, not just the test. Unit
    test red against the old code; the race itself didn't reproduce on
    demand (25/25 before and after locally).
  - The combined jobs read made 105 database requests, about 65 of them
    the same read again (the admin list 14 times, the watch list 14, the
    categories 12, each job's runs 3). Inside it, an identical read is now
    made once and shared (`src/lib/supabase/sharedReads.ts`, GETs only,
    one request's lifetime): 42 requests, median 1.36s to 1.07s with two
    at once, worst of 30 2.4s to 1.45s. Measured, not the cause of the
    open item below: Places' own read was 0.41s either way.
  - CI's unit run failed once on To do's "1 of 3": the test's three places
    were dated by the clock, which sometimes ticked between them and
    reordered the newest-first list. Fixed in the test (fixed dates).
- Phone header titles are bigger (the user's OK, Nov 16: "be aware of long
  names"): 22px bold when it fits, stepping down to 19, 17, 15px, then two
  lines, measured against the room beside it (`FitTitle`). The phone row's
  gap is 12px now (it kept the computer's 40px). On a 320px phone "Philly
  Jewish Guide" is 15px and "Candle Lighting & Zmanim" two lines; on 375px
  19px and 15px. The computer header is unchanged.
  `e2e/header-title.spec.ts`.
- A tab's own page names itself in the phone header (the user's OK,
  Nov 16): You, Activity, Browse (and Feedback, when it's a tab) show
  the tab bar's word for them
  beside the logo, with no Back (useSetTabHeader); the page starts with
  its content, its own h1 kept for a screen reader. A chevron is what
  says a page is a step down, so a category, a listing, About, and
  Feedback when it isn't a tab keep "‹ title". Home keeps the site's name. A computer keeps
  the site's name everywhere. With several communities the header's name
  is the switcher, so it stays the community's name on a tab page too.
  The Map tab hides the header on a phone, as before.
- Built: a Map button first in a category's list row on a phone, then
  Filters and Sort, on one line down to 360 wide. It opens the real Map
  tab on that category, its search and filters carried. Shown in both of
  Synagogues' views. Where a category has no map (no addresses), no
  button. A computer is unchanged (the map is beside the list).
  **Changes two earlier decisions:** the list's count ("71 listings",
  Sep 28) is off the row on a phone (a group's name, "Open now · 57",
  moves under the buttons instead); and a category's own Map link is back
  on phones (it was removed when the tab bar was thought enough). (Sort's
  choice alone, the order and the 10px sides changed Nov 17, below.) The row
  doesn't stick. `e2e/phone-map-row.spec.ts` measures the line at 360.
- Built: arrived from a category, the Map tab's phone search bar has a
  round ‹ before it, back to the category as it was (the browser's Back;
  a link opened on its own goes to the category). `?from=` in the map's
  address says where from, and survives the map's own address writes.
  Opened as a tab, no ‹.
- Fixed: a map link to one place (`?place=`) opened on the whole city
  with the place lost among the pins. Fitting every pin started together
  with the place's own framing and won; now a picked place frames itself.
  Checked by eye only: the camera needs Google's map, which refuses the
  key on CI's localhost (`shouldLeaveToSelection` is unit-tested).
- Fixed with it: a map opened on one place framed it, then "nudged" the
  pin to the strip's middle before the pin was drawn, read its box as the
  screen's corner, and moved the map 251px the wrong way, the place behind
  its sheet. The nudge now skips an undrawn pin; the place lands a little
  low in the strip, but in view. And the Map tab's ‹ with a place's sheet
  open closed only the sheet; it now goes back past the map's own entries
  (`mapBackSteps`), checked in `e2e/phone-map-row.spec.ts`.
- Fixed Nov 17 (the user, on the preview): the first listing's map tile
  opened its place, every later one opened the map on the first place
  again. The Map tab stays mounted behind other screens and restored the
  address's place once a mount; now once each time it shows. Checked in
  `e2e/phone-map-row.spec.ts` (Google's picture stood in for there).
- Changed Nov 17 (user OK'd, from a tester): the footer's "Spot something
  wrong or missing?" told every visitor the guide was likely wrong. Now
  "Know something we don't?" and "Tap Suggest an edit on any listing, or
  + Add for a new place. A person checks each one." (it used to name Edit
  and Report links that are gone). The bottom line's "please confirm
  details directly" stays, for now.
- Built Nov 17 (user OK'd; a friend's idea): Activity shows the nightly
  checks, canvas "Activity: the nightly checks" (6YK3gNdSPEZyhz3E1nYchS),
  boards W1/W3 (the row) and X4/X5 (the night's page). Each night is one
  quiet row in the timeline under its day, at the time it ran, not pinned:
  the site's logo on a small tile, "Validated · 132 against Google · 119
  against their own websites · 1 AM". It opens
  `/[community]/changes/validated/<date>`: a group per kind of check,
  every row a listing, the source only in the heading ("Hechsher, against
  the kosher agencies' lists"), four shown then "Show all". Only what was
  validated: what couldn't be read stays in the admin, a possible change
  is never mentioned. Validated means a check read the source and found
  it as we have it, whether or not the listing shows a date for it (the
  user, Nov 17: not the same thing): a box dated by `confirmFromSource`, a
  menu still naming the listing's dishes, an eruv website still showing
  its hotline or alerts link, or Google answering and matching. Each is
  noted per run by `validatedDuring.ts`; the ids go in `job_run.kinds`
  (`validated`, `contact`), no migration. The read-menus job's first
  reads count too when they agree (the Watches tab's Menus line already
  counts that job); one that differs waits on the Main dishes tab and
  never counts. Changes the Oct 2 rule that Activity shows
  only changes to the guide. Departures from the boards: Google is one
  group, "Open or closed, against Google" (most nights it checks status
  only); Menus are "Dishes, against their menus" and eruvs "Eruv
  hotlines and alerts, against their websites", both counted in "their
  own websites"; two more groups, "Phone and email" and "Details"; every night's page lists names
  (W2's counts-only older night is gone, since each run now keeps its
  ids); yesterday's night is titled "Validated yesterday". Rows appear
  only from the first runs after this deploys; no production write needed.
- Built (user OK'd, Nov 16): a category page come back to, by ‹ on the
  Map tab or the browser's Back, lights the tab it was first opened from
  (Home), not the Map tab just left. Opened anew from another tab, it still
  lights that tab (the Nov 4 rule). The Back flag lives in
  `src/lib/cameBack.ts`, loaded from the root layout like `backGuard.ts`:
  inside the tab bar's own module it heard the Back after the router had
  drawn the page. `e2e/phone-map-row.spec.ts` checks both ways back.
- Built Nov 17, the user's own call after the boards (rows I and J on the
  canvas): on a phone the row is Filters (with its symbol) · Map (a word
  only) · Sort Distance ▾ ("Sort" back on phones, and 8px between the
  buttons as on a computer, the user later that day). Sort stays at the
  end, where its menu opens. Map in
  the middle is a change from Nov 16 (first) and from this morning's build
  (alone at the right end, 99bc7b3a). The buttons and the Synagogue |
  Minyan switch are 12px a side on a phone ("a little ovaly"; 14px
  overflowed Synagogues at 360 by 10px), 14px on a computer. The computer
  is as it was before Nov 17. The order is one place in `ListHeading.tsx`.
  Map is wider than its word from 375 up, 20px a side ("more oval", the
  user later still); at 360 it stays 12px, because Synagogues' switch
  leaves it 4px. ~~The group isn't held to the right: Food's buttons start
  at the left, Synagogues' follow the switch (agreed).~~ Replaced later
  on Nov 17, below.
- Built Nov 17, the user's call ("always know that filter and map are on
  the left and then the right is either sort, toggle, or nothing"): on a
  phone, Filters · Map always start at the left, and the right edge holds
  what arranges the list: Sort, Synagogues' Synagogue | Minyan switch (in
  both views), or nothing. **Changes** the switch's place on a phone: it
  was first in the row, now last, at the right. The switch comes after
  the buttons in the page itself, so Tab and a screen reader meet it where
  it's seen. A computer is unchanged (count or switch at the left, buttons
  at the right). `e2e/phone-map-row.spec.ts` measures both sides at 360
  and 375.
- Built Nov 17, the user's pick after CI ("Smaller text below 390"):
  Synagogues' row ran 8px too wide at 360 and 375 in CI, whose Linux
  browser draws the text about 4% wider than a Mac, as Android does. Below
  390 wide the row's words (Filters, Map, Sort, the switch) are 13px
  instead of 14, and Map's wider padding starts at 390 instead of 375.
  **Changes** the row's text size on small phones; 390 and up and the
  computer are unchanged.
- Built Nov 17, boards A4/B4/D5 (canvas HDnTE69LPCKmyMHvUHjpGr): a listing
  whose main thing is its one link (WhatsApp groups, Networking, a
  cemetery with only a website; `mainThing` = `join`) opens with Join or
  Visit and Share as two pills under the name, then the box with who it's
  for and the link's date. On a phone the pills split the row two thirds
  and one; from 640 wide each is as wide as its words. The box loses its
  own Edit when it is the listing's only box and Edit listing is under it.
  **Changes** Oct 6's one box (Join was inside it, after the description)
  and Oct 10's Edit under every box, on these listings only.
  Same day, board B6: the pills are light (pale blue, Join and Share
  alike, a group's Join included), 40px tall and as wide as their words
  on every width: the solid ones felt "aggressive" and a full row closed
  the listing off. **Changes** a group's green Join (Oct 6) to blue.
  Then Edit listing is the filled blue pill on these listings too, as on
  every other (the user: "bring back the regular edit listing color"); it
  was outlined from Oct 6, beside the big filled Join. **Changes** that.
- Fixed Nov 17: Back from a listing's own page (`/philly/cemetery/<id>`
  on a phone) wrote the category's address with `replaceState`, handing
  it `window.history.state`. That state carries Next's `__NA` mark, and
  Next's patched `replaceState` passes such a call through as its own, so
  the router kept the listing's address and wrote it back on its next
  commit: about 1 run in 13 in `e2e/listing-detail.spec.ts:375`, and
  every time on coming back to the app (RefreshContentOnReturn's
  refresh), after which a reload reopened the closed listing.
  `closeOpenListing` now drops the mark, so Next moves its own address
  with no navigation. New test "keeps the category's address after Back,
  through a refresh": red 5 of 5 before, green 10 of 10 after; the old
  test 40 of 40 after.
- Fixed Nov 20 (CI on PR 400, Nov 19-20): `listing-detail.spec.ts:196`
  desktop, "the search stays put when a listing opens", read the search
  up to 6px low. The test's fault: a category screen arrives rising 6px
  (fadeIn, 180ms) and its "before" read landed mid-rise. It now waits for
  the arrival (`settled` in e2e/helpers.ts). Red 7 of 20 before, 0 of 20
  after. Found on the way, a real bug: on Windows and Linux, where the
  scrollbar takes room, the full-width bands (a category's photo, the
  computer home's hero and map, the map page's band) were `100vw` wide,
  so they ran under the scrollbar, lost half its width off the left, and
  made the page 8px wider than the window. They take the scrollbar off
  now (`bleed-x` / `w-page`, sized in `cqw` with <html> as the page's
  container; first by a script measuring the scrollbar, which on CI read
  0px on a category page and left it 8px too wide again).
  New `e2e/full-bleed.spec.ts`: red 6 of 6 on the old bands, 20 of 20 on
  the new.

Board R3 (Nov 14, built): the phone's category tiles are the picture with
the name under it in dark text (as J2), no longer white words on a
darkened photo, so they don't read as more of Right now's photo rows. The
Kept up card stays a card above the search, chevron and all (decided Nov
14: it's how people find out they can trust the site, and opening it shows
how everything is checked).

  - **Overnight (V3):** a row says "Opens Wed 6 AM · Nothing open now ·
    first: HipCityVeg" and opens the category, instead of the card going.
  - The next-minyan row shows no distance (Right now measures from the
    map's centre when the visitor hasn't said where they are).
  - **Where the admin chooses: boards V4/V4b, approved and built Nov 15.**
    Home page › Cards under the search is names only. Right Now and Map
    end in what they're set to ("Food, Grocery", "Photo") and a chevron,
    and open a screen of their own (`?card=rightNow`, `?card=map`) with
    Back, and "Take off the page" in place of the ×. Right Now's screen:
    the categories that can answer (two at most) and Shabbos shopping's
    items (× and + Add; before this they could only be changed in the
    held-back Today home's box). Map's screen: its photo, moved off the
    list. On Phone, a box "Under the search" opens the same Right Now
    screen (the phone home always has Right now), with nothing to take
    off. **Changed from Nov 4:** "each card is a handle, its name and an
    ×: nothing opens" now holds for every card but these two.
  - Left off the board: the grips on the chosen categories (V4b) for
    reordering them. The chosen are listed first, in the order they were
    ticked; untick and tick again to swap.
  - **W1 and W2, built Nov 15 (the user: "fix 1, you can fix 2").**
    W1: Right Now's screen spells out each part of the week. "Saturday
    night to Thursday" (was "On a weekday") with the picks; "Friday, until
    candles" (Erev Yom Tov the same): candle lighting with the eruv, and
    Shabbos shopping's items; "Candles to havdalah" (Yom Tov the same):
    candle lighting with the eruv, nothing open, nothing to buy, nothing to
    set. W2:
    the computer's Explore by Category has no white box; its tiles stand
    on the grey page under the heading, as the phone's do (M1). A tile
    with no picture is white rather than grey, which read as a hole on
    the grey. The other cards keep their boxes. W3a/W3b (the phone two
    per row) were drawn only; the user: leave them.
  - **Three follow-ups, built Nov 15.** Explore's "All categories" tile
    appears only from 16 cards, so 15 all show (it used to hide one card
    behind a button in its own spot). The computer's Right now cards lift
    on hover like the home's other cards, no grey outline (they're
    photos). And the preview shows another day: clicking (or tabbing to)
    a part of the week on Right Now's screen shows that day in the
    preview beside it, with a blue edge on the part and a "Showing
    Friday ×" chip above the preview; the day stays while the admin is
    on Home page, back on the card list included, until × ("Back to
    now"). No switch on the preview (the user: clicking a section is
    enough). It's viewing only, never saved or in the address. How:
    the preview's clock moves (previewDay.ts: Friday 3 hours before
    candles, Shabbos 3 hours before havdalah, a weekday 3 days before
    candles), so the candles card and Shabbos shopping are right, but a
    weekday's Next minyan row still reads today's schedule.
  - **W2c, built Nov 15: a thin outline round each Explore picture.**
    The home cards' grey line round each picture (All categories too),
    the name outside it; the pointer anywhere on the tile turns it blue
    and lifts the picture, as the other cards do (the user: "the same
    light up blue and pop out"). W2b (one outline round the whole
    section) was drawn only and not picked.
  - **W4d, built Nov 15: the computer's Right now cards are white.** Under
    the outlined photo tiles, two more photo cards read as more tiles
    (the user: "too much pictures right next to each other"). Each card
    is now white with the home cards' outline and hover, its category's
    picture a band down the left quarter, the answer dark on the white
    beside it; a category with no picture shows its line glyph in the
    band, as its tile does. The phone keeps its photo rows (no hero photo
    there, so they're the colour at the top). Drawn and not picked: W4
    and W4b (the line icon in a blue square), W4c (a photo square). The
    phone with the same card was drawn (W4e) beside today's; the user
    chose to keep today's photo rows (decided Nov 15).
  - **W8 BUILT Nov 15**: Open now on the computer drawn like the cards at
    the bottom (the user: "more of the same pictures when we just passed a
    row or two of pictures"): white, no photo, the category as a small grey
    label, the answer big, a blue button ("See what's open"; "See all
    times" for a minyan, "See the eruv"). Replaces W4d's photo band. The
    phone keeps its photo rows.
  - **W9 BUILT Nov 15**: What changed shows each place's own picture,
    whole on a small white tile (most are logos; filling a square cut wide
    ones), and the category's icon where a place has none (118 of dev's
    151 places have one). Board on the canvas, row "What changed".
  - **Computer category pages (Nov 15)**: 44px of photo under the search
    box, as above the count; it was 22 and the box sat on the photo's
    edge. The photo is 262px (was 240); the list and map stay where they
    were under it.
  - **W10 A BUILT Nov 15**: a listing opened on a computer category page
    keeps the photo, the title and the search where the list has them;
    only the column under them changes, so nothing moves on the click (the
    user: without the photo it "feels a bit weird"). Clicking into the
    search goes back to the list. The way back reads "‹ All 71 places",
    across from "2 of 71", since the title is right above it.
  - **Eruv and Candle Lighting on the photo header (Nov 15)** (the user:
    they "still have the old layout on desktop"): both had the coloured
    banner with an icon; they now have the category pages' photo, with the
    title on it ("5 eruvim" above Eruv Information; the location under
    Candle Lighting & Zmanim). An opened eruv keeps it, as a listing does,
    and its way back reads "‹ All 5 eruvim". Phones unchanged.
    - **What changed:** the photo's count is the 30 days the page lists
      ("68 changes in the last 30 days"), and the explaining paragraph is
      gone. On a computer the days sit in one white box, with "Know a
      place we're missing? / Suggest a listing" beside it. On a phone the
      count is the line under the title, and each day's changes are in a
      white box under its heading on the grey.
    - **You:** the photo says "5 places · 1 search". Saved places and
      searches are cards, three across, with 56px pictures. An empty You
      on a computer shows three dashed outlines. On both phone and
      computer the empty state says "Save a place or a search to keep it
      here."
    - **About and Privacy:** on a computer the text is in one white card
      (at most 760px) under the photo, lined up with the title.
      Privacy's "Last updated" is the card's first line. Phones are
      unchanged, and Feedback stays plain.
    - The text stays admin-edited in the Pages tab. The layout comes from
      its shape (`src/lib/pageSections.ts`): the text before the first
      heading is the lead, each heading is a section, and a list whose
      every item opens in bold becomes named points with an icon matched
      from their words.
    - About: the count and title on the photo, the mission large, The
      problem beside What the guide does, Who it's for and What sets it
      apart as cards (one box of rows on a phone), Who runs it beside Ways
      to help (Tell us; Help run the guide and Start a guide for your
      community email the address the text gives).
    - Privacy: the short version as icon rows, then the details. On a
      computer a contents list beside them marks the one being read; on a
      phone they are rows that open one at a time.
    - **Fixed Nov 15: the bottom of both pages ran under the phone's tab
      bar** (the user: "getting cut off at the bottom"). They had a flat
      48px under them, as the old pages did; now the bar's clearance plus
      a small gap, like Feedback and the other tab screens.
    - "Know something we don't?" first, About's card word for word, which
      opens the + Add box. On a phone it sits above the form; on a computer
      to its right, under "About a place"
      (`src/components/pages/TellUsCard.tsx`).
    - The form: "Your note" and "Email, for a reply", no "(optional …)"
      and no star; 16px fields; a tall Send with an icon, pale until
      there's a note; "Read by the people who run the guide. Privacy".
      After sending, a check, "Thanks, it's sent", the admin's thank-you
      words and Send another.
    - **A change to an earlier decision:** Feedback kept plain on a
      computer (Nov 15). It now has the photo header, like About.
    - **"Add it to the guide" (the user, Nov 16: open + Add, not
      Feedback).** Checking found the board's question was out of date: no
      search has linked to Feedback since Oct 10 (3fe02e6d left "Ask in a
      WhatsApp group" as the nothing-found card's only action). Feedback's
      leftover `?about=` prefill is removed. Bringing a + Add button back
      to the nothing-found card would undo the Oct 10 decision; **decided
      Nov 16: leave it** ("Ask in a WhatsApp group" stays the only action).
    - **Feedback is a page on a computer too (the user, Nov 16: "let's do
      full page").** A change to an earlier decision: the footer's "Send a
      note" and the header's Feedback opened a dialog over the page being
      read; both now link to `/[community]/feedback`, the same page a phone
      has, so Back and a reload work and there's one form, not two. Before
      this, no visible link on a computer reached the page at all. The
      dialog and its drawn one-surface redesign (board, Nov 16) are gone.
      A note still doesn't record which page it was written on; adding that
      was offered, not asked for.
  - **Fixed Nov 16: "Kept up by the community" said twice on the computer
    home** (the user). The trust band near the top says it; the "Know a
    place we're missing?" card at the bottom had it as its eyebrow too. The
    card's eyebrow is now "Add or fix a place" (the user's yes, Nov 16),
    matching Stay in the Loop's "Email updates" beside it, here and on
    What changed's side card.
  - **Feedback's fields are white** (the user, Nov 16: grey "makes me
    think I can't click on it"). A change to the Nov 15 board, which drew
    them grey until focused. Send stays pale until there's a note. The
    admin preview matches.
  - **Fixed Nov 16: Escape didn't close the Add a listing picker** (from
    "Suggest a listing" on the computer home). Found while looking at it.
  - **Photos in the Add a listing picker (the user, Nov 16: "Add photos
    first").** A change to the Nov 14 decision (names only): each name has
    its home tile's photo beside it, 40px, the same picture the tile uses
    (so Food's banner picture too), or the tile's plain tint where a
    category has none. Still no icons or emoji.
  - **Fixed Nov 16: Delete this page could undo itself** (CI on PR 387).
    Going back to a category page you had open before a save brought back
    its old screen (Next keeps it, hidden), and when the list arrived it
    started the page over, throwing away a Delete already asked (or
    anything begun). It now takes the newest list before it draws.
  - **Fixed Nov 15: a solid circle under the selected map pin** (a
    visitor's phone, sent by the user). It was the pin's pulsing halo with
    Reduce Motion on: the site cuts animations short there, and the halo's
    resting look was a solid disc. Both looping rings (the halo, and the
    pulse around your own dot) now rest invisible. Phones without Reduce
    Motion look the same as before.
  - **Fixed Nov 15: the "flaky" offline test was a test bug.**
    `e2e/offline.spec.ts`'s wait for the service worker never waited
    (an async `waitForFunction` predicate, which Playwright doesn't
    await), so its reload raced the worker's install and the page never
    became controlled. The worker itself was fine. Now 161/161 under
    load; a unit check stops the same mistake in any suite.
  - **Fixed Nov 15: a saved restaurant on You said "No davening times
    listed"**. Food has a minyanim field (for restaurants that host one),
    and You treated every place in such a category as a shul. It now asks
    whether the place itself lists minyanim, as the category page does,
    and otherwise says whether it's open. Same on the held-back Today's
    Pinned block.
  - **Done Nov 15 (the user's yes): emails arrive in the community's
    name**, "Philly Jewish Guide" <notifications@…> instead of the bare
    address. `sendEmail` takes the community the email is about and puts
    its name (`community.name`) on the sender; the two sign-in links have
    none and get the default community's. Nothing to change on live:
    `RESEND_FROM` stays the bare address (one set as `Name <address>`
    is left as it is). `email.test.ts` also fails if a new send doesn't
    name its community. Shows on live once the branch merges.
  - **Done Nov 15 (the user's yes): a listing opened on a computer has
    no category photo above it.** It was a 132px strip of the category's
    picture with nothing on it, pushing the listing and the map down; now
    they start under the header, as on any other page. The category page
    itself keeps its 240px photo. `GenericDirectory.test.tsx`, red on the
    old band.
  - Three e2e tests were stale after U1 and the Nov 14 footer move (CI
    hadn't run e2e on this branch since the last PR): budgets' computer
    check waited for the Next minyan card (skips now where Right now took
    its place), phone-home said a computer has no Right now (it has its
    own, `data-wide`), mobile held the footer words 45-75px over the tab
    bar (16-40 now; they sit ~25px over it).

Nov 14, later, the user's yes to both:
- Fixed Nov 17 (the user: WhatsApp Groups on a computer, narrowed to a
  phone and widened again, "the search bar gets weird"): the category
  page's search bar stayed in its docked look (white box, border, shadow)
  on an unscrolled page. Crossing the phone/computer line remounts its
  scroll marker and the docked check kept watching the old one.
  `e2e/category-controls-resize.spec.ts`, red 3/3 before.
- **The Kept up card is one line**, as tall as the search box (48px; it
  was 59px on two lines, the bigger box on the page): "Kept up by the
  community · 149 places", still a card with its chevron. A longer trust
  line ("· every listing dated") is cut off with "…" on a narrow phone;
  the sheet it opens says it all.
- **Fixed: a gap under the footer in Safari** (none in the app added to
  the home screen). Every phone screen over the tab bar left a flat 96px
  for a 58px bar, which only the home-screen app's 34px safe area filled.
  It is now the bar plus the safe area (`TAB_BAR_CLEARANCE`), on the home,
  category pages, Browse, What changed, Feedback and You. The Add button
  sits beside Feedback · About · Privacy at the bottom now, in Safari as
  it already did in the home-screen app.

## The health sweep (Nov 20; fix-first 1-8 merged in PR 403, Soon built in PRs 404–411, Later not started) (finished part)

Every Soon item is built, some in part (each says what's left). PR 404
(merged) took three; from 405 on, one PR per item, against main, each
stacked on the one before, so merging the last brings in all of them.
Every fix has a test that failed against the old code first; each
commit says how many. Nothing was written to live, and no migration was
run anywhere.

Built:

- [PR 404](https://github.com/Jewish-Tribe-Guide/jewish-tribe-guide/pull/404)
  paged reads, hidden communities' API, reader spend: merged before
  this run.
- [PR 405](https://github.com/Jewish-Tribe-Guide/jewish-tribe-guide/pull/405)
  knip in CI (before this run): green.
- [PR 406](https://github.com/Jewish-Tribe-Guide/jewish-tribe-guide/pull/406)
  the two admin-write failures: green.
- [PR 407](https://github.com/Jewish-Tribe-Guide/jewish-tribe-guide/pull/407)
  security: 2 red, neither from its own change. `home-preview-spot:33`
  (a test race, fixed in 411) and e2e `listing-detail.spec.ts:537`
  on the computer (Request removal, then Back to the listing: the name
  wasn't there). Both passed on 408 and 409, which carry 407's code.
- [PR 408](https://github.com/Jewish-Tribe-Guide/jewish-tribe-guide/pull/408)
  migrations, the code side: green.
- [PR 409](https://github.com/Jewish-Tribe-Guide/jewish-tribe-guide/pull/409)
  dependencies: green.
- [PR 410](https://github.com/Jewish-Tribe-Guide/jewish-tribe-guide/pull/410)
  accessibility, the first two of four: 1 red, `home-preview-spot:33`
  again.
- [PR 411](https://github.com/Jewish-Tribe-Guide/jewish-tribe-guide/pull/411)
  small cleanup, and the `home-preview-spot` fix: green.
- Admin-write waits shorter than a busy test database, the shape 406
  fixed twice. `missed-searches:47` was one more (PR 417, Nov 21):
  Dismiss's row waits on the save, now 20s. Read Nov 21, from every
  admin-write failure in the last 60 CI runs: the rest were already
  fixed. `todo-scroll:95` (4 runs, all `claude/bands-and-search` on
  Nov 20) before 17d9b6a6 the same day; `main-dishes` and
  `moderation:189` have 15s waits since PR 400; `community-editor:61`
  once (404 on a new community, `claude/shul-listing`). Still open:
  `category-open:41` ("opens without asking the server" saw an RSC
  request), twice (`claude/next-round`, and the Sentry 11.14 Dependabot
  PR, where `category-editor:46` also found two Hours buttons).
  **Closed Nov 21 (a test bug):** both traces show the click while a
  prefetch was still arriving. Next fetches each row's outline
  (`/_tree`), but the page's content segment once, under whichever row
  asks first, shared by all; the test waited only for the clicked row's
  outline. It now waits until nothing under the list is arriving, for
  half a second. Couldn't be shown red locally: the local build fetched
  no shared segment at all (only outlines), so there was nothing to
  hold back. Passed 4 of 4.
4. Copy the Gmail script again from Newsletters into the guide's Gmail
   (live admin, Update the script, since Nov 21: a running script had
   no way to get the script again).
   Done Nov 21. An eruv email with no Authentication-Results header is
   now refused too (the user, Nov 21).

Surprises:

- Next keeps a screen you leave alive but asleep (`<Activity>`), so
  Watches came back from Add a watch as it was before a switch (406).
- The log's "Submission not found" was the test's own cleanup deleting a
  row mid-approve, not the cause.
- An eruv's status could be set by an email anyone could fake: the From
  line wasn't checked against Gmail's verdict (407).
- Since Nov 20 every suite hits the one test project at once, and waits
  that were enough before aren't.
- This Mac runs Node 26; CI and live run 24.
- Taking focus into dialogs made the form editor's preview (a picture of
  a form, under `inert`) steal the admin's typing. An existing unit test
  caught it (2 runs in 5) and it was fixed before pushing.
- A shul's "8am" was never its next minyan.
- `.env.example` held two real email addresses. It had never been
  committed, so they never reached the public repo.
- `home-preview-spot:33`, seen three times, was the test pressing Forward
  before the page's own step back had landed.
- The unit suite's 5s findBy wait (PR 405) equalled Vitest's 5s test
  budget, so a slow CI run failed at exactly 5000ms (main, Nov 21,
  ModerationQueue's "1 of 2"). Tests get 15s now, and
  `src/test/unitTimeouts.test.ts` holds the budget at twice the wait.
2. **Anyone can backdate or erase a listing's "Still right?" date**: the
   confirm route has no Turnstile and `unconfirm_*` takes the caller's
   `p_previous`. Cuts against "confirmed means a person confirmed it".
   **Built Nov 20**: the server reads the date before a Yes and hands the
   browser a signed note of it (`src/lib/confirmUndo.ts`, keyed off the
   service-role key, one listing and box, a day); the undo restores only
   what the note says and ignores dates from the browser. No migration.
   An undo from a tab opened before the deploy fails once ("couldn't
   save"). Route tests: 10 red against the old route.
5. **The community list caches its one-community fallback for days**
   after any Supabase error (checked, `listCommunities`). **Built
   Nov 20**: a failed read throws, so nothing is cached and the next
   request asks again; the config's community only for a missing or empty
   table. Red 2/2 against the old code.
7. **`Map.groupBy` takes down a shul listing on iOS before 17.4**
   (checked, `DaveningCard.tsx:396`), and the only error boundary is the
   root one, so the header goes too. **Built Nov 20**: a plain `groupBy`
   (`src/lib/groupBy.ts`); `browserSupport.test.ts` fails on any built-in
   past Safari 16.4 (Next's build target), red 1/1 against the old card.
   `[community]/error.tsx` shares the root's screen and keeps the header,
   Go home going to the community. Checked in a real browser with a page
   made to throw: header kept and Go home `/philly`; without it, no header
   and Go home `/`. Not automated (it needs a page that always throws).
8. **If Turnstile can't load, a contributor's Send never enables** and
   nothing says why (hospital wifi, blockers). **Built Nov 20**: the
   widget says "The spam check didn't load. Try again" after a failed
   load, a script not there after 10s, or a challenge Cloudflare says
   failed; a failed load is no longer kept, so Try again fetches it
   again. Red 3/3 against the old widget. Seen in a real browser on
   localhost, where Cloudflare refuses the check (600010), so local dev
   shows the line on every form now.
- Two admin-write tests failed on PR 405's first CI run and passed on
  its rerun: `places.spec.ts:53` (the archive's status stayed
  "approved", the server logging "Submission not found: Cannot coerce…")
  and `job-off.spec.ts:12` (Links not shown after Turn on). **Built Nov
  20** (`claude/vanishing-rows`). Neither was a flake.
  - places: the archive took 10.4s in that run. It is six database calls
    one after another, and the test project was carrying e2e's seven
    servers and the other suites at once (locally, a burst of 120 reads
    delays one read beside it by 1–2s). The test polled the database for
    5s, gave up, and its cleanup then deleted the suggestion the server
    was still approving: "Submission not found" was that, not the cause.
    It now waits on the archive's own answer, and Bring it back's. With a
    6s delay put into the archive route: old test red, new green (the
    delay isn't committed).
  - job-off: a real bug. Next keeps a route it leaves behind React's
    `<Activity>`, its state kept and its effects off, so the Watches that
    came back from Add a watch was the one from before. It had missed the
    Turn on, showed Links off until its own read answered (over 5s on
    CI), and remembered that for the next screen. `useWatchJobs` keeps a
    log of switches now, and a screen catches up on the ones it missed
    when it shows again. Unit test red 1/1 against the old hook; the e2e
    test holds Watches' read back, red against the old hook in a real
    browser. The same test failed Nov 14 and Nov 16.
  - Since Nov 20 every suite runs at once against the one test project.
    Other admin-write CI failures since Nov 12 with the same shape (a
    wait shorter than a busy database) and not looked into here:
    `todo-scroll.spec.ts:75` (4 times on Nov 20, `claude/bands-and-search`),
    `main-dishes` (3), `category-editor` (3), `community-editor:61` (1),
    and "Cannot coerce" once more in a moderation Reject (run 43954048161,
    Nov 16), probably the same cleanup race.
- Reads cut off at 1,000 rows with no error: vote counts first (checked).
  **Built Nov 20**: every list read of a table that grows pages through
  `readAll` (`src/lib/readAll.ts`), ordered to the key so pages don't
  overlap; `readsArePaged.test.ts` scans the source and fails on a new
  unpaged one (41 against the old code); a read that still comes back
  at exactly 1,000 rows is reported to Sentry by table
  (`src/lib/supabase/rowCap.ts`).
  - Migration 105 makes `migration_ran`, and every migration from it on
    writes its own name there (`migrationsRecordThemselves.test.ts` fails
    on one that doesn't, red 1/2 without 105). `npm run migrations:report`
    (`-- --prod` for live; it only selects) lists what's recorded, and for
    each older migration looks for the tables and columns it made
    (`scripts/migrationFootprint.mjs`), less what a later one dropped or
    renamed. One that makes neither (a policy, an index, a data fix) is
    "can't tell": 25 of 104.
  - The "table missing" fallbacks (13 reading Postgres' wording, 4 more
    dropping a later column) now go through
    `src/lib/supabase/schemaMissing.ts`, which tells the log and Sentry
    once per name per server ("[schema] watch isn't in the database…").
    The page still carries on without it. `schemaMissingReported.test.ts`
    fails on a store checking the wording itself. Red 8/8 against the old
    stores.
- Hidden communities' data through the public API routes. **Built Nov
  20**: the proxy now sees the public API routes too, and answers 404 to
  `?community=<hidden>` without that community's preview cookie; the
  cookie is set for the whole site (path `/`) so it reaches `/api`. Admin,
  cron, inbound and inbox routes stay outside the proxy. Red 4/4 against
  the old proxy. A preview cookie set before this only covers the pages:
  reopen the preview link (an admin's console sets it again on load).
  - Dialogs: none moved the focus. Add's box opened and Tab walked the
    page under the backdrop. Every modal one (9: the sheet every box uses,
    Filters, the action dialog's two shapes, the form's two, the photo
    crop, the add picker, a dropped pin) now takes it from
    `useDialogFocus` (`src/lib/useDialogFocus.ts`): in on opening, round
    inside on Tab, back to what opened it on closing, only the top one of
    two. `dialogsTakeFocus.test.ts` fails on an `aria-modal` dialog
    without it (9 against the old code). A dialog in an admin's preview
    (drawn in its own frame, under `inert`) takes none: the form editor's
    preview did, and pulled the focus out of the field being typed in
    when it finished loading (caught by `FormsManager.test.tsx`, 2 runs
    in 5).
  - Search: the home's lines, You's, and a category page's list now tell a
    screen reader what they found ("3 results", "2 listings", "Nothing
    found for …") through `SearchAnnouncer`, a hidden status line.
  - Proved in a real browser, phone and computer
    (`e2e/focus-and-announcements.spec.ts`): red 8/8 against the old code.
    The first try passed on a computer and failed on a phone: the sheet
    has controls only a computer shows, and the trap counted one as its
    first, so Shift+Tab walked out. It counts only what's shown now
    (unit test red against that draft).
- Eruv status set from an unauthenticated email (inferred), admin sign-in
  not checking the email is confirmed (depends on Supabase settings),
  a cross-community Google sync route, eruv fetchers with no SSRF guard.
  **Built Nov 20** (`claude/health-security`), all four:
  - Sign-in: a token for an email never confirmed is refused by the admin
    and inbox checks (`confirmedEmail.ts`). Live and dev both have
    "Confirm email" on today (read from `/auth/v1/settings`: signups open,
    `mailer_autoconfirm: false`), so nobody could do this yet; it no longer
    rests on that setting. Every admin here signs in by magic link, which
    confirms. Red 3/3 against the old checks.
  - Google read on a place (`found` route, and approving a suggestion):
    `loadSyncableListing` takes the admin's community and reads only its
    listings. Before, an admin of one community could run a Google read on,
    and write to, another's listing by its id. Red 3/3.
  - The eruv readers (status page, map file, website watch) fetched their
    saved addresses with plain fetch. They use `publicFetch`
    (`menuReader.ts`) now: public internet only, every redirect checked,
    as the menu reader already was. Red 3/3.
  - Eruv emails: confirmed from code that nothing checked who sent one. The
    route needs the script's key, but the script picks emails by their
    From and List-Post headers, which anyone can write; a spoofed email
    that reached the inbox would set the eruv's status at once. Gmail's
    own verdict is in each email's Authentication-Results header. The
    script now sends it (the first one, the header Gmail added, from the
    raw message), and an eruv email is read only when DKIM, SPF or DMARC
    passed for the eruv's address's domain (`emailAuth.ts`); otherwise
    `unverified`, not read, reported to Sentry. Red 5/5. **For the user:**
    copy the Gmail script again from Newsletters into the guide's Gmail
    (done Nov 21). An email with no header is refused too since Nov 21
    (the user's call): `unverified`, not read, and Sentry says to copy
    the script again. Red 1/1 against the old read-it-anyway.
  - Seen once in this branch's admin-write run, not reproduced (0 of 6
    alone): `home-preview-spot.spec.ts:33`, browser Forward after "← Back
    to editor" left the editor showing instead of the full-size preview.
    Nothing here touches the admin screens; its trace was lost to the
    rerun. Next time, read the trace before rerunning. **Fixed Nov 20**
    (`claude/health-cleanup`), after it failed on PRs 407 and 410 too: a
    test race. "← Back to editor" shows the editor at once, and its step
    back in history (`useScreenHistory` queues it) lands a moment later;
    the test's Forward came before it, did nothing, and the step back
    then closed the preview. The test now waits for the address at each
    step. With the step back delayed 400ms in a scratch copy: the old
    test red at the CI's line, the new one green.
  - Dependabot leaves `@playwright/test`, `playwright-core` and
    `@sparticuz/chromium` alone (moved by hand, together, checked on a
    preview), and `@types/node`'s majors. Every group PR since September
    carried the Playwright family, so CI's container-tag test failed it.
    PR 402 already holds 1.63.
  - One clock-time reader, `src/lib/clockMinutes.ts`;
    `parseTimeToMinutes` is it with Infinity for words. A shul's "8am" or
    "7 PM" used to sort last and was never its next minyan: the row skipped
    it and said "Shacharis today: 8am" under the next one as if it were
    words. The editors called it a time they couldn't read. Red 3/3: the
    old test that pinned "7am" as unreadable, flipped; an agreement test;
    and the row in `upcomingDavening.test.ts`.
  - `src/lib/isoDay.ts` holds `addDays` (6 copies) and `dayInTimezone`
    (17 copies in 16 files; `activity.ts` re-exports it for its 8
    importers). `partDates` is shulTimes'. `oneDayHelper.test.ts` fails on
    a new copy of any of the three (red 3/3).
- knip: a 4-line config takes it from 42 files / 243 exports to 0 / 31
  real ones; put it in CI. **Built Nov 20**: `knip.json` names the entry
  points knip can't see (scripts, Playwright setup files, the service
  worker), and counts an export used in its own file as used. All 23
  candidates left were dead (nothing used them anywhere) and are gone,
  259 lines. `npm run knip` runs in CI's lint job and fails on a new
  unused file, export or dependency (checked with a planted export).
  knip's Playwright plugin is off: it ran the write suites' configs,
  which refuse to load without the test project's keys (CI's lint job
  has none), so it listed every spec as unused. The specs and configs
  are listed as entry points instead.
  Stale comments (11 names that no longer exist): **Built Nov 20**
  (`claude/health-cleanup`), each pointed at what replaced it, or the
  pointer dropped where nothing did. Not testable: a test can't tell a
  comment's history ("this was X") from a pointer ("see X"), so the
  historical mentions were left as they are.
- Preview emails go out without [DEV] (checked); `.env.example` has
  never been committed, `.gitignore` drops it (checked). **Built Nov 20**
  (`claude/health-cleanup`):
  - The [DEV] tag goes by `VERCEL_ENV === 'production'`, Sentry's gate.
    It was `NODE_ENV`, which is 'production' on every build, a preview
    (dev database) and the suites' `next start` included. Red 2/2.
  - `.env.example` is in the repo: `!.env.example` after `.env*`. It
    held two real email addresses (an admin's and the guide's inbox); the
    repo is public, so they're `example.com` now. It named none of 15
    settings the code reads (`OPENAI_API_KEY`, the server Places key,
    `DEV_ADMIN_BYPASS_SECRET`, the `PROD_*` read keys with a warning,
    …). `envExample.test.ts` fails on a setting the code reads that it
    doesn't name, or a value that isn't a placeholder. Red 3/3.

Done Nov 21 (`claude/later-list`): font sizes are rem (999 classes;
`remFontSizes.test.ts` fails on a px one), so text follows the browser's
text size. Hebrew keeps its own direction: listing names sit in `<bdi>`,
written notes and descriptions carry `dir="auto"`, and so do the text
boxes people type into (never a phone or number box).

The two big screens are split (Nov 21, no behaviour change):
`ResourceMapView.tsx` 2,797 → 1,177 lines (18 new files in
`src/components/map/`: search, categories, eruvim, points, filters,
the address read, the desktop sidebar and chrome as hooks and
components) and `GenericDirectory.tsx` 2,271 → 1,093 (22 new files in
`src/components/resources/`). Checked by tsc, lint, the unit suite and
e2e (419 passed), not by eye.

Redundant indexes: migration 108 drops ten one-column indexes a key or
102's indexes already cover (nine `<table>_community_idx` from 027, plus
`resource_tag_resource_idx` and `vote_resource_idx`), each only if the
covering index is really there. Checked on a fresh Postgres 17 after
001–107: drops all ten, runs twice clean, keeps one whose cover is
missing. Run on dev and live Nov 21 (recorded in `migration_ran`).

Checked and not so: the nightly email does record a failed send, as a
warning, not a failure.

## The save survey (Nov 21; all fixed the same day)

Saves that make more than one write, through separate supabase-js calls
with no transaction, and what a failure partway leaves. Only the
`toggle_vote`, `confirm_*`, `mark_item`/`unmark_item`, `clear_item_gone`
and `bump_daily_count` functions are atomic, and each covers one row.
`approve_menu_dishes` (065) is defined and never called.

Worst first. **1–5 are fixed** (Nov 21, on `claude/eruv-refuse-unproven`,
each with tests that failed against the old code):

- 1: a listing's reads and outside calls happen before the claim
  (`prepareListing`), and a failed put-back goes to Sentry.
- 2: the read stops the approval.
- 3: once the change is on, a failed record write goes to Sentry and
  the approval answers as done; a failed own Add/Edit/Archive is taken
  back out of the queue (`approveOwn`).
- 4: the listings change first, the category last, so saving again
  finishes it.
- 5: a failed take-down goes to Sentry, a tap on a warning with nothing
  waiting files the removal, and Undo takes the warning down first.

From 6, **deleting a category, a form or a community is one step** (Nov
21, `claude/later-list`): migration 109 adds `delete_category`,
`delete_form` and `delete_community`, each one transaction, and the
stores call them (`src/lib/supabase/inOneStep.ts`), keeping the old
step-by-step delete where 109 hasn't run. Checked on a fresh Postgres 17:
a failure at the last delete leaves every earlier one undone. Run on dev and
live Nov 21 (recorded in `migration_ran`).

**The rest of 6 and 7 are fixed too** (Nov 21, `claude/save-survey-rest`,
each with tests that failed against the old code): a new category whose
first listing fails is taken back out (geocoded before the claim); a new
eruv whose filling-in fails is too, and a failed removal is reported; a
part approved at a time goes through `approveOwn`; kosher Bring it back
and Archive answer ok once the change is on, and archiving again closes a
finding left waiting; a community whose copying or screens fail is taken
back out (`removeUnfinishedCommunity`); a Tell-us message checks every
form before filing and emails the admins about whatever it filed; the
hours and hospitals page swaps save the new state before taking off the
old; activity and job-run write failures go to Sentry; the Google sync's
update checks its error and counts a failed save as failed. Orphan
uploads stay with the weekly sweep.

Approvals as a whole stay outside a transaction (Google lookups and
geocoding can't run inside one), with 1–3 covering what that left.

The list as found:

1. **An approval can be left "approved" with nothing on the site.**
   `approveNow` (`submissionStore.ts`) claims the submission, then
   applies it (Google lookups, geocoding), then marks it reviewed. If the
   function is killed or times out while applying, the catch that puts it
   back to waiting never runs; its own write ignores its error too. The
   change leaves the queue and never appears, and no screen reopens it.
   Every approval goes through here (queue, admin add/edit/remove, found,
   kosher, Google, a part at a time).
2. **An edit's read of the listing ignores its error** (`applyListing`'s
   update path). If that read fails, the update rebuilds `details` from
   nothing and wipes the listing's own keys (googleFields, item dates,
   confirmations).
3. The admin's own add: if the final mark fails after the listing is in,
   the admin sees "Could not add listing" and a retry adds it twice. If
   the approval fails cleanly, the admin's add sits in the queue as a
   visitor's suggestion, once per retry.
4. Renaming a field's options: listings are updated one by one after the
   category; a failure partway, then a reload, strands the rest on the
   old name (they stop matching filters), with no way to finish it.
5. "Not anymore" and its undo: a failed follow-up write can leave the
   warning on a listing with nothing in the queue to clear it.
6. Smaller, each fixable from the admin: new-category approval leaves an
   empty category (retry makes "label-2"); new eruv leaves a bare one;
   part-at-a-time leaves a stray copy; kosher "Bring it back" / archive
   leave the finding waiting; deleting a category, form or community can
   stop halfway (a retry finishes it); creating a community can stop
   halfway (delete and make it again); a Tell-us message filed partly
   sends no admin email; the hours/hospitals page swaps can leave the
   old page read or the marker gone.
7. Low: activity rows, job-run finishes, Google sync's resource update
   ignoring its error (the same closure reported again the next night),
   orphan uploads (the weekly sweep clears them).

## The speed and scale sweep (Nov 20, on `claude/bands-and-search`) (finished part)

The user (Nov 20): "I want the site to be a good site… with the ability
to scale." Measured first, on the live site and in the code, nothing
changed until the user picked an order: quick visitor fixes, then saves
and scale, then the nightly jobs, then CI.

Measured on live (phillyjewishguide.com, Nov 20): every page from the CDN
in 40–100ms; on a phone the main content showed in 0.65s (Food) to 0.94s
(home) on a fast connection; no layout shift; no Sentry errors; all seven
nightly jobs fine for two weeks. The morning watches take 134s (median)
to 170s of the 220s they may start in, with one community.

Done (batch 1, each red against the old code first):

- Photos at the size drawn. Unsplash photos are asked of Unsplash at each
  width the page needs (`photoProps` in `src/lib/imageHosts.ts`), and
  Storage photos of Storage while Vercel's optimizer is off, as it is on
  live. The live phone home fetched a 2070px Unsplash photo (159 KB) for a
  108px tile; the logo is Storage's 88px copy, not the 1024px file.
  `photoSizes.test.tsx`: 4 of 4 red before.
- The page search (`hoursJobRun.ts`) and Look again take the communities
  in turn each night, so the first can't spend the whole time and leave
  the second unsearched (1 of 1 red each).
- robots.txt keeps every community's admin and inbox out, not only
  Philly's, and the admin says noindex itself (2 of 2 red).
- A page's listings and their vote counts are read side by side.

Done (batch 2, saves, each red against the old code first):

- A community admin's save makes only its own community stale: its
  content tags, its own `content_stamp` row (`c:<slug>`, no migration;
  a tab reads the later of it and `all`), and a second pass on
  `community-pages:<slug>`, which the site settings read carries onto
  every page of that community. Before, one save sent every community's
  pages back to the database and told every open tab to re-render. The
  site owner's routes, the nightly jobs and the manual revalidate still
  reach every community. Default location invalidates the community list
  itself (11 of 11 red).
- An approval reads its category once (it read it 4 to 6 times), and its
  independent last steps run side by side. Measured on the test project
  from here: a new listing 1.0s → 0.6s (9 → 6 requests), an edit
  1.35s → 0.8s (12 → 8). A category with tag fields saves more.
- Approving a new listing answers before Google: the sync runs after the
  response and refreshes the listings itself (2 of 2 red). Not timed:
  the test project has no Google key.

Done (batch 3, nightly jobs, each red against the old code first):

- The morning watches take the communities in turn within each kind
  (kosher lists, hospitals, overdue, then by priority), a different
  community first each night, and each community has its own AI reads
  (`orderForRun`, `budgetOf` in the watches route).
- The Google hours sync refreshes only the communities it changed, and
  says its 300s outright. Not made parallel: live it asks about 132
  listings in 15s, so its 500 cap fits in a minute one at a time.

Done (batch 4, housekeeping, each red against the old code first):

- **History fifty at a time** (`/api/admin/submissions`, Show older). It
  read every decided change (live Philly: 1,253 approved), and on dev it
  had stopped loading at all: every listing id went into one request,
  refused as too long. Live, with more, likely the same (not checked:
  needs the live admin).
- **Migration 102, composite indexes** (listings by community, status
  and category; To do; History; a browser's votes). Run on dev and live
  by the user Nov 20.
- **Option renames and field clears** write a category's listings ten
  at a time (`atMostAtOnce`), each scoped to its community.

Done (batch 5, CI, Nov 20): a PR's run is 8–9 min, from 11.4.
`.github/actions/setup` restores `node_modules` (keyed on the lock file;
`npm ci` only on a miss) and each build's `<dist>/cache/turbopack` (not
the fetch cache beside it; production's smoke build caches none), and
e2e runs in six shards, not four. `ciWorkflow.test.ts` checks each build
job caches its own dist dir. A PR's first run builds cold (the suites
don't run on main, so there's no main cache to start from); its later
pushes start warm. Two failures it turned up along the way:

- `todo-scroll.spec.ts` failed 4 runs in 5 on CI, never locally. The
  open area's link now leaves the scroll alone (`scroll={false}`), and
  the test prints the window's scrolls if it fails again; not proven to
  be the cause.
- `full-bleed.spec.ts`: the bands' scrollbar script measured 0px on CI's
  category page. The bands are sized in `cqw` now, no script; green on CI.

Then, the user's steer (Nov 20): "a healthy system that is built right
and is fast and can scale", no patches to hit a number. Two structural
reasons CI is ~9 min, fixed in that order:

1. **Built once** (done, Nov 20). The six e2e shards each built the app;
   now `e2e-build` builds once in the shards' container, hands `.next`
   over as an artifact, and the shards start it (`E2E_PREBUILT=1`), with
   the build's settings by YAML anchor. Measured: build job 1.8 min (38s
   building, warm), shards 2.5–3 min each (1.8–2.7 min of tests). No
   wall-time gain yet: the build still waits for the write suites.
2. **The write suites on a community of their own** (done, Nov 20). cache-roundtrip and admin-write change
   `e2e-writes`, a hidden community in the test project
   (`scripts/writeSuiteCommunity.mjs`: made by the test server on
   start, its shape copied once from philly, both suites' admins on its
   own list). So e2e-build no longer waits for them, and each suite signs
   in as its own admin, never philly's real one (the two used to cancel
   each other's sign-in links). `suiteRows.test.ts` fails if a write
   suite claims a row in philly or adds one with no community (7 did; it
   went red on the old todo-scroll), and `ciWorkflow.test.ts` if
   e2e-build waits again. Still shared: the About and Privacy rows, which
   belong to no community; e2e checks only those pages' structure.
   Local: cache-roundtrip 6/6, admin-write 58 passed, form-roundtrip 1/1.
   First CI run (44797579727), all green: **5.6 min**, from 8–9. Everything
   starts at once; the build takes 2.1 min, the shards 2.6–3.5 after it,
   admin-write 4.4 and unit 4.0 beside them. The slowest path is now the
   build plus the slowest shard (5.6), with admin-write and unit a minute
   under it.
   philly's old `Cache Round-trip Seed` category and `E2E Fixtures`
   section were deleted Nov 20. A branch still on the old code (the
   Dependabot PRs) puts them back when its CI runs.

CI time, looked at again Nov 20 (the user: "the PR still took about 10
minutes"). PR 402's checks took 7m20s, not 10. The rest was a second push
restarting them and the merge after. They were slow because 402 changed the
lock file: no package cache, so every job ran `npm ci`, and the build was
cold. A PR that leaves the lock file alone runs in about 5.6 min. Three
changes (`ciWorkflow.test.ts`, 3 red against the old files):

- **Production's smoke run finishes again.** It ran all 582 tests on one
  runner, took 13–15 min, and hit its 15-minute timeout on most pushes to
  main since Nov 16, so it reported nothing. It now builds once
  (`e2e-prod-build`) and runs six shards of that build, like e2e. Its
  report upload was behind `if: failure()`, which a continue-on-error
  step never sets; it now uses the step's own outcome.
- **The build cache is saved once per PR**, keyed on the lock file, not
  on every run (keyed on the commit, it cost 18–23s at the end of each
  build job).
- **e2e has seven shards**, from six; the slowest ran 168s of tests.

Not changed: lint and typecheck still run before the unit tests in one
job (4–6.5 min). On a warm run that is under the e2e path, so splitting
them saves nothing yet.

Still to do:

1. Nothing left in batch 5. Leftovers in the test project are listed
   under step 2.

## The admin review (Nov 18, on `redesign/suite-rows`) (finished part)

The user asked for a look over the whole admin: what to fix, what to
refactor, which watches don't work right. Fixed the same day, each with a
test that failed against the old code:

- Approve and reject act only on a change still waiting. Two approvals of
  one new place at once (two tabs, a double tap) put it live twice, and
  rejecting a change already approved marked it rejected while it stayed
  live. The approval now claims the row first and hands it back if the
  apply fails.
- Category banner upload: that community's admins, not superadmins only.
  Philly's 3 non-superadmin admins and Washington's 1 couldn't upload a
  banner (as hero and logo before them).
- Category page preview: its own community's places and zmanim, not
  Philly's (it read `community.config`).
- Watches: one watch's failed save no longer ends the night's run; it
  counts as not working and the rest run.
- Menu watch: a reading an admin skipped stays skipped on the nightly run,
  not only on Read now.

Then, the rest of the list (the user, Nov 18: "keep going through the
whole list"), each with a test that failed against the old code unless
it says otherwise:

- Sign-in links (admin and inbox) go back to the guide, never to an
  Origin header a request claims (d27471f5).
- Home page and Feedback keep what was typed when the sign-in token
  refreshes (431a5f89).
- Add a place names a save that failed after the listing was made ("Not
  saved: …"), and stays until Done (f4c61656).
- A sign-in check that couldn't be made (no signal, a 5xx) says "Couldn't
  check your access" with Try again, instead of "not an admin" and a
  sign-out (7acbbd51).
- Watches run and nightly email (0e9036b9): a failed step of the watches
  run is named in its warning; a run cut off past its time limit is
  emailed (live: read-menus Oct 27, watches Nov 6 were never told of); a
  job that didn't run at all is emailed the first night it's late.
- A page with part of a change waiting isn't AI-read again every night
  (87411c2c), which was using up the night's reads.
- Keystone-K and Mekor: a place Google said is closed isn't asked about
  again for 30 days (c9717ddc); Keystone skips a new place already waiting
  in the queue, by name or Google place (63896a05).
- Google sync takes the longest-unasked listings first past its 500 cap,
  and every Google request gives up after 10s (937e0802).
- read-menus and look-again: a late answer always lands after its "took
  too long" save (it raced it before); walk-routes' request times out
  (f864d927). A late look-again try counted as failed has no test.
- Back, Forward and reload (each checked in a real browser):
  - `replaceState` calls in To do, Places and the sign-in gate drop Next's
    mark (`replaceAddress`, 42da8b3e); a unit test fails on any new one.
  - Home page's full-size preview (`?preview=open`), a form's question
    (`?question=N`) and its preview (b220a7b4).
  - Add a place's form after Find (`?step=finish`) and a source over it
    (`?over=…`); a reload on the form is Find again, the address fixed in
    place (58bed9f1).
  - New community on the superadmin console (`?step=new`, 736d1797).
- Gone: `People.tsx`, ChangeReview's unused `inPlace` (b0b75bd0), and the
  unused `/api/admin/subscribers` routes (no test: nothing called them).
- Settled with the user later on Nov 18 (they agreed to all three):
  - A category's id can't be renamed: no screen offered it since Nov 5,
    and a rename moved only the listings, so `renameCategoryId`, the
    id-usage route and the editor's rename gate are gone (9181c66a).
  - A form's tile has no emoji to pick: the site always drew its line
    icon. The picker, the unused `PinColorField` and Support's and
    Volunteer's emoji fallbacks are gone (1b4d2641).
  - About and Privacy and Communities live only in the superadmin
    console (`/admin/pages`, `/admin`); the community's menu links there
    and its two copies are gone.
- A listing that says KCL and that no name on KCL's list could be now
  gets a card in To do, to take KCL off or keep it (the user chose it
  over a line on the Kosher certification page, Nov 18). Before, it was
  never dated and nothing said why. One that a name on the list might be
  (two names, or a name too short to match on) is left alone. The card
  isn't filed again once decided, until the listing's hechshers change,
  and the Kosher certification page shows it as a difference too.
- The three screen nits, fixed Nov 18: Places says the street of a place
  another place has the name of (68d03fd5); Reports and History say
  Approved and Rejected, as To do's buttons do, not Taken and Left
  (8d549ac4, a change to the Oct 29 Reports board's wording; `e2e/admin.
  spec.ts` still looked for "Taken" and failed, fixed on the public
  review's branch); a shul's
  usual times on its admin listing read by tefillah then time, Shabbos's
  Friday first (d17d456c).

- The watch fixes, later on Nov 18:
  - A job turned off isn't searched for its pages (hours, menus, Refuah,
    eruv websites), and a site's candidate pages are read three at a time
    (84ccccd9).
  - Each community's pages, calendars, newsletters and pasted times are
    read on its own timezone and map centre, not community.config's
    (cceefa9c). The fetch user-agent still says PhillyJewishGuide: the
    site's name, and shul sites already let it through.
  - Cron routes compare their secret in constant time (567c5ec8).
  - Walk routes start somewhere else in the line each night, communities
    too, so requests that fail every night can't hold the budget
    (35440032).
  - The morning run: the page search gets the first 60s and takes places
    in turn; no watch starts after 220s, room for a calendar's two-week
    read (40782d43).
- The public site's `replaceState` calls (`FindResourcesConnected`,
  `ResourceMapView`) carry Next's mark, and were checked in a real
  browser on Nov 18: the address survives a focus refresh, a navigation
  away and Back. Left as they are (still allowlisted in
  `replaceStateMark.test.ts`).
- The Brodsky Center's second copy in the live queue: the user rejected
  it on Nov 18.
- A listing list's scroll-to-a-row wait gives up after about 3 seconds
  and stops when the list goes away (`whenSettled`, Nov 19). It used to
  poll every 32ms forever for a row that never appeared, and one timer
  firing after a test's page was gone failed PR 395's unit job ("window is
  not defined") with every test passing.
- The four refactors, done Nov 18 (branch `claude/admin-refactors-85cd73`):
  - One admin api (`src/lib/adminApi.ts`, `useAdminApi`): every screen's
    `/api/admin` request gets the token and the community from it, and
    `adminApiCalls.test.ts` fails on one built by hand. It keeps one api
    across the hourly new token, so no screen reloads a draft over what's
    typed (the Home page and Feedback fix, now for every screen).
  - One route wrapper (`src/lib/adminRoute.ts`: `adminRead`,
    `adminWrite`, `siteAdminRead`, `siteAdminWrite`): sign-in, the
    community, and the public site's cache thrown away after a write, now
    even when the save failed partway. Every admin route is on it
    (`adminRoutesWrapped.test.ts` fails on one that isn't) but dev-login,
    request-link and whoami, which sign in themselves. So a 502 from an
    approval, a listing save, a kosher restore, Google or Look again now
    refreshes the site, where it didn't. Pages and a new community keep
    their own invalidation (`siteAdminRead`), and a save that changes
    nothing public is marked `unchanged()`.
  - To do's open and close go through Next's router (`moveTo`), not a raw
    `history.pushState`. It worked before too (Next's patched pushState
    copied the same page's state), so `todo-history.spec.ts` passed
    against the old code as well; it guards the move.
  - One change screen: Read now's finding on a saved place opens To do's
    (TodoChange), with its answers; ChangeReview is gone.
  - One kosher-list runner (`src/lib/kosherListRun.ts`) for Keystone-K
    and Mekor, with the closed-on-Google memory and queue checks in it.

## The public site review (Nov 18, on `claude/public-review-46a065`) (finished part)

The same exercise as the admin review, for everything a visitor sees. Six
areas reviewed (getting around, a listing, the map, contributing, public
API and caching, speed and phones); 47 findings, the user said yes to all
of them in seven batches on Nov 18, with item 3 (Back closes a phone's
listing sheet) and item 4 (Forward to a search shows the search again).
Each fix has a test that failed against the old code. The full list is in
the session's notes; what's done is below.

- "Next:" and the minyan lists count public holidays and Rosh Chodesh
  (`dayKeysFor`). On Thanksgiving a shul said "Next: Shacharis 7 AM
  tomorrow" right above "8:30 AM also on public holidays". The days
  ahead carry Rosh Chodesh too since Nov 19 (the calendar is asked with
  `nx=on`; `roshChodeshDays`, `withRoshChodesh`), so tomorrow's Rosh
  Chodesh minyan is offered as Next. Not checked against Hebcal itself
  from here (its site was blocked to the session): the item category
  `roshchodesh` is the one `dateZmanim.ts` already reads. A cached answer
  from before it says nothing ahead, as before. The unused
  `calendarDaysFor` is gone.
- What reaches the queue and the site from a visitor, tightened:
  - A sender is their email only. A name they typed ("Keystone-K
    (automated)") no longer makes the queue say it was read from a watch,
    or approval say "Confirmed by" one.
  - A new place from "+ Add" gets the same clean-up as the listing form
    (`prepareSubmission`: the site's own keys off, contacts tidied, bare
    websites given their scheme).
  - Undoing a "checked" needs the stamp it was given, so a listing's date
    can't be set to any day.
  - Undoing "gone" puts "Reported gone" back only while a report of it is
    waiting in the queue.
  - A new place can't be sent into a hidden category.
- Email the site sends: a request's type comes from the site (one of the
  five built-in kinds, or a published form's own title found by its id),
  never from the sender, since it is the email's subject. Its confirmation
  goes to one address. The email signup has the Turnstile challenge,
  mounted once someone types in it, so the home page still loads nothing
  from Cloudflare (`budgets.spec.ts` now checks the home page too).
- Photo uploads are stored with the type their bytes show, and refused
  when the bytes are not a PNG, JPG, GIF or WebP, whatever the label says.
  Since Nov 19 an upload also needs a passed Turnstile challenge: the
  photo field runs its own (`challenge` on `ImageUploadField`), started
  when a picture is picked, shown only if Cloudflare wants a click, a
  fresh token per upload; after 20s without one it sends anyway and the
  route decides. The admin's own editors use the same field and pass it
  too. Unused photos on live, cleared Nov 19 (the user's yes): the 23
  files no row mentioned (18 listing photos, mostly re-cropped on Aug
  10–11, 3 old logos, 2 old category banners; 1.5 MB), backed up first to
  `backups/prod-site-assets-unused-2026-11-19/` on the user's machine.
  Every file a row mentions was checked to still load after. Kept on
  purpose: the 36 only an edit in History mentions (old photos, two
  rejected edits' photos, three screenshots the reader read), since
  History shows them. Since Nov 19 it stays that way by itself
  (`storedFiles.ts`): a save that replaces or takes off the logo, a hero,
  the map card or a category's banner, or deletes a category, deletes the
  old file once nothing else mentions it; and the Sunday link check first
  clears every file over 30 days old that no row of any table mentions
  (an upload never saved, a replaced listing photo, a reader's source
  nobody kept), with the count in its line on the Watches tab. One table
  that can't be read stops the pass. Uploads still land where they're
  saved rather than in a holding folder (a move would mean rewriting the
  address everywhere a save puts one). Its dry run on live found nothing
  to clear; on the test project it cleared 30 old test uploads.
  **Dev links to live's files** (130 of them, copied over by syncs), and
  live's clean-up checks only live's rows. So the Nov 19 one took the old
  logo dev's Philly still used, and the icon e2e tests failed on the test
  project (CI's too). Fixed on dev the same day: the file, from the
  backup, now in dev's own storage and dev's logo pointed at it. Then
  (the user: "dev should not be linking to live photos") the other 129
  were copied into dev's storage and dev's 211 rows pointed at them; dev
  links to no live file now. `sync-dev-from-prod` copies a row's files
  with it from now on (`scripts/storedFileCopy.mjs`).
- Public reads: a form's unpublished draft no longer goes out with the
  published form, and `/api/eruv` says a read failed and when, not the
  error's text.
- Counts: a vote needs an approved listing in a category with upvotes on,
  real UUIDs, and one machine gets four taps a listing an hour. A
  remembered question counts toward "most asked" once per visitor a day,
  written after the answer.
- A listing's hours read the place's clock (the community's timezone),
  not the visitor's. A place open past midnight keeps its real close
  ("Open until 2 AM", still open at 1 AM) instead of "11:59 PM" and
  Closed, and a lunch or dinner break shows Closed (Google's split hours
  are kept as `periods`; the old shape stays as it was for everything
  else). Search's "open now" reads them the same way, and so do tonight's
  candle lighting and the Shabbos card's place on a Friday, so "closes
  before candles" compares like with like (Nov 18, after CI failed them).
  The unit suite runs in UTC, as CI does (`vitest.config.mts`); a test
  sets its times with `placeTime`, on the community's clock.
- A shul's weekday box no longer says "10 min before sunset: 4:32 PM
  today" on Friday or Shabbos (`ruleLinesToday` checks the rule's days).
- The footer says "Tap Edit listing", the button's name.
- Google's own description no longer asks "Still right?" on older
  listings.
- Zmanim are fetched with the date, in the community's time, so a CDN
  can't hand back yesterday's just after midnight. A date more than a
  day off is refused; today's is cached, any other isn't.
- Back, Forward and reload (items 1–7):
  - Coming back to the tab after an admin's change no longer drops the
    search, Filters, an open listing or the Minyan view from the address
    (the refresh wrote back the router's older address, and dropped the
    page's own Back step with it). Both are put back once the refresh
    lands, still behind the router. The first fix told the router the
    address before refreshing, and Next then replayed the page's older
    cached copy over the fresh one, so the admin's change never arrived
    (CI's cache suite, "regains focus", 3 of 3 on Nov 18).
  - Back and Forward onto a category show the search its address carries,
    as a link does; before, they blanked it, and after a reload Back threw
    a hydration error. `backForwardNavigation.ts` is gone.
  - A phone's listing sheet opened from the list is a step: Back closes it
    and stays on the list, Forward reopens it. A listing's own link no
    longer gains `?item=`, so a reload is the same page.
  - The computer's Map: a place opened is an entry, so Back closes it
    instead of leaving the map. The phone's Map no longer adds a second
    entry for a place after a reload (Back needed two presses).
  - A bare-id listing link redirects (308) to the friendly one, from
    the proxy (`bareListingLink.ts`); the approval email builds the
    friendly one. Not from the page: Next 16.3 wrote a page redirect's
    Location twice for a listing rendered on demand, and on the first
    request the browser got `a, a` and a 404.
- The map (items 15–20):
  - No emoji on the map: the search lines draw the category's line icon
    (a pin for your own pins), the computer's tracking button the phone's
    arrow, the campaign chip its category's icon instead of a sparkle,
    and "You are here" is words. The forms' emoji wait with the forms.
  - The map's eruv rows say where and when their status was read
    ("From centercityeruv.com, 2:55 PM"), as the Eruv page does.
  - When the map can't load, it says everything on it is in the list,
    not to check an API key (one message, `MapUnavailable`, for both
    ways it fails).
  - With no location set, the map's list starts from the community's
    centre, and the phone's lowered sheet says "137 places", not "137
    places nearby — drag up".
  - The "Share your live location?" box no longer opens with the site
    (the user, Nov 18: "I think we can fix the location ask"). Location is
    asked for when the visitor reaches for it: "Use my location" above a
    list, Set location in the header, or Distance with nothing to measure
    from, each of which opens the header's location menu. A visitor who
    shared before is picked up again silently, as before. The box, its
    three-day re-ask and the e2e suites' `dismissLocationPrompt` are gone.
  - With storage blocked (Safari's "Block all cookies"), the Map and the
    home no longer show "Something went wrong": saved places, pins and
    searches read as none, the sidebar opens at its usual width, a vote
    keeps a token for the visit and a counted vote stays counted
    (`safeStorage.ts`).
  - A page is handed over as it arrives; the service worker stores its
    copy afterwards. Before, every page on an installed or returning
    phone waited for its last byte and the cache write.
  - On one bar, a page that hasn't answered in 4 seconds shows its saved
    copy; the request carries on and stores the fresh one.
  - With no signal: "/" (where the installed app opens) shows the
    community home visited last, not the offline page; a page saved
    without its query string still opens with one; and a page reached by
    a tap is there too: the page asks the worker to keep it, 3 seconds
    after the tap, at most every 6 hours a page, never with Data Saver
    (`storeTappedPage.ts`). The offline page links home.
  - The script cache keeps 300 files, oldest out first, instead of every
    deploy's.
  - The header's Set location, a listing's phone number, website, email
    and links, and the map's chips each take a 44px tap without changing
    how they look (`tap-44` in `globals.css`). A listing's details rows
    are 4px taller to fit them. A contact's phones, email and website
    (a hospital's Who to call, Rides…) each sit on a row of their own, 44px
    tall, a faint line between them and a stronger one between contacts
    (board A, picked Nov 19, canvas PMkcvVX1wzuqcbcryH2JqC; built the same
    day). Side by side 4px apart, a tap could dial the next number. A
    website row gets the globe icon, which the board didn't show. Cards/List left out.
  - Sentry loads after the page instead of in its first download
    (`deferredSentry.ts`). Errors thrown before it arrives are kept and
    sent; the page-load trace now starts when it arrives.
  - JS budgets for a category page, a listing's own page and the map
    (`budgets.spec.ts`), counting the site's own scripts.
  - Each community's own clock: zmanim, festivals, a shul's week read
    from a photo and its times are worked out in the listing's community's
    timezone, not Philly's (`apiUsesCommunityClock.test.ts` fails if a
    route under `src/app/api` reads the deployment's config community).
  - Contributions on or off per community: a community's `ui` row can
    switch add, edit or report off for itself (`contributionsFor`); the
    deployment switch still wins. Nothing sets it yet, so nothing changes
    on the site.
  - The four routes a visitor changes a shul or a listing's items through
    share one start (`listingWrite.ts`). The photo check had drifted: a
    week read from the "+ Add" box's photo was refused by one of them.
  - The map's search suggestions are one list for the phone and the
    computer.
  - A listing's editor and its Request removal are addresses of their own
    (Nov 19): `?editing=<id>~listing`, `<id>~listing/removal` and
    `<id>~removal` (`useEditorInAddress`), written through Next's router.
    A reload comes back to them, Back from one is the listing, and Back to
    one from another page draws it. Everywhere a listing opens: the
    computer's column, a phone's sheet and a listing's own page, the Map's
    sidebar and phone sheet, and an eruv. Under the listing's id, so the
    next listing a phone or the Map opens doesn't come up in the editor of
    the one before. `?editing=` rather than `?form=edit`, which already
    means the box over the list. A row opened inside the editor is still
    a step of the screen alone (its ‹ closes it). A phone's sheet closed
    with its editor open (the dimmed list tapped) now goes back to the
    list; it used to stop on the listing's address with the sheet shut, so
    the next Back did nothing and a reload reopened it (already so before
    the editor had an address).
  - The computer's Edit dialog (`ListingDetailModal`) is gone: a computer
    has opened listings in the list's column since Sep 30, so nothing
    reached it.
  - Dead code out: the upvote button's two looks no screen used (both
    drew a 👍), `formatWeekHours`, `syncedLabel`, the map's unused `onUp`
    and its re-export of the hospital colour. Five public reads no screen
    calls stay (`/api/site-settings`, `home-sections`, `forms`,
    `hospitals`, `campaign-banners`): the e2e suites read them to know
    what the site should show, and warm the cache through them. Their
    comments said screens fetched them; they say who does now.
  - The map's pins use Google's current pin (`glyphText`, `glyphSrc`,
    the pin as its own element), so the console no longer warns about
    the old one on every map load.
  - Each community's own centre, area name and clock, everywhere on the
    site and in the admin (Nov 19): a shul with no location of its own is
    timed by its community's centre (`anchorKey`, `COMMUNITY_SPOT`), the
    map opens there, distances and the home's zmanim are measured from it,
    the footer and Volunteer wizard name its region, and "seen today" and
    "last checked Oct 2" read its clock (`useCommunityPlace`,
    `useCommunityTimezone`). `publicUsesCommunityPlace.test.ts` fails on
    any new read of the config's. Left on the config on purpose: the
    Privacy page's date (one policy for the site) and `HOURS_TIMEZONE`,
    the last resort when a caller passes no clock (its callers weren't
    audited).

## Open from the boxes and fields work (Nov 10) (finished part)

  - So **converting Food on the live site to Kosher and Delivery boxes is
    no longer wanted**. Dev's Food `listing_parts` was put back to null.
  - **Fields and "How it looks" match the restored listing** (the user
    left it to Claude: "If they are one field then they should be one
    field always"). Delivery Details is one row in a "Delivery" box, and
    the hechsher one row in "What isn't kosher", the boxes the listing
    draws them in; their parts are no rows. Either can be put in one of
    the admin's boxes, where the listing then draws it (Delivery's text
    and Join button there, not up top too; the hechsher's amber box and
    Certification button stay where they always are).
    - Contact and About take Delivery, a hechsher, davening times and
      lists too, and the listing draws them there (f735af0e).
    - Delivery, What isn't kosher, Main dishes, Davening times and a list
      of contacts' own box take any field from their + Add a field and by
      drag, and are renamed. Doing any of those makes the box one of the
      admin's, in the same place with its name and fields (`ownBox`,
      6a91cc56). Nov 7's "lock the name" was on fields only, so this
      doesn't change it. Still taking only their own: a mikvah's section
      and "Not on the listing".
    - **Renaming a box never renames a field** (the user: "Boxes and
      fields are separate. you can edit the name of a field you created,
      yes. But not through renaming the box."). A field's name changes
      only on its own screen. Before, a box named by a field made here
      (Main dishes) renamed the field.
    - **Address and phone move to any box** ("we should also be able to
      move all fields. Including address and phone"; deab70a7). Saved as
      `@address` / `@phone` in the box's list, Contact when nowhere. The
      listing draws them in that box, first in it, address before phone,
      as Fields lists them; the place editor edits them there too (see
      "Editing follows the listing" below). A keyboard move that would
      change nothing (the phone one step inside Contact) is skipped, so
      the phone leaves Contact in one press (d72a1943). Hours and website
      are still added from Contact (they drag after, as before).
    - **No repeated headings** (c98028e6). A list drawn in a box of the
      same name is named once (Main dishes made an admin box said "Main
      dishes" three times); in a box of another name it's named small
      under it.
    - **How it looks is honest** (69bcc7d3): a field picked from a box's
      + Add a field is shown in that box, as it really looks (the
      davening table), on this page's own places, the one answering it
      first; "On X, its answer made up" when none do.
    - **A box's X is at the end of its name bar**, not a trash can on its
      + Add a field line (405aacd9).
    - **Three Fields bugs fixed** (the user's report, Nov 10):
      - A field taken off and added again went back into the box it had
        been in, not the one it was added from: taking a field off left
        its name in that box. Now a field taken off leaves every box (the
        box stays, empty), and a field added to a box is taken out of any
        other.
      - Dragging a field down didn't scroll the page, so a box below the
        window couldn't be reached. A row held near the top or bottom of
        the window now scrolls the page that way (faster nearer the edge,
        the bottom's zone taller for the Save bar), and only the way the
        row is being taken. Every drag list in admin has it (Home page
        too).
      - A box with nothing in it (or no name) seemed to save. Save
        dropped it without a word, and left its place in the saved order
        behind, which could shift the boxes after it. Save now stops and
        says "“Box A” has nothing in it. Add a field or take the box off."
    - **A box's X is only on an empty box** (the user's yes, Nov 10). A box
      with fields in it, or the address or phone, has no X. Taking off or
      dragging out its last field leaves it empty, with its X back; it
      doesn't go on its own, so moving the only field elsewhere never
      makes a box vanish mid-move. A field comes off on its own screen
      ("Remove from <page>"); rows have no X. A box of the site's own
      (Davening times, Main dishes, Delivery) still goes when emptied, as
      it always has: it has no box to keep once nothing is in it.
    - **Adding one more to a whole list looks like "+ Add a box"** (the
      user's yes, Nov 10): a dashed button as wide as the list, a plus
      icon before its words, under the list (`AddListButton` /
      `AddMenu wide`, DragList.tsx). Done for: Within a walk's Add a page
      (moved from the box's header to under its list; "None yet" dropped,
      the button says it), Site → Home page's computer Header (Add a tab,
      Add the Categories menu), phone Tabs (Add a tab) and Cards under the
      search (Add <card>), on computer and phone. Adding inside one opened
      row keeps that row's own small button, as a box's "+ Add a field" is
      its own line: a tab's "+ Add a link" / "+ Add a heading", the
      Categories dropdown's "+ Add a heading". Then (the user's "do those
      too", Nov 10) the rest of the lists: Fields' Add audience group
      (under Add a box), a field's Add a choice (under its choices, above
      Other; moved from the box's header), Forms' Add a form (into the
      list's box, from under it), a form's Add a question (under its
      questions, from the header), and Campaigns' Add a campaign (under
      the list, from the header; still greyed out until there's a
      category, `AddListButton disabled`).
    - **Boxes fold; tabs come off like boxes; adds inside one thing look
      like "Add a field"** (the user, Nov 10). The rule as built, whole:
      - Fields: every box starts open. A box with something in it folds
        and opens by a press anywhere on its name bar, as a Home page tab
        does (the user, Nov 10: "we want the top part"), the chevron at
        its end included; a renameable box's name still renames it. An
        empty box has its X there instead. A field dragged onto a folded box goes in at
        its end. Folding isn't saved or in the address; it's how the list
        is showing, and a field added to a folded box opens it.
      - "Nothing in it yet" is gone everywhere it was: an empty field box
        shows only its Add a field, and an empty Home page tab or heading
        has no line under its name.
      - Home page, computer Header and phone Tabs: a tab comes off by an X
        on its name bar, last, shown only while it's empty; one with links
        or headings is emptied first (each link's × as before). A heading
        inside an ordinary tab works the same. Exceptions: the Categories
        menu and its headings keep their trash can (its headings are the
        home sections, taking one off still asks and moves its links to
        Other, and the menu always holds Other).
      - Add a link and Add a heading, in a tab, a heading and Categories'
        headings, on computer and phone, are rows across the foot of a
        white card holding the links, as a box's Add a field is
        (`ListCard`, `AddRowButton`, `AddMenu row`).
    - **A field comes off by the X on its row** (the user's yes, Nov 10).
      Every field row in a category's Fields ends in an X ("Take … off").
      A field no place has answered goes at once; one with answers opens
      "Remove … from …?" (`?field=…&remove=1`), and Remove it or the
      browser's Back return to the list. The field's own screen no longer
      has "Remove from …". Address and Phone rows are only the X (they
      have no screen). Exceptions: the hidden hechsher-part rows have no
      X, and a category's "Delete this page" stays a small red link.
      Adds stay full width; removes stay small, on the thing they remove.
    - **A field's editable Choices come before "What you can change"**
      (the user's yes, Nov 10): Kosher Certification, Eruv and Services
      read What this is, Choices, then the switches. Ready-made fields'
      fixed choices were already chips in What this is. A field made here
      keeps Basics, Choices, Questions.
    - **Hover on a computer, chevron on a phone, admin-wide** (the user,
      Nov 10). A row that opens a screen of its own shows its chevron only
      where there's no mouse to hover with (`GoChevron`,
      `pointer-fine:hidden`); with a mouse, its row shades under the
      pointer (`slate-100`). That is every `AdminRow` (To do, Places,
      Watches, Reports, Category pages, Forms, Campaigns and the rest),
      the setup checklist and a category's field rows. Exceptions: a
      chevron that folds something open in place stays everywhere, since
      it turns to say whether it's open (field boxes, Home page tabs,
      phone boxes, Repeated searches, Banner photo, Within a walk, Look
      again's rows); and the picture of a visitor's row in Add a field
      keeps its chevron, since visitors' rows have one. A touch-screen
      computer counts as a phone.
    - **Save and Undo count only real changes** (the user, Nov 10: "even
      just clicking something triggers a change. And undoing something
      still says a change happened"). The rule as built, whole: the Save
      bar counts a change only when what would be saved means something
      different. A switch turned on and back off, a box's name pressed
      and left as it was, and fields in a new key order are no change.
      How: a category page compares by meaning (`draftMeaning`,
      `FIELD_FLAG_MEANS` spells out every switch, so a new one is a
      compile error until it's classified; `stableJson` ignores key order
      and unset keys); a form compares its questions the same way
      (`stepMeaning`). Where switching back was really lossy, it now puts
      back what was saved: Kosher questions and the certificate link
      turned back on come back as the page had them (their form section
      and the link's name kept, the link in its saved place; a link the
      page never had still goes right after its field); a filter turned
      off puts back how the field showed. Campaigns, Feedback and Pages
      already compared plain values. Swept by
      `CategoryEditorNoChange.test.tsx` over a copy of six real pages,
      every switch on every field's screen and every box name.
  - The switch and day pills are blue (the site's colour for a picked
    thing), BUILT.
  - **Computer home, more room** (board G5c, the user, Nov 11: "Yes, build
    G5c"): BUILT Nov 11. 72px between the home's sections (was 32px), now 48px
    (the user, Nov 11, once the cards were outlined: the gaps read too
    big; "you can fix the gaps too"), the
    first still 32px under the trust strip. "Know a place we're missing?"
    is a 240px-tall section with a 38px heading, bigger line and a 56px
    button; the navy Stay in the Loop box is 260px tall with a 38px
    heading, a 320px email box and 56px controls. Phone unchanged.
  - **Category pages open on the home tile's picture** (boards H4 computer,
    H5 phone; the user, Nov 11: "let's do H4 and the phone"). BUILT Nov 11.
    Computer: the band is a 240px photo under a dark gradient carrying "N
    PLACES", the title at 44px (now the page's h1) and the distances line
    in white; the search is a white pill on the photo's bottom, 688px wide.
    Phone: the same picture, 120px, edge to edge under the header, no
    second title; the rest as before. Changes to what was there: the round
    category badge and the thin 132px strip are gone (the home tile's photo
    now grows into the band instead of the badge morphing); listing rows
    are a step bigger on a computer everywhere they're used (18px name, 48px
    picture), phones unchanged; the count shows twice ("71 PLACES" on the
    photo, "71 listings" over the list, which counts what's filtered).
    Not drawn, decided while building: a category with no picture gets its
    colour behind the words; a listing opened on a computer drops back to
    the old 132px band with no words (it keeps the top of the page, as
    decided Oct). Eruv's own page and Zmanim keep the old band.
  - **A category has one picture, its banner, and its icon isn't set any
    more** (the user, Nov 11: "the picture can just be the banner. So maybe
    we don't need the option to change the icon"; "Yes, build it"). BUILT
    Nov 11. The admin's Banner photo (else the older pasted card photo) is
    the computer home's tile, the category page's photo and a phone's
    picture under the header. The Icon section is gone from the category
    editor (emoji box, Browse icons, "Or use a picture instead"); Basics
    still shows the icon beside the name, not tappable. Every category
    draws its kind's line icon; one with none of its own gets a plain
    four-squares line icon where its emoji used to show (badges, map pins,
    the nearby list). `icon_image_url` is no longer read or written (the
    column stays, no migration) and its upload route is deleted, so the
    soft 612px icon pictures on dev no longer show anywhere. Forms keep
    their emoji Icon field. Changes to earlier decisions: home badges
    (search rows) no longer show a category picture, and
    Food's page now opens on its banner rather than the picture set as its
    icon.
  - **No more flying picture** (the user, Nov 11: "when I click on a
    category card I see the background picture come flying in"). BUILT
    Nov 11: the home tile and the category page's photo no longer share a
    view-transition name, so the page just appears. Change to H4 as built
    (the tile used to grow into the photo).
  - **Outlined cards on the computer, photo tiles on the phone** (boards
    J1b and J2b, the user's "J1b and J2b"). BUILT Nov 11:
    - J1b: every white card on the computer home (Next minyan, Before
      candles, the map card, the trust band, Suggest a listing, the Explore
      box) carries a quiet grey outline all the time; under the pointer it
      lifts and the outline goes blue. One constant, `HOME_CARD_OUTLINE`.
      The photo tiles stay unoutlined. J1 (soft blue) not built.
    - J2b: the phone home's tiles stay three across, each filled by the
      category's one picture (banner, else card photo) with its name on it
      over a dark fade. A category with no picture keeps its tint and line
      icon. A long name grows its row rather than being cut. Change to the
      Oct 17 decision ("not the old photo tiles"): every tile is now a
      picture download (120px thumbnails from storage), inside the home's
      600 KB image budget. J2 (name under the picture) not built.
    - Each name is in the middle of its tile, over an even darkening
      ("I'm fighting my brain/eyes which wants to look center"). Changes
      J2b's name at the bottom over a fade. The computer's tiles keep
      theirs at the bottom.
    - The 72px gap above Right now is gone: it was the computer's spacing
      between card rows (G5c) collapsing through the phone's empty copies.
      Now 20px.
    - The phone footer is unchanged (the user: "I'm ok with how it is for
      mobile"). The computer's footer is a white band (K2).
  - **The eruv line on the computer's Shabbos card** (board L1, the user,
    Nov 11: "Yes, build L1"). BUILT Nov 11. From erev Shabbos or Yom Tov
    to havdalah (the same window as the phone's candles card), the This
    Shabbos card carries the phone's eruv line along its bottom, in a
    light grey band: the nearest eruv by name with a location, the summary
    without one, one that's down named first. The line is its own link to
    the Eruv page; the rest of the card still opens Zmanim, so on those
    days the card is a box holding two links. Weekdays: no line, one link.
    No line without an Eruv page.
  - **The computer home fits a narrower window** (the user, Nov 12: it
    isn't "so great at shrinking", and Suggest a listing beside Stay in
    the Loop came out badly). BUILT Nov 12. Each section now sizes itself
    by its own box, not the window, so it also holds up when an admin
    puts two in one row:
    - Suggest a listing and Stay in the Loop: words, then the button or
      email box under them, while the card is under 920px wide; side by
      side from there, as drawn. Two in a row are the same height.
    - The trust strip: under 900px, its heading on a row of its own and the
      three points sharing the row under it.
    - Next minyan and This Shabbos: under 448px, the round glyph goes and
      the time drops from 34 to 30px, so it stays on one line.
    - Looks unchanged at full width.
  - **The computer's This Shabbos card names only the place** under its
    times (the user, Nov 12: "Yes, just the place"). BUILT Nov 12. The
    Hebrew date and "from Hebcal.com" are gone from the card; both stay on
    the Zmanim page it opens, as Next minyan leaves its sources to its
    page. Change to an earlier decision: the line had been kept for
    visible trust.
  - "Kept up by the community" on the computer: F1b BUILT Nov 11 (the
    user's "Let's do F1b for now"). A full-width band below the hero photo,
    not overlapping it: shield, the trust line, and the phone sheet's three
    points, the whole band opening the same sheet as a centred dialog. The
    phone is unchanged. The "Kept by the Community" card is gone with it:
    a saved row of it draws nothing, the admin's card list no longer offers
    it, and its eyebrow and heading settings are removed (no migration; the
    two columns just stop being read).
  - The headline is 48px (was 40), in an 880px column so it stays on one
    line about as wide as the 688px search box under it. BUILT.
- **Minyanim by time opens on the page whose places have minyanim** (fixed
  Nov 11, PR #381's e2e). Any page can be given Davening Times now, and the
  test project's Food was, ahead of Synagogues. The search's "next maariv"
  and the home's davening link took the first page holding the field, so
  they landed on Food with nothing to show. They now take the page whose
  places carry the most minyanim (`minyanimPage`), the first holding the
  field only when none has any. The e2e tests pick the page the same way.
- **Filter tag on Kosher items and Hours** (fixed Nov 11, the user on
  Grocery's admin page). A field's row said Filter only for a Yes/No or
  Choice shown as a badge, so Hours ("Open now") and a list of items
  (Grocery's Kosher items, always the page's "Has" filter) showed none.
  The row now says Filter the way the site filters (`inFilter`), and
  removing a list of items warns that the filter loses it. A list of items
  has the "In the filter" switch like any filter now (the user: "I don't
  want any hidden rules"), saved as `itemFilter: false` when off, since
  saving had forced `filterable` off on every list; off, it leaves Filters
  and a search for an item no longer ticks it.
- **A shul's week finding no longer shows other weeks changed back**
  (fixed Nov 11, Mekor Habracha). Mekor's Nov 6 newsletter printed
  "7:00pm" for Friday Nov 13's Mincha (candle lighting 4:28); that was
  approved as read, and the listing's copy was later corrected to 4:30.
  The Nov 10 website read was filed with a copy of the whole schedule
  from before the correction, so To do showed Friday going back to 7pm.
  Approving was always safe (`rebasePart` puts on the finding's own week
  only); the queue list and job pages now show it the same way. The live
  item's own week (Nov 20-21) is right. A candle-lighting check was
  proposed and turned down (the user: "We are supposed to be an
  aggregator. If someone posts a wrong time that's not on us").
- **A website that changed after the newsletter corrects it** (the user,
  Nov 11, changing Oct 20's "the newsletter wins": "if they correct it
  then we should be correcting too"). On a day both give, a website page
  that changed after the newsletter's week was posted corrects that
  week's time for each tefillah it gives (`correctOlderWeeks` in
  listingPageRun.ts): one minyan each side, same tefillah or both evening
  ones; the week's other times that day stay. A page unchanged since, a
  week with no posted time, or a page with no change on record leaves
  the newsletter's week as it was. "Changed" is the whole page's
  fingerprint, so a page edited for anything else counts as newer too;
  the admin still approves each change.
- **The Add box's steps are in the address, and its first link is "Find
  the place"** (the user's yes, Nov 10). Each step of the + Add box is an
  entry in the browser's history (`?box=find`, `?box=find/add`, then the
  editor's row, `?box=find/add/hours`), so the browser's Back and Forward
  walk the steps as the header's Back does; before, Back from "Add to …"
  closed the whole box and lost what was typed. Closing the box takes its
  steps back off the address. Going back to the search and forward again
  starts the form fresh, as the header's Back always has. A reload closes
  the box (the box itself has no address). The first screen's link is
  "Find the place", what it opens, so "Fill it in yourself" only means the
  empty form; the Eruv page's keeps "Fill it in yourself", since it goes
  straight to the form. "Find the place" stays: it is the one search that
  finds a place already in the guide and opens its edit (Oct 5).
- **"More" is gone from a field's screen**, for a superadmin too (the
  user: "yes remove it"). The old field form (CategoryFieldEditor) is
  deleted, so its settings can't be reached by anyone now.
- **The Eruv's Add button** is right as built (the user, Nov 10).
- **Davening times, item lists and contacts in any of the admin's boxes**
  (the user: "that is what I want"), drawn there as they are on their own
  (the user: "Let's say same for now and if we need to change that we
  can").
- **A shul's website watch files only the upcoming week**, as a calendar
  does: this week, and next week from Thursday (listingPageRun's
  `upcoming`). Later dates on the page still tell which weeks have no
  minyan. The newsletter path isn't limited.
- **Rodeph Shalom's week** showed its 8:10 AM Shacharis crossed out and
  new when only the note's words moved ("Online; until 8:40 AM" to
  "until 8:40 AM; Online"). The user: still a change, but "Make it clear
  that the suggestion is only on the note." The queue card now gives such
  a minyan as one plain line marked "Note changed", the old note crossed
  out above the new, and its heading says "a change to notes in the
  schedule" (changeLines' `extras`; usual times the same).

## Waiting for a yes to change the live site (finished part)

0. ~~Migrations 095 and 096~~ Both on live (checked Nov 19: the map card's
   photo column holds City Hall, and `night_note` exists).
1a. **Watches on shuls' and mikvahs' own pages** are on the live site
   (checked Oct 23): Mekor, B'nai Abraham, Society Hill, Kol Tzedek,
   Rodeph Shalom, Leyv Ha-Ir, the Little Shul, Mikveh Israel, Sons of
   Israel, Lower Merion, Chabad of the Main Line, South Philadelphia
   Shtiebel and the mikvahs, among others.
1d. **Migration 085 (`watch.last_check`)** is run on both databases
   (checked Oct 23). A watch's last check is kept across reloads.
1e. **Migration 086 (`job_run`)** is run on both databases (the user,
   Oct 24; checked). The live jobs start recording once this branch is
   deployed.
1f. **Migration 087 (`job_run.kinds`)** is run on both databases (the
   user, Oct 25; checked). Each run saves its counts per kind from the
   next run on, so Last night's earlier nights fill in one night at a
   time (live, once this branch is deployed).
1g. **Delivery listings lead with their box (board B, Oct 27):** built as
   a setting on any link field (Admin → category → the link → "its own
   box first, with no Directions", with a title and the field it says).
   The box sits under the buttons: its words, then a wide Join the group.
   The link isn't a round button too, and there's no Directions (Mike's
   kitchen is 52 miles away). Set on dev's Food "Delivery WhatsApp Group"
   (title Delivery, words Delivery Details). Live needs a yes for the same
   setting, after this branch is deployed. **Written to live Oct 27 with
   the user's yes** (backup in `backups/`, untracked); shows once PR 363
   deploys.
1h. **Two delivery group links: done by the user** (Oct 27). That Sushi
   Spot - Lakewood's and Shlomo's Delivery WhatsApp Groups, added by the
   user themselves.
1i. **Dottie's Donuts /shop listing (f52e1951): done** (Oct 28, with the
   user's yes). Menu link changed from /shop to https://www.dotties.com/
   on live, nothing else (backup in that session's scratchpad). Its
   flavours get dated from that menu once PR 365 deploys.

1j. ~~FINE WINE & GOOD SPIRITS has no Google place~~ Done Oct 28, by an
   edit that evening: it has the store's place id, Google keeps its name,
   hours, phone and website, and the nightly sync reaches it (checked
   Nov 19: last synced that morning).
1k. **Migration 092 (`look_again`)** is run on dev and live (checked Nov 3,
   after PR 373 deployed: live's table has every column, no rows yet).

1l. ~~Migration 094 (`eruv.details`)~~ On dev and live (checked Nov 19:
    live's eruv rows have the column).

## Getting the branch live (finished part)

3. **Merged Oct 17.** The live Keystone-K watch's first run (07:00 UTC
   daily) will file about 34 suggestions at once and email the admins one
   digest. The test project's daily watch run is on `main` now too.
5. **Menu watches start on the live site Oct 18** (merged with #324, no
   migration). The first daily run, 07:00 UTC Oct 18, gives every live food
   place with a menu link a watch of its own (17 on Oct 18, created by "menu
   links" on the Watches tab) and only records each menu as it is. From
   then on a menu is read every morning for free; the AI (`OPENAI_API_KEY`)
   reads it only when its words change, at most 3 a run, and dishes the
   listing doesn't have wait on the Main dishes tab. Pausing one stops it;
   removing one brings it back the next morning. The test project's daily
   run makes the watches but never calls the AI.
6b. **Mekor Habracha watch** (built Oct 18 on
   `claude/unruffled-aryabhata-926203`, no migration; the comparison in 6a,
   made daily). A website watch on mekorhabracha.org/center-city is read
   by code, never the AI (`src/lib/mekorWatch.ts`, `mekorRun.ts`). It
   matches each Mekor place to a guide listing by its certificate link
   (Keystone-K's shared pages don't count), else by name and street number
   or phone, and files nothing when unsure. It never changes a listing: each
   difference goes to the queue as "Mekor Habracha list (automated)",
   quoting Mekor's entry: a place the guide lacks (Google is asked first,
   and a closed one is skipped; an archived one says so), a hechsher the
   guide shows that Mekor doesn't, or Mekor's other than Keystone-K, and
   an IKC place Mekor doesn't list (removing IKC, for a person to decide).
   Keystone-K is never added or taken off from here; Keystone-K's watch
   owns it. It never re-files what it filed before, approved or rejected,
   and skips places already in the queue from anyone. It files nothing if
   it reads fewer than 40 places.
   **Production dry run, Oct 18 (read-only): 18 suggestions**, as 6a,
   plus Primo Water Ice. Mekor's is in Cherry Hill, the guide's in Haddon
   Township, a different branch, so it's filed as new.
   On the test project the watch row exists and filed 15, and a second
   run filed nothing. Until this merges, the test project's daily run
   treats it as a plain website check.
   **Live on Oct 19** (the user's yes): the watch is on production's
   Watches tab as "Mekor Habracha kosher list". A dry run against
   production that day read 78 places and found 18 differences, one of
   them closed on Google (Z Candy Bar), so 17 to file. It was added
   straight to the database, so it didn't run at once: it files at the
   next daily run (07:00 UTC), or at once with Check now on the Watches
   tab. Its agreement dates listings only once `redesign/oct18-fixes` is
   deployed.

## Up next: Site → Category pages, organised and cleaned up (finished part)

**Built Nov 9: How it looks as tabs** (the user, on boards 33d-34c: "I
love ths. This is exactly it"). Copies of the boards are in
`docs/mockups/how-it-looks-tabs/` (the canvas stays with the old Claude
account). `FieldLooks.tsx`: the four stacked panels are tabs, List · Filters
· A listing · Adding, in the same control as the page's Page / A listing /
Adding. Each tab is a phone-width stretch of the screen, the field outlined
and the rest faded:
- List: three made-up rows, each answering the field differently (Meat,
  Dairy, Parve), in the community's own neighbourhoods.
- Filters: the sheet over the list, Open now first, the field's filter
  working, the others faded.
- A listing: header, facts line, buttons (no Directions: no address), the
  boxes.
- Adding: Add to Food, the row asked before the field's, then the field's
  row open with its neighbours.

Filters shows only while the field is in the filter, Adding only where
visitors add. A sheet scrolls itself so the field is in sight. A field
opens on the first tab it is on (Delivery Details on A listing; the user
didn't object to that recommendation). A field asked only after an answer
(Delivery Details, after Store Type is Scheduled Deliveries) gets that
answer on the made-up place and is asked with Store Type. Anything else
asked only after an answer is left off, as the site leaves it off. Places
are named for their type only when the field is a type ("A bakery"), never
for an answer about them ("An orthodox"). Differences from the boards, all
from following the site: the row before Kosher in Adding is Store Type,
not Address; Filters shows all of Food's ten hechshers, so the Show button
is below the fold; Delivery's box names "Delivery Details" inside it, because
it holds two fields; the delivery place is "A place", not "A caterer".

Fixed Nov 9 (the user: "I don't see that for denomination"): "In the
filter" turned off on a Choice, a Yes/No or Hours came back on with the
save, and the panel kept In Filters. Saving now keeps it off. Off, a
Choice also leaves the row (the row's default is "badge and in the
filter"); Show it on a row puts it back. No stored
field had a filter turned off, on dev or live, so nothing saved changes.
"A link for places not listed here?": its "Words" box is now "What the
link says" (it's the link under the list, "Not listed here? Find more
kosher food"). Dev's pretend Riverton Food page (one pretend place) was
deleted at the user's word, so it's no longer offered as a ready-made
page; live never had it.

Built Nov 9 (the user: "Yes, build it"): a page with no places yet shows
a made-up one in its preview, on Page and A listing, with a strip above
the site's header, "A made-up place, until this page has real ones". It's
How it looks' made-up place (every field answered by type), plus a 555
phone; no address, so no directions to a real street. Never saved; the
first real place, or one added in the preview, replaces it
(CategoryPreview.tsx). Fixed the same day (the user: "Yes, fix it"): in
the admin's preview a page with one place drew its card as a tall white
block running under the footer (Cemetery too; the real site was fine).
The frame was an about:blank document, which has no doctype, so it laid
out in quirks mode, where a card's h-full stretched to the page. The
frame now starts with a doctype (DevicePreviewFrame.tsx), so the preview
lays out in the same standards mode as the site: every portal preview
(category pages, forms, site settings).

- No Map switch for the site either: the Map is on when the header or a
  tab links to it. Code change only. BUILT Nov 5 (`linksToMap`, navTabs.ts):
  the header and phone tabs link the Map with or without its row, the
  home's View Map shows wherever it's linked, and Category pages has no
  Map row (its old addresses open the list). Its row stays, holding the
  zoom radius. Live: only Philly, Map on and linked, so nothing changes
  there; dev's Riverton (no Map row, linked by default) gains one.
- **Step 1 BUILT Nov 5** (redesign/oct18-fixes): the list is one box of
  rows (glyph, name, "N places" or "Eruv page" / "Times page" / "Map
  page", Hidden), "+ New category page" beside the heading. A page has
  On the site, Basics (icon beside the name, Banner photo row),
  Fields, Questions (two No / Yes) and "Delete this page" at its foot
  (the Eruv's counts its eruvim and watches first). On a phone Basics,
  Fields and Questions open folded, each with its line. Adding Address
  puts the page on the map (a tick until step 3). `/categories/restaurant` (no
  `cat:`) opens the page now.
- Not on the drawing, in step 1: the Map was a row ("Map page") opening
  its On the site switch until the header/tab links decided it; gone
  Nov 5 (above). Pin colour is off
  the page (not drawn); a saved colour keeps working. Group the list
  and the question card are off the page too, waiting for Before it's
  opened (step 4); saved values keep working. Places within a walk and
  On each listing stay as they were until step 3.
- **Step 2 BUILT Nov 5** (redesign/oct18-fixes): "+ New category page"
  opens What kind of places? (search, every community's listing pages
  with fields of their own, by name, the first three as the line,
  "Already a page" opening this community's own), then "+ Make your own
  page". A copy starts with its fields and kind; one made from nothing is
  Plain. The kind radios are gone. "+ Add a field" opens Add a field
  (search, "All pages" or one page, every field once by name with its
  pages and choices; Address, Hours, Phone, Website as "Most pages").
  A row opens the field: the pages it's on, In the list, In the filter,
  On Add a place, "Add to <page>". Nothing matching offers "Make your
  own: <typed>"; Make your own picks a kind, then opens the new field's
  screen. Read through `/api/admin/ready-made` (an admin of any
  community).
- **Step 3 BUILT Nov 5** (redesign/oct18-fixes): Fields is the opened
  listing's boxes in a visitor's order (`fieldBoxes.ts`, read the way
  ListingView lays them out): Top, then the boxes the listing makes itself
  (Food's Delivery, What isn't kosher, Main dishes, Davening times), the
  admin's boxes with This Shabbos among them, lists of contacts in no box,
  Contact, About. A row opens in place to its fields; Address and Phone
  are rows in Contact, each opening a screen with "Remove this field" (the
  "Every place has" ticks are gone; Hours, Website and Photo are fields
  like any other). The admin's boxes drag, rename in place and have the
  trash; a field moves by dragging it onto another box's row (dashed blue,
  or red with why when it can't go there), or with the arrow keys on its
  handle. "+ Add a box" opens a New box, its name selected. A field added
  from one of the admin's boxes goes in it, and the box a new field lands
  in opens. Within a walk is its own box ("+ Add a page", rows "Food · Up
  to 30 min · by Food Type" opening in place). Copying a page now saves
  its boxes too (the create never sent them). ListingPartsEditor is gone.
- Not on the drawing, in step 3: A main card and a
  Shabbos card can be taken off but not added (no drawn way); "+ Add
  audience group" sits beside "+ Add a box". A New box left empty isn't
  saved. Within a walk shows on every page with an address, "None" when
  it has none (boards 4 and 6 leave it out, but it's the only way to add
  one). A press while a name is being typed only puts
  the keyboard away, so the first tap on a row after typing doesn't open it.
- **Step 4 BUILT Nov 5** (redesign/oct18-fixes): Before it's opened sits
  between Within a walk and Questions: a sample card (the page's first
  choice of each field, "Neighborhood", "Open until 8 PM", the line being
  opened outlined), then First, Second and Third line, each opening in
  place (`cardLines.ts`). What the card works out says "Automatic" and
  stays first; a chosen field has a handle and an ×; "+ Show a field"
  opens Show on the second (or third) line, those on the card marked "On
  the card". No DB change: a choice's `onCard`, the photo's `onCard:
  false` (initials instead) and a short line's `showInHeader` are on the
  fields. A field never set keeps the old rule (a badge with a filter),
  so no live page changes; read on dev (22 pages) and live (16), the old
  and new second lines match on every one. Taking a field off the card
  leaves its filter; reordering a line moves only that line's fields.
  "Not everything here is kosher" now shows for a caveat field even when
  it's off the second line.
- Not on the drawing, in step 4: Synagogues' boards list Next minyan and
  the minyan's note, but a shul's category row shows neither (the user's
  Oct 15 decision), so they aren't listed. A grocery's items line isn't
  listed either. The photo row has no handle (it's always first), and
  "+ Show the photo" brings it back once it's off (not drawn). A field's
  screen still has "Also show on the collapsed card", which sets the same
  thing. The preview stays beside Show on the line, as on every sub-screen.
- **Step 5 BUILT Nov 5** (redesign/oct18-fixes): "Remove this field" on a
  saved field counts its answers first. With some, it opens Remove <field>
  from <page>? (board 16): "N places lose their answer", "<page>'s filter
  loses <field>" when it's a filter, Remove it / Keep it. Remove it goes
  back to the page with one change; Save then clears the answers without
  the amber warning. With none, or a field only this draft has, it just
  goes. Address and Phone ask the same way. The amber warning at Save is
  left only for when the count couldn't be had.
- Not on the drawing, in step 5: Address's step also says "<page> comes
  off the map". The field screen's own button still says "Remove" (the
  boards say "Remove this field", as Address and Phone do).
- **The user's notes on the build, Nov 5**, fixed the same day: "+ New
  category page" sits right of the heading on a computer, level with it
  (board 1; it had been above the heading). Banner photo opens to the Home
  page photo's picker (Upload image, Paste image, Paste URL, Remove, a wide
  crop), in place of the banner upload with its own preview and a second
  pasted-address box; a page's older pasted photo shows there until a new
  one is chosen, and choosing or removing one clears it, so a page has one
  photo. The Map and Eruv pages' Basics use the same picker. Add a field
  matches boards 7-12: no page beside it (or beside a removal, board 16),
  the list scrolls in its own box with Make your own field under it, a
  field's samples stacked one per row with filled chips, the first
  filter chip solid, and "Make your own" titling the kinds.
- Not on the drawing, in those fixes: the page menu stays the width Places'
  menus are (170px, the board's is as wide as its words).
- **Preview BUILT Nov 5** (the user: "Yes, build both"): beside a page's
  settings, Page · A listing · Adding (boards 4, 5). A listing opens the
  page's fullest place (the most fields answered, `fullestListing.ts`);
  Adding is the real Add form, sending nothing. No Adding on a page
  visitors can't add to. Tapping it opens that one full size.
- Not on the drawing, in the preview: Page is a computer's, A listing and
  Adding a phone's; Computer · Phone is gone.
- **Handles BUILT Nov 5**: the listing's own boxes before the admin's
  (Delivery, What isn't kosher, Main dishes, Davening times, a named card,
  a mikvah's sections) drag among each other, saved as `ListingParts.lead`
  (link, caveat, main; unset is that order), and the listing and its
  preview draw them in that order. No migration: it's in `listing_parts`.
- **Renamed in place too, Nov 5** (the user: "even ones that could be
  moved like Delivery"): the listing's own boxes take a new name where the
  name comes from (`renameListingBox`). Delivery: the link's box title.
  Main dishes and a list of contacts: the field's name. A mikvah's
  section: its yes/no's filter word, so the filter chip says it too. What
  isn't kosher: a new `caveat.title` on the hechsher, which the listing's
  heading reads (`caveatTitle`). Not renamed: Davening times (the listing
  heads its boxes Usual weekday times, This week's schedule, and so on),
  This Shabbos, Top, Contact, About.
- Not on the drawing, in the handles: they stay above the admin's boxes,
  and a mikvah's sections move as one (the listing draws them together).
  The main thing is one slot, so Main dishes and Davening times on one
  page couldn't be split (no live page has both).
- A field's own screen BUILT Nov 5 (board 13, `FieldScreen.tsx`), after the
  user's note that it still opened the old form: its name and kind beside
  it, Basics (Name, the note under it on Add a place, a link's button
  words), Choices as rows with handles and ×, "+ Add a choice" and the
  Other switch, then only the questions its kind asks as No / Yes
  (required, part of the filter, both at once), and "Remove this field".
  Opening a field turns the preview beside to Adding. A choice is renamed
  by removing it and adding the new one; Save still offers to update the
  places that had the old one.
- Add a field says every field's kind on its line (hours, phone,
  davening times and text said only their page) and draws each as it's
  filled in, not an empty box (the user, Nov 5). BUILT ff32ea7b.
- The listing's own boxes have no "+ Add a field" (the user noticed, Nov 5):
  the listing puts a field in them by its kind, so one added there wouldn't
  stay. Not drawn.
- BUILT Nov 7 (canvas row "Each kind of field", the M boards): a
  ready-made field's screen reads like a shop listing, before adding it and
  after. "What this is" has a short paragraph (what it is, what people fill
  in, what visitors see) and its Choices or what it Comes with. Then "What
  you can change": switches for Required, In the filter and Your own
  choices, or "Nothing" when none apply. Then Add to / Remove from the page,
  with the page beside it on a computer (opened on Adding). The name, note
  and what it does are baked in. The paragraphs are drafts
  (`src/lib/fieldAbout.ts`). A field made with Make your own is marked
  `madeHere` and keeps the old editable screen. A choice a page adds is
  marked `own`, and other pages don't get it with the field.
- Decided Nov 7: "How many, on the row" is not something a page changes
  (the user: "lock that in"). In code it is `showCountInHeader`, which makes
  a list the page's main list. It stays with the field: on for Kosher items
  available and Main dishes, off for any other list. Only the superadmin's
  More still shows it.
  - Food Type and Kosher Store: choices are set, no "Your own choices".
  - Kosher Store: "Other" isn't a choice. `scripts/kosher-store-no-other.mjs`
    applied on dev, and live Nov 8 with the user's go-ahead (philly Grocery
    only; no place or pending submission ever picked Other). Live's cached
    copy updates on the next deploy or an admin save of Grocery.
  - Kosher Certification: "Everything here is kosher?" is a switch, since
    some communities never have a partly kosher place (Riverton's has
    none). Off drops both questions from the page; on adds them as Food asks
    them (src/lib/kosherQuestions.ts). Before adding, off adds it without.
  - Fine as they are (the user, Nov 8): Childcare Services, Sukkah Size,
    Store Type.
  - Yes or no can be Required (BUILT Nov 8, FieldScreen's NEVER_REQUIRED).
    A yes or no starts unanswered, so required means someone picks one.
  - Dietary options: removed Nov 9 (the user). Off the starter Food page
    (src/data/categories.js, categoryTemplates.ts) and dev's Riverton Food.
  - Kosher Certification: no "Other Kosher" choice where Other is typed in
    (the user, Nov 9). `pickableOptions` drops any choice starting "Other"
    once allowOther is on, so it's never offered twice.
    `scripts/kosher-cert-no-other.mjs` takes it out of the stored choices:
    applied on dev. Live dry run: philly Food drops "Other Kosher", no live
    place picked it. Applied live Nov 9 with the user's go-ahead; live's
    cached copy updates on the next deploy or an admin save of Food. Note:
    mekorWatch's `certsIn` still writes "Other Kosher" for a supervisor it
    doesn't know; it shows as typed-in text, so it's left as is.
  - Paragraphs written Nov 9 from the user's notes (fieldAbout's WRITTEN):
    Kosher Store, Services, Size, Store Type, Keilim, Men's and Women's
    tevillah, Email, Short description (shows under the name on its row),
    Women's email (the mikvah's women's side).
    - Davening times: three switches, sign-up minyanim, join from home and
      summer or winter only (`minyanOff` on the field). Switched off, the
      minyan editors don't ask it, and More is gone when nothing is left
      under it. Days, times and zman times always stay.
  - BUILT Nov 9 (the user: "some fields have no edit and some have edit.
    If you can edit then you can fully edit"): a ready-made field's
    choices are either the community's or locked. The community's
    (fieldRules' `choicesEditable`): Kosher Certification, Hospitals' Eruv
    and Services (decided here: childcare varies by community, nothing
    reads its values). Those get the full Choices box: rename in place,
    ×, drag, + Add a choice, and the Other switch. Every other ready-made
    choice field is locked, not even added to (Sukkah Size per the user;
    also Food Type, Kosher Store, Store Type, Denomination, Cemetery's
    Type). This goes back to the Nov 5 boards 14 and 15, which the Nov 7
    build had turned into fixed choices plus "Your own choices". No page
    on dev or live had a choice of its own, so locking dropped nothing.
    A rename changes only a choice's words (`label`), never its stored
    `value`: everything that shows a choice looks its words up, so
    answers follow and a watch writing the value still matches, with
    nothing to move. A field made here renames the same way
    (src/components/admin/ChoiceList.tsx, shared by both).
  - "What this is" has less in it (the user, Nov 9: "seems like a lot
    going on"): only Choices are chips, and only when locked. Comes with
    is a sentence at the end of the paragraph.
  - BUILT Nov 9, later (the user: "something that's pretty explicit on
    what it is", and a way to learn what a watch is): what keeps a field
    up to date is a line of its own under the paragraph, "Watched:" in
    bold, each source a sentence with how often it really runs: "Google
    updates it about once a week, for places found on Google. For places
    not on Google, a check every Sunday makes sure the link still works."
    Websites, menus, the kosher lists and Refuah say "every night", shul
    emails "as they come in". It ends in a link, How watches work: a
    screen of its own under Watches (`/[community]/admin/watches/about`,
    WatchesAbout.tsx), also linked from the top of Watches. It says what a
    watch is in a sentence, what each reads and when (Google straight onto
    the listing unless a field was typed in by hand; the rest wait on To
    do; an eruv's up or down goes live), and what's left to the admin
    (sources in Places, yes or no on To do, a job off on its page). A
    test ties its "every night" and "every Sunday" to the jobs' schedules.
  - BUILT Nov 9 (the user: "I'm not seeing an edit listing option in the
    preview"): the preview's A listing has Edit listing at its foot, as a
    visitor sees it, when the page lets visitors edit. It opens the
    visitors' editor; Send shows the change in the preview and sends
    nothing, like every send there (previewSend.tsx).
    Recommended rather than a tooltip: a tooltip can't be opened on a
    phone, and a screen of its own keeps Back working. Not a walkthrough:
    one short screen, per "less reading".
- BUILT Nov 9, later (the user: "these add a field pages seem to not
  register as a new page so back and forward in the browser doesn't work
  well"): a category page's screens are in the address and the browser's
  history: a field (`?field=`), Add a field's list, a field looked at and
  Make your own (`?add=`), a card line's picker (`?line=`), the preview
  full size (`&preview=1`) and a Remove step (`&remove=1`). Back, Forward
  and a reload land on each; a reload on a Remove step counts the places
  again. Written through Next's router (useScreenHistory.ts), one move at
  a time, never history.pushState, which after a reload left Back from
  another tab changing the address without drawing the page. The leave
  guard ("Leave without saving?") moved to src/lib/backGuard.ts, loaded
  from the root layout so its Back listener comes before the router's:
  added in an effect it came after, and Back out of a page with unsaved
  changes left without asking, unless the page had been loaded directly.
  Proved in a real browser by e2e-admin-write/editor-screens.spec.ts.
  The other admin screens followed later the same day (below).
- BUILT Nov 9, later still: every other screen inside a place is in the
  address too, so Back, Forward, a reload and Back from another tab land
  on each. Places' open place (`?place=`, `?add=`); a row of a listing's
  editor and a minyan or person in it (`?row=minyans%3Aweekday/0`); in a
  place, what a read found (`?found=`), a source's Change over the listing
  (`?over=`) and a change's Edit (`?edit=`); an eruv's row and its Change;
  in To do, a new place's or a change's rows and minyanim, and a broken
  check's Give (`?step=`, under the thing's own name, since a place's
  things are mounted side by side). Closing a step on the screen steps
  back over its entry; where the entry behind isn't the place (opened from
  a link or a reload) it replaces this one instead, so Back never leaves
  the admin. src/lib/stepAddress.ts is the address side,
  useStepsInAddress.ts keeps a screen and the address in step;
  useHistoryDepth is gone. Proved in a real browser by
  e2e-admin-write/place-screens.spec.ts (a listing and an eruv in Places,
  a new place and a change in To do: 4 of 4 failed on the old code).
  Not in the address: To do's Find the place sheet, the Archive question,
  and an eruv being added (a reload there starts it again). A broken
  check's Give and a change's Edit are covered by unit tests only: the
  test project has no job readings to put a broken check in To do.
- BUILT Nov 9 (noted by the user Nov 7: the preview beside a field showed
  it only as a "+ Denomination" link, and opened full size it went away):
  beside a field, before adding or on its own screen, Adding opens on that
  field's row, so it shows what people adding a place fill in. Full size
  keeps the same copy, the field included, still open on it. That row is
  not an entry in the browser's history, so Back goes back to the field
  screen rather than closing it. A still picture was not needed. Nov 9,
  later (the user: "when you click on the adding screen the field isn't
  there"): Adding opened on the first field, and a new field not named
  yet wasn't found at all. It now opens on the field the screen is on,
  including one just made (previewFocus.ts), beside and full size.
- (Changed Nov 10: every box renames now; see "Every box takes every
  field" above.) Decided and BUILT Nov 7 (the user: "lock the name"): a ready-made
  field's box on the listing keeps its name. Delivery, What isn't kosher,
  Main dishes, a list of contacts and a mikvah's section have no Rename
  unless their field was made here with Make your own. The admin's own
  boxes (a hospital's "Who to call", "Rides"…) still rename. This takes
  back part of 906bc5eb (Nov 5), which let every moving box rename.

## Small open decisions (finished part)

8. ~~Counts on the admin's To do tabs~~ Done with the admin redesign
   (Oct 29): To do is one list, and the nav shows its count.

## Planned: the admin redesign (started Oct 28, brief agreed Oct 28) (finished part)

1. **Audit: DONE Oct 28.** `docs/admin-audit.md` has every field traced to
   the site. About 20 settings are dead, about 25 are mislabelled, and seven
   are clear bugs (top of that file). The same work is split across screens:
   two search tabs, the queue vs Watches, two archives, two admin rosters.
2. **The clear bugs: DONE Oct 28.** Six fixed on `redesign/oct18-fixes`:
   the hero photo can be cleared (no more City Hall on other communities),
   the top nav can go empty without defaults reappearing, the dead heading
   fields no longer block Save, `/admin/dishes` goes to Watches, the opened
   review hides Approve until there's an address, and Watches names any
   job that didn't load. "Suggest a Listing" going with its row is
   deliberate; the redesign shows it in the admin.
3. **The brief: AGREED Oct 28.** The user took all nine recommendations.
   Places is the content an admin looks after (every listing; edit one
   directly, add one, bring one back); Site is how the site is set up, so a
   category page there holds its settings and kind, not its listings.
   https://claude.ai/artifact/K8CbQxbpQbLyxJeJ5EQ2ad. Who it's for, what
   done means, design rules, the shape: To do, Places,
   Site, Reports, and a gear menu for Team and Communities, with a table of
   where each of today's screens goes. Nine questions, each with my
   recommendation: category kinds instead of slugs, deleting the dead
   settings, one Save bar, folding `/philly/inbox` into To do, where About
   and Privacy live, phone support, a setup checklist, what Reports holds,
   nav counts. Build order: clean-up, shell, To do, Places, Site, Reports
   and gear, checklist.
6. **Build, step 1 (shell): BUILT Oct 29.** A sidebar on a computer (To
   do, Places, Site, Reports, then Settings, View the site and who's
   signed in), a top bar with a gear and four tabs along the bottom on a
   phone (`AdminFrame.tsx`, `adminAreas` in `adminNav.ts`). Every screen's
   heading is its area's name, with the area's pages as tabs under it.
   Site on a phone says "Open on a computer to edit the site". One look
   for boxes, rows and empty screens (`AdminUI.tsx`); empty lists say
   "Nothing to do." Intro paragraphs gone from every tab. History is in
   the nav (Reports), with Approved/Rejected pills. Metrics is called
   "Numbers" for now: it shows decisions, not visits, until step 5.
   Still to come: the To do count (step 2, so it counts the one list).
   Found on the way, for step 5: Metrics says 22 pending on dev while the
   queue holds none, so its counts disagree with To do.
8. **Build, step 3 (Places): BUILT Oct 29.** Every listing in one list
   (board 5): "N on the site" and Add a place, a name search, a category
   menu, and pills On the site, No address and Archived (the old Archived
   tab is gone; `/admin/archived` lands on `places?show=archived`). A row
   says when it last changed, amber when the address is missing, with its
   category on the right. A place opens in the whole-listing editor and
   "Update the listing" saves it straight to the site, filed as an
   approved submission so History still has it
   (`/api/admin/listings/[id]`, PATCH). "Archive it" asks once. An
   archived place opens to "Bring it back" or "Delete for good" (asks
   once). Add a place uses the category picked, or asks which.
   Not as drawn: nothing.
9. **Build, step 4a (Site by screen): BUILT Oct 29.** Site's tabs are the
   site's screens (boards 7 and Menus): Home page, Category pages, Forms,
   Header and menus, Campaigns, and About and Privacy for the site owner.
   The old Basics / On a computer / On a phone addresses land on Home page
   or Header and menus. Each settings tab shows the real home page beside
   it with what hasn't been saved, on a computer or a phone, and saves
   through one bar along the bottom ("2 changes", Undo, Save); leaving with
   changes asks first (`SaveBar.tsx`). Home page: Top of the page (big
   line, line under it, search box, photo), the cards below it as rows that
   open in place (Small line above, Heading, Width, Move, "Take it off",
   which asks once), Category groups, and the link-preview words. Header
   and menus: Name and logo, the computer header's links, the phone tabs,
   and Feedback with a switch. Forms is its own tab with "+ Add a form".
   Subscribers open inside the email sign-up card.
   Not as drawn: the header links and phone tabs keep their old editors
   (fields per item, not rows with switches and drag handles); the photo
   keeps the shared picker with its address box; Davening and Listings are
   two rows, not one; the link preview has Title and Description, not one
   line; Name and logo sit here until step 5 moves them to the gear; the
   Forms tab's list is still the old cards (step 4c); About and Privacy is
   the old editor (step 4c).
11. **Build, step 4c (Forms, Campaigns, About and Privacy): BUILT Oct 29.**
   Forms: a list with Feedback first, then each form, saying where it
   shows and On/Off. Feedback has its own screen (footer button, heading,
   after sending, "On the site", the form beside); it left Header and
   menus. A form's screen: "On the site" (at once), Responses, its
   questions as rows under their sections, saying what each takes and when
   it's asked, each opening its own screen; After sending; the phone
   preview beside. Every edit is kept as a draft by itself a moment later,
   the bar says "Draft · N changes, not on the site yet", and only Publish
   puts it on the site; Throw away goes back to what's on the site.
   Campaigns: a list saying what each opens, when, and which is on now;
   each its own screen with a preview card and Delete asking once. About
   and Privacy: one note that it's one copy for every community, the two
   pages as a switch, the Save bar.
   Not as drawn: questions move with ↑ ↓ on their own screen, not by
   dragging; a question's screen still has the old settings inside; the
   form's name and icon are in a third box, "Its tile" (not drawn);
   "+ Add a form" and "Delete this form" are kept (not drawn); a
   campaign's photo is shown, not picked (it's fixed in code); the
   campaign preview has no Computer/Phone switch; "Button first" is kept.
12. **Build, step 5 (Reports and the gear): BUILT Oct 29.**
   Reports (was Metrics): Week / Month / Year; listing views as a bar a
   day (a month, for a year) with "N since …"; Most viewed places; Decided
   this month as Taken / Left for New places, Changes and Removals,
   grouped the way To do groups them; Searches nobody found (how many
   different searches); History. History is no longer its own tab: it
   opens from Reports, says Taken / Left, and a left-out card shows the
   reason it was left out. The gear: Team lists every admin, adds one, and
   removes one (asks once; nobody can remove themselves, your own row says
   "You"), and has your two email switches; Community has Name and logo
   (moved off Header and menus). Communities (site owner) no longer has
   its own admin list: it links to that community's Team.
   Migration 089 (`submission.review_reason`) is run on dev and live
   (Oct 29).
   Fixed on the way: saving a Site tab sent every setting, so a tab left
   open could put back an older name or Feedback heading. It now sends
   only what changed on that tab.
   Not as drawn: nothing. Gone, as drawn: the Pending count (To do has
   it), approval rate and time to approval.

## Drawn Oct 28: the computer home and Before candles (waiting on the user)

Canvas https://claude.ai/artifact/FtEAS6MWeWHynqJHzaRURu, 5 boards, with
real prod numbers (Friday Oct 30, 1 PM; candles 5:44 PM).

- **Before candles by item.** Today it shows the fewest open stores that
  cover every item (`beforeCandles()` in `src/lib/todayHome.ts`), which
  is usually one store (Trader Joe's on Arch has all three). Drawn instead:
  one row per item, "Challah · 10 stores open · closest 0.2 mi". A tap
  opens Grocery with "Has: Challah" and "Open now" on. Board 2 adds an
  "All three in one stop" row on top, as the other option. Board 3 is the
  Grocery page it lands on.
- **The computer home doesn't need a redesign.** It catches up with the
  phone: the trust line takes the subhead's place in the hero, and Right
  now (candles card plus Before candles on Friday, Food and Grocery open
  now on a weekday) sits beside Browse everything. Dropped: the Upcoming
  Davening, Kept by the Community and Shabbat & Holiday Times cards (Right
  now and the candles card answer them). The email signup becomes a thin
  band above the footer.
- **Decided Oct 28: per-item rows alone** (no one-stop row). **Built** on
  `redesign/oct18-fixes`: `beforeCandles()` now gives a row per item (stores
  open now with it, the nearest's distance), counted with the Grocery page's
  own Has and Open now checks so the number is the list a tap opens
  (`candleItemHref`: `?openNow=1&has_m=Challah`). "Other stores ›" is gone.
  An item no store open now lists still gets its one line. One category
  answers every row, the one whose open places carry the most of the items
  (Grocery): Food's main dishes are an item list too, and on the test
  project they answered "Challah" and "Chicken" with restaurants until this.
- The computer home (boards 4 and 5) was overtaken by board U1 (built
  Nov 15; see the top of this file).

## Building: the Watches tab by kind of place (drawings settled Oct 24) (finished part)

1. **The tab's rows and each kind's page: BUILT Oct 25.** The tab starts
   with a row per category in the site's order (alphabetical): its
   sources line, then waiting for you / not checked / up to date, then
   "Not watched:" for the kinds with no address. Each row opens
   `/<community>/admin/watches/kind/<category>`, with the three tabs.
   `watchPlaces.ts` puts each job's own standing for a place together,
   so the counts can't disagree with the job pages. A list's finding
   on a grocery goes under Grocery; a place only a list has goes under
   Food. Not done yet, on purpose:
   - Every row now opens in place (pieces 2 to 4).
   - The old job rows stayed under "Job pages" until pieces 2 to 4 held
     what they did; the job pages went Oct 26 (piece 6). The watch list
     and Add a watch are gone (piece 5, What's tracked).
   - On the test site Food shows 25 waiting (mostly places only a kosher
     list has), 22 not checked and 49 up to date.
   - Shuls: this week's (from its newsletter or page), usual weekday,
     usual Shabbos. Mikvahs: a box per section. Food: Dishes, Kosher.
     Hospitals: their Refuah boxes. Eruvim: Status, Details (from its
     website) and Map, as the Eruv page has them (Oct 25).
   - Then Google's fields ("Name and contact", or "Hours and contact"),
     its website's, and a person's, each a box of its own. Google's and
     the lists' have no Change.
   - Under them: Add a source (a shul: a page or its newsletter's email;
     a mikvah: a page; a food place with no menu link: its menu page),
     Read it now / Read them now (none with only Google and a
     newsletter), Open its listing.
   - Change gives a page in place of the one read (the old one is
     stopped), a newsletter's new email, a new menu link, or a new
     Refuah page.
   - A read that finds something moves the place, and the page says
     where it went.
   - No Add a source for hospitals: one source. A hospital's Change
     gives a new Refuah page. An eruv's Status and Map have Change (a
     status page or its emails; a map), and Add a source when nothing
     gives its status. Its Status box has "Its page dates each week's
     post".
   - **Stop** (Oct 25), what each job page's Reads × did, asked first
     ("Stop reading mekorhabracha.org/davening?"): a shul's or mikvah's
     page stopped, a menu link unlinked (a menu found on its website:
     No menu online), a Refuah page stopped, an eruv's status or map
     emptied, its website's read paused. A hospital Refuah doesn't have
     has Not on Refuah beside Give its page on Refuah. Newsletters have
     no Stop, as on the Shul times page. A place's whole Off switch
     isn't here: stopping each source does it, and giving a page turns
     it back on.
   - On the test site, 13 food places have an approved menu reading but
     no dishes on the listing (Playa Bowls among them). They show no
     Dishes box rather than a "Same as its menu" that isn't so.
   - Google: "Nothing checks its name" (Find it on Google / Not on
     Google); "its Google listing · failed every night since Sep 10"
     (the same two). A field a page of its website would check, once it
     loads, goes with that page and its Read it now.
   - Pages: "never read · added Oct 23", "failed every night since Oct
     22", "not read since …" with Read it now; a site that's down is one
     group ("· 5 pages", Read them now). Times or hours that can't be
     read: Give the page with its times. No page: Add a source.
   - Menus: never read (Read it now), can't be read (Give its menu
     page), didn't load (Read it now). Hospitals: Refuah didn't load
     (Read it now), not found (Give its page on Refuah).
   - Eruvim: no status (Find its status page, searching its website,
     and Add a source), an email it couldn't read (the email, with It
     says up / down / Not about the status, right there), a status page
     or map that didn't load (Read it now). Both were links to the Eruv
     page until Oct 25.
   - Built with it, as agreed Oct 24: a "You" field goes back to Not
     checked after a year; Not on Google on a match Google stopped
     answering for drops the match (it used to be refused).
   - A matched place with a field nothing checks and no page to add
     (a grocery's website) has "Check it against Google" (a paid call;
     its answer waits with Use / Keep). It linked to the Google page
     until Oct 26.
   - **4a, the order: BUILT Oct 25.** A place off a kosher list first, its
     pill red ("Off Keystone-K’s list · Oct 24"); then Google's closures
     ("Closed for now, says Google · Oct 12"); then new places; then
     changes. A closure waits until Keep closed (dated, so it stops
     waiting until Google changes its answer again) or Show as open.
     - a change: Accept / Edit / Keep as is (Google's check: Use / Keep;
       a menu read: Use / Skip; a kosher list's: only the Kosher box's
       keys, through `kosherProposal`, now shared with the Kosher page);
     - a closure: Keep closed / Show as open (FinalClosed);
     - off a list with no hechsher left: Hechsher "None, was
       Keystone-K", Remove the listing / Keep it / Edit (FinalDropped);
     - a place only a list has: what it would add, Add as new / Don't
       add (FinalNewPlace); one not filed yet says it's suggested after
       tomorrow morning's read, with no buttons.
     Fixed on the way: Open its listing on a place not checked went to
     the job page it waits on, not its listing.
     - **Edit opens the box here: BUILT Oct 25** (`findingEdits.ts`):
       the same box its job page opens, filled in with what was read,
       saved straight to the listing. A group with several changes opens
       them one after another (a mikvah's two sections). An eruv's opens
       the eruv editor. Each job page now builds its box from the same
       code.
     - **Bring it back: BUILT Oct 25.** A new place a kosher list has
       that the guide archived ("Archived, as “…”") has Bring it back,
       on its kind's row and on the Kosher page: the archived listing
       comes back with the list's hechsher, and the suggestion closes.
       It uses the Archived tab's restore, which already existed. Off a
       list and archived: Bring it back alone.
5. **Last night, a line per kind: BUILT Oct 25** (`nightKinds.ts`,
   `NightlyRuns.tsx`, FinalNightly). Closed: "Everything read", or which
   kinds weren't ("Kosher certification, minyan times and menus not all
   read"), amber. Opened: Google, Kosher certification, Hospitals,
   Eruvs, Minyan times, Mikvah hours, Menus, each its run's time and "11 of
   20 read · 9 didn’t load". A kind opens to what it reads, Not read last
   night (Never read, Didn’t load, Not reached; a place's pages as one
   line, "· 5 pages"), each a link to its job page, and its last 14
   nights.
   - Last night comes from the sources as they are now (each watch's
     last read, each listing's last Google answer), so one read again
     since stops showing. The nights before come from the count each run
     saves per community and kind (migration 087, 1f).
   - Newsletters aren't counted: they're read as each email comes in.
   - **Mikvah hours, not Websites** (the user, Oct 25): the line is the
     mikvahs' pages of hours only. A listing's page goes by its
     listing's category, as the watch list does (`listingReads.ts`), so
     Mikvah Moishe Zvi's page ("its website") is no longer counted as
     Minyan times. A page added by hand for no shul or mikvah isn't
     counted (none on either site).
   - Gone from the tab: the old row per job. Walks have no line; their
     email when they break still goes out.
   - **The read-menus job is part of Menus** (the user, Oct 25). A food
     place whose menu was never read is Never read on it, by name,
     linking to Dishes, whether its menu's watch loaded or not. When that
     job failed, didn't run or isn't set up, the line says so ("reading
     new menus failed"). A night it read some says "· 3 new menus read".
   - Each place missed goes by its name ("Menu · Say She Ate" is Say
     She Ate; "Center City Eruv’s website" is Center City Eruv).
   - **What's tracked, in place of the watch list: BUILT Oct 25** (the
     user: "I want to see everything that's being tracked"). The section
     is renamed What's tracked. Each line opens "All N tracked": every
     place or page it covers, one line per place, its status ("Read Oct
     24", "Not loading since Oct 20"), problems first, each a link to its
     job page.
     - **Newsletters** is a line of its own, with no run time: "2
       newsletters · last email Oct 24 · 1 to link". Needs a look lists
       senders not linked to a shul (with the Link box and Not a shul),
       quiet for a month, or whose last email couldn't be read.
     - **Other pages**: pages added by hand for no shul or mikvah. Shows
       only when there are some (none on either site).
     - **Phone, email and hours** ("Reads a place’s own website when
       Google doesn’t have them."): a food place's own website, read for
       the phone and hours Google doesn't keep. Each place says why: "Not
       on Google · Read Oct 25", "Google has no hours · …". Five on the
       live site (four not on Google, Sababa Falafel with no hours there),
       which had been counted as Mikvah hours. Shows only when there are
       some.
     - **Every kind of place: BUILT Oct 25** (the user: "read phone,
       email and hours from the website for the other kinds of place
       too, only where Google doesn't have them"). `ownSiteCategories`:
       every kind of place but shuls, mikvahs and hospitals (their own
       jobs), with a phone, an email or hours to read. A place with no
       hours field (a hotel) is read for phone and email alone, by code,
       no AI. Hours are read by the AI only when the page changes. What a
       food place's site finds waits on Dishes. Dry run on the live
       site: the next morning adds GIANT (grocery, Google has no phone),
       CKids Philly (not on Google) and BZBI's Early Childhood (Google
       has no hours). Schools and hotels have no gaps today; cemeteries
       have no phone field.
     - **Findings wait under their kind: BUILT Oct 25** (the user:
       "every category that has a watch of some sort should be on the
       watch list. So grocery should go to grocery"). What a grocery's,
       childcare's, hotel's or school's own website finds now waits under
       that kind's row (counted in its Waiting for you, opened there with
       Accept / Edit / Keep as is), not in the
       moderation queue; its email links to that page. Every kind with a
       watch has a row: a kind Google doesn't cover gets one from its
       read websites. On the live site every watched place is a mikvah,
       food place, hospital or shul today; Childcare already has a row
       (from Google), and its websites join it once read.
     - **Weekly link check: BUILT Oct 25** (the user: "let's also add a
       check for links now"). Every Sunday (`/api/cron/check-links`,
       added to `vercel.json`) each link a listing shows that nothing
       else opens — kosher certificates, Refuah, WhatsApp groups,
       websites Google doesn't keep — is opened once. No AI, nothing
       read. Not found or no such site counts at once; didn't answer
       counts only on a second check a week later. What's tracked has a
       Links line; a link that doesn't open puts its place on Not
       checked ("Link doesn’t open") with Check it again. A hospital's
       Refuah link isn't checked: its Refuah watch reads that page
       already (the link carries a `?q=` search the watch doesn't). Dry
       run on the live site: 85 links, 1 doesn't open — House of
       Kosher's certificate (houseofkosher.com/Philadelphia, 404). With
       the user's yes, the live listing now links its Keystone-K page,
       keystone-k.org/kosher/house-of-kosher/ (Oct 25), so the first
       run should find none. The cron first runs on
       production once this branch deploys.
     - **A website Google doesn't have counts as checked by Links: BUILT
       Oct 27** (the user, on PKS Kosher Market). Once the Sunday check
       opened it, Google's "who checks each field" says Links, and the
       opened place shows "Website · Opens · checked <day>" instead of
       Nothing checks its website. A link that stops opening goes back to
       Nothing. Until the first Sunday run, PKS still shows not checked.
     - Gone with the watch list: Add a watch, and Pause, Remove and Check
       now on leftover pages. Pages are added from a place's own box (Add
       a source).
6. **The job pages gone: BUILT Oct 26** (the user: "my goal would be to
   have everything accounted for so then we can remove job pages"). The
   seven pages under `/admin/watches/` (Google, Dishes, Hospitals, Mikvah
   hours, Shul times, Eruv status, Kosher certification) and their
   components are deleted; what only they did is on the kinds' pages:
   - **Not read** under an opened place: a shul or mikvah turned off, a
     page of it stopped, a hospital off Refuah, a menu marked No menu
     online, a food place's or eruv's website stopped. Each has Read it
     again (the job pages' Turn back on).
   - **Kosher:** a food place on neither list gets a Kosher box ("On
     neither list") whose Change gives its page on Keystone-K's list; on
     Keystone-K's, the same Change. Off a list that has it by a near
     name: It's <name> now, beside Remove the listing / Keep it. Read it
     now also reads the lists it's on.
   - **Menus:** a menu that can't be read has Photos of the menu and No
     menu online beside Give its menu page.
   - **Check it against Google** on its own place, not a link away.
   - **A kosher list** is stopped, or read again, from its line in
     What's tracked (Kosher lists, All N tracked).
   - Every link that went to a job page — What's tracked's lines, the
     findings' emails — opens the place on its kind's page instead
     (`?place=<id>`, on its tab). A kosher list's findings email links
     to the Watches tab.
   Dropped on purpose: a whole Off switch per place (stopping each source
   does it; giving a page turns it back on), and Stop on a newsletter (it
   had none on the Shul times page either).

## Building next: the job pages, as drawn (agreed Oct 21) (finished part)

The user, Oct 21: "great, let's do it". There is one drawing per page, all
agreed:
- Shul times: https://claude.ai/artifact/B3vwpSiqwdK833s9VAVHBc
- Mikvah hours: https://claude.ai/artifact/7MUNppcA4S4yvXKupEKJPR
- Main dishes: https://claude.ai/artifact/7EYjgU1WcHrXG2W6Qpigb7
- Hospitals: https://claude.ai/artifact/Jf2Nvzj8dy1fWop5ZzVFmy
- Kosher certification: https://claude.ai/artifact/2PPYvecC87w2KLNeHgYfTN
- Eruv status: https://claude.ai/artifact/9Kv6MGeAEooZREzW28hiBu

**Rules on every page:**
- An opened place is its listing's own boxes. Boxes with an update come
  first, open; boxes with nothing new sit closed below them; Reads is last.
- A changed row has one highlight colour. A row going away is crossed out,
  with a tag saying why ("Not on the menu", "Not on Refuah"). A changed
  value has "was …" beside it. A new row is only highlighted. There are no
  New or Changed tags.
- Pills: a place's row says "N updates". A box's pill names the kind when
  it holds one kind ("1 new", "2 changes", "3 not on the menu"), and says
  "N updates" only when it mixes kinds.
- The buttons are Use this / Edit / Keep the listing. Use this takes off
  what the source no longer has. Each box ends with "From X · read
  Oct 21". After Use this, the box shows a grey "Used Oct 21".
- Edit is the listing's own per-box Edit sheet (`BoxEditSheet`), filled
  with the source's version, with the button "Save to the listing".
- Reads: the Reading switch, then one line per page, each naming the boxes
  it updated ("Usual weekday times · Usual Shabbos times", "Menu link ·
  Main dishes"; "Nothing from it" if none), with a date or a greyed reason
  and a ×. Below them: Add a page · Read them now · Open its listing.
  Can't be read opens straight to Reads.
- A field Google keeps (`details.googleFields`) isn't read from the
  website. The address is never checked.

**Per page:**
- **Kosher:**
  - The two lists sit at the top, each with the page's only Reading
    switches.
  - Each list speaks only for its own hechsher.
  - "What isn't kosher?" is compared only for being there or not.
  - No hechsher left: "Archive the listing".
  - "It's <near name> now" is offered only when the list has a near name.
  - A New on a list place that is left out isn't shown again.
- **Hospitals:**
  - Entries are compared by name, phones, email and website, never their
    wording.
  - Eruv and Sukkah aren't checked here.
- **Eruv:**
  - Status and map go live as today, with no Use this.
  - Details (hotline, email-alerts link) are read from the eruv's website
    and wait for Use this. "Where it goes" is never compared.
  - "Up" is green.

**Decided before building:**
- An item an admin added by hand is never crossed out because a read missed
  it. The reader is asked to look for it next time.
- Watches never read the guide's own pages. **Built Oct 21:**
  - `guidePage.ts` knows the guide's hosts: phillyjewishguide.com, plus
    `NEXT_PUBLIC_SITE_URL` and Vercel's addresses.
  - `fetchPublic` and the browser render refuse those hosts, a redirect
    to one included. The reason given is "it's a page of this guide, not
    the place's own".
  - Both add-a-page routes refuse one.
  - Dev's one such watch, Moishe Zvi's, is removed. Production had none,
    so nothing there changed.
- A read that agrees with the listing clears that watch's older finding.
  **Not built yet.**
- The uncommitted filing-side work is committed as it was, then built on.
- Mikvah hours given as notes ("by appointment, 48 hours ahead"): the user,
  Oct 22, "yes" to reading them as a note under the hours they belong to,
  shown and approved like a changed time. Built with step 4.

**Order:**
1. The own-pages fix (built).
2. Main dishes, which sets the shared box, Reads and Edit pieces.
   **Built Oct 21** (compared with its drawing on dev, computer and phone):
   - The shared pieces are in `JobBoxes.tsx`: a place's row (full screen
     on a phone, "‹ Main dishes"), Box, its rows (gone crossed out with
     its tag, new highlighted), Use this / Edit / Keep the listing, the
     source line, and Reads with its switch and a × per page.
   - `dishProposal.ts` marks the listing's list by the menu. A dish with
     a menu date (`itemMenu`) that the menu no longer names is crossed out
     and Use this takes it off. One with no menu date (added by hand or
     by a visitor) is kept, "Not found on the menu", and looked for again.
   - Edit is the listing's own dishes editor (`ListingEditor`'s new
     `preset` and `adminSave`), saved through the route's `save`; its menu
     link field is hidden there, since Reads has it. The route's `use` and
     `save` write the list whole (`setMenuDishes`), so
     `approve_menu_dishes` (migration 065) is no longer called.
   - Reading switch off = No menu; the × on a menu link takes the link
     off; on a website, No menu. Places not read yet are read as the page
     opens, five at most.
   - Board 3 **built Oct 22** (compared on dev, computer and phone,
     Chalavita's hours finding stubbed in the browser): a food place whose
     hours or phone Google doesn't keep gets a watch on its home page from
     the daily run (`homePageWatchChanges`, no search; taken off again when
     Google takes them over). Its hours are filed as the section `hours`,
     shown as an open Hours box, a day the listing lacks highlighted with
     nothing struck under it ("New"), Use this / Edit / Keep the listing
     (`FoodHours.tsx`). Its phone is a Phone box (below). Main dishes
     comes after them, then Same boxes, then Reads, which names the home
     page "Hours · Phone" with a × that stops it. A finding puts the place
     in To check even with No menu (`dishStatus`).
   - Not built, as the drawing says: board 5 (a menu that moved, a "New
     menu link" update in Reads).
   - A box per update, named for its part: Usual Shabbos times ("7 new"),
     This week's schedule ("Oct 21–24"), Usual weekday times. Rows sit
     under their days ("Friday night", "Monday to Friday", "Wed, Oct 21
     and Thu, Oct 22"), a tefillah's times on one line ("6:45 and 8:15
     AM"), a changed time beside its old one (`timesProposal.ts`).
   - A usual part a page gives that matches is a closed "Same" box, "Same
     as" its page.
   - Each check now records the parts its page gave (`WatchCheck.parts`,
     `partsGiven`); older checks are worked out from their lines
     (`partsFromRead`). Reads names each page by the parts it gave, pages
     that gave a part first, greyed ones last.
   - A finding carries its part and page (`watchFindings.ts`). Use this
     approves only that part. Edit is the listing's own box editor
     (`BoxEditSheet`'s `preset` and `save`), filled with the website's
     version; the hours route's `?item=` hands it the listing.
   - A filing from before parts (dev has three, Sons of Israel's) shows
     whole in a "From its website" box with Compare.
   - A newsletter's times are filed by part too (the user, Oct 22), one
     update each, boxed "From its newsletter". So a newsletter no longer
     files one whole update that stops the website reader filing for that
     shul. Older newsletter updates stay whole until decided.
   - Edit on a This week's schedule that gives two weeks (Kol Tzedek's,
     Mikveh Israel's: this week and next) had no Edit; it opens both
     weeks now, a list each under its dates, one Save (the user, Oct 22).
   - A day a week's schedule leaves out (Kol Tzedek's Oct 22–24 is only
     Shabbos morning) shows the usual times plainly; it said "Times for
     Oct 18 – Oct 24 times not posted". A Yom Tov day still says not
     posted.
   - A calendar's lines carry an event's end ("8:10 AM–8:40 AM"), so the
     reader can note it (Rodeph Shalom's Thursday minyan, the user, Oct
     22). Every calendar's lines change, so each is read once more.
   - A Zoom link from a calendar: **built Oct 22**, PR #346 (see "Done
     Oct 22: a minyan's join link" below). Not from a newsletter: the
     Apps Script sends the email's plain text, which has no links
     (Society Hill's "Click here to Zoom", BZBI's weekday minyan).
   - This week's schedule made only of dated services (BZBI's newsletter
     "Sat Oct 24") had no line under it; it has the confirmed line and
     Edit now (the user, Oct 22).
   - Kol Tzedek's Friday night is on its Weekly Services page
     (kol-tzedek.org/shabbat.html, "All Friday services begin at
     6:30pm"), which isn't one of its watched pages yet. Nothing to add
     by hand: the morning's search follows the links on a shul's Google
     website, like Main dishes, and finds it (and calendar.html, and
     the Shtiebel's /calendar; checked Oct 22, fetch only). It went live
     Oct 22, so its first morning is Oct 23. "Read them now" searches
     first too now, a shul with pages or without (the user, Oct 22).
     BZBI's and Chabad of the Main Line's websites turn the reader away
     (403), so only BZBI's newsletter is read.
   - "Read them now" on Sons of Israel said "Unexpected token 'A'…"
     (Oct 22): its pages, read by the AI one after another, passed the
     host's 60s and the host's error page isn't JSON. Now every page is
     read: the job page asks for each one in its own request, in order,
     and the row says "Reading 2 of 4…". The search gets 10s, and an
     answer that isn't JSON says "That took too long. Try again." on any
     admin page. "Turn back on" reads the same way.
   - Sons of Israel was read again every time Shul times opened (Oct 22):
     its newsletter-links page was never reached, so it always counted as
     not read yet, and opening the page searched and re-read all its
     pages, filing its suggestions afresh. Opening the page now reads only
     pages never read, and only those.
   - A shul's newsletter is one of its reads (the user, Oct 22): a line in
     its Reads ("communications@bzbi.org · Newsletter · read Oct 22"), and
     a shul read from one is Checked, not Can't be read. Off the Watches
     tab's list once linked; a sender not tied to a shul yet stays there.
   - A page whose read waited behind a suggestion already in the queue
     kept "In the queue" after that suggestion was decided, with nothing
     to open (Sons of Israel's home page, Oct 22). It settles once a
     finding is decided after the read (`settles`, watches.ts).
   - A box per section the listing ticks (Women's, Men's, Keilim;
     `hoursSections.ts`), each with Hours ("Sunday 7:30–9:30 PM", the old
     hours struck beside a changed day) and Notes (a changed note lit
     whole, the old one struck under it). "N changes" or "Same", "Same as"
     its page (`MikvahHours.tsx`).
   - Notes are read too: each section's notes go to the reader beside its
     hours, which is told to keep the guide's note when it says the same.
     A page that only says "by appointment" is found and read.
   - A reading is filed a section at a time (`splitSections`), its source
     naming the section and its keys. Use this approves only those keys
     onto the listing as it is then (`rebaseSection` in
     `approveSubmission`), so approving Women's never undoes Men's. A
     section waiting from the same page is replaced; one filed before
     isn't filed again.
   - Edit is the section's own editor ("Women's hours", its hours and
     notes), filled with the website's, saving only that section's keys.
   - An older finding whose lines all sit in one section shows as that
     section's box; one across sections shows whole with Compare.
   - The Contact box **built Oct 22** (compared on dev, computer and
     phone; Lower Merion's email change stubbed, Moishe Zvi's Same from its
     real fields). See "Phone and Contact boxes" below.
   - **Phone and Contact boxes** (all three job pages, `ContactBoxes.tsx`,
     `contactRead.ts`): each listing page read also reads the phones and
     emails on it, by code, no AI. Only what Google doesn't keep is checked
     (`googleKeeps`: `placeId` set and the field in `googleFields`); the
     address never. A number is "the same" however it's written; a change
     is proposed only when the listing's is gone and exactly one new one of
     that kind is there; an email only when none the listing knows is on
     the page. Filed as the section `contact`, apart from hours and times.
     The box is "Phone" when that's all it checks, else "Contact". An
     update is open, after the hours or times updates and above the Same
     boxes; Same is closed, after them, "Same as" its page. Edit is the
     listing's own contact box (address, phone, website, email), and
     whatever the admin changes there is saved with it (the approval takes
     `reviewEdit.fields` too). Shul times shows a shul's Phone the same
     way (Leyv Ha-Ir's, as its notes say); not drawn as a box, so built in
     the page's pattern.
5. Hospitals. **Built Oct 22** (compared with its drawing on dev,
   computer and phone; updates stubbed in the browser):
   - An opened hospital is its listing's boxes that hold contacts (Who to
     call, Kosher food, A place to stay, Rides, Also; `hospitalBoxes.ts`).
     A box Refuah updates comes first, open: each person a row, "From X ·
     who · note" under the name, phones on the right, a changed phone
     beside what it was, a person going crossed out "Not on Refuah". Boxes
     that agree sit closed, "Same as Refuah". Reads is last: the one
     Refuah page, its × stops it (kept as a stopped page, so the daily
     match doesn't put it back), "Not on Refuah" when it can't be read.
   - Refuah's reading is filed a box at a time, its source naming the box
     and its keys, and approved onto the listing as it is then
     (`rebaseSection`). A box waiting with the same reading stays; one
     filed before isn't filed again. Edit is the box's own editor, the one
     visitors use (a row a person, Add a person), filled with Refuah's.
   - **Only what came from Refuah is ever crossed out.** Entries carry no
     source, so the watch remembers the entries it matched
     (`WatchCheck.refuahHad`, carried forward each read). An entry the
     guide has that Refuah doesn't is crossed out only if it's on that
     list; otherwise it's kept, and listed in the note as added by hand.
     The first read matches everything, so nothing is crossed out until a
     later one. The cost: an entry Refuah dropped before the first read
     (or before choosing a different Refuah page) counts as hand-added and
     stays until someone removes it.
   - An older whole-hospital filing shows in a "From Refuah" box with
     Compare.
   - Found while comparing: Mikvah hours strikes a changed day's old hours
     (the shared `BoxRow`), where its drawing has "was 8:30–10:30 PM" in
     small grey, as Hospitals now does. Not changed yet: `MikvahHours.tsx`
     and `TimesProposal.tsx` were being edited by the Contact/Phone boxes
     session, which has now committed (Oct 22), so they're free.
6. Kosher. **Built Oct 22** (compared with its drawing on dev, computer
   and phone; the lists' findings stubbed in the browser):
   - The page says "N places have an update from a list." The Lists box
     holds both lists, each with its page, "read <date>" and the page's
     only Reading switches, and Read them now. Tabs: To check, New on a
     list, Checked, On neither list.
   - An opened place is its listing's Kosher box (`kosherBox.ts`: the
     editor's facts row headed by a hechsher): Hechsher, Meat, dairy or
     parve, Certificate, What isn't kosher?. A new value only highlighted,
     a changed one with "was …", What isn't kosher? compared only for
     being there. Use this takes only the rows it changes; Edit is the
     listing's own Kosher box, filled with the list's, saved onto the
     listing as it is now (everything else as it is today, not as it was
     when the list was read). Reads is last: the place's pages on the
     lists, with no switch, and Add a page (its page on Keystone-K's list).
   - No hechsher left: the rows crossed out, "Not on Keystone-K's list",
     Archive the listing / Edit / Keep the listing, and "It's <name> now"
     only when the list has a place by a near name. Renamed, archived (an
     edit that leaves none files a removal), Edit on a removal and Add a
     page are each filed as the list's own suggestion and approved at once
     (`POST /api/admin/watches/kosher`), so the listing's history says so.
   - New on a list: a Place box (name, address, category, Google's line)
     and a Kosher box, Add it / Edit (the whole new-listing editor, filled
     in) / Leave it out. One left out isn't shown again.
   - An older finding wider than the box shows whole, with Compare. A
     grocery has no hechsher, so no Kosher box: its findings show whole.
   - Food only (the user, Oct 22: "We only need to check Food, not grocery
     stores"). Groceries aren't on the page and no new grocery is
     suggested; they're still matched with the lists, so one on a list
     isn't a new place (`KOSHER_JOB_CATEGORIES`, `kosherJob.ts`).
   - Not as drawn: the tabs show their counts on all four (the other job
     pages hide an empty one), and "It's … now" uses the list's full
     name for the place.
7. Eruv. **Built Oct 22** (compared with its drawing on dev, computer and
   phone; the eruvim stubbed in the browser):
   - Each eruv's website is read every day, by code with no AI
     (`eruvWebsite.ts`, `eruvWebsiteRun.ts`), for its hotline and its
     email-alerts link. Hotline: offered only when the eruv's number is
     gone from the page and exactly one other number is there; the eruv's
     wording ("option 3") stays while the number does. Email alerts:
     offered only when the eruv has none or its link is gone, and the page
     has exactly one sign-up link. Where it goes and the website itself
     are never compared.
   - The daily run gives each eruv website its own watch (`createdBy`
     "eruv website", no migration), takes away one no eruv has, and keeps
     a paused one. A change is filed as an ordinary eruv suggestion from
     "Its website (automated, eruv)", waiting on Eruv status, not the
     moderation queue; the same reading is never filed twice, and a newer
     one replaces one still waiting.
   - The page: "N eruvim have an update from their websites", tabs To
     check / Can't be read / Checked. An opened eruv is Details (Use this
     takes only the rows it changes; Edit is the eruv's own suggestion
     form, filled with the website's, "Save to the listing"), Status (green
     Up, the words, the date, "on the site at once"), Map, and Reads (the
     website's switch, a line per page, merged into "Status page · Status,
     Details" when the status page is the website; × asks before it stops
     reading; Find its status page, Add a page, Add its emails, Read them
     now, Open its listing). An email it couldn't read and "Its page dates
     each week's post" stay in Reads.
   - The Watches tab's Eruv row now counts To check, and an eruv's website
     isn't listed among the other watches.
   - Not as drawn: a map that didn't load can't say "last read Oct 15"
     (a failed read overwrites that date); the Reading switch is the
     website's only, so an eruv with no website has one that does nothing;
     "was …" shows the whole old value, as on every other page; an eruv
     with no hotline is never given one.
   - **Live once it reaches `main`:** the daily run then adds a website
     watch per eruv in production and files what differs. Nothing is
     written before that.
   - The "Menu" section is gone: the daily run's menu watches aren't
     listed (an admin's own watch on a menu still is). A menu page that
     didn't open this morning is now on Main dishes instead: the place is
     in Can't be read, "Menu didn't load", and its line in Reads says
     "didn't load" (`menuDidntLoad`, `watchJobs.ts`). A read of that page
     since (Read now) clears it. The Dishes row's "didn't load" counts the
     same places.
   - The tab no longer looks like it reloads: the list shows once its own
     read is back, each job row's counts as theirs are ("Loading…" until
     then), and coming back to it shows what it last showed while it reads
     again. Job pages still load afresh each visit.
   - Faster loads (the user's go-ahead, "solve it appropriately"). Opening
     the tab re-runs no job, but two reads fetched outside sites live: the
     Kosher page read Keystone-K's and Mekor's lists every time, and the
     tab's Hospitals counts asked Refuah. Now each list's run keeps what
     it read on its watch (`last_check.listRead`, no migration) and the
     Kosher page shows that; it reads a list live only before the list's
     first run since this change (so once per list, on its next daily run
     or Check now). The tab asks for Hospitals with `?counts`, which skips
     Refuah. Every admin read also checks the sign-in and the community's
     admins at once rather than one after the other.
   - Opening a job page does no work (the user, Oct 22: "why is AI
     reading menus and searching places' websites when we're just trying
     to load what we already did"). Mikvah hours and Shul times searched
     the website of every place with no page on each open, because the
     morning's search threw away a "found nothing". It now keeps why, and
     when, as a never-read watch per place and job (`hours search`,
     `recordSearch` in `hoursJobRun.ts`, no migration); the page shows
     that, or "Not searched yet" until the first morning run or Check
     now reaches it. Main dishes read up to 5 never-read menus by AI on
     open; a new daily cron, `/api/cron/read-menus` (07:30, `vercel.json`),
     reads up to 5 a morning instead (`menuPlaceRead.ts`), and "Read now"
     still reads one on demand. On dev nothing runs the crons, so dev
     shows "Not searched yet" until Check now.
   - A row moves as soon as it's decided (the user, Oct 22: "I would've
     expected it to move to the other tab"). Rows used to stay in the tab
     they loaded in for the whole visit. Now each row's tab follows what it
     is now, on all five job pages. Used or kept with nothing left goes to
     Checked; reading turned off goes to Off; a stopped page goes to Can't
     be read; Read now that finds an update goes to To check. The tab counts
     follow. On Kosher, a new place added or left out, and a finding that
     matches no place, leave the page once decided. Off stays open while
     it's the tab showing, even after its last row leaves.
   - Eruv status (the user, Oct 22). Center City's map said "timeout",
     but that was a dev row left from Oct 15: a good read of an unchanged
     map saved nothing, so it never cleared an old error. Production
     reads it fine. Now a good read clears it, and Read them now dates the
     map's read even when the map is the same. Details named no source
     until the daily run had given the eruv's website its watch, and dev
     never runs that. Now the box says "Read from its website · not read
     yet", and Read them now gives the website its watch and reads it
     (`POST /api/admin/watches/eruv { action: 'read' }`).
   - Main dishes: a menu read that agrees with the listing is kept (the
     user, Oct 22: "If I add the menu it should have that as it's date last
     seen"). Adding a menu, Read now or a photo whose dishes are all the
     listing's already dates them "seen" from that menu, as Use this would,
     and the row goes to Checked. A read with anything new still waits.
   - Shul times: a calendar's week that's the same now shows what it
     read (Rodeph Shalom, Leyv Ha-Ir: "Same" with nothing under it). The
     week's dated lines show in a "This week's schedule" box, "Same as" its
     page, until an update to it is kept.
   - Mikvah hours: notes as updates (the user, Oct 22). Ohel Leah's pages
     hadn't changed since notes began to be read, so the morning run never
     read their notes. A page last read before then (`NOTES_READ_FROM`, the
     merge of #340) is read once more. A note that differs from the
     listing's only in its spacing (Lower Merion's blank lines) is the same
     note. On dev, Read them now reads them.
   - Main dishes: up to three menu pages per place, put together (the
     user, Oct 22). A menu link is read with the other menu pages its
     website links to (Rita's location page and Treats page, Playa Bowls'
     Bowls and Smoothies, the Sweet Shop's Catering and Sweet Shop);
     dishes from the first page come first, each once, ten at most. Each
     page is an AI read, from the morning run's budget too. A picture's
     alt text counts as the page's words (Rita's Blendini, Concrete and
     Shakes are named only in pictures); a Wix picture's address is read
     whole (the Sweet Shop's Bakery Menu came out broken). A chain's
     "Find a bakery" or locations page is never a menu page. A menu page
     whose pictures have alt text has a new fingerprint, so the morning
     run reads it once more. On dev, Read now on each.
   - A dish added by hand on the Dishes page (Edit, Save to the listing)
     is dated "seen" that day, as one added through the queue is; it
     showed no date until a reading found it (the user, Oct 22). Never an
     "on its menu" date, so a read that misses it still can't cross it out.

## Planned: keeping listings current (agreed Oct 21, not built; to be drawn first) (finished part)

   - **Already true before this, and easy to miss:** approving a reading
     on Main dishes writes the page it was read from as the place's menu
     link (`approve_menu_dishes`; since Oct 21 `setMenuDishes`). So most "menu links" are
     the reader's own finds, and were watched daily already.
   - **New: a place with no menu link yet** is watched on the page its
     latest reading found the menu on. Conditions: dishes were read there
     (not photos, a failure or "no menu"), and the page is on the place's
     own website or is a PDF (`foundMenuPage`, `menuWatch.ts`). A reading
     waiting or skipped counts. A menu link that's an ordering app gives
     way to it.
   - **New: a watched page that stops opening sends the run back to the
     website** (`findMenus`, as Main dishes does). A menu found on another
     page of the place's own site is saved as a reading waiting on Main
     dishes: "Its menu page stopped opening, and the menu is now at …
     Approving makes that its menu link." The watch keeps failing until
     then, and its error says where the menu went, so the admin's email
     says it too.
   - **Never moved without a person.** That's stricter than the plan above
     ("one it found itself can be replaced"): a found link and one an
     admin typed look the same once approved, so the run never tells them
     apart and only ever proposes. Once a reading is from another page
     (waiting, skipped or approved), that place isn't searched again.
   - **Budget:** one search per daily run (`MENU_SEARCHES_PER_RUN`). It
     takes one of the run's three AI reads, so the run's AI time doesn't
     grow. Check now always searches.
   - **Tried on real sites, with writes refused:** PLNT Burger, watched on
     a dead page, found `/menu` and would have saved six dishes with that
     note, in 38s (nearly all of it the AI). Judah's menu times out at
     45s on the AI on every read, the ordinary one too: not new, worth a
     look. Dev's 11 failing menu watches all open fine now: stale.
   - **The Watches tab starts with two job rows,** Dishes and Hospitals,
     each with checked / to check / can't be read / didn't load today.
     The whole row opens its page. Main dishes is no longer a tab: it's
     the Dishes page (`/admin/watches/dishes`; the old address
     redirects). Hospital watches are off the tab's list, and "Hospital
     on Refuah" is no longer something Add a watch offers.
   - **Matched automatically, every morning, before the reads**
     (`syncRefuahWatches`, `refuahMatch.ts`): each hospital listing on
     the map gets the Refuah hospital nearest it, if within 0.2 mi. Two
     listings nearest one record: the nearer gets it. Refuah's list is
     asked per hospital position (`hospitals:list` with no position
     returns 50 hospitals, none in Philly). It never touches a page an
     admin gave, and removes only its own watches. Refuah down: nothing
     removed.
   - **The Hospitals page** (`/admin/watches/hospitals`): To check, Can't
     be read (not found, or its page didn't load), Not read yet, Checked,
     and quiet "Nothing on Refuah yet" and "Off" sections. Each row says
     what it is matched to: "Matched to Refuah's Pennsylvania Hospital,
     800 Spruce St · same spot on the map", or "Given by hand: …". Opened:
     its Refuah page, Check now, "Choose a different Refuah hospital" (the
     nearest four, or a pasted link), "Fill it in yourself", Turn off.
     Can't be read offers the nearest four and "Not on Refuah"; Off has
     "Turn back on", which reads it straight away.
   - **"Not read yet"** includes a watch whose page opened but whose
     result wasn't kept: every Refuah watch today except dev's CHOP,
     since the live site runs `main`'s code. Each fills in on the first
     run of this branch's code, or on Check now.
   - **Live data, read only (Oct 21):** all seven Philly hospitals match
     on their own to the same Refuah pages they were given by hand, so
     the first live run adds and removes nothing.
   - **Dry run, Oct 21, live data, nothing saved**
     (`scripts/hours-pages-dry-run.mts`, finding pages with
     `hoursPages.ts`): 4 of 4 mikvahs read right, from 14 pages, with no
     page given by hand. Lower Merion: its home page (women's), Men's
     Mikvah and Keilim Mikvah pages were all found from its home page's
     links. Women's reads 7:30–9:30 PM, Sun–Thu, against the listing's
     8:30–10:30 PM, the known change. Men's agrees (its Friday "until 1 hour
     before candle lighting" rightly left out). Keilim agrees. Mei Shalva,
     Moishe Zvi and Ohel Leah are by appointment only: nothing read from
     any of their 10 pages, which is right; Ohel Leah's "the kelim mikvah
     closes at sunset" isn't weekly hours, and wasn't read as any.
   - **One judgement call:** "every weeknight" was read as Sunday to
     Thursday; the listing has Sunday closed.
   - **The pages the AI read hours from are exactly the ones with a clock
     time on them** ("7:30PM", "4:30 AM"), so the daily search for pages
     can be done without the AI.
   - **Connected, BUILT Oct 21 (not merged).** Every morning, before the
     reads, `/api/cron/watches` searches each mikvah's website
     (`syncHoursWatches`, `hoursJobRun.ts`): its home page and up to four
     of its links that may give hours (`hoursPages`), each kept if it has
     a clock time on it (`looksLikeHours`). Fetches only, no AI; all
     places at once, each given 20s. A page it finds is watched as
     "listing pages (found)" and read by the AI on its first morning
     (a page found, not given by hand, used to only get its fingerprint
     taken then, so it was never read until it changed; fixed Oct 21),
     within the run's three AI reads shared with menus, so a few new
     pages can take a few mornings; Check now reads one at once. It
     never touches a page an admin gave, and removes only its own
     pages it no longer finds; one that just didn't load, a website that
     won't open, or a place turned off is left as it is.
   - **The Mikvah hours page** (`/admin/watches/hours`, a row on the
     Watches tab; its pages aren't listed below there any more): To
     check, Can't be read, Not read yet, Checked, and a closed "Off". The
     intro says what's read ("Women's Hours, Men's Hours and Keilim
     Hours"). Opened, a place shows each page it's read from, where that
     came from ("Found from its website's Men's Mikvah link", "Added by
     hand") and what its last read found, with Check now; one added by
     hand can be stopped. Can't be read says why ("Read its website: no
     weekly hours on it.", "No website on Google.", "Its website wouldn't
     open: …"), with "Fill it in yourself", "Give its hours page" and "No
     hours online". Any place can be turned off; "Turn back on" reads its
     pages straight away, or searches its website then and there.
   - **Live data, read only (Oct 21):** each of the four already has its
     home page watched, given by hand on Oct 19. The first live run adds
     Lower Merion's Men's Mikvah and Keilim Mikvah pages, and nothing
     else: its home page is the one given (as http://; a page is the same
     page with http or https, www. or not, `samePage`), and the other
     three are by appointment only, so they show under Can't be read
     ("Read its page: no weekly hours on it.") until "No hours online" is
     pressed for each. That is the deployed code writing watches, so it
     happens only once this branch is merged.
   - **Dry run, Oct 21, live data, nothing saved**
     (`scripts/shul-pages-dry-run.mts`, finding pages with `timesPages`:
     links called davening, minyanim, services, schedule, Shabbat,
     calendar…). Run twice. Of 14 shuls:
     - **6 read right, and would file only what's right:** B'nai Abraham
       (its Minyans page, agrees), Rodeph Shalom (its calendar's
       Thursday online minyan, as on Oct 20), Shivtei Yeshuron (agrees),
       Mikveh Israel (Friday night 6:00 PM, new), Kol Tzedek (Friday
       6:30 PM, new, as on Oct 19), BZBI (its week from its Shabbat
       page's calendar; the listing has no times).
     - **3 read their times right but would also file something wrong:**
       Mekor Habracha (the OU's daily 1:00 PM Tehillim phone call on its
       bulletin board, as a minyan every day, both runs; and "Fri 7:00 PM"
       beside the listing's "at candle lighting, not after 7:00 PM"),
       Society Hill (its once-a-month family service as every week, and
       end times: "6:00–7:15 pm, was 5:30pm"), Kesher Israel (only end
       times: "8:00 AM – 8:40 AM, was 8:00am", six times over).
     - **2 have nothing to read:** Leyv Ha-Ir (its calendar is empty this
       week, as on Oct 20), South Philadelphia Shtiebel (its calendar is
       drawn by script; its holiday pages rightly read as nothing).
     - **3 turn the reader away:** Lower Merion Synagogue, Sons of Israel
       (406), Chabad of the Main Line (403).
   - **Finding the page works:** 8 of the 9 pages given by hand on Oct 19
     were found on their own (not Chabad of the Main Line's, whose site is
     blocked). Two finder bugs the run turned up, fixed for mikvahs too: a
     page's query was dropped (Leyv Ha-Ir's pages are all
     `index.cfm?…pageId=`), and /calendar and /calendar/ were two pages.
   - **The AI varies on labels between runs:** Rodeph Shalom's and BZBI's
     Shabbat morning service was Shacharis one run and "other" the next.
   - **Decided (the user, Oct 21):** "I don't mind adding shuls
     automatically, but we should be able to see what they're reading…
     and then an admin can remove or replace them or just check the
     website". So shuls are connected the mikvahs' way, and the reader's
     faults were fixed first. And on Mekor's Friday ("at candle lighting,
     not after 7:00 PM" against the website's "7:00 PM" in summer): "we're
     just trying to show what they have. So if they say it one way we can
     adjust and show it on our site that way." A website's different
     wording for the same time is a change to suggest, not a match.
   - **Reader fixes, BUILT Oct 21 (not merged)** (`scheduleReader.ts`):
     a service not held every week ("once a month", "the last Shabbat of
     the month"), a phone call, a class or a program is left out, by the
     prompt and again after it; a time range ("6:00–7:15 pm") is its
     start; a time labelled for one season ("Summer", "Winter") is read
     as "Summer only"/"Winter only", and compared only in its season
     (`compareTimes`), so a listing with both seasons' times isn't
     offered the other season's.
   - **Reader fixes, BUILT Oct 22** (`scheduleReader.ts`): a rule in a
     sentence is the rule the listing keeps: Sons of Israel's
     "Approximately 15 minutes before shkiah." is 15 min before Sunset,
     not a change (a full stop, "shkiya", "within 10 minutes after",
     "following", and times up to 60 characters). "Within 10 minutes
     of" candle lighting or havdalah is still kept as written: it
     doesn't say before or after. A morning "Shabbat service" or
     "Services" is that day's Shacharis (Kesher Israel's was left out as
     a program), its start the time and its end in the notes; a range
     with no am/pm ("9:00–11:30") is its start.
   - **Dry run again after the fixes (Oct 21, nothing saved):** the
     Tehillim call, the monthly family service and Kesher Israel's end
     times are gone. What would be filed: Rodeph Shalom's Thursday
     8:10 AM and BZBI's week (as before), Mikveh Israel's and Kol
     Tzedek's Friday nights (new), Society Hill's Friday 6:00 PM (was
     5:30 PM) and Mekor's Friday 7:00 PM (was "At Candle Lighting (not
     after 7:00 PM)"), both what the websites say.
   - **Connected, BUILT Oct 21 (not merged):** the same morning search
     as mikvahs, for shuls (`timesPages`), and the **Shul times page**
     (`/admin/watches/times`, a row on the Watches tab: "N shuls, from
     their websites"). The same sections as Mikvah hours. Opened, a shul
     shows each page with what it read ("It read": Shacharis Mon–Fri
     7:00 AM…), "Stop reading this page" on any page (a stopped page is
     kept, turned off, and never found again; "Read it again" turns it
     back on and reads it), "Open its website", and "Give another page
     with its times" to replace one. Mikvah hours has the same controls.
   - **Live data, read only:** the first live run adds the shuls' found
     pages and reads them over the next mornings, filing what differs to
     the queue. That is the deployed code writing, so it happens only
     once this branch is merged.
   - **Eruv status page** (`/admin/watches/eruv`, a row on the Watches
     tab: "N eruvim. Goes live on its own"). Sections: Can't be read (no
     source, or an email it couldn't make out), Didn't load, Read. Each
     eruv says what it reads from ("Read from its status page, …", "Read
     from its emails, from …"), with Check now, "Use a different page"
     and "Stop reading" (confirmed on the page). The row's "to check" is
     "–": an eruv's status goes live with no approval.
   - **"Find it on its website"** searches the eruv's website for pages
     that say it's up or down (`eruvFind.ts`, the eruv words in
     `hoursPages.ts`) and offers each, with what it says: "Read its status
     from here". **Offered, never set on its own**, because a status shows
     on the site at once. Saves nothing until the admin picks one.
   - **Kosher certification page** (`/admin/watches/kosher`, a row: "N
     food places, from Keystone-K's and Mekor Habracha's lists"). Both
     lists are read when the page opens and compared with every approved
     food place (`kosherJob.ts`). Sections: To check (a list says
     something the listing doesn't, each to Compare on its row (step 6),
     "here after tomorrow morning's read" or decided before), On a list,
     not in the guide, and closed: Checked, Decided before, On neither
     list. Each list shows its size and its morning read, with Check now
     and Pause. This answers "Kosher certification when the two lists
     disagree": a place shows each list's line beside the listing's.
     Redrawn Oct 22 as the listing's Kosher box (see "Building next: the
     job pages", item 6).
   - **The lists' morning reads file what differs,** as before; since
     step 6 it waits on this page, not in the moderation queue.
   - **"Add a watch" no longer offers an eruv or a kosher list**; they are
     given on their job pages.
   - Fixes found on the way: every site on WordPress.com (192.0.78.x) was
     refused as a private address, Elkins Park's eruv among them
     (`menuReader.ts`; only 192.0.0.x and 192.0.2.x are set aside); a
     Keystone-K entry
     whose label's colon sits outside its bold read as ": Dairy – …"; an
     eruv website that didn't open now says "Its website, …, wouldn't
     open: …"; Mekor's "updated 2026-10-12" says "Oct 12".
   - **Storage is unchanged.** A watch still files a pending suggestion,
     so the runs' never-twice rule is the same. The queue leaves out those
     a job page shows (`watchFindings.ts`, `onAJobPage`). Refuah's and the
     kosher lists' always are. A website's or a newsletter's are only
     when its place is in a category a job reads, so a hand-added watch
     elsewhere still files to the queue. Decided ones stay in the
     queue's history.
   - **Compare** opens a finding: in place on desktop, its own screen on
     the phone with "‹ {job}" back. It shows a line per field: the
     listing says / its page (newsletter, Refuah, Keystone-K, Mekor) says.
     There is a tick per line; untick one and "Update 2 on the listing"
     becomes "Update 1". Update is the queue's own approval, with
     `only` (the ticked lines; the unticked stay as the listing says), so
     it dates the listing ("confirmed by Refuah" and so on) and refreshes
     the site. "Skip for now" is a rejection: it's not shown again until
     its source says something new.
   - **A line that would empty the listing starts unticked.** This is for
     a field what was read leaves empty but the listing has. An approval
     replaces the details whole, so a finding filed before the listing
     gained, say, its main dishes would have emptied them (seen in dev,
     Oct 21: Keystone-K findings from Oct 17). It also covers a list
     taking a hechsher off; ticking it empties the listing's. The "confirmed
     at" date isn't a line: every approval sets it.
   - **Sections count what waits:** a place with a finding waiting is To
     check. Once decided, it's Checked, and its row says "Updated on the
     listing Oct 21." or "Skipped Oct 21: shown again if its page
     changes." A row acted on stays where it was until reload. Check now
     that files something fetches it, to compare there.
   - **The Watches tab** says findings wait on each job's page. "Add a
     watch" says which page a place's findings wait on (the listings carry
     `job`), or the moderation queue when no job reads it. Digest emails
     link to the job page (built before).
   - **Every row, closed,** has the place, how its last read compares
     ("Differs from the listing", "Couldn't read", "Didn't load", "Not
     read yet", "Same as the listing", "Off"), where it read from and when
     ("From mekorhabracha.org/davening · read Oct 21"), and **Check now**
     (Turn back on for one that's off). A finding to Compare sits under it.
   - **The count at the top** is "5 need you · 16 shuls".
   - **Opened:** each page, how it was found, what it read and how that
     compares, with "Use a different page" (gives one and stops the old
     one) and "Stop reading this page". Stopped pages have "Read it again".
     Then "Add a page", "Turn off this place" (or "No times online" for
     one with nothing to read), "Open its listing" and "Open its website".
   - **Check now works on every row,** "Not read yet" included: it reads
     all the place's pages. A place with no page has its website searched
     now, and the pages found are added and read. Opening the page also
     adds what its website search finds, as the morning's run would. So a
     row is never stuck with nothing to check, and the Watches tab, which
     searches nothing, now counts those as not read rather than "can't be
     read" (it showed 13 can't be read for Shul times, against the
     page's 4).
   - **Next, once the user has seen it:** Dishes, Hospitals, Eruv and
     Kosher onto the same page; the Watches tab's "Menu" list goes (it is
     Dishes again; done Oct 22, item 8 under the job pages); and the tab's
     row counts come from the same statuses.
   - **Decided Oct 21 (the user):** a read that agrees with the listing
     clears that watch's older finding still waiting (Mekor Habracha's
     Oct 20 finding, which its Oct 21 read agrees with). Not built; see
     "Building next" above.
   - **Redrawn for Shul times, Oct 21, not built**
     (https://claude.ai/artifact/B3vwpSiqwdK833s9VAVHBc, replaces board 6
     of the keeping-current drawing for this page). The user: "website
     wins", mimic it ("if the website says 10 minutes before shkiyah that's
     what we want"), and show "what the reader proposes the new listing
     should be and how it differs. Like the moderation queue."
     - No Compare step: the row says the change in a line; opened, it is
       the proposal in the listing's own boxes, changes marked, with Use
       this · Edit · Keep the listing.
     - A Reading on/off switch per shul, in place of Turn off / Turn back
       on / No times online.
     - **Usual times and this week's schedule are proposed separately**
       (the user: "there's a whole difference between this week schedule
       and usual times"). A page of usual times proposes only usual times;
       a posted week proposes only that week, as This week's schedule
       (Use this week · Edit · Skip this week).
     - **"Not read yet" goes** (the user, Oct 21): a page is read as soon
       as it's found, so the tabs are To check · Can't be read · Checked
       (and Off).
     - Found drawing it, **fixed Oct 21:** the reader didn't write seasons
       the website's way. Mekor's website gives Friday night as 7:00 PM in
       summer and around candle-lighting in winter. Its Oct 20 finding kept
       the all-year row, and its Oct 21 read called the listing a match.
       Three causes:
       - a page of usual times was compared in this season only;
       - "at candle lighting (not after 7:00 PM)" counted as the same as
         "at candle lighting";
       - the AI split one Friday night minyan into two or three prayers.

       Now a page that labels seasons is compared season by season, a
       rule's limit counts, and evening prayers at one time are one
       Mincha & Maariv. Read three times, Mekor's page gave the same
       proposal each time, as drawn. Mekor's Oct 20 finding is still
       waiting in the queue on dev.
     - **Read-only check of all 27 shul pages on dev, Oct 21:** besides
       Mekor, Kol Tzedek and Society Hill each propose one new Friday
       evening time. It also found pages that shouldn't be read, all
       added by the website search. **Fixed Oct 21:**
       - Beth Zion-Beth Israel had 5 pages, two of them High Holy Days
         pages, all showing the same site calendar, so each would propose
         the same week. Now pages that show one calendar are read as one:
         the page whose own words give the most times (its Worship page).
       - The Shtiebel's pages were its High Holidays 5785, Sukkot and
         Chanukah pages. A page for one holiday, one Hebrew year or a
         sermon is never read for shul times now, whatever folder it's
         in.
       - The Rosenbach (a museum, 5 pages) and Mikveh Israel's About and
         Visit pages passed because any clock time counted: opening hours,
         a footer's office hours. Now a shul's page needs a clock time
         beside a davening word (Shacharit, Mincha, services, minyan…).
       - Rodeph Shalom's calendar page loads; it was given by hand and
         read its calendar this morning. Nothing to fix.
     - **A page's dated times are this week's schedule, Oct 21.** Mikveh
       Israel's home page gives "Shabbat Lekh Lekha", Friday 6:00 PM. It
       was proposed as one day's extra, "as well as the regular times".
       The user: "If we have specific dates then it should all go on this
       week." Now a website page's dated times are proposed as that
       week's schedule, from the first date to Shabbos, with the usual
       times those days kept in it. They are apart from its usual times,
       and a week already on the listing isn't filed again. The newsletter
       and the paste box still read dated times as before.
     - **A calendar posted as pictures is read, Oct 21.** Mikveh Israel's
       Calendar page has an empty event list. The month is two images,
       "Oct. High Holiday calendar 2026.png" and "Calendar September
       2026.png". Now a shul's page with no calendar and no davening time
       in its words is read from its calendar pictures, the way a PDF is,
       a week at a time. Each week becomes that week's schedule, like a
       calendar feed's.
       - Which pictures: ones whose file name or alt text says calendar,
         schedule, davening, zmanim or luach, then ones the shape of a
         printed page (upright, at least 1000 pixels tall). At most two.
         Never a logo, a banner or a photo. Never a picture that names a
         month the weeks aren't in, so September's is skipped in October.
       - Not on a page that gives its times in words, and never on a
         mikvah's hours page.
       - The morning search keeps a page with such a picture, as it keeps
         a PDF. Pages showing the same pictures are read once.
       - The pictures are downloaded only when the AI reads them. The
         page's fingerprint changes when a picture is replaced, on
         Sunday, and on Thursday when next week is added. So the daily run
         reads each week once. That is one AI read with images for each
         week.
       - Also fixed: "9:00 A.M." (with dots) was kept as text, so it never
         matched the listing's 9:00am.

       Dry read on dev, as of Thursday Oct 22, using the October picture:
       Mon/Thu Shacharis 7:15 AM; Mincha 2:00 PM Monday to Thursday;
       Friday 6:00 PM on Oct 23 and 5:45 PM on Oct 30; Shabbos 9:00 AM.
       It would file the two Friday times, each in its week's schedule.
       Read twice. On the second read the cheapest model missed Monday
       Oct 26's Mincha. Nothing was taken off the listing, because a usual
       minyan a week doesn't mention is kept.
     - **Kol Tzedek's calendar is read, Oct 21.** Its home page embeds a
       Google Calendar, but the embed names the calendar in base64, so
       the feed address the reader built was a 404. And Google's feed is
       every event the calendar ever had (4.8 MB), over the 3 MB a page
       may be. Now the name is decoded, and a calendar feed may be up to
       20 MB. Dev's home page now reads "Sat Oct 24 10:00 AM In-Person
       Shabbat Morning Services" and the rest of the week. Production
       watches the same home page (given by hand), so it reads the
       calendar once this is deployed; its newsletter is read too.
       Calendars the reader takes: iCal links, Google Calendar embeds,
       event lists in a page's scripts, and (since later Oct 21) a month
       posted as pictures. Not: one drawn by a script from its own server.

## Building: admin for a newcomer, and watches that work (started Oct 31, on `redesign/oct18-fixes`) (finished part)

- Done: one message can make two weeks. Mekor's Oct 30 newsletter gave this
  Shabbos and "Weekday Services: November 1 to November 6". The dates were
  only in a heading, so `weekdaysOnGuideWeek` moved the times onto the current
  week (Nov 1 on Oct 25, Nov 6 on Oct 30), and they went into last week's post,
  which shares the heading "Shabbat Schedule". A message that writes a read
  date anywhere now stays on its dates, and `applyUpdate` posts one schedule
  per guide week, from any source.
- Done: a pasted week no longer takes the usual times it left out (Lower
  Merion's 17 rows), and a paste leaves the days before today alone (its lost
  Thursday Late Maariv). `keepBefore` on the shul card's route.

**Ways back, and changes nobody proposed.**

- Done: a change no longer says "last confirmed" or hidden Google `hours` went
  to none. `confirmedAt` is an app-owned key now, so a submitter can't set it
  and an edit keeps it; `hours` only shows where the category has an hours
  field. Approving a shul's change can still drop its hidden `hours`, which
  nothing reads.
- Done: tapping To do or Places while one is open goes back to the list. A place
  is a history entry, so swiping back lands on Places. Places and Add have the
  chevron; Settings has one to To do on a phone. Not changed: "Edit, then
  update" isn't a history entry, so swiping back from it leaves the change.

**Watches and Places.** Done, to the approved boards (canvas VKdnqd5xkP37DP1DKcN5qy).

- Watches: one sentence, Needs fixing, Jobs, Needs one step, + Add a watch. A
  job has its own page: last night, schedule, Not read last night, All tracked,
  Last 14 nights as a check or an X, + Add, Turn off this job. Off is a marker
  row per community (`jobOff.ts`), no migration; every cron and run skips it.
- Places: search and three menus, On the site, Category, Checked by. A place
  stays in the list and says what isn't watched, the main thing first. Edit
  listing shows what checks each row.
- Find on Google is on To do now, and counts toward the To do number.
- Differs from the boards: "+ Add a place" is on its own row, because the title
  belongs to the admin layout and on a phone shares it with the Settings gear. WhatsApp isn't listed as Not watched. Contact is one
  row in Edit listing. Setup, Add a watch and the turn-off confirm weren't drawn.

**One place at a time.** The user, Oct 31: the three-tab page of a whole kind
(Waiting for you, Not checked, Up to date) is gone.

- A place opens on its own screen, `watches/place/<id>`, from a job's row, Find
  on Google, To do or an email. Back goes where it was opened from. Once nothing
  is left to do for it, the screen goes back by itself.
- To do now holds everything waiting on a decision: a closure Google reports, a
  change from Google or a menu, an eruv's. They're in Changes and count in the
  number, which comes in a moment after the rest because every job has to answer.
- The Eruvs job lists every eruv, with a website or not. + Add an eruv opens the
  Eruv category's editor.
- Already-sent emails still work: `kind/…?place=` goes to the place, `kind/…` to
  To do. A list's digest (Keystone, Mekor) opens To do.
- Category pages hold places only. Map, Candle Lighting and Eruv are switches
  under "On the site", on by default for a new community, empty or cloned. A
  community with no row yet shows the switch off; the first on creates the row.
  **Changed Nov 3 (the user):** the Map and Candle Lighting are bare switches
  with nothing to open (the Map's name and photos showed nowhere; its zoom
  radius stays as stored, 10 miles on dev and live, with no field to change
  it). The Eruv moved out of that box into the category list, in name order,
  with Visible/Hidden and Edit (its eruvim) and no Delete. A new community
  still starts with all three on. No category row has "+ Add listing" any
  more: places are added from Places' Add a place, which offers hidden
  categories too (a seasonal one ahead of its reveal is seeded there).
- Forms are hidden (`features.formsTab`). Responses is now Feedback, without the
  inbox sentence. The forms page still answers at its address. Nothing needed
  changing on the live site: Support and Volunteer were already off on Philly.
- Searches are off To do. Reports shows "Asked more than once"; every search
  folds under it.
- Home page: boxes renamed, hovering or tabbing into one lights its part of the
  preview beside it (computer-width admin only, a phone has no preview beside),
  "Not on the phone version." when it isn't there, a sample link-preview card,
  one line on what a campaign is for.
- Delete shows on the community card, except the default community's.

**Built Nov 1 (the *4, *5, *6 and *7 boards on canvas VKdnqd5xkP37DP1DKcN5qy):**
a job's row opens the Places listing, with Back to the job, unless a change or a
failed read waits, which opens the same place screen as To do. Each listing row
names only its job ("Stopped" and "Nothing" in amber); its bubble holds one line
("Its menu · Oct 20 · Change"), with Stop reading it and Start reading inside
Change. Fields Google keeps say "Google · Oct 19 · Stop", then Use Google's, and
a cleared field stays blank. Archive is a red bin beside Update the listing.
Eruvs are places: a category in Places, opened as a listing, and offered by Add
a place. Their map colour and left-out parts stay on the category page (Nov 9: the
parts and markers moved to the Map row, and the colour is automatic). Eruv maps
are read only by the nightly job.

Differences from the drawing, decided while building: the button says "No changes
yet" until something is typed, as every listing's does. Stop reading it asks
nothing first, since Start reading undoes it. Save on Change doesn't report a
failed read; only Start reading does. The "Checked by" filter doesn't cover eruvs.
Gone with the old screen, as drawn: "Read it now" and "Open its listing" for a
place with nothing waiting.

**Drawn Nov 1, not built (the *8 boards on the same canvas), waiting on the
user:** Add a place says how each field will be watched, in the same rows and
one line as a saved listing. It starts with Find the place, as visitors' Add
does, and Google is read as soon as the listing is added. Before saving, the
line reads "Google · Stop", "Google stops keeping this", "Its website · tomorrow
morning · Change" or "Nothing reads this · Add a source". Change's box starts
empty, since nothing is searched until it's saved, and a page given there is
read on adding. If that read fails, the screen says "Couldn't read that page"
instead of going back to the list. Added while drawing, for the user to judge: a
job's name on the "Not on the listing yet" lines; "Find it on Google" on a place
filled in by hand; "when one comes" for a newsletter's email. Drawn for a shul
only; kosher places and hospitals aren't traced yet.

**Agreed Nov 1, drawn, not built (the *9 boards):** a row names where it's read
from, not the job: Google, Website, Newsletter, Keystone, Refuah, Nothing or
Stopped. This replaces the row words on the *8 boards and the built "Watches
names" on listings. Jobs stay as how the system runs.

**Agreed Nov 1, drawn, not built (the *10 boards, which replace those words):**
"Email", never "Newsletter" (row, line, Add a source's box, the job as "Shul
emails"). A row with both set up says "Website, Email", with one line each
inside. The Website job is renamed "Phone, email and hours". A link the Sunday
job checks says "Link check", WhatsApp included. A page that isn't being read
waits in To do under "Not being read", since today it shows only on Watches.
Watches lists the jobs under their source and leaves To do.

**Drawn Nov 1, not built (the *11 boards):** no source word on "Not on the
listing yet" lines; the line appears once one is opened. Agreed Watches isn't a
tab. The row at the top of Places looked crowded on a phone, so it's drawn at
the foot of Places, under Show all, with "+ Add a place" beside the title.
**Waiting on the user:** that placement.

**Drawn Nov 1, not built (the *12 boards):** the other kinds of place on Add a
place. A hospital's contact rows say "Refuah · tomorrow morning · Change". A food
place's kosher row says both lists get checked, then names the one it was found
on. A mikvah takes a page only. An eruv uses the same Add screen, with sources
given before it goes live; today a name alone puts it on the site. After an email
source, a line says to sign up with the guide's address, and "No email has come
in 3 weeks" waits in To do under Not being read. The canvas now holds only
current boards, in labelled rows. **Waiting on the user:** all of these.

**Drawn Nov 1, not built (the *13 boards):** Read now while adding. A website or
Refuah line says "Read now" and fills in the form before the place goes live,
which needs a read that saves nothing. Without it, Add listing reads afterward
and shows what it found, to add in one tap. Kosher shows at once from the lists'
morning copy ("On Keystone-K’s list · Use it"). An email says "within the hour",
as the Gmail script looks back 14 days each hour. A shul's minyan rows get a
second link, Add a source, so an email can sit beside a website.

**Places and the opened row, built Nov 1.** A row in Places no longer shows
when it changed: only "No address" or "Archived Oct 3" when there's something
to say. In admin's listing and eruv, an opened row's source line now sits on
the gray under the white card, then a solid Done, as drawn (it was inside the
card, tight above Done). The public editor keeps Done inside its card.

**Building the Add a place and Watches boards (Nov 1, the user: "ready to build
everything").** Built so far: rows name their source; Watches at the foot of
Places, its jobs under Google, Websites, Email, Outside lists and Link check; To
do's Not being read, with "No email has come in 3 weeks". The kosher job's Watches
row says "Keystone-K and Mekor Habracha", as it reads both (the board says
Keystone-K only). Add a place starts at Find the place and its rows say what reads
them. Add listing saves the choices, reads the place at once, and offers what it
found in one tap, or Decide later in To do. A food place's dishes go to its Dishes
page, not this screen. Read now on the Add screen reads a shul's or mikvah's page,
a website's phone and email, a menu, Refuah and an eruv's status page, and fills in
the rows with nothing saved; a food place shows at once if it's on the kosher lists,
from their kept copy, with Use it.

**Add a place, all boards built and compared (Nov 1).** Not as drawn: rows follow
the saved listing, so a shul has an Address row and "Usual weekday" and "Usual
Shabbos times" rather than one "Usual minyan times"; adding an eruv doesn't look in
the Gmail (only Read now; the hourly check covers it); a food place's dishes on Add
go to the Dishes page. A mikvah section can't be said to exist on Add with nothing
written in it; tick it on the listing's What's here afterwards.

**Built Nov 1 (the *15, *16 and E boards, on `redesign/oct18-fixes`):**
- No Menu link box on Add or for visitors; Change on the source line gives the menu
  page, and the listing keeps its Full menu link.
- Watches is the first row on Places, ringed green like Minyanim by time, with its
  count line and no chevron. Add a place is the site's floating "+ Add". It covers
  part of a row on a phone, the cost of that choice.
- The main site's bottom bar has the admin bar's grey, weight and solid white.
- Read now on a saved place's source lines; none on Google's. An agreeing read dates
  the row "just now". One that differs opens To do's change screen, filed as the
  nightly read would; Back without answering leaves it on the row ("Its website has
  a change · Open") and in To do. A failed read says so in red and changes nothing.
  Tried on dev on shuls, a mikvah and a food place.

**Not as drawn:** a menu that differs opens the screen To do opens for a menu
(Accept, Edit, Keep as is), not the change screen ReadChangeDishes16 drew, because
menus aren't filed as submissions. To do still has those two screens.

**Fixed Nov 1: creating a community could sit on its form.** The community was
made, then the page stayed on the form with no message. It's what failed
`test:admin-write` on `main` in CI. Creating now lands with a plain page load.

**Moved Nov 2: Synagogues' Minyanim row is above the search**, the user's call: it
matches Watches and the phone home, and it's what's different about the page. It
stays while typing and answers for every shul, so the box holds still (244 before and
after "chabad" and a word that finds nothing, at phone width). A prayer name
("shacharis", "mincha") still opens the Minyanim view, which has no row, so there the
box moves up about 100px with the rest of the page. Left as it is. While typing, the
row takes about a row's height above the results on a phone.

**Done on the live site, Oct 31, with the user's yes:** Mekor's Nov 1-6 times
are posted by hand from its Oct 30 newsletter. Its post "Times for Oct 23 –
Oct 30" runs to Oct 31 and ends on its own.

## The open list before thinning, Nov 23

As it stood when the user and Claude thinned it. Done since: 14 (hours in an
admin's own box, Nov 23). Kept items moved to the new list with their
numbers.

### Everything open, in one list (Nov 21)

Every open item, gathered in one place and checked against live where
live could say (read only, Nov 21). The longer sections each item was
gathered from moved to `docs/history.md` on Nov 22 ("Detail behind the
open list"): search there for an item's words to find its background. "(?)" means it couldn't be checked from here and may already
be done. When an item is done, move it to `docs/history.md`; the rest
keep their numbers, so a number always means the same item.

Checked and done, so not listed: migrations 095–099 and 105–113 (live has
all but 067, parked with Today), Philly's live home rows and Right now,
the feedback wording, 077 and 082, Sababa (Not on Google since Oct 26),
Tasty Twisters, the Brodsky duplicate, the old shul items in the queue,
Jewish Medical Resources (not on live), PR 411, CI runs colliding.

#### To talk about (the user flagged these from the health rating, Nov 22)

81. Page weight. Nov 22: the editing screens (Edit, Add, Update their
    times, Add a minyan, a schedule, the form wizards) load when opened,
    not with the page: a category page and a listing's page went from
    390-396 KB to 340-346 KB, the map from 352 to 331 KB; their ceiling
    is 380 now. Still above the ~300 KB rule of thumb: what's left is
    Next and React themselves (~190 KB) and the listing's own code; the
    next step would be measured, not guessed. Real visitors (Sentry's
    page-load timings, last 30 days, read Nov 22; few samples, about 20
    category page loads): on iPhones a category page's LCP was 4.4-6.4s,
    the listing rows being the last thing drawn (Nov 12, 18, 20), and
    tapping a row took 1-1.8s (Nov 12, 14). Both before fixes that
    should cover them: the first tap on a place (Nov 16) and a phone no
    longer drawing the computer layout first (PR 429, Nov 22; also the
    0.37 layout shift). Not covered yet: on iPhones a tap on the home
    took 400-456ms to answer (Nov 16-20; target 200ms). Next: read
    Vercel Speed Insights (needs your sign-in) or Sentry again about Dec
    6, after two weeks on today's code.
82. Complexity: watches, sources, schedules in parts, AI readers, several
    communities, sheets and screens with their own addresses, and long
    AGENTS.md sections on working around Next. It works and is tested,
    but it's expensive to change and takes a lot of context to pick up.
    Measured Nov 22: 138k lines of code (110k of tests). Shul schedules
    and watches are the biggest area: 10k lines in 46 files in `src/lib`
    alone. Then ask/search (5.3k), the AI readers (2.6k), submissions
    (2k). Most changed in 60 days: GenericDirectory (104 commits, 1,116
    lines), ListingView (78, 1,551), Landing (72), ResourceMapView (59),
    CategoryEditor (54). My recommendation: no rewrite. (a) After the
    Nov 28 shul check, review the shul schedule and watch code as one
    piece (read → compare → propose) and cut what the Nov 19 rules made
    unneeded. (b) Split GenericDirectory and ListingView the next time
    work lands in them, not as a project of its own. (c) Trim this file
    (2,400+ lines; you wanted that Nov 21): finished sections to
    `docs/history.md`. Your call which, if any.
83. Security hardening. Nov 22: the policy now allows what Google Maps
    really loads (its fonts, its legend, WebAssembly; JavaScript eval
    stays blocked). Every map visit broke it dozens of times, and by Nov
    13 that had used up Sentry's monthly quota, so Sentry has dropped
    every event since, real errors too, while `sentry:check` said ✓. It
    now says when Sentry is dropping events, and lists CSP reports.
    Sentry keeps dropping until the quota resets (about Nov 30). Then:
    watch the reports for two weeks; if only known noise (the admin's
    eval, browser extensions) comes in, switch the header to enforce,
    which is a one-word change in `next.config.ts`. Inline scripts stay
    allowed: closing that needs a per-request nonce, which would stop the
    pages being prerendered and cached. Not worth that for this site.

#### You decide (a design or product call)

1. A phone version of "How it looks" (not drawn yet).
2. Copy dev's photos for Eruv, Hospitals, Childcare and Schools to live?
3. Can visitors reorder their saved places on You?
4. Separate the test database from dev's (it is also every preview's).
5. Phone home boards drawn, not built: N1, N3, O1–O3, P1/P1b; and
   "boxes and rows" (Flip C), parked until you pick.
6. The computer home's middle piece (neither option picked; W7l may
   have settled it) (?), and You and What changed as extra cells there.
7. The "Right now" label on the computer home: may come back.
9. A "Recent changes" box on each listing.
10. One contact email for every community?
11. On a phone, saved places and searches on You come off only by swipe.
12. Two home tiles use a Google thumbnail and an iStock photo (licence?).
13. The installed app's name and icon are Philly's for every community.
14. In Add/Edit, hours are broken out only from Contact (a fix proposed).
15. Held for a look with real people: showcase sections, search in the
    header, next minyan in rows, one map switch, side by side, Explore by
    Category showing every category instead of "More".
16. Boards drawn, not built: M2, M3, K1, K1b, G2 (G2 may be replaced by
    the built G3) (?). Do search lines keep their icons?
17. "+ Add" opening on Find the place (boards 1–4, 1b–3b); later, + Add
    by hand first with the AI as the option.
18. Held: boxes that fold in Fields, a box's trash can, big fields as
    rows in any box, "Within a walk", "Before it's opened", Mikvah
    sections.
19. Mekor's list against ours: PLNT Burger Jenkintown (IKC?), and Nothing
    Bundt Cakes, Cherry-K there and Keystone-K here.
20. Boards 14–15: a ready-made field, fixed or local.
22. Hospitals' Eruv field takes its choices from the Eruv page?
23. A "Kept up to date" box (recommended, not drawn).
24. UES Grocery's "Kosher" yes/no becomes Kosher Store?
26. The rest of the field-by-field review.
27. The "+" covers part of the third tile on the phone home.
28. The drawings for asking for location when it helps.
29. Admin drawing extras: a form's "On the site" switch, a campaign's
    own photo, Reports without two tiles, header items on/off and
    dragged (?).
30. A mikvah's section phones and emails: in Contact, or their sections?
31. Is the synagogue admin logic patches on patches? (The shul watch
    rewrite may have answered it.) (?)
32. For later: a week matching the usual times posted by the watch on
    its own; where a minyan that isn't a shul shows; the site writing a
    shared link's preview line itself.

#### You do (only you can)

33. To do: 6 Mekor new places (Cinnaholic, Nothing Bundt Cakes, Magical
    Sweet Shop, Penn Hillel's Dining Commons, Kosher Corner at Temple,
    the Brodsky Center).
34. To do: 5 website changes found today (Mikveh Israel, the Shtiebel,
    Lower Merion, Sons of Israel twice).
35. Magical Sweet Shop's hechsher: call 856-309-1100, or ask Mekor.
36. Elkins Park's eruv sender: ask 267-415-6760.
37. The Shtiebel's calendar: add southphiladelphiashtiebel.org/calendar
    as its page.
38. House of Kosher's menu link is still a PDF on live: set the catering
    menu (?).
39. The newsletter Gmail script's link is saved on live (checked Nov 22).
    Left: try Read now by email once.
40. The next production build's log should say Node 24. (Turnstile
    and Upstash keys checked Nov 22: set.) (SENTRY_CRON_MONITORS is set: the
    monitor checked in from live on Nov 22.) The whole owner's list is
    in `docs/operations.md`.
43. PostHog: check Session Replay's project settings.
45. On the preview: the listing's small map tile, the default-location
    map and picker, the menu reader's browser; then review the menu
    reads.
46. Pictures for the rest of the phone's category tiles (Networking's
    and Eruv Information's don't work as tiles).
47. Refuah: ask them, and read their terms.
48. Washington (hidden): only Synagogues is set up; Map, Candle Lighting
    and Eruv rows when it's readied, and an uptime check once visible.
49. Auto-fix on PRs from the new account; the nightly email seen in a
    real inbox (?).

#### Needs your yes, because it writes to live

52. The shul watch's live data clean-up. Looked Nov 22 (read only): every
    week still showing was posted Nov 19–20, before the new watch reached
    live (PR 399, Nov 20 13:18 UTC), and all end by Nov 28; older weeks
    are past and no longer show. Recommended: no write. Check that the
    weeks for Nov 29 on come from the new watch, then close this.
55. Migration 067, only when Today is turned on.

#### Mine to build or fix (nobody waiting)

62. Watches' days run on New York's clock (right for Philly and UES).
66. Done or settled Nov 22. Site's rows on a phone have their lines
    (board 21: what Home page holds, how many categories, which campaign
    is running). Stale: "Edit, then update" is gone (a change opens in
    the editor, its answers in a bar pinned over the tabs on a phone).
    Kept on purpose: a home-page card row's chevron (it opens in place,
    and a row that opens has one); "Stopped checking" and the unlinked
    senders (added beyond board 18b, both needed). Held for you: making a
    new newsletter key (not drawn; a new key stops the Gmail script until
    it's set up again).
71. Watch jobs agreed and not built (?): dishes split across menu pages,
    each kind's last 14 nights, no Read now on a Google-and-newsletter
    place, eruv status read more on Friday afternoons, a menu's monthly
    re-search (Look again may cover it), the per-category job switch,
    Mikvah photos and "Read it for", "also sent in by a visitor", a
    per-minyan view of a schedule change, Lower Merion's full calendar.
72. The intake wizard's problems, parked while forms are hidden.
73. A phone that drops the page in the background: taps do nothing
    until it reloads. Measured Nov 22 on a production build, phone-sized
    Chromium, tapping a home tile after each: frozen 30s and resumed,
    offline 10s and back, left and come Back, and a deploy in between
    (chunks not yet loaded gone, pages from another build). Every tap
    worked. So it doesn't reproduce in a browser; next is a real phone
    (which screen, how long away, installed or in Safari).
76. The moderation queue's "Bad Request" once; 25 old migrations that
    can't be told run; a slim search index for the home, later; log
    retention past ~50,000 rows a day.
77. Flakes to watch: category-editor's Delete question, admin-write's
    server stalls, offline.spec:109, category-open, todo-scroll, the
    phone prefetch budget, slow test-database spells.

#### Waiting on others

79. Sons of Israel's newsletter has sent nothing.
80. Penn Presbyterian and Pennsylvania Hospital are empty on Refuah.

## Finished, moved from the open list Dec 11

Checked against `main` on Dec 11 before moving: each one's branch is
merged, or its last part is marked done. Word for word as it stood.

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

83. **About Nov 30:** Sentry's quota resets, so `sentry:check` should go
    green and real errors show again. Then two weeks of policy reports;
    if only known noise, switch the security policy to enforce (one
    word in `next.config.ts`, **mid-December**). Inline scripts stay
    allowed (a nonce would end prerendering).

81. **About Dec 6:** speed from real visitors again (Sentry, or Vercel
    Speed Insights with your sign-in), after two weeks on today's code.
    Last read: iPhone category pages slow to draw and tap, before the
    Nov 16 and Nov 22 fixes; home taps 400–456ms (target 200ms).
    And the Watches tab's admin reads (2.2s for the combined one before
    Nov 24's change, 1.7s in Dec 2's email; the admin gate and main-dish
    fixes of Dec 2 are in `docs/speed-targets.md`), against ≤ 1s. And CLS
    (0.19 before Nov 24's footer fix), against 0.1.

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
