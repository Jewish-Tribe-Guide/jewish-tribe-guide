import { htmlToText, siteOf } from './menuReader'

// ── Finding a shul's schedule pages from its website (step 4, Dec 18) ──────
// Today an admin points each shul's watch at a page. This finds the pages
// from the shul's own website, as menuLinks finds a restaurant's menu: its
// home page's links, ranked by what they say. A shul's home page is often
// the schedule itself (Kesher Israel, Kol Tzedek, Lower Merion), so it is
// always the first candidate; reading tells which page gives the times.

/** What a link to a shul's times says, strongest first. */
const SAYS: [RegExp, number][] = [
  // The times themselves.
  [/\b(minyan(im|s)?|davening|daven|tefill(ot|os|ah|oth)|prayer (times|schedule|services)|service (times|schedule)|davening times|minyan times)\b/, 5],
  [/\b(services|worship|schedule|times)\b/, 4],
  // Where a week's are posted.
  [/\b(calendar|shabbat|shabbos|this week|weekly)\b/, 3],
  [/\b(newsletter|bulletin|e-?news|announcements)\b/, 2],
]

/** Pages that are never the times, whatever else they say: "Donate to
 *  our services", a holiday's tickets, a member's login. */
const NEVER = /\b(donat\w*|give|giving|login|log in|sign in|member(ship)?|join us|dues|pay\w*|shop|store|cart|tickets?|jobs?|careers?|contact|staff|clergy|board|history|rental|venue|wedding|b[’']?nai mitzv\w*|bar mitzv\w*|bat mitzv\w*|school|preschool|camp|yahrzeit|memorial|sponsor\w*|privacy|terms)\b/

/** One occasion's page, not the schedule: an event, or a holiday's own
 *  timetable (Rodeph Shalom's calendar lists a page per morning minyan;
 *  Chabad's home page links its Sukkos schedule). Kept, well below. */
const ONE_OCCASION = /\b(events?|\d{4} \d{2} \d{2}|high holi\w*|holidays?|rosh hashan\w*|yom kippur|sukk(ot|os)|simchat torah|chanukah|hanukkah|purim|pesach|passover|shavu(ot|os)|tisha b\W?av|selich(ot|os))\b/

export type ScheduleLink = { url: string; text: string; score: number }

/** The words in a URL's path and query, as a link's text would say them. */
function pathWords(url: URL): string {
  return decodeURIComponent(url.pathname + url.search)
    .toLowerCase()
    .replace(/[-_/.=&?+]+/g, ' ')
}

function scoreOf(words: string): number {
  if (NEVER.test(words)) return 0
  for (const [says, score] of SAYS) if (says.test(words)) return score
  return 0
}

/** Links on a shul's page that may lead to its times, best first, each
 *  once at its best: by its text, else by its address (a little less). On
 *  the shul's own site only; never the page itself. */
export function scheduleLinks(html: string, base: string): ScheduleLink[] {
  const page = new URL(base)
  page.hash = ''
  const own = siteOf(page.hostname)
  const found = new Map<string, ScheduleLink>()
  for (const m of html.matchAll(/<a\b[^>]*\bhref\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = htmlToText(m[2]).trim()
    if (!href || /^(#|mailto:|tel:|javascript:)/i.test(href)) continue
    // Half a script, not an address (Society Hill's "' + esc(link) + '").
    if (/['"<>{}]|\s\+\s/.test(href)) continue
    let url: URL
    try {
      url = new URL(href, page)
    } catch {
      continue
    }
    if (!/^https?:$/.test(url.protocol) || siteOf(url.hostname) !== own) continue
    url.hash = ''
    if (samePage(url.toString(), page.toString())) continue
    const text = htmlToText(m[3]).replace(/\s+/g, ' ').trim().toLowerCase()
    const byText = scoreOf(text)
    let score = byText || scoreOf(pathWords(url)) * 0.9
    if (score === 0) continue
    if (ONE_OCCASION.test(`${text} ${pathWords(url)}`)) score *= 0.3
    const key = pageKey(url.toString())
    const before = found.get(key)
    if (!before || before.score < score) found.set(key, { url: url.toString(), text, score })
  }
  return [...found.values()].sort((a, b) => b.score - a.score)
}

/** One page however it's written: http or https, www or not, a trailing
 *  slash or not. */
export function pageKey(raw: string): string {
  const url = new URL(raw)
  const path = url.pathname.replace(/\/+$/, '').toLowerCase()
  return `${url.hostname.replace(/^www\./, '').toLowerCase()}${path}${url.search}`
}

export const samePage = (a: string, b: string) => pageKey(a) === pageKey(b)
