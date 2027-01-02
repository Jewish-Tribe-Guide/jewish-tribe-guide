import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NEWSLETTER_WATCH_CREATOR } from './newsletter'
import { ERUV_WEBSITE_CREATOR } from './eruvWebsite'
import type { Watch } from './watches'

// A newsletter sender's watch in the daily run: nothing fetched, only
// whether its newsletter has gone quiet (newsletter.ts).
const m = vi.hoisted(() => ({ readWebsite: vi.fn() }))
const refuah = vi.hoisted(() => ({ run: vi.fn() }))
vi.mock('./refuahRun', () => ({ runRefuahWatch: refuah.run }))
const menu = vi.hoisted(() => ({ run: vi.fn(), onPage: vi.fn() }))
vi.mock('./menuWatchRun', () => ({ runMenuWatch: menu.run, menuOnPage: menu.onPage }))
const page = vi.hoisted(() => ({ run: vi.fn() }))
vi.mock('./listingPageRun', () => ({ runListingPageWatch: page.run }))
vi.mock('./websiteWatch', () => ({ readWebsite: m.readWebsite, WATCH_FETCH_HEADERS: {} }))
const eruv = vi.hoisted(() => ({ run: vi.fn() }))
vi.mock('./eruvWebsiteRun', () => ({ runEruvWebsiteWatch: eruv.run }))
vi.mock('./watchStore', () => ({ updateWatch: vi.fn() }))
const given = vi.hoisted(() => ({ run: vi.fn() }))
vi.mock('./placeListRun', () => ({ runPlaceListWatch: given.run }))

const { runWatch, runAndRecord, newsletters, RECEIVING_OFF, TOOK_TOO_LONG, LIST_NOT_MOVED } = await import('./watchRunner')
const now = Date.parse('2026-11-20T12:00:00Z')
const sender = { communityId: 'philly', kind: 'website' as const, url: 'mailto:info@mekor.org', createdBy: NEWSLETTER_WATCH_CREATOR, createdAt: '2026-10-01T00:00:00Z' }

const mail = { switchedOff: vi.spyOn(newsletters, 'switchedOff') }
beforeEach(() => {
  vi.resetAllMocks()
  mail.switchedOff.mockResolvedValue(false)
})

describe('runWatch: a newsletter', () => {
  it('works while it keeps coming, keeping what the last one filed', async () => {
    expect(await runWatch({ ...sender, pageChangedAt: '2026-11-13T00:00:00Z', lastFiled: 2 }, undefined, now)).toEqual({ ok: true, filed: 2 })
    expect(m.readWebsite).not.toHaveBeenCalled()
  })

  // Dec 28: Resend had switched its webhook off on Dec 14 after days of
  // timeouts. Mail kept arriving there, none reached the guide, and every
  // newsletter's check said it was working.
  it('fails while Resend isn’t handing the guide its email, whatever came last', async () => {
    mail.switchedOff.mockResolvedValue(true)
    expect(await runWatch({ ...sender, pageChangedAt: '2026-11-19T00:00:00Z', lastFiled: 2 }, undefined, now)).toEqual({ ok: false, error: RECEIVING_OFF })
  })

  // Dec 29: the check read each sender's latest email itself for a day.
  // A newsletter's read takes minutes; five of them held the night's run
  // to its limit, twice, and nothing else behind them was read.
  it('never reads an email itself: the night’s check asks nothing but whether mail is being handed over', async () => {
    expect(Object.keys(newsletters)).toEqual(['switchedOff'])
    const source = readFileSync(new URL('./watchRunner.ts', import.meta.url), 'utf8')
    expect(source).not.toMatch(/receiveNewsletter|readSenderEmail|latestEmailFrom/)
  })

  it('goes by the last one when it couldn’t be told whether mail is handed over', async () => {
    mail.switchedOff.mockResolvedValue(null)
    expect(await runWatch({ ...sender, pageChangedAt: '2026-11-13T00:00:00Z', lastFiled: 2 }, undefined, now)).toEqual({ ok: true, filed: 2 })
  })

  // Jan 1: Mekor's email of Dec 31 had come and its read had stopped
  // partway; the check said "No newsletter from them since Dec 4".
  it('says an email came and wasn’t read, not that none came', async () => {
    const unreadEmails = [{ messageId: 'a', receivedId: 'em', subject: 'Shabbos', at: '2026-11-18T00:00:00Z', tries: 2, triedAt: '2026-11-18T01:00:00Z', error: 'Took too long reading its words' }]
    const lastCheck = { at: 'x', what: 'times' as const, from: null, result: 'nothing' as const, read: [], differences: [], queue: null, unreadEmails }
    expect(await runWatch({ ...sender, pageChangedAt: '2026-10-15T00:00:00Z', lastCheck }, undefined, now)).toEqual({ ok: false, error: 'An email came Nov 18 but wasn’t read: Took too long reading its words' })
  })

  it('fails once it has gone a month without one, so the admin is told', async () => {
    expect(await runWatch({ ...sender, pageChangedAt: '2026-10-15T00:00:00Z' }, undefined, now)).toEqual({ ok: false, error: 'No newsletter from them since Oct 15' })
    expect(await runWatch({ ...sender, pageChangedAt: null }, undefined, now)).toEqual({ ok: false, error: 'No newsletter from them since it was linked, Oct 1' })
  })
})

