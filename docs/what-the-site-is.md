# What the site is

Agreed with the user, Dec 15, 2026. This is the starting point for the
whole-site pass (phone only), in place of the September brief. It is not
locked to today's screens.

## The idea

A **Jewish community guide**. Without it, a community's information is
scattered: on shuls' and stores' websites, in newsletters and WhatsApp
groups, or only in people's heads. The guide gathers it into one place,
in a genuinely good, easy app.

It's for visitors (a hospital stay is a visit), new residents and
longtime residents.

Two things make it last:

- **Trust.** The site reads the places' own sources itself, so what it
  holds stays reliable. People fill the gaps.
- **Easy to add a community.** That's what the admin is for.

How it behaves (time-aware, every fact sourced and dated) belongs to
the design, not to this definition.

## The jobs

Real moments, in the person's own words, with no screens in them.

### A visitor

1. "We're coming for Shabbos. Where can we stay within walking distance of a shul?"
2. "I just got here. Where's the nearest minyan, and when is it?"
3. "Where can I get kosher food near here that's open now?"
4. "It's Friday. Where do I get food for Shabbos?"
5. "My father is at Penn. What's near the hospital: a minyan, food, somewhere to stay for Shabbos, someone who helps families?"
6. "When is candle lighting, and when does Shabbos end?"
7. "Is the eruv up? Can I carry?"
8. "I need help, or I need a person. Who do I call?"

### A new resident

9. "Which shul is right for me?"
10. "Where do I do my regular shopping? What's kosher where?"
11. "Schools, childcare, the mikvah: what's here, and how do I reach them?"
12. "How do I get into the community: groups, people my age, the WhatsApp groups everyone's in?"

### A longtime resident

13. "I'll be near there at 6:15. Is there a Mincha?"
14. "Is anything different this week, or for Yom Tov?"
15. "What's changed around here lately?"
16. "This is wrong or out of date. Let me fix it fast."
17. "This place is missing. Let me add it."
18. "A guest is coming. Let me send them what they need."

### Anyone

19. "Can I trust this? Who says so, and how recently?"
20. "Keep the places I use close at hand."

### Open: the user's call

21. "What's happening this week: a shiur, a community event?"

### Behind the scenes (not in the phone pass)

- Someone keeps a community's information right.
- A new community sets itself up.

## Models for the jobs (draft, Dec 15)

For each job, the app that does it best and what we'd take from it.
Written from the jobs, not from today's screens. Where we'd differ on
purpose, it says why. Today's site is compared against this afterwards.

| Jobs | Model | What we take |
| --- | --- | --- |
| 2, 13 (next minyan, near and at a time) | Transit, Citymapper | A departures board: what's next, where, how far; pick a time and the board moves to it |
| 3, 4, 10 (food, open now, Shabbos shopping) | Google Maps search results | A results list with "Open now" and distance on each row; chips that narrow it |
| 1, 5 (stay near a shul; around a hospital) | Google Maps "nearby", airport Directory | Search from a place: "near Penn" sets where everything is measured from |
| 9, 11 (choosing a shul, finding a school) | Google Maps place page | The main answer first, then sections; a short line on what makes it different |
| 6 (candles, Havdalah) | iOS Weather | Today's times at a glance, the week below |
| 7 (eruv) | A service-status page, a weather alert | One status line, its time, and a banner when it changes |
| 8 (help, a person) | iOS Emergency/Contacts | A short list with one-tap call |
| 12 (getting into the community) | Meetup, WhatsApp Communities | Groups with what they are and a Join |
| 14 (this week, Yom Tov) | Train service notices | "Changed this week" shown on the thing it changes, not only in a list |
| 15 (what changed lately) | App Store updates, Instagram activity | A dated feed of changes, newest first |
| 16, 17 (fix, add) | Google Maps "Suggest an edit", Waze reports | Fix one thing in a tap or two; a person approves |
| 18 (send to a guest) | Google Maps share, Apple Maps Guides | Share a place, or a short list of places |
| 19 (trust) | No model: ours | Source and date on every fact. No big app does this, so we invent it |
| 20 (my places) | Google Maps Saved, Apple Maps Library | Lists of saved places, with what changed on them |
| 21 (events, if they come) | Apple Calendar, Eventbrite | A week view of what's on |

## How we decide

