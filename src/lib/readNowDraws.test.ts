import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CategoryConfig } from './categories'

// Dec 17: Read now read a page without a browser to fall back on, so a page
// that turns a program away (ShulCloud's 406) failed on the admin's screen
// while the nightly watch, which has one, read it.
const render = vi.hoisted(() => vi.fn())
const close = vi.hoisted(() => vi.fn(async () => {}))
const readListingPage = vi.hoisted(() => vi.fn(async () => null))
vi.mock('./renderPage', () => ({ pageRenderer: () => ({ render, close }) }))
vi.mock('./listingPageRun', () => ({ readListingPage, readPageFor: vi.fn() }))
vi.mock('./listingPageWatch', async (real) => ({ ...(await real<object>()), pageReadsFor: () => ({ kind: 'times' }) }))

const { readPageNow, readSiteNow } = await import('./readNow')

const category = { slug: 'synagogue', detailFields: [{ key: 'website', type: 'url', label: 'Website' }] } as unknown as CategoryConfig
const draft = { name: 'Sons of Israel', address: '', phone: '', details: { website: 'https://www.soicherryhill.org/' } }
const where = { timezone: 'America/New_York', lat: 39.95, lng: -75.16 } as never

afterEach(() => vi.clearAllMocks())

describe('Read now draws a page that turns the reader away', () => {
  it('a shul’s page: the reader is given a browser, closed after', async () => {
    expect(await readPageNow(category, draft, 'https://www.soicherryhill.org/tefillot', { apiKey: 'k', communityName: 'Philly', where })).toEqual({ state: 'failed' })
    expect(readListingPage).toHaveBeenCalledWith('https://www.soicherryhill.org/tefillot', expect.objectContaining({ render }))
    expect(close).toHaveBeenCalled()
  })

  it('a place’s website, for its phone and email', async () => {
    expect(await readSiteNow(category, draft, 'America/New_York')).toEqual({ state: 'failed' })
    expect(readListingPage).toHaveBeenCalledWith('https://www.soicherryhill.org/', expect.objectContaining({ render }))
    expect(close).toHaveBeenCalled()
  })
})
