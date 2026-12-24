// What the judging page shows beside a page's lines: the whole page, top
// to bottom, as a person would see it after scrolling, under the guide's
// own name. Three things stood in the way on the fresh-shuls trial (Dec
// 18), where 22 of 23 pages couldn't be judged:
//
// - a screenshot clipped to the window is only the first screenful;
// - many sites scroll inside a box, so the page itself reports no height;
// - cookie and pop-up overlays cover the times.
//
// So: open up every box that scrolls, hide what sits fixed over the page
// (overlays, cookie bars, sticky headers) without clicking anything on it,
// then photograph the whole page. A PDF has no page to photograph; it is
// saved as it is, and the judging page shows it in the browser's viewer.

import { writeFileSync } from 'node:fs'
import path from 'node:path'
import type { Browser } from '@playwright/test'
import { browserIntroduction, introducePage } from '../../src/lib/renderPage'

const MAX_HEIGHT = 12_000
const MAX_WIDTH = 3_000

/** Runs in the page: unbox scrolling and hide overlays. */
function openUp(): void {
  // Consent tools (Usercentrics, on every ShulCloud site) draw inside a
  // shadow root, which querySelectorAll doesn't enter. A loop, not an inner
  // function: tsx wraps named functions in a helper the page doesn't have.
  const all: HTMLElement[] = []
  const roots: (Document | ShadowRoot)[] = [document]
  while (roots.length) {
    for (const el of Array.from(roots.pop()!.querySelectorAll<HTMLElement>('*'))) {
      all.push(el)
      if (el.shadowRoot) roots.push(el.shadowRoot)
    }
  }
  for (const el of all) {
    if (el === document.documentElement || el === document.body || el.closest('head')) continue
    const s = getComputedStyle(el)
    const idClass = `${el.tagName} ${el.id} ${typeof el.className === 'string' ? el.className : ''}`
    if (/usercentrics|cookie|consent|gdpr|onetrust|termly|cookieyes/i.test(idClass) && !el.closest('main, article')) {
      el.style.setProperty('display', 'none', 'important')
      continue
    }
    if (/cookie|consent|gdpr|popup|modal|newsletter-signup/i.test(idClass) && (s.position === 'fixed' || s.position === 'absolute' || s.position === 'sticky')) {
      el.style.setProperty('display', 'none', 'important')
      continue
    }
    if (s.position === 'fixed' || s.position === 'sticky') {
      el.style.setProperty('position', 'static', 'important')
      // A full-window overlay (a pop-up's backdrop) would now push the page down.
      const r = el.getBoundingClientRect()
      if (r.width >= window.innerWidth * 0.9 && r.height >= window.innerHeight * 0.9) el.style.setProperty('display', 'none', 'important')
    }
    if ((s.overflowY === 'auto' || s.overflowY === 'scroll' || s.overflowY === 'hidden') && el.scrollHeight > el.clientHeight + 40 && el.clientHeight > 200) {
      el.style.setProperty('overflow', 'visible', 'important')
      el.style.setProperty('height', 'auto', 'important')
      el.style.setProperty('max-height', 'none', 'important')
    }
  }
  for (const el of [document.documentElement, document.body]) {
    el.style.setProperty('overflow', 'visible', 'important')
    el.style.setProperty('height', 'auto', 'important')
    el.style.setProperty('max-height', 'none', 'important')
  }
}

/** Saves `shot.jpg`, or `page.pdf` for a PDF, into `dir`. Returns which. */
export async function shoot(browser: Browser, url: string, dir: string): Promise<'shot' | 'pdf' | null> {
  const ctx = await browser.newContext({ ...browserIntroduction(), viewport: { width: 1200, height: 900 } })
  try {
    if (/\.pdf(\?|$)/i.test(url)) {
      const res = await ctx.request.get(url, { timeout: 45_000 })
      if (!res.ok()) throw new Error(`${res.status()}`)
      writeFileSync(path.join(dir, 'page.pdf'), await res.body())
      return 'pdf'
    }
    const p = await ctx.newPage()
    await introducePage(p as never)
    await p.goto(url, { waitUntil: 'load', timeout: 45_000 })
    await p.waitForTimeout(3_000)
    await p.evaluate(openUp)
    // Lazy images load as they come into view.
    await p.evaluate(async () => {
      for (let y = 0; y < document.documentElement.scrollHeight; y += 800) {
        window.scrollTo(0, y)
        await new Promise((r) => setTimeout(r, 120))
      }
      window.scrollTo(0, 0)
    })
    await p.waitForTimeout(800)
    const height = Math.min(await p.evaluate(() => document.documentElement.scrollHeight), MAX_HEIGHT)
    // As wide as the page: a calendar wider than the window was cut off
    // at its right side, Scarsdale's and San Diego's (Dec 20).
    const width = Math.min(Math.max(1200, await p.evaluate(() => document.documentElement.scrollWidth)), MAX_WIDTH)
    await p.screenshot({ path: path.join(dir, 'shot.jpg'), type: 'jpeg', quality: 70, fullPage: true, clip: { x: 0, y: 0, width, height } })
    return 'shot'
  } catch (err) {
    console.log(`  no picture of ${url}: ${err instanceof Error ? err.message.split('\n')[0] : err}`)
    return null
  } finally {
    await ctx.close()
  }
}
