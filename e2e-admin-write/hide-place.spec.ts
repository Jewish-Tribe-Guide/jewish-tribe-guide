import { expect, test } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { TEST_COMMUNITY } from '../scripts/testCommunity.mjs'
import { serverMarkup } from '../e2e/helpers'

// ─────────────────────────────────────────────────────────────────────────────
// Hiding a place (board KmSwti9ZcKwj4p4JLQcWJe, Dec 8): the On the site
// switch on a place's title line takes it off the public pages without
// archiving it, Places finds it under Hidden with a grey pill, and the
// switch puts it back. Borrows a seed place (Gelbstein's Bakery, which no
// other suite uses) and always puts it back on the site in `finally`.
// ─────────────────────────────────────────────────────────────────────────────

const ID = 'dd0f2620-d660-46cf-8fad-54c71cd09b08'
const CATEGORY = 'restaurant'

function getAdminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
}

test('a place switched off its title line leaves the site, shows under Hidden, and comes back', async ({ page, request }) => {
  const supabase = getAdminClient()
  const { data: row } = await supabase.from('resource').select('name, hidden_at, status').eq('id', ID).single()
  expect(row, 'the seed has Gelbstein’s Bakery').toBeTruthy()
  expect(row!.status).toBe('approved')
  const name = row!.name as string
  const hiddenAt = async () => (await supabase.from('resource').select('hidden_at').eq('id', ID).single()).data?.hidden_at ?? null
  // The public Food page, as a visitor's first load gets it.
  const onFoodPage = async () => serverMarkup(await (await request.get(`/${TEST_COMMUNITY}/${CATEGORY}`)).text()).includes('Gelbstein')

  try {
    await expect.poll(onFoodPage, { message: 'on the Food page before hiding', timeout: 30_000 }).toBe(true)

    await page.goto(`/${TEST_COMMUNITY}/admin/places?place=${ID}`)
    await expect(page.getByRole('heading', { name })).toBeVisible()
    const onTheSite = page.getByRole('switch', { name: 'On the site', exact: true })
    await expect(onTheSite).toHaveAttribute('aria-checked', 'true')

    // On the title line, at its right: the switch's middle is level with the heading's box.
    const heading = (await page.getByRole('heading', { name }).boundingBox())!
    const sw = (await onTheSite.boundingBox())!
    expect(sw.y + sw.height / 2, 'the switch is on the title line').toBeGreaterThan(heading.y)
    expect(sw.y + sw.height / 2, 'the switch is on the title line').toBeLessThan(heading.y + heading.height)
    expect(sw.x, 'the switch is right of the name').toBeGreaterThan(heading.x)

    const saved = page.waitForResponse((r) => r.request().method() === 'PUT' && r.url().includes(`/api/admin/listings/${ID}/hidden`))
    await onTheSite.click()
    expect((await saved).status(), 'hiding’s answer').toBe(200)
    await expect(onTheSite).toHaveAttribute('aria-checked', 'false')
    await expect.poll(hiddenAt).not.toBeNull()
    // Still approved: hiding is not archiving.
    expect((await supabase.from('resource').select('status').eq('id', ID).single()).data?.status).toBe('approved')

    await expect.poll(onFoodPage, { message: 'gone from the Food page after hiding', timeout: 30_000 }).toBe(false)

    // Places: Hidden in the Show menu, with the place, its pill, and its category under the name.
    await page.goto(`/${TEST_COMMUNITY}/admin/places`)
    await page.getByRole('button', { name: /^On the site/ }).click()
    await page.getByRole('menuitemradio', { name: /^Hidden/ }).click()
    await expect(page).toHaveURL(/show=hidden/)
    const open = page.getByRole('button', { name: `Open ${name}` })
    await expect(open).toBeVisible()
    await expect(open).toContainText('Hidden')
    await expect(open).toContainText('Food')

    await open.click()
    const back = page.waitForResponse((r) => r.request().method() === 'PUT' && r.url().includes(`/api/admin/listings/${ID}/hidden`))
    await page.getByRole('switch', { name: 'On the site', exact: true }).click()
    expect((await back).status(), 'showing’s answer').toBe(200)
    await expect.poll(hiddenAt).toBeNull()
    await expect.poll(onFoodPage, { message: 'back on the Food page', timeout: 30_000 }).toBe(true)
  } finally {
    await supabase.from('resource').update({ hidden_at: null }).eq('id', ID)
  }
})
