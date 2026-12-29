import { expect, test } from '@playwright/test'
import { defaultCommunity } from './helpers'

// The Map is a full-screen layer from the moment it shows. Its page used
// to fade in like every other, and while an ancestor animates, a `fixed`
// thing inside it is laid out and layered inside that ancestor: for the
// fade's 180ms the Map was a smaller box under the site's header, and the
// header's buttons could be reached through it. Two tests that looked in
// that moment failed in CI once the Map's code took longer to load than
// the fade (Dec 29, PR 561). Read here in the page's first frames, with
// nothing waited for in between.
test('the Map covers its screen from its first moment, with nothing animating around it', async ({ page }, info) => {
  const community = await defaultCommunity(page)
  // Every frame from the page's first, kept by the page itself.
  await page.addInitScript(() => {
    const w = window as unknown as { seen: { anim: string; transform: string; opacity: string; top: number; right: number }[] }
    w.seen = []
    const look = () => {
      const main = document.querySelector('[data-testid="map-page"]')
      const layer = main?.querySelector<HTMLElement>(':scope > div.fixed')
      if (main && layer) {
        const cs = getComputedStyle(main)
        const r = layer.getBoundingClientRect()
        // To the page's right edge, not the window's: where scrollbars take
        // room (Linux, so CI; not a Mac) the window is 15px wider than the
        // page, and a layer that fills the page stops at the scrollbar.
        w.seen.push({ anim: cs.animationName, transform: cs.transform, opacity: cs.opacity, top: Math.round(r.top), right: Math.round(document.documentElement.clientWidth - r.right) })
      }
      if (w.seen.length < 40) requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
  await page.goto(`/${community}/map`)
  await page.getByPlaceholder(/Search name, address/).filter({ visible: true }).waitFor()
  await expect.poll(() => page.evaluate(() => (window as unknown as { seen: unknown[] }).seen.length)).toBeGreaterThan(10)
  const seen = await page.evaluate(() => (window as unknown as { seen: { anim: string; transform: string; opacity: string; top: number; right: number }[] }).seen)
  const off = seen.filter((f) => f.anim !== 'none' || f.transform !== 'none' || f.opacity !== '1' || f.top !== 0 || f.right !== 0)
  expect(off, `${info.project.name}: frames where the Map was not the whole screen's, or its page was animating`).toEqual([])
})
