import { htmlToText } from './menuReader'
import { load, type LoadPage } from './pageFinder'
import type { Render } from './menuReader'
import { samePage } from './schedulePages'

// ── A place's newsletter, from its website (page E, board 3) ────────────────
// Where a person signs up for a place's email. Signing up is the admin's, with
// the community's address; this only finds the form. By code, no AI: a link
// to a mailing service's sign-up page is one on its face, and any other link
// counts only once its page is seen to have a form that asks for an email to
// join. So a page of old newsletters, or a contact form, isn't offered. None
// found never means it has none: BZBI's site shows nothing and sends one.

/** A sign-up page at a mailing service, by its address. */
const SERVICE =
  /(?:^|\.)list-manage\d?\.com\/subscribe(?!\/(?:confirm|profile))|^eepurl\.com\/|(?:^|\.)constantcontactpages\.com\/(?:su|sl|ev)\/|^visitor\.(?:r\d+\.)?constantcontact\.com\/|^signup\.e2ma\.net\/|(?:^|\.)flodesk\.com\/|^subscribepage\.(?:com|io)\//i

const LIST = String.raw`(?:e-?mail(?:ing)?s?(?: list)?|mailing list|e-?newsletters?|news ?letters?|e-?news|e-?mail updates?|e-?blasts?|list ?serve?|(?:weekly|shabb(?:at|os)) (?:e-?mails?|announcements|bulletin|updates?)|bulletins?|announcements)`
const JOIN = String.raw`(?:join|subscribe|sign[ -]?up|get on|be added|add me|receive|register)`
const SAYS: readonly (readonly [RegExp, number])[] = [
  [new RegExp(String.raw`\b${JOIN}\b.{0,40}\b${LIST}\b|\b${LIST}\b.{0,20}\b${JOIN}\b`, 'i'), 9],
  [/\b(?:e-?mail|mailing) ?list\b|\blist ?serve?\b/i, 8],
  [/^\s*(?:subscribe|sign up|stay (?:connected|informed|in touch|updated))\W*$/i, 6],
  [/\be-?news ?letters?\b|\bnews ?letters?\b|\be-?news\b|\be-?mail updates?\b|\bweekly (?:e-?mails?|bulletin|announcements)\b/i, 4],
]
/** Something else a person subscribes or signs up to. */
const NEVER = /\bcalendar\b|\bical\b|\bpodcasts?\b|\brss\b|\byoutube\b|\bwhats ?app\b|\bspotify\b|\bunsubscribe\b|\bkiddush\b|\bsponsor|\bmeals?\b|\bmembership\b|\bhebrew school\b|\byahrzeit/i

export type SignUp = { url: string; score: number; service: boolean }

const pathWords = (u: URL) => {
  try {
    return decodeURIComponent(u.pathname + u.search).replace(/[-_/.=&?+]+/g, ' ')
  } catch {
    return ''
  }
}
const isService = (u: URL) => SERVICE.test(u.hostname.replace(/^www\./, '') + u.pathname + u.search)
const scoreOf = (text: string) => (NEVER.test(text) ? 0 : (SAYS.find(([says]) => says.test(text))?.[1] ?? 0))

