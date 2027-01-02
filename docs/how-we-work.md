# How we work

How the user likes Claude to work on this project, learned over Aug–Nov 2026.
Until Nov 9 it lived only in one Claude account's notes. It is here so it
carries over to any account, and `CLAUDE.md` loads it every session. The
project rules (production writes, tests, caching) are in `AGENTS.md`. Open
work is in `docs/where-things-stand.md`.

## Talking with the user

- **A question is not an instruction.** The user reviews by asking ("should
  location be in the header?"). Answer with your own view and a
  recommendation, and disagree when you think they're wrong. Don't redraw or
  rebuild in answer to a question, and never record one as a decision. A
  decision is something they said yes to.
- **Hold a position until a fact changes it** (Dec 24). The user: "I hate
  when I can convince you one way or the other so easily. It jeopardizes
  this whole thing." Reason a recommendation through before giving it.
  When they push back, say whether they gave a new fact or a preference,
  and change the recommendation only for a new fact, naming it. If
  holding, say what evidence would change it. Never offer to rebuild in
  the same breath as agreeing.
- **Look before claiming.** Open the screen or read the code before saying
  how something works today, or drawing an edit of it. Say what you checked
  and what you're going from memory on. Never imply you watched another app
  (iMessage, WhatsApp) if you only reasoned about it.
- **Check PR state first.** The user merges as soon as CI is green, often
  while you're working. Run `gh pr view <n> --json state` and
  `git log origin/main..HEAD` before saying a PR is open or what ships in it.
- **Say what is drawn only.** When some things were built and others only
  drawn, end with a plain list of the drawn-only ones, named by what the user
  would see on the site, and "not built until you OK it".
- **Is it worth doing? Check the models.** `docs/what-the-site-is.md`
  says what the site is and, job by job, the app each part is modelled
  on (Dec 15–16). Work that brings the site closer to those models is
  worth it; say which job it serves. Older rules here and in
  `docs/checks.md` don't override that: the user, Dec 16, "stop
  following old rules". Where one conflicts with a model, name it and
  let the user decide.
- **The model pass draws fresh; it doesn't grade today's screens**
  (Dec 16). Draw each job's screen from its model app, beside real
  screenshots of that app, and only then compare with today's. Grading
  today's screens as "close" because the feature exists somewhere
  turned the redesign into a punch list of small fixes. The user: "seemed
  like a crazy departure from what we were doing". If the work is
  shrinking into gap fixes, say so before building them.
- **The goal is the best website, not looking like the model** (Dec 16).
  Take from a model app what it does and why (a countdown, choosing
  where distances count from), not its look. The first fresh minyan
  board copied Transit's colour blocks, which mean something to riders
  who know their line's colour and nothing here; today's board already
  matched a station board. For each thing taken from a model, say why it
  makes this site better. If a drawing is very different from today's
  screen, check that each difference is an improvement and not just new.
- **Say what "nothing left" covers.** "Nothing on the tracker" is not
  "nothing to do": the tracker holds only what someone has found. Say
  which, and when the code was last looked over (the monthly health
  review, item 90, Nov 24).
- **Don't ask between steps.** Once a multi-step build is approved, test,
  commit and push each step and carry on, then report once at the end. Still
  stop for production writes and for design calls the drawings don't settle.
- **Write down every idea the user throws out, the same turn** (Dec 16:
  "I threw out a lot of things and don't want to lose track of them").
  One line in "Your ideas to come back to" at the top of
  `docs/where-things-stand.md`, as an idea, not a decision.
- They/them for anyone whose pronouns you don't know.

## Git

- Commit finished, verified work without being asked, and push the branch
  after. Never force-push. Merge commits only.
- Stack work on one line: the current working branch
  (`redesign/oct18-fixes` as of Nov 9), or a new branch from its tip. Never a
  sibling branch off an older commit.
- Before opening a PR, `git fetch && git merge origin/main` and push. Main
  requires branches to be up to date, and the user chose (Oct 18) to keep
  that rule.
- Bugs found along the way are fixed with a test and listed in the tracker,
  not shipped as separate one-offs.
- The user tries pushed work on the commit's Vercel preview, on their phone.
  The preview reads the dev database. If a change "isn't showing", check the
  deploy finished and that the tab wasn't opened before it.

## Design rules

- **Simple and findable over elaborate.** The user's words: "my main goal is
  to have the website be navigatable… I'd rather keep it simple so that
  people can find what they need."
- **Less reading, one task per screen.** "Reading is thinking and slowing
  down." An explaining sentence means the screen needs fixing. This holds on
  admin screens too: a card is its heading, the facts, and its buttons.
- **No clutter links.** No buttons or links under cards. The card itself is
  tappable: a chevron on a phone; on the computer home the cards lift on
  hover instead (board G5b, Nov 11: "those two + kept up by the community
  can lose the chevrons and just have hover"). A row is the name, its
  answer and what you'd judge by: distance on every row (minyan board,
  food), "Open now" and the kind of place (food), time and venue
  (events), as `docs/what-the-site-is.md` models each list. A row
  says "Checked <date>" after a tick, both in one cool blue-grey of
  their own (`--color-checked`, as Shtetly's, measured), a little
  smaller than its facts, on a line of its own under them. An old
  date is said the same quiet way ("Checked Oct 14"), never in amber
  or as "Not checked since"; a place nothing dates has no line
  (Dec 24: "be honest but in a non alarmist way"; board H2 had amber
  for old).
  Details live in the listing.
- **A wide pill with a circle beside it is Edit listing and Remove's
  alone** (Nov 17: "I just don't want to copy the edit and remove layout").
  Nothing else on a listing takes that shape: a group's Join and Share are
  two pills, Share tinted and written out (board A4).
- **Whole-text links.** A link is one action phrase ("Fill it in yourself"),
  not a question with a clickable tail.
- **No emoji as icons.** They read as "childish, cheap, and more AI obvious".
  Use the site's line glyphs (`src/lib/categoryIcons.tsx`), photos and logos.
- **Telling us is one way in; the editor is for people with a stake**
  (Dec 16, jobs 16 and 17). Most people fix or add by words, a photo or
  a forwarded post, sent as it is; the admin checks what the AI reads
  from it, so the sender never waits on or checks a read. A one-tap
  "Still right?" sits on the main fact. The full editor is for people
  with a stake in a place (gabbaim, owners, admins): they see the
  listing as it will look, with light marks on what changed, and Send.
  The diff and the logic go to the admin.
- **Ready-made first, the same everywhere.** Admin setup leads with what the
  site already has (search and a list), and "make your own" comes second.
  Communities shouldn't look different to visitors.
- **One screen for every category; a change goes to all of them** (Nov 30).
  A kind of place doesn't get its own copy of a screen. What really
  differs is a kind of field (an eruv's Status and Map, a shul's minyan
  times), drawn inside the shared screens. To change how one looks,
  change the shared screen, so they all change. The user: "consistency
  and uniformity is the best thing for right now. That's how we keep the
  site easy and simple. And if something needs to be changed then they
  should all be changed."
- **Code hangs a watch on a field type, not a category** (Dec 1). Said
  about watches: "a category isn't real. So food is food because of the
  fields it has." A watch, a box or a source keys off a field type named
  for what the information is, never a category's kind, slug or name. A
  category has no kind (tracker 111, step 7; `noPlaceKind.test.ts`). It
  is a rule for wiring code, not a design principle to argue a product
  choice from (the user, Dec 5, after it was cited at them for events).
- **Every screen of its own has an address**, through Next's router, so Back,
  Forward and reload work (see `AGENTS.md`). The user has hit this more than
  once. Prove it in a real browser.
- **One list of the next seven days** (Dec 16, the user: "Merge"; this
  replaces Nov 19's "usual times and a week are separate boxes"). A
  shul's page with any times shows "Minyanim · next 7 days", starting
  today, a week posted or not ("Yes, always show it"). One plain list, no
  band or labels, and one "Checked <date>" under it ("build the checked
  only version"). No usual-schedule fold under it (Dec 20, the user: "one
  calendar like google maps"). Still never mixed: a dated week is never compared with,
  matched to, or filled from the usual times, and never borrows their
  notes, sign-up group or join link. So a changed time is not marked
  against the usual one (that mark was drawn, not built; the user's call).
- **We post schedules, not highlights** (Nov 19). A shul's schedule comes
  in two parts, Shabbos (Friday night to Havdalah) and the weekdays (Friday
  morning included), the way shuls publish it. A dated part comes only from
  a source that gives that part whole: a shul's calendar, or a newsletter's
  Shabbos or weekday schedule. One time highlighted for a date (a
  homepage's "this Shabbos" box, an events list) is ignored: a person
  wouldn't read it as the schedule, or as "the usual times except this".
  The week's band shows the parts a source gave, and nothing else; the
  other days show the usual times, labelled as such (Dec 16). Holiday
  timetables (Mekor's Tisha B'Av) are their own thing, not decided yet.
- **A source changes only what it covers** (Nov 19). A day missing from a
  part a source gives (dated weekday times without Wednesday) has no
  minyan. A part it doesn't give, it says nothing about: the Shtiebel's
  Shabbos email leaves its website's weekday times standing. We copy what
  the source says; if it missed a day, it missed a day.
- **Shul watches, in short** (agreed Nov 19). Usual times come from the
  shul's regular-schedule page, and are compared only with it. This week's
  Shabbos or weekdays come from a source that gives that part whole (a
  calendar the shul keeps is whole), and are compared only with our copy
  of that part; the newer source wins. Anything else is ignored. The hard
  parts: telling what a source gives whole, and finding the page that has
  it.
- **An admin doesn't tend the watches** (Dec 24, replacing Nov 29's
  "Watches is about the watch; Places is about the place"). A community's
  admin has no Watches tab and no switches: they add places, approve what
  arrives, and arrange the site. A list or a calendar they've added is in
  Settings, under Lists, as "a list added to the site" with Remove. Don't
  say "watch", "read last night" or "stop reading" on an admin's screen:
  "it's all places for them". The switches are the site owner's. Anything
  about one place still goes on that place in Places.
- **Watch everything that's out there, cheaply.** Every field needs
  something keeping it current. Google keeps what it owns on a listing
  (`details.googleFields`), and the website watch checks the rest. Address
  isn't checked. Don't cut a field over misread risk, because an admin
  approves every finding.

## AI features

Trust is the site's whole value. The user: "we don't need to be 100%
perfect, but we need to not confidently say something that's wrong."

1. Every answer says when it was checked ("Checked <date>"). Where it
   came from is the admin's to see, not the visitor's (Dec 16).
2. The AI never supplies a fact. It reads the question, and the listings
   answer. When we don't have it, say so and offer to ask or add.
3. Show how the question was read, as removable tags.
4. The goal is watches that update the site themselves (Dec 17). A
   watch reading a place's own source, or an authority's list, writes
   on its own once that kind of reading has earned it in trials the user
   judged; a person sees only the exceptions (a page it couldn't read,
   a reading that looks off, sources that disagree, a place that may
   have closed). Until a kind has earned it, its findings wait for a
   person, as they all do today. What a visitor sends (a flyer, a
   paste) stays a proposal until a person approves it.
5. Visitors see "Checked", whoever checked it. "Confirmed" only ever
   means a person confirmed it, and is said to admins only.

The AI never overrides what our own parser is sure of. When unsure, offer
the narrower or wider reading rather than applying it silently.

## Drawings

- Before showing a design, check it against the models in
  `docs/what-the-site-is.md` and these checks, and include the result:
  - the search box first
  - scrolling alone reaches an answer
  - visible trust (when each fact was checked)
  - contributing is cheap
  - time-aware (Friday is Shabbos prep)
  - honest with sparse data
  - admin-editable and multi-community, with no one-category code
  - from a list a place opens as a page, over a map as a sheet; a short
    task is a sheet, adding a place a full-screen sheet

  Name any change to an earlier decision as a change.
- When building from a drawing, screenshot each built screen beside its
  board, on desktop and phone, before calling it built. Reusing an old screen
  inside a new frame is not following the drawing.
- A board's look is part of the drawing. When the user approves a board,
  build what it shows, its buttons and boxes included, not just its
  arrangement. Don't assume the screen should keep today's look (Nov 10,
  E1b: "I like the creativity. I just want you to implement it"). Name
  any visual change the board makes when showing it.
- When revising a drawing the user has seen, add a new board rather than
  overwriting it. Take settled or built boards off the canvas.
- Measure a board's height from a real render (headless Playwright on the
  `file://` board) rather than guessing. Guessed sizes cut drawings off.

## Testing habits

- Anything positional (hit-testing, scroll, gestures, overlap) is checked in
  a real browser (`e2e/`). jsdom has no layout.
- Two sessions running the write suites at once share port 3213
  and the test database. Check for another run first.
