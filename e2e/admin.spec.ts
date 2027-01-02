import { expect, test } from '@playwright/test'
import { madeByTests } from './testMadePages'
import { openAdmin, needs } from './helpers'

// ─────────────────────────────────────────────────────────────────────────────
// Real, signed-in admin console coverage — the gap every other e2e test
// leaves: api.spec.ts only proves an ANONYMOUS caller is refused, and nothing
// before this ever actually drove the authenticated UI (approving a
// submission, editing a category, previewing settings).
//
// Runs in the `admin` project (see playwright.config.ts), which reuses the
// session e2e/auth.setup.ts mints via the service-role key, as philly's
// own first admin: the seed's made-up one in CI, a real admin against
// production.
//
// DELIBERATELY READ-ONLY. Two independent reasons, either one sufficient on
// its own:
//   1. This suite's own rule (see AGENTS.md): nothing in e2e/ may write to
//      the database — it runs against the real Supabase project.
//   2. The session above belongs to the real admin identity, not a
//      disposable test account — a write here would be a real action taken
//      by that real admin, not a sandboxed one.
// Every test below opens screens, follows links, and reads real content —
// never Approve/Reject/Save/Delete.
//
// Expectations are derived from the running app's own public API (same
// pattern as e2e/helpers.ts), not hardcoded — an admin editing content
// shouldn't make these tests start failing for the wrong reason.
// ─────────────────────────────────────────────────────────────────────────────

