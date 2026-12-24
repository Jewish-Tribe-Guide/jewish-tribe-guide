import type { NightKindId } from './jobRuns'
import type { NightKindView } from './nightKinds'
import type { PlaceCoverage } from './fieldCoverage'

// ── Watches, by what visitors see (tracker 108, boards L1–L2i, Nov 28) ──────
// The list is grouped under what a visitor would look for (Every place,
// Shuls, Food…), one row per job, named for what it keeps current. A row is
// its name, and on the right "Off" or "Runs when…" when it isn't running;
// a search finds a job by its name or a source it reads ("Google").
//
// Some jobs here are two nightly jobs: Basic information is Google and a
// place's own website (when Google hasn't got it), Minyan times is the
// shuls' websites and their newsletters. The switch turns both.

export type WatchSourceKey = 'google' | 'website' | 'email' | 'refuah' | 'links' | `list:${string}`

export type WatchJob = {
  /** Its page (watches/job/<id>): the first nightly job it is. */
  id: NightKindId
  kinds: readonly NightKindId[]
  heading: string
  name: string
  /** What it does and what it needs from an admin, under the switch (the
   *  user, Dec 2): what it does, never how it works. What every watch has
   *  in common is said once, on the Watches tab (WATCHES_IN_COMMON). */
  about: string
  /** With nothing read yet and never run. */
  runsWhen: string
  /** What it reads, under From. Broken links' is the links on listings
   *  themselves (any link field, not only websites), which it opens. */
  from: readonly { key: WatchSourceKey; label: string }[]
  /** Words a search also finds it by. */
  also: readonly string[]
}

const FIRST_PLACE = 'Runs when the first place is added'

/** What every watch has in common (the user's words, Dec 2), in four
 *  short points: the Watches tab's banner opens them in a sheet (Dec 11,
 *  as the home's "Kept up by the community" does). The two exceptions are
 *  what really goes on the site unasked: Google's own fields
 *  (googlePlaces.ts) and an eruv's up-or-down email (eruvEmail.ts). */
export const WATCHES_IN_COMMON: readonly { title: string; text: string }[] = [
  {
    title: 'It checks a source for you',
    text: 'Google, a shul’s website, a newsletter or a kosher agency’s list, so you don’t have to. Each watch has one switch: off means it reads nothing.',
  },
  {
    title: 'A match keeps the listing fresh',
    text: 'The listing gets a new “checked” date, so visitors can see it’s current.',
  },
  {
    title: 'A difference waits for a person',
    text: 'Nothing changes on the site. The difference goes to To do as a suggestion, and a person approves it.',
  },
  {
    title: 'Two exceptions',
    text: 'Google’s own facts, which Google keeps, and an eruv’s up-or-down email, which goes on the site at once.',
  },
]

