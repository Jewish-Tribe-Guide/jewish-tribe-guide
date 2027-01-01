// ── A place's logo, from its own website (Dec 22) ─────────────────────────
// The user, Dec 21: "let's also do finding logo photos for the listing",
// and Dec 22, listing the fields the watches should fill: "logo". No AI:
// a site says which picture is its logo in a handful of ordinary ways, and
// code can read them. This only finds the picture's address and says how
// sure the page was; nothing here downloads, stores or shows it.
//
// In the order a site means them most plainly:
//   1. a picture the page itself calls a logo: an <img> whose class, id,
//      alt or file name says "logo", in the header first;
//   2. the organization's logo in the page's structured data (schema.org
//      "logo");
//   3. the icon a phone puts on its home screen (apple-touch-icon), which
//      is the mark alone, square;
// A social-share picture (og:image) is a photo of the building or the food
// as often as a logo, so it is only a last resort and is marked as one.
// A favicon is too small to show and isn't offered.

export type LogoFound = {
  url: string
  /** How the page marked it. */
  how: 'img' | 'schema' | 'touch-icon' | 'share-picture'
  /** Sure: the page calls it a logo. Unsure: a share picture, which may be a photo. */
  sure: boolean
}

const attr = (tag: string, name: string) => tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))?.slice(1).find((v) => v !== undefined) ?? ''
const absolute = (src: string, base: string): string | null => {
  if (!src || /^data:/i.test(src)) return null
  try {
    const u = new URL(src.replace(/&amp;/g, '&'), base)
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null
  } catch {
    return null
  }
}
/** A picture of something else that a page may still name "logo": a
 *  partner's, a payment badge, a social network's, or a stock photo (a
 *  Memphis shul's home-screen icon is one, of a book). */
const NOT_ITS_OWN = /facebook|instagram|twitter|youtube|whatsapp|paypal|visa|mastercard|amex|stripe|zelle|venmo|google|apple-?pay|sponsor|partner|shulcloud|wix|squarespace|godaddy|chabad\.org\/images|powered|pexels|unsplash|shutterstock|istock|adobe-?stock/i

/** The first usable address in an img's src, lazy-load attributes or srcset.
 *  A srcset's pictures are parted by a comma and a space: Wix's addresses
 *  have commas of their own ("w_408,h_132"). */
function imgSrc(tag: string): string {
  const set = attr(tag, 'srcset') || attr(tag, 'data-srcset')
  return attr(tag, 'src') && !/^data:/i.test(attr(tag, 'src')) ? attr(tag, 'src') : attr(tag, 'data-src') || attr(tag, 'data-lazy-src') || set.split(/,\s+/)[0]?.trim().split(/\s+/)[0] || attr(tag, 'src')
}

const letters = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter(Boolean)
const hostWords = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, '').split('.').slice(0, -1).join('') } catch { return '' } }
/** Words in a logo's file name or alt that say nothing of whose it is. */
const PLAIN_LOGO_WORD = /^(?:logo|logos|logotype|site|header|footer|main|primary|secondary|final|new|web|color|colour|colors|rgb|cmyk|white|black|dark|light|transparent|horizontal|vertical|centered|stacked|small|large|full|mark|icon|image|img|copy|rev|version|scaled|cropped|png|jpg|jpeg|svg|webp|avif|the|of|and|for|\w*\d\w*|[a-z])$/

/** Whether a picture called a logo, found outside the page's header,
 *  names somebody else: its file name or alt has words of its own and
 *  none is in the place's name, its initials or its site's address. The
 *  Temple's page marks its education centre's ("BEC-Logo-4C-centered"),
 *  and it was offered as the shul's (the whole-listing test, Dec 23).
 *  A blank is better than another body's logo. */
export function namesAnother(tag: string, name: string, pageUrl: string): boolean {
  const said = letters(`${attr(tag, 'alt')} ${decodeURIComponent(imgSrc(tag).split(/[?#]/)[0].split('/').pop() ?? '').replace(/\.\w+$/, '')}`).filter((w) => !PLAIN_LOGO_WORD.test(w))
  if (!said.length) return false
  const own = letters(name).filter((w) => !/^(?:the|of|and)$/.test(w))
  const initials = own.map((w) => w[0]).join('')
  const host = hostWords(pageUrl)
  return !said.some((w) => own.some((o) => o === w || (w.length >= 4 && (o.startsWith(w) || w.startsWith(o)))) || (w.length >= 2 && w === initials) || (w.length >= 4 && host.includes(w)))
}

/** Whether a place's website is a page inside someone else's site: not
 *  the site's front page, and the site's address has no word of the
 *  place's name ("Honey & Challah" at a conference centre's /cafe). */
export function isHostsPage(name: string, pageUrl: string): boolean {
  let u: URL
  try { u = new URL(pageUrl) } catch { return false }
  if (/^\/?(?:index\.\w+|home\/?)?$/i.test(u.pathname)) return false
  const host = hostWords(pageUrl)
  const own = letters(name).filter((w) => w.length >= 4)
  const initials = letters(name).filter((w) => !/^(?:the|of|and)$/.test(w)).map((w) => w[0]).join('')
  return !own.some((w) => host.includes(w)) && !(initials.length >= 3 && host.includes(initials))
}

