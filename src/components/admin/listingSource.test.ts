import { describe, expect, it } from 'vitest'
import { makeCategory } from '@/test/providerFixtures'
import type { EditorRow } from '@/lib/editorRows'
import { eruvSources, listingSources } from './listingSource'
import type { Jobs } from './useWatchJobs'
import { day } from './watchText'
import { stickerOf } from './rowSticker'

const at = new Date(2026, 9, 20, 12).toISOString()
const now = new Date(2026, 10, 1, 12).getTime()
const fieldBy = (field: string, kind: string, extra = {}) => ({ field, label: field, value: 'x', by: { kind, ...extra } })
const google = (fields: unknown[], matched = true) => ({ counts: {}, places: [{ id: 'a', name: 'A', street: null, address: null, category: 'food', categoryLabel: 'Food', href: '/x', matched, section: 'checked', fields, readAt: at, failedAt: null, notOnGoogle: null, closure: null, compare: null }] })
const jobs = (over: Partial<Jobs>): Jobs => ({ runs: { kinds: [], off: [] }, ...over }) as unknown as Jobs
const row = (over: Partial<EditorRow>): EditorRow => ({ id: 'x', title: 'x', kind: 'fields', fields: [], ...over })
const fieldRow = (key: string, type: string, extra = {}) => row({ id: `field:${key}`, fields: [{ key, label: key, type, ...extra }] as never })
const phone = row({ id: 'contact:phone', kind: 'contact', part: 'phone' })
const hours = fieldRow('hours', 'hours')
const website = fieldRow('website', 'url')
const email = fieldRow('email', 'text')
const whatsapp = fieldRow('whatsapp', 'url')
const food = makeCategory({ id: 'food', detailFields: [{ key: 'website', label: 'Website', type: 'url' }, { key: 'email', label: 'Email', type: 'text' }] as never })
const listing = { id: 'a', email: 'a@b.co' }
const sourceOf = (j: Jobs, r: EditorRow, category = food) => listingSources('a', j, now, category, listing)(r)
const page = { id: 'w', url: 'https://a.example/', active: true, lastRunAt: at, lastOkAt: at, lastError: null, failingSince: null, createdAt: at, lastCheck: null }