// A list of places. Until Dec 30 three had a reader written for each;
// every list is read by the one list reader now.
describe('runWatch: a list of places', () => {
  const mekorList = { communityId: 'philly', kind: 'website' as const, url: 'https://www.mekorhabracha.org/center-city' }
  const moved = { ...mekorList, createdBy: 'place list', label: 'IKC' }

  it('is read by the one list reader, whoever’s list it is', async () => {
    given.run.mockResolvedValue({ ok: true, filed: 0 })
    expect(await runWatch(moved)).toEqual({ ok: true, filed: 0 })
    expect(given.run).toHaveBeenCalledWith(expect.objectContaining({ communityId: 'philly', url: mekorList.url, label: 'IKC' }), undefined, expect.anything())
  })

  // A row never moved off a reader the guide no longer has: said, and not
  // read as a plain page, which would call it working and file nothing.
  it('a row still marked for Keystone-K’s own reader is not working, and nothing is fetched', async () => {
    expect(await runWatch({ communityId: 'philly', kind: 'keystone_list' as const, url: 'https://keystone-k.org/establishments/' })).toEqual({ ok: false, error: LIST_NOT_MOVED })
    expect(given.run).not.toHaveBeenCalled()
    expect(m.readWebsite).not.toHaveBeenCalled()
    expect(page.run).not.toHaveBeenCalled()
  })

  // Dec 29: one read that never came back held the night's run until it
  // was cut off, five times in December, and nothing named which.
  it('stops waiting for a read that hasn’t come back by the run’s limit, and records the watch as not working', async () => {
    given.run.mockReturnValue(new Promise(() => {}))
    const { outcome, watch } = await runAndRecord({ ...moved, id: 'w1', createdAt: 'c', active: true } as Watch, '2026-10-22T00:00:00Z', undefined, { giveUpAt: Date.now() + 20 })
    expect(outcome).toEqual({ ok: false, error: TOOK_TOO_LONG })
    expect(watch.lastError).toBe(TOOK_TOO_LONG)
  })

  it('takes a read that comes back before the limit as it is', async () => {
    given.run.mockResolvedValue({ ok: true, filed: 0 })
    const { outcome } = await runAndRecord({ ...moved, id: 'w1', createdAt: 'c', active: true } as Watch, '2026-10-22T00:00:00Z', undefined, { giveUpAt: Date.now() + 60_000 })
    expect(outcome.ok).toBe(true)
  })

  it('says why when it couldn’t be read', async () => {
    given.run.mockResolvedValue({ ok: false, error: 'The list answered 503' })
    expect(await runWatch(moved)).toEqual({ ok: false, error: 'The list answered 503' })
  })
})

// A shul's or mikvah's own page (listingPageWatch.ts): read for the
// listing's times or hours, sharing the run's AI reads with the menus.
describe('runWatch: a listing’s own page', () => {
  const shulPage = { communityId: 'philly', kind: 'website' as const, url: 'https://lms.org/davening', resourceId: 's1', createdBy: 'listing pages', pageHash: 'h' }

  it('is read for the listing, with the run’s AI budget', async () => {
    page.run.mockResolvedValue({ ok: true, filed: 1, pageHash: 'h2' })
    const budget = { aiReads: 3 }
    expect(await runWatch(shulPage, budget)).toEqual({ ok: true, filed: 1, pageHash: 'h2' })
    expect(page.run).toHaveBeenCalledWith({ communityId: 'philly', url: shulPage.url, resourceId: 's1', pageHash: 'h', createdBy: 'listing pages', lastCheck: null }, budget, { full: false })
    expect(m.readWebsite).not.toHaveBeenCalled()
  })

  // The user, Oct 20: "Check now" has the AI read it, changed or not.
  it('is read in full when an admin checks it', async () => {
    page.run.mockResolvedValue({ ok: true, filed: 0, pageHash: 'h' })
    await runWatch(shulPage, undefined, undefined, { full: true })
    expect(page.run).toHaveBeenCalledWith(expect.objectContaining({ resourceId: 's1' }), undefined, { full: true })
  })

  // The user, Nov 4: the Brazilian BBQ's menu link is its website, read
  // for its hours and phone; no menu watch was made, so its menu never was.
  it('reads its menu too when the page is its place’s menu link, each read with its own fingerprint', async () => {
    const A = 'a'.repeat(64)
    const B = 'b'.repeat(64)
    const bbq = { ...shulPage, url: 'https://koshercityeats.com/', resourceId: 'bbq', createdBy: 'listing pages (found)', pageHash: `${A}+${B}` }
    page.run.mockResolvedValue({ ok: true, filed: 0, pageHash: A })
    menu.onPage.mockResolvedValue('bbq')
    menu.run.mockResolvedValue({ ok: true, filed: 1, pageHash: 'c'.repeat(64) })
    const budget = { aiReads: 3 }
    expect(await runWatch(bbq, budget)).toEqual({ ok: true, filed: 1, pageHash: `${A}+${'c'.repeat(64)}` })
    expect(page.run).toHaveBeenCalledWith(expect.objectContaining({ pageHash: A }), budget, { full: false })
    expect(menu.run).toHaveBeenCalledWith({ communityId: 'philly', url: bbq.url, resourceId: 'bbq', pageHash: B }, budget, { full: false })
  })

  it('reads no menu on a page that isn’t one, or that didn’t load', async () => {
    page.run.mockResolvedValue({ ok: true, filed: 0, pageHash: 'h' })
    menu.onPage.mockResolvedValue(null)
    expect(await runWatch(shulPage)).toEqual({ ok: true, filed: 0, pageHash: 'h' })
    page.run.mockResolvedValue({ ok: false, error: 'Couldn’t read the page' })
    menu.onPage.mockResolvedValue('s1')
    expect(await runWatch(shulPage)).toEqual({ ok: false, error: 'Couldn’t read the page' })
    expect(menu.run).not.toHaveBeenCalled()
  })

  it('an admin’s plain watch on the same page is only checked for a change', async () => {
    m.readWebsite.mockResolvedValue({ ok: true, filed: 0, pageHash: 'h' })
    await runWatch({ ...shulPage, createdBy: 'admin@example.org' })
    expect(page.run).not.toHaveBeenCalled()
    expect(m.readWebsite).toHaveBeenCalledWith(shulPage.url)
  })
})

