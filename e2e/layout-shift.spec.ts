import { expect, test, type Page } from '@playwright/test'
import { categoryWithMapPoints, listingWithFullActions, ready, settled } from './helpers'
import { DAYS, onDay } from './fixedDays'

// ─────────────────────────────────────────────────────────────────────────────
// How much a screen jumps while it loads (Cumulative Layout Shift). The
// target is 0.1 at p75 (docs/speed-targets.md); Sentry measured 0.19 on the
// live site (Nov 24), from too few visits to say which screen, so this
// loads each main screen and adds up every shift itself.
//
// Each shift the browser reports names the elements that moved, so a
// failure says what jumped and by how much, not just a number.
//
// Counted from the first paint until the screen has settled and a moment
// more, for what arrives late (the map, photos, the location prompt). A
// shift right after a tap or a key doesn't count, as in the real metric.
// ─────────────────────────────────────────────────────────────────────────────

const TARGET = 0.1

type Shift = { value: number; at: number; moved: string[] }

async function watchShifts(page: Page) {
  await page.addInitScript(() => {
    const describe = (n: Node | null) => {
      if (!(n instanceof Element)) return n ? n.nodeName : '(gone)'
      const id = n.id ? `#${n.id}` : ''
      const test = n.getAttribute('data-testid') ?? n.getAttribute('data-spot')
      const cls = typeof n.className === 'string' ? n.className.split(/\s+/).filter(Boolean).slice(0, 4).join('.') : ''
      const text = (n.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)
      return `${n.tagName.toLowerCase()}${id}${test ? `[${test}]` : ''}${cls ? `.${cls}` : ''}${text ? ` "${text}"` : ''}`
    }
    const shifts: unknown[] = ((window as unknown as { __shifts: unknown[] }).__shifts = [])
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean; startTime: number; sources?: { node: Node | null; previousRect: DOMRectReadOnly; currentRect: DOMRectReadOnly }[] }[]) {
        if (e.hadRecentInput) continue
        shifts.push({ value: e.value, at: Math.round(e.startTime), moved: (e.sources ?? []).map((s) => `${describe(s.node)} y ${Math.round(s.previousRect.y)}→${Math.round(s.currentRect.y)}, h ${Math.round(s.previousRect.height)}→${Math.round(s.currentRect.height)}`) })
      }
    }).observe({ type: 'layout-shift', buffered: true })
  })
}

async function shiftsOf(page: Page, path: string): Promise<Shift[]> {
  await watchShifts(page)
  await page.goto(path)
  await ready(page)
  await settled(page)
  // What arrives after the code: the map's tiles, photos, the zmanim.
  await page.waitForTimeout(2_500)
  await settled(page)
  return page.evaluate(() => (window as unknown as { __shifts: Shift[] }).__shifts)
}

function report(shifts: Shift[]): string {
  return shifts
    .filter((s) => s.value >= 0.001)
    .map((s) => `  ${s.value.toFixed(3)} at ${s.at}ms: ${s.moved.join(' | ')}`)
    .join('\n')
}

async function expectSteady(page: Page, path: string) {
  const shifts = await shiftsOf(page, path)
  const total = shifts.reduce((sum, s) => sum + s.value, 0)
  expect(total, `${path} jumped ${total.toFixed(3)} (target ${TARGET}):\n${report(shifts)}`).toBeLessThanOrEqual(TARGET)
}

