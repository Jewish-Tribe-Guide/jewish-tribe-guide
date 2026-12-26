import { findPages, type LoadPage } from './pageFinder'
import { EVENT_LINK_WORDS } from './schedulePages'
import type { Render } from './menuReader'

// ── A site's page of events, found (Dec 25) ────────────────────────────────
// The one finder (pageFinder.ts), as a shul's schedule and a mikvah's hours
// are found: the site's home page, its links ranked by what they say, and a
// step further on the best few. The best few are read as an events source
// is read, and the page that gives the most events to come is the site's.
// Pure but for what it is handed: eventsRun.ts reads the pages.

/** The finder's best pages read for their events. Fewer than a shul's
 *  times (hoursJobRun's FINDER_READS): a page of words costs an AI read. */
export const EVENT_FINDER_READS = 4

/** A page read for its events: each as a key that is the same wherever
 *  the site repeats it (its title and day), or null when it didn't open. */
export type EventsPageRead = { title: string; kind: 'calendar' | 'events page' | null; events: readonly string[] } | null

export type EventsPageFound = { url: string; link: string | null; title: string; kind: 'calendar' | 'events page' | null; found: number }

/** The pages of a site that give events to come, the fullest first. A
 *  page whose events are all on a fuller one is that page over again (a
 *  home page's "Upcoming events" box beside the events page itself) and
 *  is left out. None: the site lists no events the reader can read. */
export async function searchEventsPages(
  website: string,
  { render, read, fetchOne }: { render: Render | null; read: (url: string) => Promise<EventsPageRead>; fetchOne?: LoadPage },
): Promise<EventsPageFound[]> {
  const finder = await findPages(website, render, EVENT_LINK_WORDS, fetchOne)
  if (!finder.home) return []
  const pages = finder.candidates.slice(0, EVENT_FINDER_READS)
  const reads: (EventsPageRead | null)[] = []
  // One at a time: a site isn't sent all its links in one moment.
  for (const p of pages) reads.push(await read(p.url).catch(() => null))
  const order = pages
    .map((p, i) => ({ p, r: reads[i], i }))
    .filter((x): x is { p: (typeof pages)[number]; r: NonNullable<EventsPageRead>; i: number } => !!x.r && x.r.events.length > 0)
    .sort((a, b) => b.r.events.length - a.r.events.length || a.i - b.i)
  const kept: typeof order = []
  for (const x of order) {
    if (kept.some((k) => x.r.events.every((e) => k.r.events.includes(e)))) continue
    kept.push(x)
  }
  return kept.map(({ p, r }) => ({ url: p.url, link: p.text === '(home page)' ? null : p.text || null, title: r.title, kind: r.kind, found: r.events.length }))
}