Do what the best apps do, unless we can name how our case is different
(the user, Dec 15: "I don't want to think I know more than them"). Trust,
which no big app has, is a named difference; "ours feels different" is
not.

Apps like ours are a pulse, not a model (the user, Dec 15). Shtetly
(shtetly.com) does much the same, Philly included. We watch it to see
how the field is moving and copy what it does well, but it isn't an
industry leader: what it does counts as best practice only when the big
apps do it too. Don't rush to keep up with it.

Our angle (the user, Dec 16): reliable and boutique, with personality.
A shul has its real schedule, not generic times; a restaurant says what
kind of place it is. Depth and voice that a broad app finds hard to
match, kept true by the watches.

## Decided

- **A place opens as a page from a list, and as a sheet over a map**
  (the user, Dec 15). From a list, going deeper opens a page (WhatsApp,
  Instagram, Mail); over a map, a place opens in a sheet that keeps the
  map in view, list and place in the same sheet with a back arrow
  (Google and Apple Maps). Comparing places doesn't change it: those
  apps handle it with rows that carry the answer and a fast way back.
  So a page has to open at once (no spinner) and Back has to return the
  list exactly as it was (scroll, filters, search). The user found that
  swiping back works in the home-screen app on their iPhone, but they
  weren't fully sure. The decision doesn't depend on it: the header's
  Back chevron is there either way.
- **A place has one design, in a page or in the map's sheet** (the user,
  Dec 15, after weighing Airbnb's way: a pin shows a small card that
  opens the page). Kept Google Maps' way, because many people may find
  places from the map and it keeps the map in view. The same view shows
  in both; only what holds it differs. So its top has to work at peek
  height: name, status and buttons in the first third of the screen.
  Whether the site should open on the map waits for home.
- **The next minyan is a departures board: by time, with distance**
  (the user, Dec 15; jobs 2 and 13). Every minyan that hasn't started,
  soonest first, each row with what it is, where and how far
  ("Mincha · Lower Merion · 0.3 mi · in 25 min"; the clock time beyond
  the hour). Nothing is hidden for being too far: like a station board
  or Transit, the distance is on the row and the person judges. Hiding
  the ones you can't make is a trip planner's way (Citymapper), and
  would mean guessing whether someone walks or drives; add it only if
  people ask. The same board for another time and place ("near there at
  6:15"). A shul's own page keeps its full timetable. Seen on minyan
  apps: GoDaven's search sorts shuls by distance; Shtetly's minyan list
  is by time with a countdown.
- **Food is a results list with chips that narrow it** (the user,
  Dec 15; jobs 3, 4 and 10). Like Google Maps' results: each row says
  whether the place is open now and how far it is, and chips at the top
  narrow the list (tap "Open now" and the rest go). Which chips a
  category gets is for later: it depends on what its places have
  (hours, hechsher, meat or dairy) and partly on each community's admin.
- **You set where distances count from** (the user, Dec 15; jobs 1 and
  5). Like Google Maps' "search nearby" or DoorDash's "Deliver to ▾":
  you pick where you're measuring from (Penn, your hotel, where you are
  now), and every distance on the site counts from there until you
  change it. It matters most for a hospital visitor, who asks about the
  hospital, not about where they're standing.
- **A place page puts the answer first** (the user, Dec 15; jobs 9 and
  11). The order, as Google and Apple Maps do it: the main answer (for a
  shul, its next minyan and its times), then a short line on what makes
  it different ("Young, mostly families, Ashkenaz"), then the details
  (address, contact, the rest). The short line helps someone choosing
  between places; it comes from the place's own description or the
  admin, never made up. This is the order only; the look is still open.
- **Candles show on home only when they're close; zmanim stay off
  home** (the user, Dec 16; job 6). Zmanim are a specific question
  asked now and then ("latest Shema"), answered by search and a Zmanim
  page in the menu, not shown on home every day. Candle lighting and
  Shabbos ending show as one line on home from Thursday evening through
  Shabbos, and before Yom Tov, the way Live Activities and Google's
  "Leave by" cards appear when something is coming up and then go. On
  other days, searching "candles" still answers at once, for someone
  planning a Shabbos visit early in the week. Shtetly shows zmanim on
  home all the time; the user doesn't like that.