export const WATCH_JOBS: readonly WatchJob[] = [
  {
    id: 'google',
    kinds: ['google', 'sites'],
    heading: 'Every place',
    name: 'Basic information',
    about: 'Every place gets this. If a place is on Google Maps, we take its name, hours, phone, website and whether it’s open or has closed from Google. When Google is missing something, like hours for a small shul, we check the place’s own website for just that piece. You set this up by matching the place to Google when you add it. If Google later has it all, the website check stops by itself.',
    runsWhen: FIRST_PLACE,
    from: [
      { key: 'google', label: 'Google' },
      { key: 'website', label: 'Its own website' },
    ],
    also: ['Google', 'Website'],
  },
  {
    id: 'times',
    kinds: ['times', 'newsletters'],
    heading: 'Shuls',
    name: 'Minyan times',
    about: 'Keeps each shul’s davening times right. It reads the shul’s website for its usual weekday and Shabbos times. It reads the shul’s calendar or weekly email for this week’s schedule, which is kept separate from the usual times. The site usually finds the schedule page on its own; if it can’t, you give it the page. For an email, you tell it which sender is the shul’s newsletter.',
    runsWhen: 'Runs once the first shul has a website or email',
    from: [
      { key: 'website', label: 'Website' },
      // Email, as the eruv watch's: one Source in Places for both (the user,
      // Nov 28).
      { key: 'email', label: 'Email' },
    ],
    also: ['Website', 'Newsletter', 'Email'],
  },
  { id: 'menus', kinds: ['menus'], heading: 'Food', name: 'Menus', about: 'For food places with a list of main dishes. It reads each place’s menu. When a dish is new, it suggests adding it. When a dish is no longer on the menu, it suggests taking it off. It starts as soon as a place has a menu link.', runsWhen: FIRST_PLACE, from: [{ key: 'website', label: 'Website' }], also: ['Website'] },
  { id: 'kosher', kinds: ['kosher'], heading: 'Food', name: 'Kosher certification', about: 'This reads the kosher agencies’ own lists of who they certify. In Philly that’s Keystone-K, KCL and Mekor. If a place’s hechsher changes or it drops off a list, you hear about it, and a new place that shows up on a list is suggested too. The honest limit: those three each have a reader written for their own page. Any other list you add is only watched for “the page changed”, so you’d have to look yourself.', runsWhen: 'Runs when a kosher list is added', from: [], also: ['Hechsher', 'List'] },
  // Its sources are its own, not places' (boards V1–V2f, Dec 6).
  { id: 'events', kinds: ['events'], heading: 'Events', name: 'Events', about: 'Reads the calendars each night and each newsletter as it comes. Services, minyanim, anything every week and members-only events are left out. Each new event waits in To do.', runsWhen: 'Runs when a source is added', from: [], also: ['Calendar', 'Events'] },
  { id: 'hours', kinds: ['hours'], heading: 'Mikvahs', name: 'Mikvah hours', about: 'This reads each mikvah’s page for women’s, men’s and keilim hours, plus notes like “by appointment”. The page is found automatically or given by you, the same as shuls.', runsWhen: FIRST_PLACE, from: [{ key: 'website', label: 'Website' }], also: ['Website'] },
  { id: 'hospitals', kinds: ['hospitals'], heading: 'Hospitals', name: 'Bikkur Cholim details', about: 'For hospitals. It reads the hospital’s page on Refuah, which lists who to call, pantries, places to stay, rides and so on. It matches each hospital to its Refuah page by itself. Entries Refuah adds or removes come to you to approve, and anything you added by hand is never taken off.', runsWhen: 'Runs when the first hospital is added', from: [{ key: 'refuah', label: 'Refuah' }], also: ['Refuah'] },
  { id: 'eruvs', kinds: ['eruvs'], heading: 'Eruv', name: 'Eruv status and map', about: 'This tells visitors whether the eruv is up this week. You give it the eruv’s status page or the email address its updates come from, and it reads “up” or “down” from those. An email saying up or down goes on the site at once, without waiting for you. Separately, each night it checks the eruv’s map file for boundary changes.', runsWhen: FIRST_PLACE, from: [{ key: 'website', label: 'Website' }, { key: 'email', label: 'Email' }], also: ['Website', 'Email', 'Status', 'Map'] },
  { id: 'links', kinds: ['links'], heading: 'Links', name: 'Broken links', about: 'Every Sunday it opens every link on every listing that no other watch already reads, such as a WhatsApp group or a donation page. It changes nothing. A link that no longer works goes to To do so someone can fix or remove it.', runsWhen: FIRST_PLACE, from: [{ key: 'links', label: 'Links on each listing' }], also: [] },
  // Pages added by hand: listed only when there are some.
  { id: 'other', kinds: ['other'], heading: 'Links', name: 'Other pages', about: 'Pages added by hand. What they find waits on To do.', runsWhen: '', from: [], also: [] },
]

/** The job a nightly job is part of: Shul emails is Minyan times. */
export function watchJobOf(kind: string): WatchJob | undefined {
  return WATCH_JOBS.find((j) => (j.kinds as readonly string[]).includes(kind))
}

/** Its sources, the kosher lists being each a source of their own. */
export function watchSources(job: WatchJob, views: readonly NightKindView[]): { key: WatchSourceKey; label: string }[] {
  if (job.id !== 'kosher') return [...job.from]
  const names = [...new Set(views.find((v) => v.id === 'kosher')?.tracked.map((t) => t.name) ?? [])]
  return names.map((n) => ({ key: `list:${n}` as const, label: n }))
}

export type WatchState =
  /** Running; `trouble` when the job itself isn't (late, failed). */
  | { state: 'on'; trouble: string | null }
  | { state: 'off'; lastAt: string | null }
  | { state: 'new' }

/** Where a job stands: off when every nightly job in it is off; new with
 *  nothing read and no run yet. */
export function watchState(job: WatchJob, views: readonly NightKindView[], off: readonly NightKindId[]): WatchState {
  const mine = views.filter((v) => job.kinds.includes(v.id))
  const last = mine.map((v) => v.lastAt).filter((t): t is string => !!t).sort().at(-1) ?? null
  if (job.kinds.every((k) => off.includes(k))) return { state: 'off', lastAt: last }
  if (!last && !mine.some((v) => v.tracked.length)) return { state: 'new' }
  const whole = mine.flatMap((v) => v.fixes).find((f) => f.whole)
  return { state: 'on', trouble: whole?.why ?? null }
}

/** "Nov 27", in the community's time. */
export function shortDay(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' })
}

/** What a list row says on its right: nothing when it's running well. */
export function watchAside(job: WatchJob, s: WatchState): { text: string; bad: boolean } | null {
  if (s.state === 'off') return { text: 'Off', bad: false }
  if (s.state === 'new') return { text: job.runsWhen, bad: false }
  // A run that's late or failed isn't said here since Dec 24: it's the
  // site owner's to hear (the nightly email), not a community admin's.
  return null
}

