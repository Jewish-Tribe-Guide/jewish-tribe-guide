import { publicFetch, MENU_FETCH_HEADERS, type Render } from './menuReader'
import { scheduleLinks, samePage, SHUL_LINK_WORDS, type LinkWords, type ScheduleLink } from './schedulePages'

// ── The one finder: a shul's or a mikvah's pages, from its website ─────────
// Its home page's links ranked by what they say (scheduleLinks), and a step
// further on the best few. Judged in the trials (Dec 18–21) and moved here
// from scripts/trial/finder.ts on Dec 21, when the live search
// (searchHoursPages) began to use it: the old search never drew a page in
// a browser, so it found nothing on a site that turns a plain request away
// (Sons of Israel's and Lower Merion's 406, Chabad of the Main Line's 403,
// 9 of 11 mikvahs in the Dec 20 trial).

/** How many of the home page's best links are opened for theirs. */
export const DEEPER = 3

/** A page's HTML and where it ended up, or null. */
export type LoadPage = (url: string) => Promise<{ url: string; html: string } | null>

/** A plain fetch of a page, where it ended up, or null when it was turned
 *  away or didn't open. */
export async function fetchPage(url: string): Promise<{ url: string; html: string } | null> {
  try {
    const res = await publicFetch(url, { headers: MENU_FETCH_HEADERS, signal: AbortSignal.timeout(15_000) })
    if (res.ok) return { url: res.url || url, html: await res.text() }
  } catch {}
  return null
}

/** A page's HTML: a plain fetch, else drawn in a browser when the fetch
 *  fails or the page has hardly any links (a page a program draws). */
export async function load(url: string, render: Render | null, fetchOne: LoadPage = fetchPage): Promise<{ url: string; html: string; drawn: boolean } | null> {
  const got = await fetchOne(url).catch(() => null)
  if (got && (got.html.match(/<a\b/gi)?.length ?? 0) >= 8) return { ...got, drawn: false }
  // Where the address lands: a moved site's old address can refuse a
  // browser that its new one lets in (Sons of Israel's).
  const drawn = render ? await render(got?.url ?? url).catch(() => null) : null
  if (drawn) return { url: drawn.url, html: drawn.body, drawn: true }
  return got ? { ...got, drawn: false } : null
}

export type Found = { home: string | null; drawn: boolean; candidates: ScheduleLink[] }

/** The pages that may give a place's times, best first: its home page
 *  (often the schedule itself), its links, and the links on its best
 *  few links' pages. No home page: none. */
export async function findPages(website: string, render: Render | null, words: LinkWords = SHUL_LINK_WORDS, fetchOne: LoadPage = fetchPage): Promise<Found> {
  const home = await load(website, render, fetchOne)
  if (!home) return { home: null, drawn: false, candidates: [] }
  const all = new Map<string, ScheduleLink>()
  const add = (l: ScheduleLink) => {
    const same = [...all.keys()].find((k) => samePage(k, l.url))
    if (!same) all.set(l.url, l)
    else if (all.get(same)!.score < l.score) all.set(same, { ...l, url: same })
  }
  add({ url: home.url, text: '(home page)', score: 6 })
  const first = scheduleLinks(home.html, home.url, undefined, words)
  first.forEach(add)
  for (const l of first.slice(0, DEEPER)) {
    const page = await load(l.url, render, fetchOne)
    if (page) scheduleLinks(page.html, page.url, undefined, words).forEach((d) => add({ ...d, text: `${l.text} › ${d.text}`, score: d.score * 0.8 }))
  }
  return { home: home.url, drawn: home.drawn, candidates: [...all.values()].sort((a, b) => b.score - a.score) }
}
