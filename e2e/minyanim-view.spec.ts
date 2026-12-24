import { expect, test } from '@playwright/test'
import { categories, defaultCommunity, minyanimCategory, ready, needs } from './helpers'

// The Minyanim view, reached from Synagogues' "Synagogue | Minyan"
// switch (Nov 11; the green "Minyanim by time" row before), is a step Back
// undoes (Oct 6). It used to replace the address, so the browser's Back,
// and a phone's swipe, left Synagogues altogether. A reload and Forward land
// on it too: a screen of its own is an entry in the browser's history.
test('the Minyanim view is a step: Back returns to the shuls, Forward and a reload to the view', async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const all = (await categories(request, community)) as (Awaited<ReturnType<typeof categories>>[number] & { detailFields?: { type: string }[] })[]
  // Any category with a minyanim field; the switch shows once one of its
  // listings keeps times (the test project's Food has the field, no times).
  const candidates = all.filter((c) => c.detailFields?.some((f) => f.type === 'minyanim'))
  const switchEl = page.getByTestId('minyan-switch')
  let shuls: (typeof candidates)[number] | undefined
  for (const c of candidates) {
    await page.goto(`/${community}/${c.id}`)
    await ready(page)
    // The switch sits in the list's heading row; wait for the row. Not the
    // count heading: a phone hides a bare count to fit Filters, Map and
    // Sort (Nov 17), so waiting for it failed every phone run.
    await expect(page.getByTestId('list-heading').filter({ visible: true }).first()).toBeVisible()
    if ((await switchEl.count()) > 0) {
      shuls = c
      break
    }
  }
  needs(shuls, 'no listing keeps minyan times')

  const byTime = switchEl.getByRole('button', { name: 'Minyan' })
  const view = page.getByTestId('minyanim-view')

  // As tall as Filters beside it (the user, Nov 11: "Yes, match it").
  const filters = page.getByTestId('list-heading').filter({ visible: true }).getByRole('button', { name: /^Filters/ })
  if ((await filters.count()) > 0) {
    const [a, b] = [await switchEl.filter({ visible: true }).first().boundingBox(), await filters.first().boundingBox()]
    expect(Math.round(a!.height), 'the switch is as tall as Filters').toBe(Math.round(b!.height))
  }

  await byTime.click()
  await expect(view).toBeVisible()
  await expect(byTime).toHaveAttribute('aria-pressed', 'true')
  expect(new URL(page.url()).searchParams.get('davening')).toBe('1')

  await page.reload()
  await ready(page)
  await expect(view).toBeVisible()
  await expect(byTime).toHaveAttribute('aria-pressed', 'true')

  await page.goBack()
  await expect(view).toHaveCount(0)
  await expect(byTime).toHaveAttribute('aria-pressed', 'false')
  expect(new URL(page.url()).pathname).toBe(`/${community}/${shuls!.id}`)
  expect(new URL(page.url()).searchParams.get('davening')).toBeNull()

  await page.goForward()
  await expect(view).toBeVisible()
  expect(new URL(page.url()).searchParams.get('davening')).toBe('1')
})

// F7 (Dec 16): one list across the week under a sticky bar of day tabs. A
// tab tapped goes to its day and is in the address, so a reload, and Back
// from a shul opened from it, come back to that day.
test('a day tab tapped goes to its day, is in the address, and a reload keeps it', async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const shuls = await minyanimCategory(request, community)
  needs(shuls, 'No category with minyanim')

  await page.goto(`/${community}/${shuls!.id}?davening=1`)
  await ready(page)
  const view = page.getByTestId('minyanim-view')
  await expect(view).toBeVisible()
  const tabs = view.getByRole('group', { name: 'Days' }).getByRole('button')
  await expect(tabs.first()).toBeVisible()
  const count = await tabs.count()
  needs(count > 1 ? true : undefined, 'minyanim on one day only')
  const tab = tabs.nth(count - 1)
  const name = (await tab.innerText()).trim()
  await tab.click()
  await expect(tab).toHaveAttribute('aria-current', 'true')
  await expect.poll(() => new URL(page.url()).searchParams.get('day')).not.toBeNull()

  // Its heading is under the bar, not behind it.
  const heading = view.getByTestId('minyanim-day-heading').filter({ hasText: new RegExp(`^${name}`) }).first()
  await expect(heading).toBeInViewport()
  const bar = await view.getByTestId('minyanim-days').boundingBox()
  await expect.poll(async () => Math.round((await heading.boundingBox())!.y)).toBeGreaterThanOrEqual(Math.floor(bar!.y + bar!.height) - 1)

  await page.reload()
  await ready(page)
  await expect(view.getByRole('group', { name: 'Days' }).getByRole('button', { name, exact: true })).toHaveAttribute('aria-current', 'true')
})

// F12 (Dec 16): From now opens Go to; Go moves the list to that time and
// the button says it.
test('Go to a time moves the list there, and From says it', async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const shuls = await minyanimCategory(request, community)
  needs(shuls, 'No category with minyanim')

  await page.goto(`/${community}/${shuls!.id}?davening=1`)
  await ready(page)
  const from = page.getByTestId('minyanim-from').filter({ visible: true })
  await expect(from).toHaveText(/From now/)
  await from.click()
  await page.getByRole('button', { name: 'Evening', exact: true }).filter({ visible: true }).click()
  await page.getByTestId('go-to-go').filter({ visible: true }).click()
  await expect(from).toHaveText(/From \d{1,2}:\d{2} pm/)
  await expect.poll(() => new URL(page.url()).searchParams.get('at')).toMatch(/^\d{2}:\d{2}$/)
})

// Dec 16, the user: the day tabs scrolled up and down as well as sideways
// (a tab's 1px pulled under the bar's line), and in dark mode the bar was
// the card's grey on the black page, its underline black on black.
for (const scheme of ['light', 'dark'] as const) {
  test(`the day tabs' bar in ${scheme} mode: the page's colour (as the phone's header is), an underline that shows, no scrolling up and down`, async ({ page, request }) => {
    await page.emulateMedia({ colorScheme: scheme })
    const community = await defaultCommunity(page)
    const shuls = await minyanimCategory(request, community)
    needs(shuls, 'No category with minyanim')
    await page.goto(`/${community}/${shuls!.id}?davening=1`)
    await ready(page)
    const bar = page.getByTestId('minyanim-days').filter({ visible: true })
    await expect(bar.locator('[data-day-tab][aria-current="true"]')).toBeVisible()
    const got = await bar.evaluate((el) => {
      const strip = el.querySelector('[aria-label="Days"]') as HTMLElement
      const tab = el.querySelector('[data-day-tab][aria-current="true"]') as HTMLElement
      return {
        upAndDown: strip.scrollHeight - strip.clientHeight,
        bar: getComputedStyle(el).backgroundColor,
        page: getComputedStyle(document.body).backgroundColor,
        underline: getComputedStyle(tab).borderBottomColor,
      }
    })
    expect.soft(got.upAndDown).toBe(0)
    expect.soft(got.bar).toBe(got.page)
    expect.soft(got.underline).not.toBe(got.page)
  })
}