describe('a listing row’s job (Listing6, States6, GoogleListing7)', () => {
  it('Google keeps a field: its name, the day, and Stop', () => {
    const got = sourceOf(jobs({ google: google([fieldBy('phone', 'google')]) as never }), phone)
    expect(got).toMatchObject({ job: 'Google', amber: false, line: { text: 'Google', when: day(at), googleStop: 'phone' } })
    expect(got?.line.change).toBeUndefined()
  })

  it('Google off for a field that nothing else reads: Nothing, amber, Use Google’s', () => {
    const got = sourceOf(jobs({ google: google([fieldBy('hours', 'nothing')]) as never }), hours)
    expect(got).toMatchObject({ job: 'Nothing', amber: true, line: { text: 'Nothing reads this', useGoogle: 'hours' } })
  })

  it('a food place’s plain hours are Google’s, not its website’s (FoodListing12)', () => {
    const plain = makeCategory({ id: 'food', detailFields: [{ key: 'hours', label: 'Hours', type: 'hours' }] })
    const got = sourceOf(jobs({ google: google([fieldBy('hours', 'google')]) as never }), hours, plain)
    expect(got).toMatchObject({ job: 'Google', line: { text: 'Google', googleStop: 'hours' } })
  })

  it('the Google job turned off: nothing keeps it, and it doesn’t offer Stop', () => {
    const got = sourceOf(jobs({ runs: { kinds: [], off: ['google'] } as never, google: google([fieldBy('phone', 'google')]) as never }), phone)
    expect(got?.job).toBe('Nothing')
    expect(got?.line.googleStop).toBeUndefined()
  })

  it('a field Google stopped keeping, read off its website: the Website job', () => {
    const sites = [{ id: 'a', pages: [{ watch: page }] }]
    const got = sourceOf(jobs({ google: google([fieldBy('phone', 'website', { at })]) as never, sites: sites as never }), phone)
    expect(got).toMatchObject({ job: 'Website', amber: false, line: { text: 'Its website', when: day(at) } })
  })

  it('a website kept by the link check: Links, with no control', () => {
    const got = sourceOf(jobs({ google: google([fieldBy('website', 'links', { at })]) as never }), website)
    expect(got).toMatchObject({ job: 'Link check', line: { text: 'Link check', when: day(at) } })
    expect(got?.line.change).toBeUndefined()
    expect(got?.line.googleStop).toBeUndefined()
  })

  it('an email: Website when a page is read, else Nothing', () => {
    expect(sourceOf(jobs({ sites: [{ id: 'a', pages: [{ watch: page }] }] as never }), email)?.job).toBe('Website')
    expect(sourceOf(jobs({}), email)).toMatchObject({ job: 'Nothing', amber: true })
  })

  it('a link nothing can read: Nothing, with no control', () => {
    const got = sourceOf(jobs({}), whatsapp)
    expect(got).toMatchObject({ job: 'Nothing', amber: true, line: { text: 'Nothing reads this' } })
    expect(got?.line.add).toBeUndefined()
  })

  // Nov 25: the kosher lists are matched by name every night, so a food
  // place on none of them has nothing to give.
  it('kosher on no list: Nothing, with nothing to give', () => {
    const withHechsher = makeCategory({ id: 'food', detailFields: [{ key: 'kosherCert', label: 'Kosher Certification', type: 'select', holds: 'hechsher' }] as never })
    const got = sourceOf(jobs({}), fieldRow('kosherCert', 'select'), withHechsher)
    expect(got).toMatchObject({ job: 'Nothing', line: { text: 'Nothing reads this' } })
    expect(got?.line.add).toBeUndefined()
  })

  it('a week read from both: Website, Email, one line each, the email first', () => {
    const news = { id: 'n', url: 'mailto:office@a.example', active: true, pageChangedAt: at }
    const times = { places: [{ id: 'a', pages: [{ watch: page }], newsletters: [news], stopped: [] }] }
    const got = sourceOf(jobs({ times: times as never }), row({ id: 'minyans:this_week', kind: 'minyans' }))
    expect(got).toMatchObject({ job: 'Website, Email', amber: false, line: { text: 'Its email', when: day(at) }, also: { url: page.url } })
  })

  it('a week read only from its email: Email', () => {
    const news = { id: 'n', url: 'mailto:office@a.example', active: true, pageChangedAt: at }
    const times = { places: [{ id: 'a', pages: [], newsletters: [news], stopped: [] }] }
    const got = sourceOf(jobs({ times: times as never }), row({ id: 'minyans:this_week', kind: 'minyans' }))
    expect(got).toMatchObject({ job: 'Email', line: { text: 'Its email' } })
    expect(got?.also).toBeUndefined()
  })

  // Nov 28: Society Hill's email line had Change and no way to stop it.
  it('its email can be stopped, as a page can', () => {
    const news = { id: 'n', url: 'mailto:office@a.example', active: true, pageChangedAt: at }
    const stop = { kind: 'watch', watchId: 'n', what: 'its email' }
    const alone = { places: [{ id: 'a', pages: [], newsletters: [news], stopped: [] }] }
    expect(sourceOf(jobs({ times: alone as never }), row({ id: 'minyans:this_week', kind: 'minyans' }))?.line.change?.stop).toEqual(stop)
    const both = { places: [{ id: 'a', pages: [{ watch: page }], newsletters: [news], stopped: [] }] }
    expect(sourceOf(jobs({ times: both as never }), row({ id: 'minyans:this_week', kind: 'minyans' }))?.line.change?.stop).toEqual(stop)
  })

  // Nov 25: Kesher's website wouldn't open and its times still said
  // Checked nightly.
  it('every page it reads failing: not being checked, unless an email still keeps it', () => {
    const down = { ...page, lastOkAt: null, lastError: 'won’t open', failingSince: at }
    const usual = row({ id: 'minyans:weekday', kind: 'minyans', box: 'weekday' })
    const times = (pages: unknown[], newsletters: unknown[] = []) => jobs({ times: { places: [{ id: 'a', pages, newsletters, stopped: [] }] } as never })
    expect(sourceOf(times([{ watch: down }]), usual)).toMatchObject({ job: 'Website', unchecked: true })
    expect(sourceOf(times([{ watch: page }]), usual)?.unchecked).toBeUndefined()
    expect(sourceOf(times([{ watch: down }, { watch: { ...page, id: 'w2' } }]), usual)?.unchecked).toBeUndefined()
    const news = { id: 'n', url: 'mailto:office@a.example', active: true, pageChangedAt: at }
    expect(sourceOf(times([{ watch: down }], [news]), row({ id: 'minyans:this_week', kind: 'minyans' }))?.unchecked).toBeUndefined()
    expect(sourceOf(jobs({ sites: [{ id: 'a', pages: [{ watch: down }] }] as never }), email)).toMatchObject({ job: 'Website', unchecked: true })
  })

  it('a row like it no job reads has no job at all', () => {
    expect(sourceOf(jobs({}), row({ id: 'contact:address', kind: 'contact', part: 'address' }))).toBeNull()
  })

  it('a menu: Menus, from its menu’s page, with Change', () => {
    const dishes = [{ id: 'a', dishes: [], menuUrl: 'https://a.example/menu', reading: { status: 'approved', readAt: at, sourceUrl: 'https://a.example/menu', dishes: [] } }]
    const items = row({ id: 'items', kind: 'items', fields: [{ key: 'd', label: 'd', type: 'tags', countLabel: 'dish' }] as never })
    const got = sourceOf(jobs({ dishes: dishes as never }), items)
    expect(got?.job).toBe('Website')
    expect(got?.line.change?.value).toBe('https://a.example/menu')
  })

  it('a menu with its job turned off: Nothing, though its link is there', () => {
    const dishes = [{ id: 'a', dishes: [], menuUrl: 'https://a.example/menu', reading: null }]
    const items = row({ id: 'items', kind: 'items', fields: [{ key: 'd', label: 'd', type: 'tags', countLabel: 'dish' }] as never })
    expect(sourceOf(jobs({ dishes: dishes as never, runs: { kinds: [], off: ['menus'] } as never }), items)?.job).toBe('Nothing')
  })
})

