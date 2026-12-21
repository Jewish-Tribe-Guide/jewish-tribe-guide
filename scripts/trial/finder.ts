// A shul's schedule pages, found from its website alone (step 4 of the
// watches plan, Dec 18): its home page's links ranked (scheduleLinks), and
// a step further on the best few. Shared by find.mts (scored against a
// trial's answer key) and fresh.mts (shuls the guide doesn't have).

import { publicFetch, MENU_FETCH_HEADERS } from '../../src/lib/menuReader'
import { scheduleLinks, samePage, SHUL_LINK_WORDS, type LinkWords, type ScheduleLink } from '../../src/lib/schedulePages'

/** How many of the home page's best links are opened for theirs. */
export const DEEPER = 3

type Render = ((url: string) => Promise<{ url: string; body: string } | null>) | null

/** A page's HTML and where it ended up: a plain fetch, else drawn in a
 *  browser when the fetch fails or the page has hardly any links. */
export async function load(url: string, render: Render): Promise<{ url: string; html: string; drawn: boolean } | null> {
  let got: { url: string; html: string } | null = null
  // Where the address lands: a moved site's old address can refuse a
  // browser that its new one lets in (Sons of Israel's).
  let landed = url
  try {
    const res = await publicFetch(url, { headers: MENU_FETCH_HEADERS, signal: AbortSignal.timeout(15_000) })
    landed = res.url || url
    if (res.ok) got = { url: landed, html: await res.text() }
  } catch {}
  if (got && (got.html.match(/<a\b/gi)?.length ?? 0) >= 8) return { ...got, drawn: false }
  const drawn = render ? await render(landed) : null
  if (drawn) return { url: drawn.url, html: drawn.body, drawn: true }
  return got ? { ...got, drawn: false } : null
}

export type Found = { shul: string; website: string; home: string | null; drawn: boolean; candidates: ScheduleLink[] }

export async function findPages(shul: string, website: string, render: Render, words: LinkWords = SHUL_LINK_WORDS): Promise<Found> {
  const home = await load(website, render)
  if (!home) return { shul, website, home: null, drawn: false, candidates: [] }
  const all = new Map<string, ScheduleLink>()
  const add = (l: ScheduleLink) => {
    const same = [...all.keys()].find((k) => samePage(k, l.url))
    if (!same) all.set(l.url, l)
    else if (all.get(same)!.score < l.score) all.set(same, { ...l, url: same })
  }
  // The home page itself first: it is often the schedule.
  add({ url: home.url, text: '(home page)', score: 6 })
  const first = scheduleLinks(home.html, home.url, undefined, words)
  first.forEach(add)
  for (const l of first.slice(0, DEEPER)) {
    const page = await load(l.url, render)
    if (page) scheduleLinks(page.html, page.url, undefined, words).forEach((d) => add({ ...d, text: `${l.text} › ${d.text}`, score: d.score * 0.8 }))
  }
  const candidates = [...all.values()].sort((a, b) => b.score - a.score)
  return { shul, website, home: home.url, drawn: home.drawn, candidates }
}
