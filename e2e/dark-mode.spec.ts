import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { categoryWithHoursField, categoryWithListings, defaultCommunity, needs, ready } from './helpers'
import { onDay, type DAYS } from './fixedDays'
import { listingSlug } from '../src/lib/listingSlug'

// ─────────────────────────────────────────────────────────────────────────────
// Dark mode (board dark-mode, Dec 12): the public site follows the phone's or
// computer's setting, the admin stays light.
//
// Unlike accessibility.spec.ts, color-contrast is ON here: dark mode is all
// swapped colours, and a word left in its light-mode shade is exactly what
// it can get wrong (the first pass found five: small grey words, the current
// tab, the monogram tiles, Right now's label, the darker brand blue). Home is
// checked on each kind of day, because Right now and the candles card change
// with it.
// ─────────────────────────────────────────────────────────────────────────────

test.use({ colorScheme: 'dark', timezoneId: 'America/New_York', serviceWorkers: 'block' })

/** The page really went dark, so a clean contrast pass means something. */
async function expectDark(page: Page) {
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  expect(luminance(bg), `body background ${bg}`).toBeLessThan(0.05)
}

function luminance(rgb: string) {
  const [r, g, b] = (rgb.match(/[\d.]+/g) ?? []).slice(0, 3).map((n) => {
    const v = Number(n) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

function ratio(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}

async function contrast(page: Page) {
  const results = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze()
  expect(results.violations, JSON.stringify(results.violations.flatMap((v) => v.nodes.map((n) => [n.target, n.any[0]?.message])), null, 2)).toEqual([])
}

test.describe('dark mode', () => {
  for (const day of ['tuesday', 'friday', 'shabbos'] as (keyof typeof DAYS)[]) {
    test(`home on a ${day} reads in dark mode`, async ({ page }) => {
      await onDay(page, day)
      const community = await defaultCommunity(page)
      await page.goto(`/${community}`)
      await ready(page)
      await expect(page.locator('[data-testid="right-now"]:visible').first()).toBeVisible()
      await expectDark(page)
      await contrast(page)
    })
  }

  // The user, Dec 13 ("can we take gray out from dark mode", then "no
  // boxes"): nothing behind Right now on a phone, so it is the page's black.
  test('Right now on a phone is the page’s black, not grey', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await onDay(page, 'tuesday')
    const community = await defaultCommunity(page)
    await page.goto(`/${community}`)
    await ready(page)
    const list = page.locator('[data-testid="right-now"]:visible ul').first()
    await expect(list).toBeVisible()
    const card = await list.evaluate((el) => getComputedStyle(el).backgroundColor)
    expect(card).toBe('rgba(0, 0, 0, 0)')
  })

  // Board home-colour-dec13b, C (the user, Dec 13: "Yes, build C"): each
  // category's circle swaps its shades in dark mode, the deep one behind
  // the pale one, so it is still its colour on black, not a pale disc.
  test('the home’s category circles swap to their deep shade', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await onDay(page, 'tuesday')
    const community = await defaultCommunity(page)
    await page.goto(`/${community}`)
    await ready(page)
    for (const circle of [page.getByTestId('tile-icon').first(), page.getByTestId('right-now-icon').first()]) {
      await expect(circle).toBeVisible()
      const got = await circle.evaluate((el) => {
        const css = getComputedStyle(el)
        const swatch = (v: string) => { const s = document.createElement('span'); s.style.color = v; document.body.append(s); const c = getComputedStyle(s).color; s.remove(); return c }
        return { bg: css.backgroundColor, fg: css.color, deep: swatch(css.getPropertyValue('--circle-deep')), pale: swatch(css.getPropertyValue('--circle-pale')) }
      })
      expect(got.bg, 'the deep shade behind').toBe(got.deep)
      expect(got.fg, 'the pale shade for the icon').toBe(got.pale)
    }
  })

  test('a category and a listing read in dark mode', async ({ page, request }) => {
    const community = await defaultCommunity(page)
    const { category } = await categoryWithListings(request, community)
    await page.goto(`/${community}/${category.id}`)
    await ready(page)
    await expect(page.getByTestId('directory-row').first()).toBeVisible()
    await expectDark(page)
    await contrast(page)

    const res = await request.get(`/api/resources?category=${category.id}&community=${community}`)
    const item = ((await res.json()) as { resources: { id: string; name: string }[] }).resources[0]!
    await page.goto(`/${community}/${category.id}/${listingSlug(item)}`)
    await ready(page)
    await expect(page.getByRole('heading', { name: item.name }).first()).toBeVisible()
    await expectDark(page)
    await contrast(page)
  })

  // axe doesn't judge words over a picture or a gradient (it calls them
  // "incomplete", not a failure), so the map band's words over its fade
  // passed above while they were light on near-white (Dec 12). Read the
  // fade's first colour, which sits under the words, and measure it.
  test('the computer home map band reads in dark mode', { tag: '@desktop' }, async ({ page }) => {
    const community = await defaultCommunity(page)
    await page.goto(`/${community}`)
    await ready(page)
    const card = page.getByTestId('home-map-card')
    await card.scrollIntoViewIfNeeded()
    const fade = card.locator('[data-map-fade]')
    needs(await fade.count() ? fade : null, 'the community has a map card photo')
    const ground = await fade.evaluate((el) => getComputedStyle(el).backgroundImage.match(/rgba?\([^)]*\)/)![0])
    for (const words of [card.locator('h2'), card.locator('h2 + p')]) {
      const ink = await words.evaluate((el) => getComputedStyle(el).color)
      expect(ratio(ink, ground), `${ink} on ${ground}`).toBeGreaterThan(4.5)
    }
  })

  // A chosen filter was a white pill, the brightest thing on the dark
  // sheet (the user, Dec 13: "choosing something in filter on dark mode
  // looks weird"). It is Apple's raised grey now.
  test('a chosen filter is grey, not a white pill, in dark mode', async ({ page, request }) => {
    const community = await defaultCommunity(page)
    // One with a pick-list (Food's Kosher Cert) and hours, as Food has.
    const { category } = await categoryWithHoursField(request, community, { also: 'select' })
    await page.goto(`/${community}/${category.id}`)
    await ready(page)
    await page.getByRole('button', { name: /^Filters/ }).filter({ visible: true }).first().click()
    const chip = page.getByRole('dialog', { name: 'Filters' }).locator('button[aria-pressed]').first()
    needs((await chip.count()) ? chip : null, 'the category has a pick-list to filter on')
    await chip.click()
    await expect(chip).toHaveAttribute('aria-pressed', 'true')
    const bg = await chip.evaluate((el) => getComputedStyle(el).backgroundColor)
    expect(luminance(bg), `chosen chip background ${bg}`).toBeLessThan(0.2)
    expect(ratio(await chip.evaluate((el) => getComputedStyle(el).color), bg)).toBeGreaterThan(4.5)
  })

  test('the Tell us box is dark in dark mode', async ({ page }) => {
    const community = await defaultCommunity(page)
    await page.goto(`/${community}`)
    await ready(page)
    await page.getByRole('button', { name: /tell us/i }).first().click()
    const photo = page.getByRole('button', { name: /^photo/i })
    await expect(photo).toBeVisible()
    // Its buttons were fixed light greys (Dec 12: "idk about these two
    // buttons"); a light pill on the dark sheet passes contrast, so axe
    // alone wouldn't say.
    for (const button of [photo, page.getByRole('button', { name: /^send$/i })]) {
      const bg = await button.evaluate((el) => getComputedStyle(el).backgroundColor)
      expect(luminance(bg), `${await button.innerText()} background ${bg}`).toBeLessThan(0.1)
    }
    await contrast(page)
  })

  test('the map list reads in dark mode', { tag: '@mobile' }, async ({ page }) => {
    const community = await defaultCommunity(page)
    await page.goto(`/${community}/map`)
    await ready(page)
    await page.getByText(/^\d+ places?$/).first().click()
    const icon = page.getByTestId('nearby-icon').first()
    await expect(icon).toBeVisible()
    // Each row's icon is in its pin's colour, and most pin colours are
    // too dark to see on the dark page as they are (Dec 12: "the food icon
    // looks darker than the food pin"). An icon needs 3:1, on its own
    // circle (the home's shades since Dec 13, board category-colour-dec13).
    // Chrome reports a mixed colour as oklab(), so both are read back as
    // plain rgb through a canvas.
    const [ink, card] = await icon.evaluate((el) => {
      const rgb = (css: string) => {
        const ctx = document.createElement('canvas').getContext('2d')!
        ctx.fillStyle = css
        ctx.fillRect(0, 0, 1, 1)
        const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
        return `rgb(${r}, ${g}, ${b})`
      }
      let node: Element | null = el
      let bg = 'rgba(0, 0, 0, 0)'
      while (node && bg === 'rgba(0, 0, 0, 0)') {
        bg = getComputedStyle(node).backgroundColor
        node = node.parentElement
      }
      return [rgb(getComputedStyle(el).color), rgb(bg)]
    })
    expect(ratio(ink, card), `icon ${ink} on ${card}`).toBeGreaterThan(3)
    await contrast(page)
  })

  // Dec 12: the user liked dark mode's footer being a shade off the page,
  // and wanted the same in light.
  for (const scheme of ['light', 'dark'] as const) {
    test(`the computer's footer is a shade off the page (${scheme})`, { tag: '@desktop' }, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await page.goto(`/${await defaultCommunity(page)}`)
      await ready(page)
      const [footer, body] = await page.evaluate(() => [
        getComputedStyle(document.querySelector('footer')!).backgroundColor,
        getComputedStyle(document.body).backgroundColor,
      ])
      expect(footer, `footer ${footer} on page ${body}`).not.toBe(body)
      // A shade, not a band: barely apart from the page.
      expect(ratio(footer, body)).toBeLessThan(1.25)
    })
  }

  // Dec 12: the "What isn't kosher" box kept light mode's bright yellow
  // outline on dark. The rule is on the class, so a box carrying it is
  // checked in place on a page.
  test('an amber outline is muted in dark mode', async ({ page }) => {
    await page.goto(`/${await defaultCommunity(page)}`)
    await ready(page)
    const border = await page.evaluate(() => {
      const box = document.createElement('div')
      box.className = 'border border-amber-300 bg-amber-50'
      document.querySelector('[data-public-site]')!.append(box)
      const c = getComputedStyle(box).borderTopColor
      box.remove()
      return c
    })
    // Light mode's #fcd34d is rgb(252, 211, 77), fully opaque.
    expect(border).not.toBe('rgb(252, 211, 77)')
    const alpha = Number(border.match(/[\d.]+(?=\)$)/)?.[0] ?? 1)
    expect(border.startsWith('rgba') || border.includes('/'), border).toBe(true)
    expect(alpha, border).toBeLessThan(0.6)
  })

  test('the admin stays light', async ({ page }) => {
    const community = await defaultCommunity(page)
    await page.goto(`/${community}/admin`)
    await expect(page.getByRole('heading', { name: 'Admin' })).toBeVisible()
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    expect(luminance(bg), `admin background ${bg}`).toBeGreaterThan(0.8)
  })
})