test.describe('admin console', () => {
  test('shows the moderation queue for a signed-in admin, not the login form', async ({ page }) => {
    // /philly/admin, not bare /admin — /admin is now the standalone
    // superadmin console (src/app/admin/page.tsx), a different page with no
    // moderation queue on it at all. See next.config.ts's own note on why
    // /admin no longer redirects here.
    await openAdmin(page, '/philly/admin')

    await expect(page.locator('[data-admin-frame]')).toBeVisible()
    // The magic-link login form's own submit button — its absence is the
    // signal we're past MagicLinkLogin, not stuck on it.
    await expect(page.getByRole('button', { name: 'Send magic link' })).not.toBeVisible()
    // The one thing distinguishing "queue empty" from "not actually signed
    // in" — see ModerationQueue's own 401 handling.
    await expect(page.getByText(/not an authorized admin/)).not.toBeVisible()
  })

  test('the moderation queue loads to either real submissions or the empty state, not stuck loading', async ({ page }) => {
    await openAdmin(page, '/philly/admin')

    await expect(page.getByText('Loading submissions…')).not.toBeVisible({ timeout: 10_000 })
    // To do: "Nothing to do", or a row per place with something waiting.
    const empty = page.getByText(/^Nothing (else )?to do\.?$/)
    const waiting = page.getByTestId('todo-places')
    await expect(empty.or(waiting).first()).toBeVisible()
  })

  test('Categories lists the real configured categories', async ({ page, request }) => {
    const res = await request.get('/api/categories')
    const body = await res.json()
    const listingCategory = (body.categories as { id: string; kind: string; pluralLabel: string }[]).find((c) => c.kind === 'listing' && !madeByTests(c))
    needs(listingCategory, 'no listing-kind category configured')

    await openAdmin(page, '/philly/admin/categories')

    await expect(page.getByRole('main').getByRole('link', { name: listingCategory!.pluralLabel }).first()).toBeVisible()
    // Opened: what it's for, and whether it's on the site.
    await page.getByRole('main').getByRole('link', { name: listingCategory!.pluralLabel, exact: true }).first().click()
    await expect(page).toHaveURL(new RegExp(`/philly/admin/categories/cat:${listingCategory!.id}$`))
    await expect(page.getByRole('switch')).toBeVisible()
    await page.goBack()
    await expect(page.getByRole('link', { name: 'Add a category' })).toBeVisible()
  })

  test('opening a category’s editor shows its own real saved name, without saving anything', async ({ page, request }) => {
    const res = await request.get('/api/categories')
    const body = await res.json()
    const listingCategory = (body.categories as { id: string; kind: string; pluralLabel: string }[]).find((c) => c.kind === 'listing' && !madeByTests(c))
    needs(listingCategory, 'no listing-kind category configured')

    await openAdmin(page, '/philly/admin/category-pages')
    // One row per page, the whole row a button that opens it (board 1).
    await page.getByRole('button', { name: listingCategory!.pluralLabel }).first().click()

    // The editor's own heading (AdminBack's bar, an h1 since boards 19–21c).
    await expect(page.getByRole('heading', { level: 1, name: listingCategory!.pluralLabel })).toBeVisible()
    await expect(page.getByLabel('Name', { exact: true }).first()).toHaveValue(listingCategory!.pluralLabel)
    // Read-only: navigate back out via the editor's own back link rather
    // than Save, leaving nothing changed.
    await page.getByRole('button', { name: '‹ Category pages' }).click()
    await expect(page).toHaveURL(/\/philly\/admin\/category-pages$/)
  })

  // Site's Home page is the home page and the header over it, on one
  // screen (drawing 2sssenojcQzzeHtHAT8gnp): Computer or Phone at the top
  // picks which version's settings show.
  test('the Home page shows the real saved name and search box words', async ({ page, request }) => {
    const res = await request.get('/api/site-settings')
    const settings = (await res.json()).settings as { name: string; searchPlaceholder: string }

    await openAdmin(page, '/philly/admin/home')
    await expect(page.getByRole('heading', { name: 'Top of the page' })).toBeVisible()
    await expect(page.getByLabel('Name', { exact: true })).toHaveValue(settings.name)
    await expect(page.getByLabel('Words in the search box')).toHaveValue(settings.searchPlaceholder)
    await expect(page.locator('text=/^(Error|Something went wrong)/')).not.toBeVisible()
  })

  test('the Home page shows the computer’s header, and the phone’s tabs on Phone', async ({ page }) => {
    await openAdmin(page, '/philly/admin/home')
    await expect(page.getByRole('heading', { name: 'Header', exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Tabs', exact: true })).toHaveCount(0)
    await page.getByRole('group', { name: 'Show the page on' }).getByRole('button', { name: 'Phone' }).click()
    await expect(page.getByRole('heading', { name: 'Tabs', exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Header', exact: true })).toHaveCount(0)
    await expect(page.locator('text=/^(Error|Something went wrong)/')).not.toBeVisible()
  })

  test('the old Site addresses land on the new tabs', async ({ page }) => {
    for (const [from, to] of [['desktop', 'home'], ['mobile', 'home'], ['community', 'home'], ['menus', 'home']]) {
      await page.goto(`/philly/admin/${from}`)
      await expect(page).toHaveURL(new RegExp(`/philly/admin/${to}$`))
    }
  })

  // Page E (Jan 2): Site's screens are in Settings.
  test('Settings opens each of its pages, with the way back', async ({ page }) => {
    await page.goto('/philly/admin/site')
    await expect(page).toHaveURL(/\/philly\/admin\/settings$/)
    for (const [row, title] of [['Name and logo', 'Name and logo'], ['Admins', 'Admins'], ['Campaigns', 'Campaigns'], ['Lists', 'Lists'], ['Newsletters', 'Newsletters'], ['How it works', 'How it works']]) {
      await page.getByRole('main').getByRole('link', { name: new RegExp(row) }).first().click()
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
      await page.getByRole('link', { name: '‹ Settings' }).filter({ visible: true }).first().click()
      await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()
    }
  })

  test('an old link to one of Places’ lists opens it in Lists', async ({ request }) => {
    const res = await request.get('/philly/admin/places?lists=KCL', { maxRedirects: 0 })
    expect(res.status()).toBe(307)
    expect(res.headers()['location']).toBe('/philly/admin/lists?lists=KCL')
  })

  test('Reports loads real numbers, not stuck loading', async ({ page }) => {
    await openAdmin(page, '/philly/admin/metrics')

    // Every box renders even with nothing counted or decided yet.
    await expect(page.getByRole('heading', { name: 'Listing views' })).toBeVisible({ timeout: 10_000 })
    await expect(page.getByRole('heading', { name: /^Decided in / })).toBeVisible()
    await expect(page.getByRole('columnheader', { name: 'Approved' })).toBeVisible()
    await expect(page.locator('text=/^(Error|Something went wrong)/')).not.toBeVisible()
  })

  test('the Home page tab shows the home page beside it, on a computer or a phone', async ({ page }) => {
    await openAdmin(page, '/philly/admin/home')
    const preview = page.getByRole('complementary', { name: 'Preview' })

    // The preview is a real iframe of the site — its own frame, not this
    // page's DOM, so assert via Playwright's frame API.
    await expect(preview.locator('iframe')).toHaveAttribute('src', '/philly?preview=1')
    // The computer home's search (it has no header since board D, Dec 16).
    await expect(page.frameLocator('iframe[title="Preview"]').locator('[data-spot~="top"]').locator('visible=true')).toBeVisible()
    // The Computer/Phone switch at the top is the preview's too.
    const phone = page.getByRole('group', { name: 'Show the page on' }).getByRole('button', { name: 'Phone' })
    await phone.click()
    await expect(phone).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(async () => (await preview.locator('iframe').boundingBox())?.width).toBeLessThan(500)
    await expect(page.frameLocator('iframe[title="Preview"]').locator('body')).toBeVisible()
  })
})
