# One sheet, moved the standard way: a plan

Written Dec 28, 2026, at the owner's request ("Write the plan"). A plan
only: nothing in it is built, and nothing is decided past step 1 until
step 1's numbers are in.

## Why

The owner, Dec 28: the phone "is a bit laggy or just not so smooth", the
bottom sheet most of all, and "there's a hitch in it going down". Then:
"is that what apps or normal sites have or is this a patch on a patch".

Measured the same night, on a production build with the seed's data in a
phone-sized Chrome (scripts kept in `.pwtmp/`, not committed):

| | Full speed | Processor 4× slower | 6× slower |
| --- | --- | --- | --- |
| Dragging the Map's list sheet, today | 60 frames a second | 32, 22% of frames over 50ms | 19, 30% over 50ms |
| The same travel, height written straight to the sheet | 60 | 59, none late | 49, 3% over 50ms |
| The same travel, slid by `transform` | 60 | 59, none late | 59, none late |

Pushing a place's sheet down: no request is made. One task of 77ms at
full speed, 249ms slowed 4 times, lands as the sheet closes (a step back
in history, the address rewritten, the Map drawn again), and the sheet
closes by shrinking its height, which that task freezes.

Two causes, both in how the sheets are built:

1. **Every finger movement sets React state**, so the sheet and all it
   holds render again: about half of every second while dragging.
2. **The sheets move by height.** A height animation needs the browser's
   main thread on every frame, so anything else running there stalls it.
   A `transform` doesn't.

And there are two sheets, not one: `MobileSheet.tsx` (798 lines, 17 uses)
and `MobileNearbySheet.tsx` (703 lines, the Map's list). Each has its own
dragging, flicking and snapping, fixed one bug at a time.

## What good looks like

- **One sheet** for every screen, the Map's list included.
- **Moved by `transform`, without rendering.** The finger moves the sheet
  directly; React hears only where it landed.
- **Closing doesn't wait on the page**, and the page's work on closing
  doesn't stall it.
- **Measured:** dragging and closing hold 55 frames a second or more with
  the processor slowed 4 times, and no frame over 50ms. Today: 32 and
  22%.

## What the one sheet has to do

From what the 17 uses ask of `MobileSheet` today, and the Map's list:

| Need | Who uses it |
| --- | --- |
| Opens over the page with a dimmed backdrop; closes by a push down, a tap outside, Escape, or Back | All but the Map's list |
| Stays open with the page live behind it, and has three rests (handle only, half, full) | The Map's list only |
| Opens to a given height, then pulls to full (`openTo`) | A place: category page and Map |
| As tall as its contents (`fit`, `hug`), or always tall (`tall`) | You, Set location, Tell us, a minyan's day, Go to a time |
| A header with a title, Back, or one action; or no header | Filters, Tell us, the box editor; a place has none |
| A list inside that scrolls, handing the drag to the sheet at its top | The Map's list, a place, Filters |
| Makes room for the phone's keyboard | Set location, Tell us, the editors |
| One over another, the lower out of sight | A place over the Map's list; an editor over a place |
| Each open sheet is an entry in the browser's history | All (see `AGENTS.md`, "A screen of its own") |
| Says when it was pushed down | The Map (Dec 28) |
| Not draggable at all | Three admin sheets, the box editor |

The Map's list is the odd one: it isn't a dialog. Whatever is chosen has
to do a sheet that never closes with the page usable behind it, or the
Map keeps a sheet of its own and the plan has failed at "one sheet".

## A library, or our own

Not decided. Step 1 decides it, by trying.

- **A library.** Base UI's Drawer (`@base-ui/react`, 1.6 when looked up
  Dec 28) has rests ("snap points"), swipe to close, and moves the sheet
  through CSS variables. shadcn's own drawer moved to it. Vaul is the
  other well-known one; whether it is still kept up wasn't settled by
  the search, so it isn't the first to try. For: the hard parts (a list
  scrolling inside, flicks, focus, screen readers) are already solved
  and tested by many sites. Against: a new dependency; unknown whether
  it does the Map's never-closing sheet, `openTo`, and our history rule.
  Neither was verified here beyond its documentation.
