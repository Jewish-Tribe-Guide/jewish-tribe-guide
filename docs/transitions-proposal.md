# Screens that ease in, as an app's do: a proposal

Dec 29. The owner: "a lot of the things we have just spawn. like they
don't ease in the way apps do. I feel like I tried for that awhile ago
but it was with a worse model and they said it's not possible on safari."
And: "we're not trying to reinvent the wheel. We're just trying to be a
regular website/app."

No code has been written for this. It says what is there, what apps do,
what it would take, and in what order. Read from the code and the
framework's docs; what was not checked on a real iPhone says so.

## A correction, Dec 29, after the owner tried it

**The short version below is wrong on its main point, and is kept so the
mistake can be seen.** The slide is not "switched off on iPhones and
running everywhere else". It runs on no phone.

The owner tried the trial preview (the iPhone switch-off taken out) and
saw no slide: "Just see it appear". Then it was watched on a test phone
(Chromium, a Pixel's size), where no switch-off ever applied:

- **Home to a category:** the browser starts a transition, and nothing
  slides. The slide is asked for by a navigation that names itself
  "nav-forward", and nothing on the site names itself that any more. The
  home's category cards that did were replaced when the phone home was
  rebuilt in October.
- **Back to the home:** nothing. The header's Back uses the browser's own
  Back whenever there is a page to go back to, which is the usual case,
  and that carries no name either. The slide's Back is only reached from
  a category someone landed on directly.

So the slide's code is still there, and nothing triggers it. Claude took
"running on Android" from the comments in the code without watching it
run. No test watched it either.

**What the trial did show, and no more:** the arrangement that froze
iPhones in September (the page's content inside `<ViewTransition>` with
both its enter and exit set) was in place on the owner's iPhone for
about forty moves in Safari and from the home screen icon, and nothing
froze or went blank. The September note says having those set at all
was what froze it. That is some evidence the freeze is gone, not proof:
no slide ran during it.

**What this changes below:** there is no step that is only "switch it
back on". Step 2 becomes giving each move its name again (home to a
category, a list to a place, and Back from each), in the way Next's
guide describes, and step 1's real check is the owner's iPhone on the
preview of that, with the slide actually running.

## Wired up again, Dec 29 (the owner: "Wire it up")

On the branch `claude/slide-again`, for the owner's iPhone:

- **Into a category from the home:** the home's tiles and its Right now
  rows name the move, on a phone only (`useForwardSlide`), so the
  category slides in from the right.
- **Back to the home:** the header's Back is the browser's own, which
  can't carry a name, so the home is told a slide is coming just before
  it. The home slides back in from the left.
- **The iPhone switch-off is out.** Every phone gets the same.
- **A test watches it** (`e2e/slide.spec.ts`): the slide's own animation,
  going in and coming back, on a phone; none on a computer.

Filmed slowed down on a test phone: the screen being left disappears at
once, and the one arriving slides in over a blank page. An iPhone's own
moves both screens together. That is step 3 below, not done.

Tried and taken out: naming the browser's Back for React from a
`popstate` listener. It changed nothing that could be measured.