// Board Rows2 (Dec 7): a place's newsletter is one more source on every
// row its emails can change, for every category. A row only the email
// keeps goes from Not checked to Checked weekly; the usual times and the
// address get nothing from it.
describe('its newsletter on its rows (Rows2)', () => {
  const news = { id: 'n', url: 'mailto:office@a.example', active: true, pageChangedAt: at }
  const placed = (over: Partial<Jobs> = {}) => jobs({ places: [{ id: 'a', newsletters: [news] }] as never, ...over })
  const rabbi = fieldRow('rabbi', 'text')
  const sticker = (j: Jobs, r: EditorRow) => stickerOf(sourceOf(j, r)!)?.text

  it('a row nothing else keeps: its email, checked weekly', () => {
    expect(sourceOf(jobs({}), rabbi)).toBeNull()
    const got = sourceOf(placed(), rabbi)
    expect(got).toMatchObject({ job: 'Email', amber: false, line: { text: 'Its email', mail: true, when: day(at), change: { value: 'office@a.example', act: { kind: 'newsletter', replaces: 'n' } } } })
    expect(got?.also).toBeUndefined()
    expect(sticker(placed(), rabbi)).toBe('Checked weekly')
  })

  it('a text field no job reads (Denomination) is its email’s too', () => {
    const denomination = fieldRow('denomination', 'select')
    expect(sourceOf(placed(), denomination)?.job).toBe('Email')
  })

  it('a row Google keeps keeps its sticker, the email its second line', () => {
    const got = sourceOf(placed({ google: google([fieldBy('phone', 'google')]) as never }), phone)
    expect(got).toMatchObject({ job: 'Google', line: { text: 'Google' }, also: { text: 'Its email', mail: true } })
    expect(stickerOf(got!)?.text).toBe('Checked nightly')
  })

  it('a website that won’t open: the email keeps it, the website its second line', () => {
    const down = { ...page, lastOkAt: null, lastError: 'won’t open', failingSince: at }
    const got = sourceOf(placed({ sites: [{ id: 'a', pages: [{ watch: down }] }] as never }), email)
    expect(got).toMatchObject({ job: 'Email', line: { text: 'Its email' }, also: { text: 'Its website' } })
    expect(got?.unchecked).toBeUndefined()
  })

  it('a name not found on Google keeps Find it on Google beside the email', () => {
    const got = sourceOf(placed({ google: google([], false) as never }), row({ id: 'name', kind: 'name' }))
    expect(got).toMatchObject({ job: 'Email', also: { findOnGoogle: true } })
  })

  it('not the usual times, the address, a photo or an eruv’s status', () => {
    const shul = jobs({ times: { places: [{ id: 'a', pages: [{ watch: page }], newsletters: [news], stopped: [] }] } as never })
    expect(sourceOf(shul, row({ id: 'minyans:weekday', kind: 'minyans', box: 'weekday' }))?.also).toBeUndefined()
    expect(sourceOf(placed(), row({ id: 'contact:address', kind: 'contact', part: 'address' }))).toBeNull()
    expect(sourceOf(placed(), fieldRow('photo', 'image'))).toBeNull()
  })

  it('a shul’s email, from the times job, counts the same', () => {
    const shul = jobs({ times: { places: [{ id: 'a', pages: [], newsletters: [news], stopped: [] }] } as never })
    expect(sourceOf(shul, rabbi)?.job).toBe('Email')
  })

  it('none while stopped, or the newsletters job is off', () => {
    expect(sourceOf(jobs({ places: [{ id: 'a', newsletters: [{ ...news, active: false }] }] as never }), rabbi)).toBeNull()
    expect(sourceOf(placed({ runs: { kinds: [], off: ['newsletters'] } as never }), rabbi)).toBeNull()
    expect(sourceOf(placed({ runs: { kinds: [], off: ['newsletters'] } as never }), email)?.job).toBe('Nothing')
  })
})

