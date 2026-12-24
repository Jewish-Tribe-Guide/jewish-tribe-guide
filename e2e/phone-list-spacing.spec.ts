import { expect, test, type Page } from '@playwright/test'
import { categories, defaultCommunitySlug, needs, ready } from './helpers'

// On a phone, Filters, Map and Sort sit 16px under the search box and
// further from the list: 20px to a card's edge, 16px to a row (the user,
// Dec 11, after WhatsApp's Chats: its chips sit close under the search and
// the chats start further down). Before, it was the other way round, 26px
// above and 10px below, so the buttons read as part of the list rather
// than as controls beside the search.
//
// Gaps are layout, which jsdom doesn't do, so they're measured here.

test.describe('the phone list row sits with the search', { tag: '@mobile' }, () => {
  test.use({ viewport: { width: 390, height: 844 } })

  async function gaps(page: Page) {
    return page.evaluate(() => {
      // The search box's own edge, not the text field inside it: its
      // border, or since it became a grey fill, its background.
      const drawn = (e: Element) => parseFloat(getComputedStyle(e).borderBottomWidth) > 0 || getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)'
      let box: Element | null = document.querySelector('main input[type=search]')
      while (box && !drawn(box)) box = box.parentElement
      const heading = [...document.querySelectorAll('[data-testid="list-heading"]')].find((h) => (h as HTMLElement).offsetParent !== null)!
      const controls = [...heading.querySelectorAll('button, a')].map((e) => e.getBoundingClientRect()).filter((r) => r.height > 20)
      const row = document.querySelector('[data-testid="directory-row"]')!.getBoundingClientRect()
      return {
        above: Math.round(Math.min(...controls.map((r) => r.top)) - box!.getBoundingClientRect().bottom),
        below: Math.round(row.top - Math.max(...controls.map((r) => r.bottom))),
      }
    })
  }

  for (const [look, below] of [['cards', 20], ['list', 16]] as const) {
    test(`16px under the search, ${below}px to the first ${look === 'cards' ? 'card' : 'row'}`, async ({ page }) => {
      const community = await defaultCommunitySlug(page.request)
      const cats = (await categories(page.request, community)).filter((c) => c.kind === 'listing' && c.hasAddress !== false)
      let id: string | undefined
      for (const c of cats) {
        const body = await (await page.request.get(`/api/resources?category=${c.id}&community=${community}`, { timeout: 45_000 })).json()
        if (body.ok && body.resources.length > 0) { id = c.id; break }
      }
      needs(!!id, 'needs a category with a map and listings')
      await page.addInitScript((l) => localStorage.setItem('jpc:row-look', l), look)
      await page.goto(`/${community}/${id}`)
      await ready(page)
      await expect(page.getByTestId('directory-row').first()).toBeVisible()
      // Live has no switch and always shows the list (ROW_LOOK_SWITCH,
      // since Dec 24), so the gap is a list's there.
      const hasSwitch = await page.getByRole('group', { name: 'Row look, preview only' }).isVisible()
      const shown = hasSwitch ? look : 'list'
      const g = await gaps(page)
      expect(g.above, 'search box to the buttons').toBe(16)
      expect(g.below, 'buttons to the first row').toBe(shown === 'cards' ? 20 : 16)
    })
  }
})
