// The pages a page embeds. An agency's list of the places it certifies
// isn't always in its page's own words: Atlanta's (AKC) is a table kept
// in another service and shown in a frame, so the page read as a heading,
// "Local Establishments", with nothing under it, and the list trial said
// the address was the wrong page (Dec 23, twice). A person sees one page;
// the frame is where the list is.

/** Frames that are never a page's content: maps, video, sign-in and
 *  payment boxes, tracking. */
const NOT_CONTENT = /(?:^|\.)(?:googletagmanager\.com|google-analytics\.com|doubleclick\.net|youtube(?:-nocookie)?\.com|youtu\.be|vimeo\.com|facebook\.com|twitter\.com|x\.com|instagram\.com|tiktok\.com|recaptcha\.net|hcaptcha\.com|spotify\.com|soundcloud\.com|paypal\.com|stripe\.com|addthis\.com|disqus\.com)$/i
const GOOGLE_NOT_CONTENT = /^(?:www\.)?google\.[a-z.]+\/(?:maps|recaptcha)/i

/** The addresses of the frames a page embeds that may hold its content,
 *  in the page's order, each once. A frame loaded late keeps its address
 *  in `data-src`. */
export function embeddedFrames(html: string, base: string): string[] {
  const out: string[] = []
  for (const m of html.matchAll(/<iframe\b[^>]*>/gi)) {
    const src = /\b(?:data-src|src)\s*=\s*(["'])(.*?)\1/i.exec(m[0])?.[2]?.trim()
    if (!src || /^(?:about:|javascript:|data:)/i.test(src)) continue
    let url: URL
    try {
      url = new URL(src.replace(/&amp;/g, '&'), base)
    } catch {
      continue
    }
    if (!/^https?:$/.test(url.protocol)) continue
    if (NOT_CONTENT.test(url.hostname) || GOOGLE_NOT_CONTENT.test(`${url.hostname}${url.pathname}`)) continue
    // Hidden frames are trackers.
    if (/\b(?:height|width)\s*=\s*["']?0\b|display\s*:\s*none/i.test(m[0])) continue
    const href = url.toString()
    if (!out.includes(href)) out.push(href)
  }
  return out
}