describe('an eruv’s rows (EruvListing6)', () => {
  const eruv = { id: 'lm', name: 'LM', website: 'https://lm.org/', statusUrl: 'https://lm.org/status', status: 'up', statusWords: 'Up', statusCheckedAt: at, statusEmail: null, statusEmailKept: null, lineUrl: 'https://lm.org/m.kml', lineReadAt: at, lineError: null, active: true, statusDated: false, hotline: null, alertsUrl: null, covers: null, statusPostedOn: null, statusErrorAt: null, statusError: null }
  const watch = { id: 'w-lm', kind: 'website', url: 'https://lm.org/', resourceId: null, active: true, lastRunAt: at, lastOkAt: at, lastError: null, failingSince: null, createdAt: at, lastCheck: null, createdBy: 'eruv website' }
  const eruvJobs = (over = {}, w: unknown = watch) => jobs({ eruvim: { available: true, timezone: 'America/New_York', eruvim: [{ ...eruv, ...over }], findings: [], watches: [w] } as never })

  it('everything is the Eruvs job’s but its Website', () => {
    const got = eruvSources('lm', eruvJobs(), now)
    expect([got.status.job, got.map.job, got.details.job, got.website.job]).toEqual(['Website', 'Website', 'Website', 'Nothing'])
    expect(got.website.amber).toBe(true)
    expect(got.website.line.add).toBeUndefined()
    expect(got.status.line.text).toBe('Its status page')
    expect(got.map.line.text).toBe('Its map')
    expect(got.details.line).toMatchObject({ text: 'Its website', when: day(at), change: { act: { kind: 'eruv-website', id: 'lm' } } })
  })

  it('no map: Nothing, with Add a source', () => {
    const got = eruvSources('lm', eruvJobs({ lineUrl: null }), now)
    expect(got.map).toMatchObject({ job: 'Nothing', amber: true, line: { add: { run: { kind: 'eruv-map', id: 'lm' } } } })
  })

  it('its website’s read paused: Stopped, with Start reading', () => {
    expect(eruvSources('lm', eruvJobs({}, { ...watch, active: false }), now).details).toMatchObject({ job: 'Stopped', amber: true, line: { start: { value: 'https://lm.org/' } } })
  })

  it('on the shared place screen: Status, Map and Website rows are the Eruvs job’s, with no Read now', () => {
    const cat = makeCategory({ id: 'eruv', kind: 'listing', detailFields: [{ key: 'eruvStatus', label: 'Status', type: 'eruvStatus' }, { key: 'eruvMap', label: 'Map', type: 'mapLine' }, { key: 'website', label: 'Website', type: 'url' }] as never })
    const rowOf = listingSources('lm', eruvJobs(), now, cat, { id: 'lm' })
    const status = rowOf(fieldRow('eruvStatus', 'eruvStatus'))
    expect(status).toMatchObject({ job: 'Website', line: { text: 'Its status page' } })
    expect(status?.line.read).toBeUndefined()
    expect(rowOf(fieldRow('eruvMap', 'mapLine'))).toMatchObject({ job: 'Website', line: { text: 'Its map' } })
    expect(rowOf(website)).toMatchObject({ line: { text: 'Its website', change: { act: { kind: 'eruv-website' } } } })
  })

  it('the Eruvs job turned off: all Nothing', () => {
    const j = { ...eruvJobs(), runs: { kinds: [], off: ['eruvs'] } } as never
    const got = eruvSources('lm', j, now)
    expect([got.status.job, got.map.job, got.details.job]).toEqual(['Nothing', 'Nothing', 'Nothing'])
  })
})