/** The place's logo as its page marks it, or null. */
export function findLogo(html: string, pageUrl: string, name?: string): LogoFound | null {
  // A page inside someone else's site (a café's page on the conference
  // centre's site it sits in) carries that site's logo, not the place's.
  if (name && isHostsPage(name, pageUrl)) return null
  const imgs = [...html.matchAll(/<img\b[^>]*>/gi)].map((m) => ({ tag: m[0], at: m.index ?? 0 }))
  const headerEnd = (() => {
    const m = html.match(/<\/header>|<\/nav>/i)
    return m?.index ?? Math.min(html.length, 20_000)
  })()
  const saysLogo = (tag: string) => /logo/i.test(`${attr(tag, 'class')} ${attr(tag, 'id')} ${attr(tag, 'alt')} ${imgSrc(tag).split(/[?#]/)[0].split('/').pop() ?? ''}`)
  const own = (tag: string) => !NOT_ITS_OWN.test(`${attr(tag, 'alt')} ${imgSrc(tag)} ${attr(tag, 'class')}`)
  // Where the picture's link goes, when it is inside one: home, another
  // site, or neither. A picture that links to another site is that site's
  // (Mishkan Shalom's page has Reconstructing Judaism's logo, named
  // "Logo", linking to the movement; Young Israel of Cherry Hill's has the
  // OU's): never the place's own. One that links home is the place's mark
  // even when nothing calls it a logo (a site builder's header picture).
  const origin = (() => { try { return new URL(pageUrl).hostname.replace(/^www\./, '') } catch { return '' } })()
  const linkOf = (at: number): 'home' | 'elsewhere' | null => {
    const open = html.lastIndexOf('<a', at)
    if (open < 0 || html.slice(open, at).includes('</a>')) return null
    const href = attr(html.slice(open, html.indexOf('>', open) + 1), 'href')
    if (!href || href.startsWith('#')) return null
    try {
      const u = new URL(href.replace(/&amp;/g, '&'), pageUrl)
      if (u.hostname.replace(/^www\./, '') !== origin) return 'elsewhere'
      return /^\/?(?:index\.\w+|home\/?)?$/i.test(u.pathname) && !u.search ? 'home' : null
    } catch {
      return null
    }
  }
  const mine = imgs.filter((i) => own(i.tag) && linkOf(i.at) !== 'elsewhere')
  const top = mine.filter((n) => n.at <= headerEnd)
  const named = mine.filter((i) => saysLogo(i.tag))
  // In the header first: a footer's "logo" is as often a partner's.
  for (const i of [...top.filter((n) => saysLogo(n.tag)), ...top.filter((n) => linkOf(n.at) === 'home'), ...mine.filter((n) => n.at > headerEnd && linkOf(n.at) === 'home' && n.at < html.length / 2), ...named.filter((n) => !name || !namesAnother(n.tag, name, pageUrl))]) {
    const url = absolute(imgSrc(i.tag), pageUrl)
    if (url) return { url, how: 'img', sure: true }
  }
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const walk = (v: unknown): string | null => {
        if (!v || typeof v !== 'object') return null
        if (Array.isArray(v)) return v.map(walk).find(Boolean) ?? null
        const o = v as Record<string, unknown>
        const logo = o.logo
        const direct = typeof logo === 'string' ? logo : logo && typeof logo === 'object' && typeof (logo as { url?: unknown }).url === 'string' ? ((logo as { url: string }).url) : null
        return direct ?? Object.values(o).map(walk).find(Boolean) ?? null
      }
      const found = walk(JSON.parse(m[1]))
      const url = found && !NOT_ITS_OWN.test(found) ? absolute(found, pageUrl) : null
      if (url) return { url, how: 'schema', sure: true }
    } catch {
      // Not JSON: the next block.
    }
  }
  const links = [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0])
  const touch = links.filter((l) => /apple-touch-icon/i.test(attr(l, 'rel'))).sort((a, b) => parseInt(attr(b, 'sizes')) - parseInt(attr(a, 'sizes')) || 0)[0]
  // Not a site builder's stock icon (Wix's "pfavico.ico" on every site it hosts).
  const touchUrl = touch && !NOT_ITS_OWN.test(attr(touch, 'href')) && !/\.ico(?:[?#]|$)|parastorage|pfavico/i.test(attr(touch, 'href')) ? absolute(attr(touch, 'href'), pageUrl) : null
  if (touchUrl) return { url: touchUrl, how: 'touch-icon', sure: true }
  const share = [...html.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]).find((t) => /^og:image(?::url)?$/i.test(attr(t, 'property') || attr(t, 'name')))
  const shareUrl = share && !NOT_ITS_OWN.test(attr(share, 'content')) ? absolute(attr(share, 'content'), pageUrl) : null
  return shareUrl ? { url: shareUrl, how: 'share-picture', sure: /logo/i.test(shareUrl) } : null
}