- **Our own, rebuilt on the same technique.** For: every need above is
  ours to meet, and no dependency. Against: it is a third hand-built
  sheet, and the bugs the two today collected are the ones a library has
  already had.

Claude's leaning: the library, if step 1 shows it does the two hard
cases. A sheet is a solved problem, and the site's own two are where the
patching is.

## Steps

Each step ends measured and shippable. No step starts until the one
before is merged.

1. **Try it on the two hardest cases** (a trial branch, nothing
   shipped). The Map's list (never closes, three rests, a list inside)
   and a place's sheet (`openTo`, a long page inside, one over another).
   Built once with Base UI's Drawer and, if that fails a need, once as
   our own on `transform`. Measured with tonight's scripts. Ends with a
   choice, written down with its numbers, and the owner's yes.
2. **The measurement becomes a check.** A browser test that drags a
   sheet with the processor slowed and fails on rendering during the
   drag (counted, not timed: `docs/speed-targets.md` keeps time out of
   CI). So the fix can't quietly come undone.
3. **The new sheet, beside the old.** One component with the needs
   above, its own tests, used nowhere yet.
4. **Move the simple sheets**: Filters (both), Set location, Tell us, a
   minyan's day, Go to a time, You's two, the home title's, the admin's
   three. A few a pull request, each photographed before and after on a
   phone, each with its browser tests passing.
5. **Move a place's sheet**, on a category page and on the Map. The
   most used, and where the closing hitch is.
6. **Move the Map's list.** The hardest; last, so everything learned
   goes into it.
7. **Delete the two old sheets** and their tests that no longer mean
   anything. `knip` and the unit suite say when nothing uses them.
   **Goes with them, and must not be carried over** (the owner, Dec 29:
   "I just want to make sure it actually gets removed"): the stopgap in
   `MobileNearbySheet.tsx` from PR 557, its `pushedDown` and
   `returningLowered` and the `RETURN_MS` slide. It makes the old list
   stay lowered after a place is pushed down, and stops the bounce that
   caused. On the library that is two sheets each resting where it was
   left, with nothing to write. The step is done when
   `grep -rn "returningLowered\|MobileNearbySheet\|MobileSheet" src`
   finds nothing.

## Step 1, first results (Dec 28)

On `claude/sheet-trial`, never to be merged as it is: Base UI's Drawer
(`@base-ui/react` 1.10) at `/<community>/sheet-trial`, with the site's
real rows (`NearbyList`, 137 on the seed) and a real listing
(`MapPlaceDetail`) inside.

**It does both hard cases.** Tried in a phone-sized Chrome:

- The Map's list: a sheet that never closes (`modal={false}`, the close
  cancelled), the page behind it live, three rests, the lowest kept when
  pushed past it.
- A place over it: opens to a height, pulls to full, closes on a push
  down or Escape.
- It says why it closed (`swipe`, `escape-key`, `outside-press`,
  `close-watcher`), so "pushed down lowers the list" needs no signal of
  our own.

One trap, ours and not the library's: the list wouldn't follow a finger
from its lowest rest until its box ended above the phone's tab bar,
which was lying over the handle.

**Measured**, the same way as today's (a production build, the seed, the
handle dragged up and down four times):

| Dragging the list | Full speed | 4× slower | 6× slower |
| --- | --- | --- | --- |
| Today | 60 frames a second | 32, 22% over 50ms | 19, 30% over 50ms |
| The library | 60 | 60, none late | 59, none over 50ms |

Script while dragging: about 500ms of every second today, 5 to 12ms
with the library.

A place pushed down, the library: no late frame at full speed; one of
100ms slowed 4 times; one of 233ms slowed 6 times. Not a like-for-like
with today's 249ms slowed 4 times: the trial page steps back through no
history and draws no Map. What it does show is the close itself is a
`transform`, which a busy page doesn't freeze as it freezes a shrinking
height.

