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
    const w = window as unknown as { seen: { anim: string; transform: string; opacity: string; top: number }[] }
    w.seen = []
    const look = () => {
      const main = document.querySelector('[data-testid="map-page"]')
      const layer = main?.querySelector<HTMLElement>(':scope > div.fixed')
      if (main && layer) {
        const cs = getComputedStyle(main)
        const r = layer.getBoundingClientRect()
        w.seen.push({ anim: cs.animationName, transform: cs.transform, opacity: cs.opacity, top: Math.round(r.top) })
      }
      if (w.seen.length < 40) requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
  await page.goto(`/${community}/map`)
  await page.getByPlaceholder(/Search name, address/).filter({ visible: true }).waitFor()
  await expect.poll(() => page.evaluate(() => (window as unknown as { seen: unknown[] }).seen.length)).toBeGreaterThan(10)
  const seen = await page.evaluate(() => (window as unknown as { seen: { anim: string; transform: string; opacity: string; top: number }[] }).seen)
  const off = seen.filter((f) => f.anim !== 'none' || f.transform !== 'none' || f.opacity !== '1' || f.top !== 0)
  // Its top edge, which is what the header sits behind. Not its right:
  // where scrollbars take room (Linux, so CI) the Map's first dozen
  // frames end 15px short of the page's right edge and then fill it,
  // which is a scrollbar's room coming and going and not this fade
  // (tracker, Dec 29).
  expect(off, `${info.project.name}: frames where the Map did not start at the top of the screen, or its page was animating`).toEqual([])
})
