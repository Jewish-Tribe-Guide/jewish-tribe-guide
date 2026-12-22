// ── Times kept in a box on the page (Dec 22) ────────────────────────────────
// Some shuls' schedule is not in their page's own words but in a box the
// page embeds: Young Israel of Cherry Hill's /schedule is headings and
// officers, with "Shacharis, Weekday 6:45 a.m." inside a Wix table frame.
// The reader read the page, found no davening time and gave nothing, for a
// shul whose times are right there to a visitor.
//
// So a drawn page hands back each frame's words (renderPage.ts), and a
// page read for times whose own words give none is drawn and its frames'
// words added. Never every frame:
// - a zmanim table (MyZmanim's widget on the same page: "Latest shacharis
//   10:25", "Earliest mincha 12:29") is the day's halachic times, not a
//   minyan, and would be read as one;
// - a video, a map, a chat box, a counter, a donation form have nothing.

export type FrameWords = { url: string; text: string }

/** Hosts whose frames never hold a schedule. */
const NOISE_HOST = /(?:^|\.)(?:youtube(?:-nocookie)?\.com|youtu\.be|vimeo\.com|google\.com|googletagmanager\.com|facebook\.com|instagram\.com|twitter\.com|x\.com|spotify\.com|soundcloud\.com|paypal\.com|stripe\.com|doubleclick\.net|recaptcha\.net|hcaptcha\.com|cloudflare\.com|engage\.wixapps\.net|labs\.wixapps\.net)$/i
/** Zmanim services' own frames. */
const ZMANIM_HOST = /(?:^|\.)(?:myzmanim\.com|hebcal\.com)$/i

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname
  } catch {
    return ''
  }
}

/** A frame that never holds a schedule (a video, a map, a counter), by
 *  its address: not waited for, not read. */
export const isNoiseFrame = (url: string) => !url || url === 'about:blank' || NOISE_HOST.test(hostOf(url))

/** The names a zmanim table gives its rows. */
const ZMANIM_ROWS = [/\b(?:dawn|alos|alot)\b/i, /\b(?:sunrise|netz|hanetz)\b/i, /\blatest\s+(?:shema|shma)\b/i, /\blatest\s+(?:shacharis|shacharit|tefill?ah)\b/i, /\b(?:midday|chatzos|chatzot)\b/i, /\bearliest\s+mincha\b/i, /\bplag\b/i, /\b(?:sunset|shkia|shkiah)\b/i, /\b(?:nightfall|tzeis|tzais|tzeit)\b/i, /\b72\s+minutes\b/i]

/** A table of the day's zmanim: three or more of its rows' names. Its
 *  "Latest shacharis" and "Earliest mincha" are not minyanim. */
export function isZmanimTable(text: string): boolean {
  return ZMANIM_ROWS.filter((r) => r.test(text)).length >= 3
}

/** The page embeds something that may hold words of its own: a frame that
 *  isn't plainly a video, a map or the like. A frame with no address in
 *  the page as sent (Wix fills it in as it draws) counts. */
export function mayHoldFramedWords(html: string): boolean {
  const frames = [...html.matchAll(/<iframe\b[^>]*>/gi)].map((m) => /\bsrc\s*=\s*["']([^"']*)["']/i.exec(m[0])?.[1] ?? '')
  return frames.some((src) => !src || !NOISE_HOST.test(hostOf(src.startsWith('//') ? `https:${src}` : src)))
}

/** The frames worth reading: with words, not a zmanim table, not noise. */
export function readableFrames(frames: readonly FrameWords[]): FrameWords[] {
  return frames.filter((f) => f.text.trim().length >= 20 && !NOISE_HOST.test(hostOf(f.url)) && !ZMANIM_HOST.test(hostOf(f.url)) && !isZmanimTable(f.text))
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** The frames' words as markup to set after the page's own, a line each,
 *  so they are read as part of the page. Empty when none is worth it. */
export function framesMarkup(frames: readonly FrameWords[]): string {
  return readableFrames(frames)
    .map((f) => `<section>${f.text.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).map((l) => `<p>${escape(l)}</p>`).join('')}</section>`)
    .join('')
}