/** The links that may be a sign-up, best first. */
export function signUpLinks(html: string, base: string): SignUp[] {
  const found = new Map<string, SignUp>()
  for (const m of html.matchAll(/<a\b[^>]*\bhref\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = htmlToText(m[2]).trim()
    if (!href || /^(#|mailto:|tel:|javascript:)/i.test(href) || /['"<>{}]/.test(href)) continue
    let url: URL
    try {
      url = new URL(href, base)
    } catch {
      continue
    }
    if (!/^https?:$/.test(url.protocol) || /\.(?:pdf|jpe?g|png|docx?)$/i.test(url.pathname)) continue
    const pictured = [...m[3].matchAll(/<img\b[^>]*\balt\s*=\s*(["'])(.*?)\1/gi)].map((a) => a[2]).join(' ')
    const text = (htmlToText(m[3]).replace(/\s+/g, ' ').trim() || htmlToText(pictured).trim()).slice(0, 200)
    const service = isService(url)
    const score = service ? 10 : scoreOf(text) || (NEVER.test(text) ? 0 : scoreOf(pathWords(url)) * 0.9)
    if (!score) continue
    url.hash = ''
    // What Cloudflare adds to a link as it draws the page.
    for (const k of [...url.searchParams.keys()]) if (/^__cf/.test(k)) url.searchParams.delete(k)
    const key = url.toString()
    if (!found.has(key) || found.get(key)!.score < score) found.set(key, { url: key, score, service })
  }
  return [...found.values()].sort((a, b) => b.score - a.score)
}

const EMAIL_INPUT = /<input\b[^>]*(?:\btype\s*=\s*["']?email|\b(?:name|id|placeholder|aria-label)\s*=\s*["'][^"']*e-?mail)/i
const PASSWORD = /<input\b[^>]*\btype\s*=\s*["']?password/i
const ASKS_MORE = /<textarea\b/i

/** Whether a page has a form that signs an email up to a list, or says it
 *  does. `about`: its
 *  link said that's what it is, so the form needn't say it again. */
export function hasSignUpForm(html: string, about = false): boolean {
  for (const m of html.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/gi)) {
    const form = m[0]
    const action = /\baction\s*=\s*["']([^"']+)/i.exec(form)?.[1] ?? ''
    if (/list-manage\d?\.com\/subscribe/i.test(action)) return true
    if (PASSWORD.test(form) || !EMAIL_INPUT.test(form)) continue
    if (about) return true
    if (ASKS_MORE.test(form)) continue
    const words = htmlToText(html.slice(Math.max(0, m.index - 600), m.index)).slice(-200) + ' ' + htmlToText(form)
    if (SAYS.slice(0, 2).some(([says]) => says.test(words)) || /news ?letter/i.test(words)) return true
  }
  return invites(html)
}

/** Whether a page says in so many words to join a list, in a line of its own
 *  and not as a link: the heading of a form a script draws, which isn't in
 *  the page as it's fetched (the Shtiebel's "Subscribe for emails", Kol
 *  Tzedek's "newsletter signup"). */
function invites(html: string): boolean {
  const shown = html.replace(/<(script|style|noscript|a|button|option|title)\b[\s\S]*?<\/\1>/gi, ' | ').replace(/<!--[\s\S]*?-->/g, '')
  for (const m of shown.matchAll(/>([^<>]{8,160})</g)) {
    const line = htmlToText(m[1]).replace(/\s+/g, ' ').trim()
    if (line.length <= 70 && scoreOf(line) >= 9) return true
  }
  return false
}

/** How many of a home page's links are opened to see their form. */
export const SIGN_UPS_OPENED = 3

/** Where to sign up for a place's newsletter, or null when its site shows
 *  no form. `error`: its website didn't open. */
export async function findSignUp(
  website: string,
  render: Render | null,
  { fetchOne, notThese = [] }: { fetchOne?: LoadPage; notThese?: readonly string[] } = {},
): Promise<{ url: string } | null | { error: string }> {
  const home = await load(website, render, fetchOne)
  if (!home) return { error: 'its website didn’t open' }
  const offered = (url: string) => !notThese.some((n) => samePage(n, url))
  const links = signUpLinks(home.html, home.url).filter((l) => offered(l.url))
  const service = links.find((l) => l.service)
  if (service) return { url: service.url }
  for (const l of links.slice(0, SIGN_UPS_OPENED)) {
    if (samePage(l.url, home.url)) continue
    const page = await load(l.url, render, fetchOne)
    if (!page) continue
    const further = signUpLinks(page.html, page.url).find((x) => x.service && offered(x.url))
    if (further) return { url: further.url }
    if (hasSignUpForm(page.html, l.score >= 7)) return { url: l.url }
  }
  return offered(home.url) && hasSignUpForm(home.html) ? { url: home.url } : null
}