- **Home has one "coming up" spot** (the user, Dec 16; jobs 6, 7, 14).
  Anything with a time that's near fills it, and nothing shows the rest
  of the time: candles and Shabbos ending, a fast beginning and ending,
  Yom Tov, and the eruv's status from Friday into Shabbos. One spot
  filled by whatever is soon, the way Live Activities and Google's
  "Leave by" cards work, rather than a separate rule for each thing.
  The candles line above is the first thing it holds.
- **The eruv is a status line, loud only when it's down** (the user,
  Dec 16; job 7). Like a transit app's "Delays on the Blue line" or
  Apple's System Status: normally one quiet line, "Eruv up · checked
  Fri 2:10 PM"; when it's down, a banner no one can miss, on home and
  on the eruv's page. The checked time and who checked it always show:
  a status with no time is worse than none.
- **Help numbers are a category you save ahead, not an always-there
  button** (the user, Dec 16; job 8). In an emergency people call 911 or
  a number already in their phone; a website is the slowest way there,
  and a permanent button would suggest we're an emergency service. What
  a guide can do is get the number to someone who doesn't know it (a
  newcomer, a hospital visitor) before it's needed: Hatzolah, Bikur
  Cholim and rabbis are an ordinary category, found by searching
  "hatzolah". (Each had "Save to contacts" from Dec 16 to Dec 24, when
  it came off: it didn't save on a phone and read as one thing too many.) The user wondered whether
  the site is "everything Jewish Philadelphia"; for now it stays the
  guide in the definition above, and grows only if people ask.
- **A change shows on the thing it changes** (the user, Dec 16; job
  14). Like Google Maps' holiday hours ("closes 2 PM Friday" on the
  place and its row) or a transit app's service change on the line it
  affects: a shul's Yom Tov or this-week times show on that shul and in
  the next-minyan board when they apply; "Closed for Pesach" shows on
  that restaurant's row. No separate feed of notices to read through.
  (Shtetly's home, looked at Dec 16, is a static page with no feed:
  zmanim, next minyan, a Shabbos card, a fast card, a grid of links.)
  Home's coming-up spot holds only what
  applies to everyone: candles, a fast, Yom Tov.
- **What's changed is a "New" label, not a feed** (the user, Dec 16;
  job 15). New places get a small "New" label wherever they show, like
  Google Maps; local guides' "hot and new" lists (Eater's Heatmap,
  Yelp's Hot and New) show people want new places. No public list of
  every update: no big app shows people a feed of changed phone numbers
  or hours, they show the current fact with its date. Changes to saved
  places are decided with saved (job 20). A list of every change can
  stay for admins.
