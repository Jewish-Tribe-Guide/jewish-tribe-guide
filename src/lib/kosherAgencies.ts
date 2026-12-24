// ── From a certifier's name to its list (Dec 23) ──────────────────────────
// The user, Dec 23: "any place that has a certification should be able to
// be traced back to that place's certification website". A food place's
// site names who certifies it (supervisionSaid.ts); this is the step
// after: which agency that is, and where it lists the places it
// certifies. The agencies below are the ones whose lists the trials have
// read (Dec 21–23), each address one a trial opened. An agency not here
// is looked for by its name, and its list page by what its own site
// calls it (listLinksOn).

export type KosherAgency = { agency: string; list: string }

const KNOWN: { says: RegExp; initials?: RegExp; agency: string; list: string }[] = [
  { says: /\batlanta\s+kash?ruth?\s+commission\b|\batlanta\s+kosher\b/i, initials: /\bAKC\b/, agency: 'Atlanta Kashruth Commission', list: 'https://akckosher.org/local-info/' },
  { says: /\bvaad\b.*\bpittsburgh\b|\bpittsburgh\b.*\bvaad\b/i, agency: 'Vaad Harabanim of Pittsburgh', list: 'https://www.vaadpgh.org/kashrus/our-establishments' },
  { says: /\bkosher\s+miami\b/i, agency: 'Kosher Miami', list: 'https://koshermiami.org/establishments/' },
  { says: /\bcleveland\s+kosher\b/i, agency: 'Cleveland Kosher', list: 'https://clevelandkosher.org/establishments/' },
  { says: /\bkeystone[- ]k\b/i, agency: 'Keystone-K', list: 'https://keystone-k.org/establishments/' },
  { says: /\binternational\s+kosher\s+council\b/i, initials: /\bIKC\b/, agency: 'International Kosher Council', list: 'https://ikckosher.com/en/clients/' },
  { says: /\bchicago\s+rabbinical\s+council\b/i, initials: /\bcRc\b/, agency: 'Chicago Rabbinical Council', list: 'https://consumer.crckosher.org/kosher-establishments' },
  { says: /\bstar[- ]k\b/i, agency: 'Star-K', list: 'https://www.star-k.org/retail-establishments' },
  { says: /\blighthouse\s+kosher\b/i, agency: 'Lighthouse Kosher', list: 'https://www.lighthousekosher.org/who-s-in' },
  { says: /\bvaad\b.*\bfive\s+towns\b/i, agency: 'Vaad Hakashrus of the Five Towns', list: 'https://vaadhakashrus.org/establishments/' },
  { says: /\brabbinical\s+council\s+of\s+california\b/i, initials: /\bRCC\b/, agency: 'Rabbinical Council of California', list: 'https://rccvaad.org/kosher-directory' },
  { says: /\bdallas\s+kosher\b|\bvaad\s+hakashrus\s+of\s+dallas\b/i, agency: 'Dallas Kosher', list: 'https://www.dallaskosher.org/restaurants' },
]

/** The agency a site's words name, with its list, when it is one whose
 *  list has been read before; null for a name not known here. */
export function agencyNamed(said: string): KosherAgency | null {
  const k = KNOWN.find((a) => a.says.test(said) || a.initials?.test(said))
  return k ? { agency: k.agency, list: k.list } : null
}

/** How an agency's site names the page that lists who it certifies. */
const LIST_WORDS = /\b(establishments?|restaurants?|directory|certified|where to (?:eat|shop|buy)|eateries|food services?|local (?:kosher|info)|kosher in|clients|retail|who[’']?s in|under (?:our )?supervision|stores?)\b/i
/** Not the list: a product list, a form to apply, the news. */
const NOT_THE_LIST = /\b(apply|application|get certified|become|products?|ingredients?|alerts?|news|blog|passover|pesach|donate|contact|login|careers?)\b/i

/** The links on an agency's own page that lead to its list of places,
 *  the likeliest first: those whose words or address name it. */
export function listLinksOn(html: string, base: string): string[] {
  const found = new Map<string, number>()
  let host = ''
  try { host = new URL(base).hostname.replace(/^www\./, '') } catch { return [] }
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const words = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
    let url: URL
    try { url = new URL(m[1].replace(/&amp;/g, '&'), base) } catch { continue }
    if (url.hostname.replace(/^www\./, '') !== host || /\.(?:pdf|jpe?g|png)$/i.test(url.pathname)) continue
    const where = decodeURIComponent(url.pathname).replace(/[-_/]+/g, ' ')
    if (NOT_THE_LIST.test(words) || NOT_THE_LIST.test(where)) continue
    const score = (LIST_WORDS.test(words) ? 2 : 0) + (LIST_WORDS.test(where) ? 1 : 0) + (/\b(establishments?|restaurants?|directory)\b/i.test(`${words} ${where}`) ? 1 : 0)
    if (score && (found.get(url.toString()) ?? 0) < score) found.set(url.toString(), score)
  }
  return [...found].sort((a, b) => b[1] - a[1]).map(([u]) => u)
}