**Tried next, the same night**, on a production build (the check's
script is in `.pwtmp/`, not committed):

- **A place as an entry in the address.** Opened from state at once,
  the address following through Next's router (`?place=<id>`). Back
  closes it and the list is as it was; Forward opens it again; a reload
  with a place in the address opens it; pushed down, the address is
  clean and the list lowered. One wrinkle, ours to settle in the real
  build: a place opened by a reload and then pushed down rewrites its
  entry, which leaves two entries for the same page.
- **An editor over a place.** A sheet inside a sheet: as tall as what it
  holds (246px of 839), the place under it marked as behind. Escape and
  a push down close the editor alone; the next Escape closes the place.
- **A field in it.** Takes focus and typing.
- **Size.** The chunk holding the library is 34.9 KB gzipped (101.6 KB
  raw). An upper bound: other code may share the chunk. The home
  screen's first JavaScript was 329 KB against a 400 KB ceiling when
  last measured, so loaded up front on every page it would take half
  the room left; loaded when a sheet first opens, none of it. The two
  sheets it replaces are about 1,500 lines of ours.

**Still not tried:** the phone's own keyboard pushing a sheet up
(`Drawer.VirtualKeyboardProvider` is wired in the trial; a headless
browser has no keyboard to show), and a real phone in the owner's hand.
Both need a preview of this branch on a phone.

**Claude's read:** the library passes everything that could be tried
here. The choice is the owner's once it has been in their hand.

## Decided by the owner (Dec 28)

- **Two sheets stay** ("keep two sheets"): the Map's list, and a place
  opened over it in the same sheet a category page uses (Dec 13). To a
  visitor it is one: only one shows at a time. The trial didn't hide the
  list under a place, and a strip of it showed above the place; the real
  build must.
- On the trial page on their phone: "yeah this feels great". Not yet a
  yes to the library in so many words; asked the same night whether it
  is "good to go for everything".

## Built so far

**Dec 28, `claude/one-sheet`** (the owner: "Start now"):

- `src/components/Sheet.tsx`: the site's sheet on the library, with the
  old one's header (title, Back, an action, a lead line), look and
  caller's contract (`isOpen`, `onClose`, `onPushedDown`). Two sizes so
  far: as tall as what it holds, and half pulling to full. Not yet: a
  height to open to, rests, a sheet that never closes, one over another.
- `src/components/SheetWhenOpened.tsx`: what callers import. The sheet
  loads when one first opens, started on the press that will open it.
  Loaded with the page, a category page's first JavaScript was 396 KB
  against its 380 KB ceiling; loaded when opened, 363 KB.
