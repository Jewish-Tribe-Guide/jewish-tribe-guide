import { htmlToText } from './menuReader'

// ── What a new city's shuls link to (docs/design.md, step 4) ──────────────
// A city's kosher page and its mikvah are linked from its shuls' own sites:
// the way in to the city's kosher page in all three cities tried (Dec 31).
// Pure.

export type SaidLink = { url: string; words: string }

const SAYS_KOSHER = /\b(kosher|kashru[ts]h?|kashrus|vaad|hechsher|hashgacha)\b/i
const NOT_KOSHER_PAGE = /\b(login|passover sale|donate|chametz|kosher kitchen rental)\b/i

function links(html: string, base: string): SaidLink[] {
  const got = new Map<string, string>()
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    let u: URL
    try {
      u = new URL(m[1].replace(/&amp;/g, '&'), base)
    } catch {
      continue
    }
    if (!/^https?:$/.test(u.protocol)) continue
    got.set(u.toString(), htmlToText(m[2]).replace(/\s+/g, ' ').trim())
  }
  return [...got].map(([url, words]) => ({ url, words }))
}

function pathWords(url: string): string {
  const u = new URL(url)
  try {
    return decodeURIComponent(`${u.hostname} ${u.pathname}`).replace(/[-_/.]+/g, ' ')
  } catch {
    return `${u.hostname} ${u.pathname}`
  }
}

/** Links whose words or address say kosher. */
export function kosherLinks(html: string, base: string): SaidLink[] {
  return links(html, base).filter((l) => {
    const where = pathWords(l.url)
    return (SAYS_KOSHER.test(l.words) || SAYS_KOSHER.test(where)) && !NOT_KOSHER_PAGE.test(`${l.words} ${where}`)
  })
}

/** Links that say mikvah, mikvah.org's own aside: it is asked itself. */
export function mikvahLinks(html: string, base: string): SaidLink[] {
  return links(html, base).filter((l) => /mikv/i.test(`${l.url} ${l.words}`) && !/(^|\.)mikvah\.org$/i.test(new URL(l.url).hostname))
}

const STREET = /\b\d{1,5}\s+(?:[NSEW]\.?\s+|South\s+|North\s+|East\s+|West\s+)?[A-Z0-9][\w.]*(?:\s+[A-Z][\w.]*){0,3}\s+(?:Street|St|Avenue|Ave|Road|Rd|Drive|Dr|Lane|Ln|Boulevard|Blvd|Way|Court|Ct)\b/g

/** The street a page gives beside the word mikvah, or null. */
export function streetByMikvah(text: string): string | null {
  const t = text.replace(/\s+/g, ' ')
  const says = [...t.matchAll(/mikv/gi)].map((m) => m.index!)
  if (!says.length) return null
  const best = [...t.matchAll(STREET)].map((m) => ({ street: m[0], off: Math.min(...says.map((at) => Math.abs(at - m.index!))) })).sort((a, b) => a.off - b.off)[0]
  return best && best.off < 400 ? best.street : null
}

const SHUL_WORDS = /\b(synagogue|shul|congregation|chabad|minyan|davening|shacharis|shacharit|kabbalat shabbat|shabbat services?|shabbos|rabbi)\b/gi

/** Whether a place's own site shows it is a shul: at least two of the words
 *  a shul's site uses. For one that posts no times and that no directory
 *  has (the gate as changed Dec 31). */
export function showsAShul(text: string): boolean {
  return new Set([...text.matchAll(SHUL_WORDS)].map((m) => m[1].toLowerCase())).size >= 2
}
