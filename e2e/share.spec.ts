import { expect, test } from '@playwright/test'
import { shareDescription, type SiteSettings } from '../src/lib/siteSettings'
import { defaultCommunity, defaultCommunitySlug, minyanimCategory, needs, ready, serverMarkup } from './helpers'
import { listingSlug } from '../src/lib/listingSlug'
import { routes } from '../src/lib/routes'
import { madeByTests } from './testMadePages'

// ─────────────────────────────────────────────────────────────────────────────
// A question's own page, /philly/ask/<question>: its link preview answers
// it (see shareAnswer.ts), and opened, it goes where the home search would. The question is built from a real item
// on a real listing, so the preview has something true to say whatever the
// data is.
// ─────────────────────────────────────────────────────────────────────────────

type Field = { key: string; type: string }
type Cat = { id: string; kind: string; detailFields?: Field[] }

async function itemQuestion(request: import('@playwright/test').APIRequestContext, community: string): Promise<{ item: string; question: string }> {
  const cats = (await (await request.get(`/api/categories?community=${community}`, { timeout: 45_000 })).json()).categories as Cat[]
  for (const c of cats.filter((x) => x.kind === 'listing' && !madeByTests(x))) {
    const tagKeys = (c.detailFields ?? []).filter((f) => f.type === 'tags').map((f) => f.key)
    if (!tagKeys.length) continue
    const body = await (await request.get(`/api/resources?category=${c.id}&community=${community}`, { timeout: 45_000 })).json()
    for (const r of (body.resources ?? []) as Record<string, unknown>[]) {
      for (const k of tagKeys) {
        const tags = r[k]
        // A plain one-or-two-word item, so the question reads naturally.
        const item = Array.isArray(tags) ? (tags as unknown[]).find((t) => typeof t === 'string' && /^[A-Za-z]+( [A-Za-z]+)?$/.test(t)) : undefined
        if (typeof item === 'string') return { item, question: `Where can I get ${item}` }
      }
    }
  }
  throw new Error('No listing has an item to ask about')
}

const pathFor = (community: string, question: string) => `/${community}/ask/${encodeURIComponent(question.toLowerCase().replace(/\s+/g, '-'))}`

test('a shared question’s link preview answers it, and stays out of search engines', async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { item, question } = await itemQuestion(request, community)

  const res = await request.get(pathFor(community, question))
  expect(res.status()).toBe(200)
  const html = await res.text()
  const description = html.match(/<meta property="og:description" content="([^"]*)"/)?.[1] ?? ''
  expect(description.toLowerCase()).toContain(item.toLowerCase())
  expect(description).not.toContain('Not in the guide')
  expect(html).toMatch(/<meta property="og:title" content="Where can I get /)
  expect(html).toMatch(/<meta name="robots" content="noindex, follow"/)
  // The answer itself is worked out in the browser (it can depend on the
  // visitor's clock), so the server's markup doesn't claim one.
  expect(serverMarkup(html)).not.toContain('Share this answer')
})

// Search takes you to the page (Oct 13): a shared question goes where
// Enter would, the address replaced so Back doesn't return to a page that
// leaves again. The link preview above still answers it.
test('a shared question goes to the page Enter would, with the item in its box', async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { item, question } = await itemQuestion(request, community)

  await page.goto(pathFor(community, question))
  await page.waitForURL((url) => !url.pathname.includes('/ask/'))
  await ready(page)

  const url = new URL(page.url())
  expect(url.searchParams.get('q')?.toLowerCase()).toBe(item.toLowerCase())
  await expect(page.getByRole('searchbox').filter({ visible: true }).first()).toHaveValue(new RegExp(`^${item}$`, 'i'))
})

test('a link with no readable question opens the plain home page', async ({ page }) => {
  const community = await defaultCommunity(page)
  const res = await page.goto(`/${community}/ask/${'word-'.repeat(30)}`)
  expect(res?.status()).toBe(200)
  await ready(page)
  await expect(page.getByLabel('Search resources').locator('visible=true').first()).toHaveValue('')
})

test('an unknown community’s shared question is still a 404', async ({ request }) => {
  expect((await request.get('/no-such-community/ask/kosher-wine')).status()).toBe(404)
})

// The home page's own link preview says what its top says: the big line and
// the line under it (the user, Nov 4). The admin's separate "When the link
// is shared" box went; what it held was never what a shared link showed.
test('a shared home page link says the big line and the line under it', async ({ request }) => {
  const community = await defaultCommunitySlug(request)
  const settings = (await (await request.get(`/api/site-settings?community=${community}`, { timeout: 45_000 })).json()).settings as SiteSettings
  const expected = shareDescription(settings)
  expect(expected).not.toBe('')
  const html = await (await request.get(`/${community}`)).text()
  const decode = (s: string) => s.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
  expect(decode(html.match(/<meta property="og:description" content="([^"]*)"/)?.[1] ?? '')).toBe(expected)
  expect(decode(html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '')).toBe(expected)
})

// A place's own link carries the answer (job 18): sent to a group, the
// preview is often all anyone reads, so a shul's says its usual times, not
// only its address (placePreview.ts).
test("a shul's link preview gives its usual weekday times", async ({ request }) => {
  const community = await defaultCommunitySlug(request)
  const shuls = await minyanimCategory(request, community)
  needs(shuls, 'a page of shuls')
  const body = await (await request.get(`/api/resources?category=${shuls.id}&community=${community}`, { timeout: 45_000 })).json()
  const key = ((shuls as { detailFields?: { key: string; type: string }[] }).detailFields ?? []).find((f) => f.type === 'minyanim')?.key ?? 'minyanim'
  const shul = ((body.resources ?? []) as ({ id: string; name: string } & Record<string, unknown>)[]).find((r) =>
    ((r[key] ?? []) as { days?: string[] }[]).some((m) => (m.days ?? []).some((d) => ['mon', 'tue', 'wed', 'thu'].includes(d))),
  )
  needs(shul, 'a shul with weekday minyanim')

  const html = await (await request.get(routes.listing(community, shuls.id, listingSlug(shul)))).text()
  const description = html.match(/<meta property="og:description" content="([^"]*)"/)?.[1] ?? ''
  expect(description).toMatch(/^Weekdays: /)
})