// A hospital's page on Refuah (refuahRun.ts) remembers what it matched, so
// only entries that came from Refuah are ever taken off.
describe('runWatch: a hospital’s Refuah page', () => {
  it('is read with what it remembered last time', async () => {
    const url = 'https://refuah.com/hospitals/abcdefghijklmnopqrst1234'
    const lastCheck = { at: '2026-10-21T00:00:00Z', what: 'contacts' as const, from: 'page' as const, result: 'agrees' as const, read: [], differences: [], queue: null, refuahHad: ['transportation:dovid'] }
    refuah.run.mockResolvedValue({ ok: true, filed: 0 })
    await runWatch({ communityId: 'philly', kind: 'website', url, resourceId: 'h1', lastCheck })
    expect(refuah.run).toHaveBeenCalledWith('philly', url, 'h1', lastCheck)
  })
})

// Oct 22: an eruv's website, read for its hotline and email alerts.
it('runWatch: an eruv’s website is read for its Details, not watched for a change', async () => {
  eruv.run.mockResolvedValue({ ok: true, filed: 1 })
  expect(await runWatch({ communityId: 'philly', kind: 'website', url: 'https://lowermerioneruv.org/', createdBy: ERUV_WEBSITE_CREATOR })).toEqual({ ok: true, filed: 1 })
  expect(eruv.run).toHaveBeenCalledWith('philly', 'https://lowermerioneruv.org/')
  expect(m.readWebsite).not.toHaveBeenCalled()
})

// Dec 24: until now a list given in Add's box was read once and never
// again; it had no watch, and one made by hand only had its page opened.
describe('runWatch: a list an admin gave in Add’s box', () => {
  const list = { communityId: 'made-up', kind: 'website' as const, url: 'https://vaad.example/list', label: 'Made-up Vaad', createdBy: 'place list', pageHash: 'last words' }

  it('is read by the list reader, with the night’s AI reads and its last fingerprint', async () => {
    given.run.mockResolvedValue({ ok: true, filed: 2, pageHash: 'new words' })
    const budget = { aiReads: 3 }
    expect(await runWatch(list, budget, now)).toEqual({ ok: true, filed: 2, pageHash: 'new words' })
    expect(given.run).toHaveBeenCalledWith({ communityId: 'made-up', url: list.url, label: 'Made-up Vaad', pageHash: 'last words' }, budget, { full: false })
    expect(m.readWebsite).not.toHaveBeenCalled()
  })

  it('one that isn’t a certifier’s is read by the same reader, told so', async () => {
    given.run.mockResolvedValue({ ok: true, filed: 0 })
    const lastCheck = { list: { named: [{ name: 'Beth Elm' }] } } as never
    await runWatch({ ...list, createdBy: 'directory list', lastCheck }, undefined, now)
    expect(given.run.mock.calls[0][0]).toMatchObject({ url: list.url, lastCheck })
    expect(given.run.mock.calls[0][2]).toEqual({ full: false, of: 'places' })
  })

  it('is read in full when it has just been given', async () => {
    given.run.mockResolvedValue({ ok: true, filed: 0 })
    await runWatch(list, undefined, now, { full: true })
    expect(given.run.mock.calls[0][2]).toEqual({ full: true })
  })
})