/** The jobs to list: Other pages only when it has some. */
export function listedJobs(views: readonly NightKindView[]): WatchJob[] {
  return WATCH_JOBS.filter((j) => j.id !== 'other' || !!views.find((v) => v.id === 'other')?.tracked.length)
}

/** A search: a job by its name or heading, or one reading a source by
 *  that source ("Google" finds Basic information, "From Google"). */
export function findWatches(query: string, jobs: readonly WatchJob[], views: readonly NightKindView[]): { job: WatchJob; line: string | null }[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const has = (s: string) => s.toLowerCase().includes(q)
  const out: { job: WatchJob; line: string | null }[] = []
  for (const job of jobs) {
    if (has(job.name) || has(job.heading)) {
      out.push({ job, line: null })
      continue
    }
    const source = watchSources(job, views).find((s) => has(s.label)) ?? job.also.map((a) => ({ label: a })).find((s) => has(s.label))
    if (source) out.push({ job, line: `From ${source.label === 'Its own website' ? 'its own website' : source.label}` })
  }
  return out
}

// ── Places' Watch and Source menus (board L1, l05, l06) ─────────────────────
// A place is narrowed by the jobs that check something on it and where they
// read it from, the same words Watches uses: Basic information, From Google.
// Nothing is a place with something no job checks.

/** The jobs checking something on a place, in Watches' order, and where
 *  they read it from. A website reading a shul's times is Minyan times; one
 *  reading a phone or the hours, when Google hasn't got them, is Hours and
 *  phone. */
export function placeWatches(c: Pick<PlaceCoverage, 'fields' | 'lists'>): { jobs: NightKindId[]; sources: WatchSourceKey[] } {
  const jobs = new Set<NightKindId>()
  const sources = new Set<WatchSourceKey>()
  for (const f of c.fields) {
    for (const by of f.by) {
      if (by === 'google') {
        jobs.add('google')
        sources.add('google')
      } else if (by === 'website') {
        jobs.add(f.key === 'times' ? 'times' : f.key === 'menu' ? 'menus' : f.key === 'hours' && f.main ? 'hours' : 'google')
        sources.add('website')
      } else if (by === 'newsletter') {
        jobs.add('times')
        sources.add('email')
      } else if (by === 'certifier') {
        jobs.add('kosher')
        for (const l of c.lists) sources.add(`list:${l}`)
      } else if (by === 'refuah') {
        jobs.add('hospitals')
        sources.add('refuah')
      } else if (by === 'links') jobs.add('links')
      else if (by === 'eruv') jobs.add('eruvs')
    }
  }
  return { jobs: WATCH_JOBS.filter((j) => jobs.has(j.id)).map((j) => j.id), sources: [...sources] }
}

/** "Basic information · Minyan times". */
export const placeWatchLine = (jobs: readonly NightKindId[]) => jobs.map((id) => WATCH_JOBS.find((j) => j.id === id)?.name ?? id).join(' · ')

/** The Watch menu: every place, a place with something nothing checks, or
 *  a job's. */
export type PlaceWatchChoice = 'any' | 'nothing' | NightKindId
export const isPlaceWatchChoice = (v: unknown): v is PlaceWatchChoice => v === 'any' || v === 'nothing' || WATCH_JOBS.some((j) => j.id === v)

/** The Source menu: every place, or one read from this. */
export type PlaceSourceChoice = 'any' | WatchSourceKey
const SOURCE_LABELS: Record<string, string> = { google: 'Google', website: 'Website', email: 'Email', refuah: 'Refuah' }
export const isPlaceSourceChoice = (v: unknown): v is PlaceSourceChoice => typeof v === 'string' && (v === 'any' || v in SOURCE_LABELS || (v.startsWith('list:') && v.length > 5))
/** "Google", "KCL’s list". */
export const sourceLabel = (key: WatchSourceKey) => (key.startsWith('list:') ? key.slice(5) : SOURCE_LABELS[key])

/** The Source menu's choices, in the drawn order: Google, Website,
 *  Email, each kosher list, Refuah. */
export function sourceChoices(keys: Iterable<WatchSourceKey>): WatchSourceKey[] {
  const all = [...new Set(keys)]
  const rank = (k: WatchSourceKey) => (k.startsWith('list:') ? 3 : ['google', 'website', 'email', '', 'refuah'].indexOf(k))
  return all.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
}

/** What a place shows the menus: its jobs and sources, and whether
 *  something on it goes unchecked. */
export type PlaceWatched = { jobs: readonly NightKindId[]; sources: readonly WatchSourceKey[]; unchecked: boolean }

export function fitsPlaceWatch(w: PlaceWatched | undefined, watch: PlaceWatchChoice, source: PlaceSourceChoice): boolean {
  if (watch !== 'any' && (!w || (watch === 'nothing' ? !w.unchecked : !w.jobs.includes(watch)))) return false
  if (source !== 'any' && (!w || !w.sources.includes(source))) return false
  return true
}