- **Go to** (the minyanim list's "From now") is the first screen on it.
  Photographed on a phone before and after: the same, to a pixel.
- **The check** (step 2): `e2e/go-to-sheet.spec.ts` counts React's
  commits while a finger drags the sheet. The old sheet: 10 for 10
  movements. The new: at most 2 allowed, and it follows the finger.
- "Go to opens once" counted the library's box and the sheet in it as
  two; it counts sheets now.

**Dec 29, the same branch** (the owner: "should we keep going on the
rest? Would be great to not have so many different sheets"):

- **Filters on a category page, Filters on the Map, and the home
  title's sheet** are on it (`size="half"`). Four of sixteen.
- The `half` sheet's handle is a button: a tap, Enter or Space moves it
  between half and full, the arrows up and down, as the old one's did.
- **Photographed beside the old on a phone-sized screen**, each within a
  pixel, but the page behind a `half` sheet wasn't dimmed: the library
  clears the page at a sheet's lowest rest. Ours dim it at half too. No
  test caught it; the photograph did.
- Loading: through the site's own `preloadable` (draws at once when the
  code is here; `next/dynamic` pauses), started on the first press on a
  page with a sheet. A category page's first JavaScript is 364 KB
  (ceiling 380), the Map's 379 KB (ceiling 420).
- Two tests needed changing, neither for a fault in the sheet: a unit
  test that leaned on a sheet left open in the address by the test
  before it, and a browser test that looked for the sheet in the same
  instant as the tap.

**Dec 29, after the owner tried the four on a phone** ("the scroll feels
nice, but I have a question"):

- **A half sheet is pulled up before it scrolls.** The old sheet did;
  this one scrolled in place at half, which Claude hadn't named as a
  difference. It is the library's default, on purpose: a swipe up never
  takes over from something that scrolls. So at half nothing in the
  sheet scrolls (`overflow` hidden until the library's `data-expanded`),
  and its own drag lifts the sheet. No gesture code of ours. An iPhone's
  half sheet, Apple Maps and Google Maps do the same.
- **The sheet has a foot** (`foot`): its one main button, pinned under
  what scrolls. Filters' "Show 11 listings" was a sticky line inside the
  scrolling part on a category page, and on the Map it ended the list
  and needed scrolling to reach (the owner: "I would have thought that
  would be one filter"). Both use the foot now, on a phone's sheet and a
  computer's dialog. The two Filters still have their own bodies (the
  Map's has a section a category); they share the shell, the chips, the
  switches, Clear all and Show.
- Three browser tests (`e2e/filters-back.spec.ts`), all red against the
  sheet before: Show in the foot and on screen at half, on both; a swipe
  up on the content at half lifts the sheet without scrolling it, it
  scrolls at full, and a pull down from its top lowers it to half.
  Photographed on a phone and a computer.

**Dec 29, `claude/sheets-keyboard`: the three with a keyboard.** Seven
of sixteen.

- **Set location** (`size="full"`, new: the whole screen, pulled down to
  close), **Tell us** (`size="content"`) and **Add** (`size="half"`).
- **The keyboard is the library's** (`Drawer.VirtualKeyboardProvider`,
  round every sheet): it keeps the box in view and gives what scrolls
  room to bring its last rows above the keys. The old sheet's own spacer
  (`useKeyboardCover`, two days old) is not used by these.
  `e2e/location-keyboard.spec.ts` now asks what a visitor gets, not for
  the spacer, and fails with the provider taken out.
- **Add's Back and title are the sheet's header**, as every sheet's. It
  drew a centred row of its own under a bare handle. A change to its
  look.
- **Half is half the screen whatever the sheet holds.** A photograph of
  Add caught it: the sheet had no height of its own, so one holding
  little rested well under half. Filters hadn't shown it; theirs is
  long.
- **A tap in a box at half takes the sheet to full** (the old sheet did,
  on focus). A tap, not the focus: Add's box takes the focus as it
  opens. This is the one rule of ours in the sheet, eight lines; if the
  library's keyboard handling keeps a box usable at half on a real
  phone, it goes (the owner to try).
- `e2e/sheet-sizes.spec.ts`, red against the fault.
  `focus-and-announcements` looked for `aria-modal`; the library keeps
  the focus in by making the page inert, and the test still proves Tab
  stays in and Escape gives the focus back.
- Not carried: Tell us had a handle and never sat under half
  (`draggable fit`); as tall as what it holds now, like Go to.
- Tell us can open over a place's sheet, which is still the old one. The
  whole browser suite passed with the two kinds one over the other (566
  of 568; the two were this batch's `aria-modal` test and a zmanim test
  on a computer that passed when run again).

**Dec 29, later, the same branch: fifteen of sixteen, and what the owner
found trying them.** Only a place's sheet (on a category page and the
Map) and the Map's list are on the old sheets.

- **Eight more screens:** a minyan's day, You's two, editing a box,
  editing a listing from a link, the admin's three. The sheet can hide
  its header (`titleHidden`) for what opens under a heading of its own.
- **No ✕ on any sheet.** The old plain sheet had one and could not be
  pulled down (the box editor; the owner: "can't scroll down like we can
  on the other sheets"). Every sheet pulls down, closes on a tap outside,
  Escape and Back. Two tests that clicked the ✕ close it with Escape.
  **Open:** a form with unsent changes closes as easily; an iPhone asks
  "Discard changes?", and the library's close can be held for that
  (`details.cancel()`). Not built.
- **Send is in the foot on both editors** (`footRef`: the foot as a
  place the editor puts its own button, since it knows what changed).
  "Ask to remove it" stays the last thing in the form: with Send in the
  foot the two took a third of the screen.
- **Filters is as tall as what it holds** (the owner: "should filters do
  the open half and whole or should it be like the other ones?"). At
  half it cut its chips off and the first thing to do was pull it up,
  with nothing behind it to watch. `half` is left for editing a listing,
  and for a place and the Map's list when they move. The pulled-up-
  before-it-scrolls test moved to Edit listing.
- **Every Add opens the Tell us box.** "How do I add a restaurant" in
  search, the admin's Reports and old bookmarks went by `?form=create`
  to an older add form (`ListingAdd`, "Add a Food"); "how do I add a
  listing" opened the box. Watched in a browser, both ways. Search opens
  the box in place now (`openSiteAdd(query, category)`); `?form=create`
  opens the page's own box and leaves the address. `ListingAdd`, its
  tests and `ActionDialog`'s listing-shaped mode are deleted.
- **Not this batch, found by the owner:** a phone's listing is a page,
  and Edit listing swaps in on it under the page's "‹ Grocery" header
  with a second "‹ Edit listing" row of its own: two Backs. Send ends
  that page too, under the tab bar. Claude first photographed the wrong
  screen (the half sheet a link opens). Proposed, not built: one header
  ("‹ Edit listing", Back to the listing) and Send pinned, with the tab
  bar out of the way while editing.

**Dec 29, evening: Edit listing's page, and one rule for the handle.**

- **A phone's Edit listing is one task** (the owner: "‹ Grocery" stood
  over a second "‹ Edit listing", and Send ended the page under the tab
  bar). The site header takes the editor's title and Back
  (`ScreenHeaderState.task`, `MapPlaceDetail`'s `onEditor` with a
  title), its location and Tell us buttons go, the tab bar steps aside
  and Send is pinned to the bottom of the screen
  (`e2e/edit-listing-page.spec.ts`, red without it). The header's Back
  is named "Back" there, and the screen keeps a heading for a screen
  reader.
- **Every sheet has the handle and pulls down by what it holds** (the
  owner: "some sheets have that bar at the top and some don't. some have
  it that you scroll to top more it pulls down and some don't"). Not on
  purpose: the sizes had come from two old options. Go to alone keeps
  its body's touch, for the wheel (`bodyKeepsTouch`).
- **The owner isn't sure about Filters and the box editor being tall**
  ("I'm not sure I love the new full length edit ... and filter"), and
  thought the missing handle and pull-down might be why. To look at
  again with the rule above in; back to `half` is one word each.
- **What's left is the Map: its list and a place over it.** A place on a
  category page is a page on a phone, not a sheet (Claude had said it
  was the sheet used most: wrong). Whether `GenericListingCard`'s sheet
  is still reached at all is to check; a link opened one once.
- **Proposed, the owner to decide: the Map as one sheet**, as Google
  Maps has it, reversing "two sheets stay" below. The owner found a
  place opened from the list has no visible way back (true: no Back or
  ✕ on it; only a push down or the phone's own back). One sheet that
  never closes, three heights; a place takes the list's spot with an ✕
  that puts the list back where it was. Easier on the library, whose
  hard case is one sheet over another, and the stopgap has nothing left
  to do.

**Dec 29, afternoon: the Map is one sheet** (the owner: "got it, let's
make the map one sheet"). Step 6, done differently from how it was
planned.

- `src/components/map/MobileNearbySheet.tsx` is the library's sheet: it
  never closes, rests at three heights (its handle, part way, the whole
  screen under the search), and is drawn inside the map's own box, where
  it always was, under the tab bar. The same interface as before
  (`selectPoint`, `collapse`, `lower`, `raise`), so the Map's own code
  didn't change. 722 lines to about 300; the hand-written drag, fling,
  coasting and scroll hand-off are gone.
- **A place takes the list's spot**, a little taller than the list sits
  so its buttons show (0.62 of the height against 0.45). The list stays
  where it is underneath, out of reach, scrolled where it was.
- **One ✕ on a place**, however it was opened; Back and Escape do the
  same. No other sheet has one: pulling them down closes them, and this
  one only lowers.
- **Pulled down past its lowest rest it stays lowered.** The library
  asks to close by naming no rest; refusing there
  (`onSnapPointChange`, `details.cancel()`) is where it looks before it
  starts closing. Refusing in `onOpenChange` alone put the sheet back
  where it had been.
- **The stopgap is gone** (`pushedDown`, `returningLowered`,
  `RETURN_MS`): there is no second sheet to push down.
- A phone's alone now. Hidden on a computer, the library's focus guards
  were still in the page, which the accessibility check flagged.
- Reversed with this: Dec 13's "Yes, full sheet" (a place over the tab
  bar) and Dec 28's "keep two sheets".
- Tests: the sheet's unit tests rewritten (17 were about the hand-written
  drag and the second sheet); `e2e/map-back.spec.ts` has the place in
  the one sheet, its ✕ and the list back where it was; Back, Escape and
  a place opened by its address; pulling down never closes; a row's
  sideways swipe leaves the sheet alone and a swipe up lifts it before
  it scrolls; and dragging it renders nothing (React commits counted).

**Still on the old sheet: a place opened from a listing card on a
phone** (`GenericListingCard`'s own sheet), which is reached two ways.
Looked at in a browser, Dec 29, not changed:

1. **A place tapped in the phone's search screen** (`SearchScreen`'s
   results are listing cards). This is a real screen still to move, or,
   by the site's own rule (from a list a place opens as a page), to turn
   into the place's page.
2. **A fault: a place far down a long list, opened by `?item=` on a
   phone, comes up as the sheet where every other place is a page.**
   Seen with Food (Fitz on 4th, Mike's Chicken: sheet) against Grocery
   and Synagogues (page), and against a Food place tapped, or one near
   the top reloaded (page). Claude's reading, not proven: the page opens
   the named card when it loads (`useListingCards`), which does nothing
   if that card isn't drawn yet; the card then starts open by itself and
   never tells the page, so the page never makes it the page. A card
   that starts open would have to say so.

When both are settled, `MobileSheet.tsx` and its tests go (step 7).

**Gone, Dec 30 (`claude/one-address-slides-map-sheet`).** A place has
one address now, its own, and a row tapped in a category's list goes
there by a real change of address (the tracker's "A place has two
addresses"). So a row opens no sheet of its own on any screen, the
`?item=` fault above has nothing left to happen in (an old `?item=` link
is sent on to the place's own address, which is a page), and
`MobileSheet.tsx`, its 841 lines of tests and what only they used are
deleted. `grep -rn "MobileSheet" src` finds only older notes that name it
for why something is as it is.
`MobileNearbySheet`'s old code is gone already, so
`grep -rn "returningLowered" src` finds nothing.

What the old sheet has that isn't carried, and why (the owner asked
which are needs and which are patches):

| Old | Carried as |
| --- | --- |
| `draggable` (half, pulls to full; content scrolls only at full) | `size="half"`, the same |
| Show pinned by a sticky line and `--sheet-pb` | `foot` |
| `hug` | `size="content"` |
| `fit` (as tall as the content, never under half) | `content` (Tell us). The "never under half" was for the keyboard, which is the library's now |
| `tall` | `size="full"` |
| `openTo` | Not yet: a real need (a place's buttons showing) |
| Not draggable, with an X (four admin sheets, the box editor) | Gone: `content`, pulled down like the rest |
| The hand-written drag, flick, scroll hand-off, page lock, focus | Gone: the library's |

Next: a place's sheet; then the Map's list; then the two old sheets go.


## What this will cost and risk

- **Tests.** 64 unit tests are written against the two sheets'
  insides, and 10 browser test files reach into a sheet. Tests of what a
  visitor sees carry over; tests of how the old sheet did it get
  rewritten or dropped, each named in its pull request.
- **Small differences in feel.** Rests, how far a push closes, how a
  flick carries. Each screen is tried on a real phone by the owner on
  its preview before it merges.
- **History.** Sheets as history entries is the rule that has broken
  most often here. Step 1 proves it in a real browser before anything
  else is built on it.
- **Size.** A library adds to what a phone downloads.
  `e2e/budgets.spec.ts` says by how much; over the ceiling is a reason
  to build our own.
- **Time.** Several sittings, not one. Steps 1 and 2 are one. Steps 4
  to 6 are a pull request or more each.

## What it doesn't cover

- Taps that answer slowly elsewhere on the site (the one live reading
  put INP at 150ms against a target of 100). A separate look, from the
  live numbers.
- The computer. Its panels and dialogs aren't sheets and weren't
  measured.
- Scrolling the list inside the Map's sheet, and a place's sheet being
  dragged: not measured yet. Step 1 measures both.

**Dec 29, night: the Edit listing header keeps its two buttons.** The
owner noticed it was the only screen whose header lost Set location and
Tell us: "just to keep them on every page and not take them off";
"Put them back". Both show there again. The title, the one Back, the
pinned Send and the tab bar stepping aside are unchanged.

**Dec 29, night: the Map's sheet beside Apple Maps.** The owner opened
Apple Maps beside ours ("It's pretty clean overall. I was unfamiliar
with its game") and sent its edit sheet. Four things came of it, all
built the same night:

- **One grey for a sheet, whatever it holds.** The owner: "the drag bar
  is the other color"; "the listing color being different than list". In
  dark mode a listing sits on the page's black on its own page and a
  sheet is one step lighter, so the one sheet had a grey strip over a
  black listing (light mode has both white, so no photograph had shown
  it). Now what is in a sheet sits on the sheet's grey and its boxes are
  a step lighter again, as Apple's edit sheet is over its card
  (`data-raised`, `globals.css`): the Map's sheet and the shared sheet
  both. The dimming behind a sheet is black in both modes; it had been
  the ink colour, which dark mode turns light.
- **✕ puts things back as they were.** The owner: "if you click on a
  place from the map and then hitting an x on apple maps ... it doesn't
  go to list". A place opened by its pin over a lowered sheet left the
  list standing part way up. The sheet remembers where it rested when
  the place opened, and returns there: the map after a pin, the list
  after a row.
- **Edit listing turns the place into its editor, where it stands.** As
  on a place's page: the owner, "the behind the scenes of the listing".
  It was in the part-height sheet with its own ‹ beside the place's ✕
  (which put the place and the typing away), Send at the end of the
  scroll. Now the sheet goes all the way up, the ‹ is the one way out
  (the ✕ is away until then, Escape is a step back), Send is pinned to
  the sheet's foot, and backing out leaves the place and the sheet as
  they were. Same editor, hosted as the page hosts it.
- **A box's Edit stays a small sheet over the Map's**, as it is on a
  place's page and as Apple's "Report an Issue" is over its card. Ours
  keeps its worded Send at the foot and no ✕ (Apple has ✕ and a ✓ in
  the header): "No changes yet" then "Send" says more than a tick.

- **The Map's list has no box on a phone.** With boxes a step lighter,
  the list's one big box left the sheet showing as a darker strip over
  it (the owner: "it feels weird"; "yes"). The rows sit straight on the
  sheet, as Apple Maps and Google Maps draw theirs (`bare` on
  `NearbyList`). The computer's sidebar keeps its box: not looked at.
  The rule, as told to the owner: a page is black; a sheet is dark
  grey; a box is one step lighter than what it sits on; a sheet never
  changes colour.
- **"Ask to remove it" is not pinned with Send** (asked twice; Claude
  held: Send is what the screen is for, removal is rare and sits at the
  end of the form, as Delete Contact does). Room at the end of the form
  so it doesn't slide flush against Send was offered, not built.

The first whole run had two failures: the Map list's "Checked" line at
3.96:1 on the lighter box (real; small grey words are lifted inside a
sheet now), and a computer's home "Show more" count, which passed when
run again.

Claude said twice that Apple's list and place card are one grey; that
is from memory and still unchecked (the iPhone simulator on this Mac
is not set up). The owner's screenshot stays out of the repo.

**Later the same night, small ones the owner OK'd ("if you think so
then let's do it"):** the Map sheet's viewport is clipped, so bringing
a row of the lowered sheet into view can't scroll the map's box (it had
left the sheet 215px up over a blank band: `e2e/map-sheet-still.spec.ts`,
red without it); and the form has room under its last button where Send
is pinned, so "Ask to remove it" doesn't sit flush against it. The
list's box in the computer's Map sidebar was not changed: the sidebar
starts folded and Claude didn't open it to look.

**The owner, the same night, not settled:** "scrolling on the map list
sheet doesn't work. or delays". Measured on a test phone: part way up,
a short swipe (60px) on the list does nothing, a longer one (200px)
lifts the sheet all the way, and only then does the list scroll; a
swipe down at the top of the list lowers it. That is the rule the old
sheet had and Apple Maps has, but it may be what feels broken, or an
iPhone may differ. Asked which.

**Correction, Dec 29, late.** This plan and the tracker said a place
tapped in the phone's search screen opens the old sheet. Wrong: the
owner asked "Is this true?", and in a browser (home, search "trader",
Enter, tap a result) it opens the place's own page. Claude had gone
from the code (the search screen draws `GenericListingCard`, which has
a sheet of its own) without tapping it. What is known to open the old
sheet is one thing: a Food place far down the list opened by a
`?item=` link on a phone. The computer's Map sidebar was opened and
photographed too, in both modes: its list reads as the panel itself,
and its box is left as it is.

The Map list's scroll in an iPhone-type browser (Playwright's WebKit,
iPhone 14): held still part way up (`overflow-y: hidden`, `touch-action:
none`) and free all the way up (`auto`, `auto`), as designed. A finger
can't be driven there, so the owner's "doesn't work, or delays" is
still open.

**Dec 29, late: the list stuck for a second at the top, on an iPhone.**
The owner: all the way up, the list "doesn't right away ... It does
after like a second"; "the issue only came up from these changes ... I
assume it has something to do with removing that layer". Not reproduced:
in Chromium the list is free 4ms after the sheet's rest changes, 21ms
with the processor slowed six times, and a swipe 50ms after arriving
scrolls. Claude's reading, unproven: the list's box had `overflow-hidden`,
which stood between the rows and the scroller's `touch-action: none`
(a touch setting is read only up to the nearest thing that clips), and
Safari is slow to act on that setting being lifted. The wrapper is back
with `overflow-hidden` and no look. **Waiting on the owner's iPhone:**
whether the list scrolls at once again. If not, the next step is the
previews of each commit that night, tried in turn, or the iPhone
simulator once it is set up.

**The computer's Map sidebar matches the phone's sheet** (the owner:
"does it have a sheet within the sheet like we removed from mobile?";
it did). It is a raised panel like the sheet (`data-raised`), and its
list has no box either: `NearbyList` has one way to draw now.

**Dec 29, late: the list's stuck second is gone on the owner's iPhone**
("scroll works now btw"), so the wrapper's `overflow-hidden` was the
cause, as read.

**"Discard changes?", built the same night** (the owner: "should we
also do that discard change"; "Go in that order"). A sheet holding
changes that weren't sent asks before a tap outside it, a pull down or
Escape closes it: "Keep editing" (filled, first) or "Discard", as an
iPhone's Contacts asks. What it holds says so through
`useUnsentInSheet` (`sheetUnsent.tsx`), with no prop threaded between:
the listing editor, a box's editor, and Tell us while words or a photo
wait unsent. A sheet with nothing changed closes as before. Not asked
about: a close the screen makes itself (Send's Done), and Back, which
has already changed the address by the time the sheet hears of it.
Tests: 2 unit and 2 browser tests red on the old sheet.