- **Fixing and adding: one way in for most people, the full editor for
  those with a stake** (the user, Dec 16; jobs 16 and 17). Most people
  never contribute (Nielsen's 90-9-1: about 90% only read), and in
  October testers said Add felt scary. So for everyone: a one-tap
  "Still right?" on the main fact (Waze, Shtetly's "Time wrong?"), and
  one way to tell us, in words, a photo or a forwarded post, the way
  TripIt reads a forwarded booking; the admin and the AI do the work.
  Adding a missing place goes the same way. The full editor (Google
  Maps' "Suggest an edit") stays for the people with a stake in a place,
  gabbaim, owners, admins, like Shtetly's "Gabbai? Edit". The watches
  carry the load, not the visitors.
- **Sharing is the phone's own share menu and a link that carries the
  answer** (the user, Dec 16; job 18). Like Google Maps' Share: it opens
  the phone's share menu, so it goes wherever people already talk
  (WhatsApp, a text, email); the link opens straight to that place, even
  for someone new to the site; and its preview shows the place's name, a
  photo and the main fact. In a WhatsApp group the preview is often all
  anyone reads, so it carries the answer ("Mincha 4:15 today"), not only
  the site's name.
- **Trust: a date and source on the fact, said once how, care that
  shows** (the user, Dec 16; job 19). Learned partly from Shtetly, which
  feels current from its polish and dated events though its data was
  last checked Oct 14. Three parts:
  - The date and source sit beside the fact ("Checked Dec 15, from the
    shul's website"), like Waze's "Reported 5 min ago" or Google Maps'
    "Hours updated by the business 3 weeks ago", not at the page's foot.
  - One short page people can find says how we keep it true (we read
    each shul's site and newsletter every week; a person approves every
    change), like Wikipedia's About or Wirecutter's "how we review". Not
    explaining sentences on every screen. Today the watches work
    invisibly and buy no trust.
  - Care that shows: people judge credibility largely by how well made a
    site looks (Stanford's web credibility research), so rough edges are
    trust problems, not cosmetic ones.
  Old or unknown is said plainly ("Not checked since August"), never
  hidden.
  Changed later on Dec 16 (the user noticed Shtetly's bare "Verified"
  gave them no trust worries): the **date stays on the fact, the source
  moves one tap away**. Hardly anyone follows sources (Wikipedia readers
  click a citation on well under 1% of page views), but a date is what
  shows a fact has gone stale, which "Verified" can't. **The word says
  who**, like Google Maps' "Confirmed by this business": "Confirmed by
  Mekor Habracha" when the place or a person said so, "Checked Dec 15"
  when a watch read it. Never "Verified" or "Confirmed" for a watch's
  read: X's check mark lost its trust when its meaning was stretched.
  Kept because the models do it, not because it was an older rule.
  Changed again later on Dec 16 (the user: "as a user I'd blame the
  website, not the source"): **"Checked" and a date, nothing else**,
  site-wide, like Shtetly. No source and no "Confirmed by" for visitors;
  admins see the source.
- **The eruv line is the answer and its source, no time** (the user,
  Dec 16; changes job 7's "the checked time always shows"): "Up for this
  Shabbos", and under it "From the eruv's website"; the time is one tap
  away. Safe because a stale "up" never shows: a dated post or email
  counts only for its week ("Up last Shabbos" in grey Sunday to
  Thursday, "Not posted yet this week" on Friday), and an undated page
  is read every 15 minutes until candle lighting. Weak spot, to check
  later: an undated page nobody updates would still read as up.
- **Saved: your places with their live answers, your shul first** (the
  user, Dec 16; job 20). Like ESPN's or The Athletic's "my teams", Apple
  News's topics or the Transit app's lines: what you pick shows its live
  answer, not just its name ("Your shul: Mincha 4:15 today; this
  Shabbos's times are in"). "My shul" is a real identity, closer to "my
  team" than most things apps save. Saving is how you pick: no setup
  questionnaire (most people skip onboarding), and an empty You tab
  invites "Pick your shul", a light guided start for a new resident or
  visitor with nothing curated. No sign-in; saved places stay on the
  phone. A small dot shows a saved place changed, like an unread badge;
  no feed, no notifications. No calendar until events are decided (job
  21). Build it after the core pages (the board, the place page, this
  week's times), since its value is their live answers; before then it
  is a list of names again. Whether people save at all, the You tab
  that exists today will show first.
- **Events: on the place that holds them, and in one This week list**
  (the user, Dec 16; job 21). Dated events made Shtetly feel current,
  and they give longtime residents a reason to come back. A shiur shows
  on its shul, as a shul's own website, a Facebook page or a Google Maps
  venue shows its events, and in a This week list across the community,
  like Eventbrite near you. An event not at a place (an organisation's
  talk) is in the list only. Shtetly keeps events off its shuls; we
  don't follow it there, since it is our angle (a shul with its life,
  not generic times) and the You tab's "your shul's events" needs it.
  The risk is a stale or empty list, which makes the whole site look
  abandoned. So events come only from sources the watches already read
  (shul newsletters and calendars), a person approves them, and a shul
  that doesn't publish them shows none. Build after this week's times
  are reliable, since they come from the same pages.
- **Newcomers and visitors: nothing of their own; three pieces already
  decided** (the user, Dec 16; job 12). Curated guides were turned down
  (opinion, political when a shul is left off, and work for an admin).
  What the user wants for this group, being guided and taken care of,
  comes from: the You tab's "Pick your shul" start (job 20); the
  planner, not now but a fast follow if people need it; and a welcome
  contact, where a community has a newcomer person, as an ordinary
  listing found by search.
  Later the same day the user asked whether "plan my visit" is the core
  of what a visitor wants. Close: the core is **"your stay, answered"**.
  A visitor sets where they're staying, and one page shows the nearest
  shuls with that Shabbos's times, Shabbos food and kosher places
  nearby, whether the eruv covers them, and candle lighting. Every line
  is a listing with its date; it is the rest of the site gathered for
  one place, built on distances from a place you set (job 3). No AI:
  like a hotel concierge's "near your stay" sheet or Airbnb's guidebook,
  fixed and built from real listings. The AI planner stays not now. This
  is the visitor's core only; residents' is the board and the You tab.

## Where admin is heading (Dec 21, the direction, not decided)

Talked through with the user on Dec 21, before drawing anything. The
direction they agreed with; still being thought about, and nothing here
is built.

**The goal.** Every fact on the site stays true without anyone retyping
it, and a new place, category or community is set up by naming it.
Building and upkeep are automated as much as possible.

**The admin does two things:** chooses what belongs (places,
categories) and settles the exceptions (sources that disagree, a page
that can't be read, a place that may have closed).

**Screens show what exists; changes start by telling.**
- To do: what waits for the admin.
- Places: every place, and what's read for it ("What it reads": pages,
  newsletters, lists). A source is added here, on its place.
- Site: how the site is laid out (categories, home, look).
- A box at the top of every admin screen to ask for anything: "add
  Kesher Israel", "make a category for bakeries", "watch the Kosher
  Council's list". The AI builds it from what the site already has
  (existing fields first, so communities look the same) and shows the
  draft before it goes live.
- No Watches tab. To an admin it is one watch keeping every place true
  from whatever sources it has. Whether it ran is one line in To do, a
  breakage is a To do item, and pausing it is a setting in Site.
- A list that feeds many places (a kosher agency's) most likely sits on
  its owner as a place of its own (open: or a "Lists we read" page).

**Building a place.** Google gives the basics; the website search finds
and reads its pages for the fields it has; a newsletter is found and
signed up for on its own (decided Dec 21; a form with a robot check goes
to To do); a person looks once and publishes; every source stays
watched, read only for its own place's fields. It never supplies a
fact: what no source gives stays empty and says so.

**Hand edits stay for now.** Asking takes seconds to a minute and the
watches read overnight, so a fact the admin already knows is quicker to
type. Builder screens stay until telling is faster and trusted; once
admins stop using them, they can go.

**How we'll know:** adding a place takes about a minute; an admin
spends a few minutes a week in To do; no fact goes stale without saying
so.

**Parked (Dec 21): how admin is laid out.** Talked through and not
settled: whether sources get a list of their own (a Sources or "What we
read" tab like Places, filters for shared or one place's own) or live
in Places (every source on a place; a shared list on its owner, hidden
from visitors if they wouldn't look it up), and one Add that takes
anything. The user: the watch working well comes first, the wrapping
later.

**Open:** removing builder screens or leaving them; how a watch earns
writing on its own; switching off one source; the Pages it reads
drawing becoming "What it reads".

## Open questions

- **Is it a guide with a map, or a map app?** Some visitors love the map
  and one suggested opening the site on it. Map-first apps hold things
  that aren't places as rows in the map's sheet (Apple Maps' home) or in
  tabs of their own, so it's possible. It turns on what those people
  love about it: seeing what's around (the Map tab may already do that)
  or finding things by place (then the map is the start). Not known yet
  (Dec 15); worth asking the next person who says it. Costs to weigh:
  the map is the heaviest thing the site loads, and it's in the way for
  candle lighting or a phone number. Decide with home.
- **Should AI plan for people?** (the user, Dec 15: is a lot of this too
  manual?) Where it would help is the jobs that cross several kinds of
  thing: "we're coming for Shabbos near Penn" is a stay, a shul in
  walking distance, food for Shabbos and candle lighting, four screens
  today. It wouldn't help the one-glance jobs (next Mincha, the eruv).
  The safe way keeps the AI rules: it reads the request and picks from
  our listings, and every line of the plan is a real listing with its
  checked date; it never writes a fact. The big apps (Google Maps,
  Airbnb) add AI asking on top of normal browsing, not in place of it.
  Take it up after the table, as its own job ("plan my Shabbos here")
  with its own model.
  Dec 16: **not now; a fast follow if people need it.** What the user
  wants from it is to answer a situation ("Shabbos near Penn, two
  kids"), not a question, and to feel taken care of rather than having
  to find every piece. Google Maps added AI trip plans in Nov 2026
  (Ask Maps), and Booking and Expedia have assistants, but only 8% of
  US and UK travellers rely on AI chatbots to plan (Expedia, Mar 2026):
  people use AI for ideas and a trusted source for the answer, and we
  mean to be the trusted source. For a few hundred places, search that
  understands a situation, plus distances from a place you set, gets
  most of the way with no AI. If built: the AI only reads the request
  into removable tags, plain code builds the plan from the listings,
  and every line shows its checked date. The user also feels a new
  resident or visitor should have somewhere to be guided; not now
  either, look again with home.
- **Should this week's times replace the usual ones while they're in
  place?** (the user, Dec 16.) Train apps show the times true for the
  day you're looking at, with the standard timetable in the background,
  not both side by side. Done part by part: when we have this Shabbos
  from a source that gives it whole, show that, with the usual Shabbos
  times a tap away; a part the week didn't give (weekdays, say) still
  shows its usual times. That changes the Nov 19 rule that the two are
  separate boxes shown together; they still never mix (nothing copied
  or filled from the usual times).
  **Decided Dec 16 ("Merge"), built:** one list, "Minyanim · next 7
  days", the posted week's days in a green band with its source, the
  usual times on the other days, the usual weekly schedule one fold
  below.

## Draft, not decided

- A short task (filters, share, a quick fix) is a **sheet**; a long one
  (adding a place) is a full-screen sheet, like composing an email.
- Search sits at the top of home (Apple Maps, Citymapper).

## Today against the models (Dec 16)

Looked at on the phone (375×812) on the local dev server, branch
`claude/dark-mode`, philly, Wednesday Dec 16 around 1:20 AM, on the dev
database. So Thursday-to-Shabbos things (candles on home, Shabbos
shopping) and an eruv that's down could not be seen, and the test rows
noted below are dev data, not the live site. Not walked through: the
fix and add flows past their first button, Yom Tov.

**Matches** = what the model says. **Close** = there, with what differs.
**Missing** = not on the screen.

1. Stay near a shul: **close.** Hotels list is name and distance (one
   "Shabbat friendly"); no nearest shul or walk to it on the row. A
   hospital's page does say how far the hotels are.
2. Nearest minyan now: **close.** Home "Right now" says "Shacharis 11
   more today" and opens a board by time with shul, nusach and distance.
   No "in 25 min", and the page doesn't say where distances count from
   (that's behind the pin icon in the header).
3. Kosher food open now: **close.** Results list with Closed/Open,
   kind and distance, warnings like "Some drinks not certified". Open
   now, Meat/Dairy and hechsher are in the Filters sheet, not chips.
   Since Dec 16 the row has the hechsher and Meat/Dairy/Parve, then
   the place's own words or its first three dishes.
4. Food for Shabbos: **close.** Searching "challah" lists groceries with
   "N kosher items". Shabbos shopping on home is Thursday–Friday only, not
   seen.
5. Near the hospital: **close to "your stay, answered".** HUP's page
   has bikur cholim help with phones, this Shabbos's eruv, and what's
   within a walk. Two slips: "Nearest minyan: No food in the guide has a
   minyan coming up" while the same page counts 2 minyanim left today;
   hours read "12:00 AM – 11:59 PM", not "Open 24 hours".
6. Candles and Havdalah: **matches** for midweek (zmanim page has this
   Shabbos's candles 4:19 and Havdalah 5:23, from Hebcal; not on home
   on a Wednesday, as decided). **Missing:** searching "candles" brings
   up a mikvah, not the time.
7. Eruv up: **close.** Each eruv says Up / Not posted yet this week /
   No status online, with the source site. "Checked 1:21 AM" is when we
   read the site, not when the eruv was checked, and there's no who.
   The loud home line for a down eruv wasn't testable (none down).
8. Help / a person to call: **missing.** "hatzolah" finds only a
   hospital's bikur cholim. No help-numbers category, no Save to
   contacts.
9. Which shul is right for me: **close.** Shul page leads with the
   answer (nusach, area, distance, Next: Shacharis 6:55), times with
   a checked date per box. No short "what makes it different" line. The
   list rows are name, nusach, distance only; "The Rosenbach" (a museum)
   is listed as a shul.
10. Regular shopping, kosher where: **close.** Grocery shows kosher
    items per store in search; not looked at in depth.
11. Schools, childcare, mikvah: **matches** as categories on home; not
    opened one by one.
12. Getting in: **close.** WhatsApp Groups rows have Join. Networking is
    seven long quoted paragraphs, no Join or contact on the row.
13. Mincha at 6:15 near there: **missing.** The board has Day, tefillah,
    nusach and distance filters, no time. Searching "mincha 6:15" lists
    every Mincha and ignores the time.
14. Different this week / Yom Tov: **not seen.** No shul page opened
    today showed a this-week schedule; Yom Tov not checked.
15. What's changed: **differs from the decision.** "13 updates" on home
    and the Activity tab are a 30-day feed ("Validated Monday 117
    against Google…", "2 new events"). Decided was a "New" label on the
    thing, not a feed; no "New" label seen on a row.
16. Fix it fast: **close.** "Not confirmed yet · Right? Yes" on a fact
    and Edit listing are there; not walked past the first tap.
17. Add a place: **close.** "Add a place" on You; flow not walked.
18. Send a guest: **close.** Share is on every place and a place has its
    own page (`/philly/synagogue/mekor-habracha-ff8122`). Its link
    preview is name and address, not the answer (next minyan).
    Opening a shul from the list opens a sheet over the list, not that
    page (decided: from a list, a page). Both built Dec 16.
19. Can I trust this: **close.** Source and date sit beside facts on a
    place ("Confirmed by Mekor Habracha, Nov 22", "Checked with Google,
    Oct 6"). About has "How the guide stays right". Many rows say "Not
    confirmed by anyone yet", which reads as a warning on the list.
20. Keep my places close: **close.** You shows a saved shul with its
    live answer ("Shacharis 6:55 AM · 0.2 mi"). Empty You says "Tap the
    bookmark on any place", not "Pick your shul"; no your-shul-first.
    Both built Dec 16.
21. This week's events: **matches.** Events grouped by day with time,
    venue and distance. Events on the shul's own page not checked.

Rough edges seen: "E2E Test Form" on the home grid and "Integration
Listing / Integration Test" rows in Activity (dev data; check live has
none); home says 159 places, the map 143; a shul's sign-up line ("All
weekday times: check the group first | They only run on days enough
people sign up. Their other times are regular.") is hard to read.

### Gaps

Grouped by kind, not by older rules (the user, Dec 16: the fresh look
isn't judged by the rules it is replacing).

- **Wrong answers** (trust):
  - ~~the hospital page's minyan line contradicts itself~~ (fixed Dec
    16: it looks on every page with minyan times);
  - ~~eruv "Checked" is our read time, not the eruv's~~ (Dec 16: the
    line says who, "From the eruv's website"; where and when are on the
    eruv's page);
  - ~~"candles" search answers with a mikvah~~ (fixed Dec 16: it
    answers with candle lighting);
  - ~~a museum listed as a shul~~ (dev only: live has it archived);
  - ~~159 vs 143 places~~ (not wrong: the map leaves out the 16 with
    no spot to pin, eruvim, groups and two places with no address);
  - ~~test rows on home and Activity~~ (dev only: live has none,
    checked Dec 16).
- ~~**Decided, not built or built differently:**~~ (all built Dec 16)
  - ~~help numbers with Save to contacts (job 8)~~;
  - ~~pick a time on the minyan board (job 13)~~;
  - ~~Activity feed, where the decision is "New" labels on the thing
    (job 15)~~: "New" on places, the public feed gone;
  - ~~a list opens a sheet; a shared link's preview shows the address,
    not the answer (job 18)~~: on a phone a place opens as its page, Back
    returns the list as it was; the preview carries weekday times or
    hours;
  - ~~empty You says "Tap the bookmark", not "Pick your shul"; no your
    shul first (job 20)~~: "Pick your shul" opens the page whose places
    list minyanim; saved shuls come first.
- **Smaller gaps against the models:**
  - Food's filters in a sheet, not chips (job 3);
  - no nearest shul on hotel rows (job 1);
  - no "what makes it different" line on a shul (job 9);
  - where distances count from isn't shown on the page (job 2);
  - "Not confirmed by anyone yet" reads as a warning on every row
    (job 19);
  - Networking is walls of text (job 12).
- **Not checked yet:** this week's and Yom Tov schedules (job 14); the
  fix and add flows past their first tap (jobs 16, 17); a down eruv;
  Thursday-to-Shabbos home.