// Right now is the weekday rows, the candles card on a Friday, or Shabbos's
// card, and which one isn't known until /api/zmanim answers. It used to
// guess "weekday" until then and swap to the taller candles card about a
// second later, so every Friday and Shabbos the tiles under it dropped
// (CI, Friday Nov 27, 3:40pm: 0.135 on a phone). The zmanim are held back
// a second here, as a slow phone gets them, on each kind of day.
//
// Friday jumped too (tracker 104, 0.164 on a phone before its fix): the
// page is built ahead of time, so its placeholder was a weekday's height,
// and Friday's candles card and Shabbos shopping are about 260px taller.
// Now Right now waits for the zmanim rather than guessing a weekday, and a
// script before paint gives the placeholder Friday's height on a Friday
// before 4pm (RightNow's placeholderDayScript).
test.describe('the home page on each kind of day', () => {
  test.use({ timezoneId: 'America/New_York', serviceWorkers: 'block' })

  // Pinned to a weekday: on the real clock this test failed every Friday
  // afternoon (CI, Nov 27), whatever the change being tested.
  test('the home page doesn’t jump as it loads', async ({ page }) => {
    await onDay(page, 'tuesday')
    await expectSteady(page, '/philly')
  })

  for (const day of ['tuesday', 'friday', 'shabbos'] as const) {
    test(`doesn’t jump when the zmanim arrive late: ${day}`, async ({ page }) => {
      await page.route('**/api/zmanim?**', async (route) => {
        await new Promise((r) => setTimeout(r, 1_000))
        await route.fulfill({ json: { ok: true, data: DAYS[day].zmanim } })
      })
      await page.clock.setFixedTime(new Date(DAYS[day].at))
      await expectSteady(page, '/philly')
    })
  }

  // The same, without timing: where the tiles sit under the placeholder is
  // where they stay once Right now is drawn. CI on PR 472 (a weekday,
  // 0.150) caught the placeholder without the label's 27px; on a fast
  // machine that step and the tiles' own drawing came apart and passed.
  for (const day of ['tuesday', 'friday'] as const) {
    test(`the tiles stay where the placeholder put them: ${day}`, { tag: '@mobile' }, async ({ page }) => {
      let release = () => {}
      const held = new Promise<void>((r) => (release = r))
      await page.route('**/api/zmanim?**', async (route) => {
        await held
        await route.fulfill({ json: { ok: true, data: DAYS[day].zmanim } })
      })
      await page.clock.setFixedTime(new Date(DAYS[day].at))
      await page.goto('/philly')
      // The phone's: the computer's is in the page too, hidden.
      await expect(page.locator('[data-testid="right-now-placeholder"]').locator('visible=true')).toBeVisible()
      const tiles = page.getByTestId('home-browse-list')
      const before = (await tiles.boundingBox())!.y
      const held0 = (await page.locator('[data-testid="right-now-placeholder"]').locator('visible=true').boundingBox())!.height
      release()
      const drawn = page.locator('[data-testid="right-now"]').locator('visible=true')
      await expect(drawn).toBeVisible()
      // Said in the failure: each part of the card with its height, and each
      // line inside the candles card. "Tiles moved 20px" alone named
      // nothing; this named the eruv line, held at 46px and drawn at 66px,
      // on the first load after a start (the full run, Dec 23).
      const parts = () => page.evaluate(() => ['today-candles', 'shabbos-shopping', 'right-now'].map((t) => { const el = [...document.querySelectorAll(`[data-testid="${t}"]`)].find((e) => (e as HTMLElement).offsetParent !== null) as HTMLElement | undefined; return `${t} ${el ? Math.round(el.getBoundingClientRect().height * 10) / 10 : 'none'}${el && t === 'today-candles' ? ` [${[...el.children].map((c) => `${(c as HTMLElement).tagName.toLowerCase()}${(c as HTMLElement).dataset.testid ? `#${(c as HTMLElement).dataset.testid}` : ''} ${Math.round((c as HTMLElement).getBoundingClientRect().height)} “${((c as HTMLElement).innerText ?? '').replace(/\s+/g, ' ').slice(0, 50)}”`).join(' | ')}]` : ''}` }).join(', ') + `; fonts ${document.fonts.status}`)
      const tilesAtOnce = (await tiles.boundingBox())!.y
      const said = `tiles moved from ${before} to ${tilesAtOnce}; placeholder ${held0}px; ${await parts()}`
      expect(Math.abs(tilesAtOnce - before), said).toBeLessThanOrEqual(2)
    })
  }
})

test('a category page with a map doesn’t jump as it loads', async ({ page, request }) => {
  const { category } = await categoryWithMapPoints(request, 'philly')
  await expectSteady(page, `/philly/${category.id}`)
})

test('a listing’s own page doesn’t jump as it loads', async ({ page, request }) => {
  const { category, item } = await listingWithFullActions(request, 'philly')
  await expectSteady(page, `/philly/${category.id}/${item.id}`)
})

test('the map doesn’t jump as it loads', async ({ page }) => {
  await expectSteady(page, '/philly/map')
})