**Later the same night** (the owner: "i'd love to do this too if we
could do it tonight"):

- **A place opened from its list** slides in from the right on a phone,
  and the list slides back in from the left on Back. Not a place opened
  by its own link or a reload: there was no list to come from.
- **Edit listing** slides in from the right, on a place's page and in
  the Map's sheet, and the place slides back in when it's left.
- **In the Map's sheet** a place fades in over the list and out over it
  (the owner: "it might pop up instead of transition").
- **The first sheet of a visit** rises like the rest; it had popped in.

None of the first two changes the page, so they are plain classes
(`.slide-in-forward`, `.slide-in-back`), with the same fade and slide as
the home and a category. They are not left on once they end: a
transform left on an element makes it the box anything `fixed` inside
it is measured from, and Edit listing's pinned Send is inside a place's
page (`e2e/place-slide.spec.ts` checks Send is at the foot of the
screen after the slide).

Still not wired: search results, the search screen, and the tabs, which
shouldn't slide. In all of these the screen being left vanishes at once
and the new one slides in; both moving together is step 3.

## Going in on the browser's own, Dec 30

With a place opened by a real change of address (the tracker's "A place
has two addresses"), the hand-put classes went
(`claude/one-address-slides-map-sheet`):

- **Going in** is the browser's own page transition, through React's
  `<ViewTransition>`, for all three: a category from the home, a place
  from its list (the row's link names the move), and Edit listing over a
  place (the page's own change, named with React's `addTransitionType`).
  The place leaves to the left as its editor comes in.
  `.slide-in-forward` and `.slide-in-back` are deleted, and
  `useSlideOnce.ts` with them.
- **Going back can't be.** The browser's Back carries no name for a
  transition, and React draws it at once, outside any transition (so the
  page is right before the browser puts its scroll back): watched in a
  browser, a place left by Back played nothing. Next's guide says the
  same of Back. So the screen being gone back to slides in by one class,
  `.reveal-slide-back`, which the home already had, and only when one of
  the site's own ‹ asked for it just before going back
  (`src/lib/backReveal.ts`, which was `homeRevealSignal.ts`; kept, and
  now the list's and the place's too). `useBackReveal` takes the class
  off once it has played.
- **Changed with it:** the browser's own Back button, and an iPhone's
  edge swipe, slide nothing now between a place and its list (they did,
  by the old class, after the swipe had already shown the move). The
  home was already so.
- Timing is still set in one place (`--slide-time`, `--slide-ease`).

**Not checked on a real iPhone**: any of it. In particular whether an
edge swipe back now looks right with nothing sliding after it, and
whether the editor's slide (the first time the browser's transition runs
on something inside a place) holds on Safari.

## The short version (as first written, Dec 29)

**It was built in September, and it is switched off on iPhones.** That
is why nothing eases on the owner's phone.

- Sep 9: moving between the home and a category was given the app-style
  slide (in from the right going in, back out to the right coming back),
  on phones only. It uses the browser's own feature for this, View
  Transitions, through React's `<ViewTransition>`, as Next's guide
  describes (`node_modules/next/dist/docs/01-app/02-guides/view-transitions.md`).
- Sep 10: it froze and crashed real iPhones, in Safari and in Chrome
  (every iPhone browser is Safari underneath). The cause was a bug in
  React, reported as facebook/react#35336. The slide was switched off for
  iPhones and iPads (`isIOSWebKit()` in `src/lib/navTransitions.ts`);
  everything else kept it.
- **That bug has since been fixed.** The report was closed as completed
  on Dec 17, 2025, with a fix in React. This site is on React 19.3.1,
  the release Next's guide names as having `<ViewTransition>` built in.
  The switch-off is still in place because nobody went back to it.

So "not possible on Safari" was true of one bug for a while. It is not
true of Safari, which has supported View Transitions since version 18
(September 2024).

**Not checked:** that the crash is really gone on this site's screens on
a real iPhone. A later comment on the same report (March 2026) describes
a different arrangement that still crashed for someone. A crash is the
one risk here that matters, so the first step below is only that check.

## What apps do

Four movements cover nearly everything. These are the conventions on an
iPhone, and Android's are close.

| Moving | What you see | Why |
| --- | --- | --- |
| **Into something** (a list to one of its rows) | The new screen comes in from the right; the old one moves a little left. | "Deeper." |
| **Back out** | The reverse: the screen leaves to the right. | "Back where I was." Same as the edge swipe. |
| **Between tabs** | Nothing slides. The screen is just the other tab. | Tabs are side by side, not deeper. |
| **A task over the screen** (a sheet) | It comes up from the bottom and goes back down. | "On top of, not instead of." |

One more that apps use sparingly: a thing that stays itself across two
screens (a photo, a logo) grows from its small place to its large one.

## Which of this site's screens is which

| Move on the site | Kind | Today on a phone |
| --- | --- | --- |
| Home → a category | Into | Slides, except on iPhones (switched off) |
| A category → Home | Back | Slides, except on iPhones |
| A category → a place's page | Into | **Appears.** It is not a change of page to the browser, only of what the page shows, so nothing animates it. |
| A place's page → Edit listing | Into | **Appears.** The same. |
| Edit listing → the place; the place → the list | Back | **Appears.** |
| Home ↔ Map ↔ You (the bottom bar) | Tabs | Appears, which is right. |
| Filters, Tell us, Set location, Go to, the editors' sheets | A task over | Come up from the bottom (the sheet work, Dec 28–29). |
| The Map: the list to a place, in its sheet | Into, inside a sheet | Swaps. Could cross-fade; see below. |
| The search screen opening from the home's box | A task over | Not looked at for this. |

So two things account for "things just spawn" on the owner's iPhone: the
home and category slide being off there, and the three moves around a
place never having had one.

## What it would take, in order

Each step is small, stands alone, and can be left out.

### 1. Find out whether iPhones still crash (an hour, and the owner's phone)

On a preview only: take the iPhone switch-off out, and try Home → a
category → Home a few dozen times on a real iPhone, in Safari and from
the home screen icon. No other change.

- If it holds: step 2.
- If it freezes: the switch-off goes back the same hour, and the
  arrangement that still crashes is reported with a small example. The
  rest of this proposal then waits, apart from step 5.

### 2. Turn the slide back on for iPhones (small)

Remove `isIOSWebKit()` and the two places it gates. The slide is already
written, tested and running on Android.

### 3. Check the slide against a real app, and fix what's off (small to medium)

The slide was tuned by eye in September, with reasons written beside
each number (`src/app/globals.css`): both screens move the full width,
over 400ms. An iPhone's own is quicker (about a third of a second), and
the screen underneath moves only a little while the new one covers it.
Measured against a screen recording of an iPhone app, as this project
measures other things it copies; then the numbers changed, or left.

### 4. Give the place's page, and Edit listing, the same movement (medium)

A place's page and its editor are swapped in by the page itself, so the
browser sees no navigation to animate. Next's guide has this case ("Step
4: crossfade content within the same route"): wrap the part that changes
in `<ViewTransition>`, and mark the change as going in or coming back.
The same two animations as the home and a category then play. The work
is in marking each of the four moves (into a place, into its editor, and
back from each) and checking Back, Forward and a reload still behave,
which they do by address today.

### 5. The Map's sheet: a cross-fade between the list and a place (small)

Since Dec 29 a place takes the list's spot in the one sheet, at once.
A short cross-fade there needs no page transition at all, only a CSS
fade on the place as it comes in. Independent of steps 1 to 4, and safe
on every phone.

### Not proposed

- **A photo or logo growing from the row into the place's page.** Apps do
  it, the guide shows how, and it is the kind of polish that costs days
  of edge cases. Later, if at all.
- **The edge swipe to go back.** On an iPhone the browser already does
  this for real pages. Where a "page" is the site swapping content
  (a place, its editor), the swipe goes by the address, which this site
  keeps right. Nothing to build.
- **Anything on a computer.** A computer's screens don't slide, and the
  site turns these off there on purpose.

## What it costs and risks

- **A crash on iPhones** is the risk, and it is why step 1 is alone and
  first. Everything else is ordinary.
- **The tests.** A browser test once met a page mid-slide, with two
  copies of the screen for a moment (`AGENTS.md`, "two `<main>`s mid view
  transition"). More moves that slide means more places a test can catch
  that moment. The tests already wait for a screen to settle
  (`ready()`); step 4 would have that wait cover the new moves.
- **People who turn motion off.** Already handled: with the phone's
  Reduce Motion on, none of this plays.
- **Download size.** None: it is the browser's own feature.

## What the owner would decide

Only whether to do step 1 on a preview. Each later step is a yes or no
after trying the one before it.
