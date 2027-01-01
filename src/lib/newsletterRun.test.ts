import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { makeCategory, makeListing } from '@/test/providerFixtures'
import { NEWSLETTER_EVENTS_ONLY_CREATOR, NEWSLETTER_IGNORED_CREATOR, NEWSLETTER_NO_EVENTS_CREATOR, NEWSLETTER_WATCH_CREATOR, NEWSLETTER_WATCH_NAME } from './newsletter'
import type { Watch } from './watches'
import { EMAIL_READ_LIMIT_MS } from './unreadEmail'

// A shul's newsletter, received: who it's from, what it changes, and what
// the watch remembers of it. The AI reader, the calendar and the other
// shuls' check are stood in for; filing the times is the real thing
// (shulTimes.ts, shulWeekFiling.ts).
const m = vi.hoisted(() => ({
  getWatchByUrl: vi.fn(),
  addWatch: vi.fn(),
  listWatches: vi.fn(),
  updateWatch: vi.fn(),
  removeWatch: vi.fn(),
  listEruvimForAdmin: vi.fn(),
  updateEruv: vi.fn(),
  receiveEruvEmail: vi.fn(),
  listApprovedResources: vi.fn(),
  listCategories: vi.fn(),
  readRegular: vi.fn(),
  leaveOut: vi.fn(),
  readMessage: vi.fn(),
  submitListingUpdate: vi.fn(),
  submitListingCreate: vi.fn(),
  eventsContext: vi.fn(),
  upload: vi.fn(),
  notify: vi.fn(),
  reportServerError: vi.fn(),
}))
vi.mock('@/lib/watchStore', () => ({ getWatchByUrl: m.getWatchByUrl, addWatch: m.addWatch, updateWatch: m.updateWatch, removeWatch: m.removeWatch, listWatches: m.listWatches }))
vi.mock('@/lib/eruvStore', () => ({ listEruvimForAdmin: m.listEruvimForAdmin, updateEruv: m.updateEruv }))
vi.mock('@/lib/eruvEmailRun', () => ({ receiveEruvEmail: m.receiveEruvEmail }))
vi.mock('@/lib/resourceStore', () => ({ listApprovedResources: m.listApprovedResources }))
vi.mock('@/lib/categoryStore', () => ({ listCategories: m.listCategories }))
vi.mock('@/lib/scheduleReader', async (orig) => ({ ...(await orig<typeof import('./scheduleReader')>()), readRegular: m.readRegular }))
vi.mock('@/lib/dateZmanim', async (orig) => ({ ...(await orig<typeof import('./dateZmanim')>()), fetchDatesInfo: async () => ({ names: {}, zmanim: {} }) }))
vi.mock('@/lib/heldElsewhere', async (orig) => ({ ...(await orig<typeof import('./heldElsewhere')>()), leaveOutHeldElsewhere: m.leaveOut }))
vi.mock('@/lib/messageReader', async (orig) => ({ ...(await orig<typeof import('./messageReader')>()), readMessage: m.readMessage }))
vi.mock('@/lib/submissionStore', () => ({ submitListingUpdate: m.submitListingUpdate, submitListingCreate: m.submitListingCreate }))
vi.mock('@/lib/eventsRun', async (orig) => ({ ...(await orig<typeof import('./eventsRun')>()), eventsContextFor: m.eventsContext }))
vi.mock('@/lib/email', () => ({ sendSubmissionNotification: m.notify }))
vi.mock('@/lib/serverError', () => ({ reportServerError: m.reportServerError }))
vi.mock('@/lib/supabase/admin', () => ({
  getAdminClient: () => ({ storage: { from: () => ({ upload: m.upload, getPublicUrl: (p: string) => ({ data: { publicUrl: `https://kept/${p}` } }) }) } }),
}))

import { JOB_OFF_CREATOR, jobOffUrl } from './jobOff'
import { readSchedules, resolveDay, weekdayOfDate } from './schedules'
import type { Minyan } from './davening'

const { receiveNewsletter, keepNewSender, emailHash } = await import('./newsletterRun')

const SHUL = '0b6c4c1e-2f55-4a8e-9d57-3b7f0d6f4a21'
const STORE = '5a1f0c2e-7b3d-4e8a-9c6f-1d2e3f4a5b6c'
const shuls = makeCategory({ id: 'synagogue', label: 'Synagogue', detailFields: [{ key: 'minyanim', label: 'Davening Times', type: 'minyanim' }] })
const groceries = makeCategory({ id: 'grocery', label: 'Groceries', detailFields: [{ key: 'website', label: 'Website', type: 'url' }] })
const regular = [
  { id: 'm1', tefillah: 'shacharis', days: ['sat'], time: '9:15am' },
  { id: 'm2', tefillah: 'mincha', days: ['sat'], time: '12:20pm' },
  { id: 'm3', tefillah: 'shacharis', days: ['mon', 'tue', 'wed', 'thu', 'fri'], time: '6:45am' },
]
const shul = makeListing({ id: SHUL, category: 'synagogue', name: 'Mekor Habracha', minyanim: regular, minyanim_schedules: [] })
const store = makeListing({ id: STORE, category: 'grocery', name: 'Spruce Market', website: 'https://old.example' })

const watch: Watch = {
  id: 'w1',
  communityId: 'philly',
  kind: 'website',
  url: 'mailto:info@mekorhabracha.org',
  resourceId: SHUL,
  label: 'Mekor Habracha',
  active: true,
  createdAt: '2026-10-01T00:00:00Z',
  createdBy: NEWSLETTER_WATCH_CREATOR,
  lastRunAt: null,
  lastOkAt: null,
  lastError: null,
  failingSince: null,
  lastFiled: null,
  pageHash: null,
  pageChangedAt: null,
  lastCheck: null,
}
// Sent Sunday morning, Oct 11: its week is Oct 11 – 17, Shabbos Oct 17.
const NOW = '2026-10-11T14:00:00.000Z'
const email = {
  messageId: 'gmail-123',
  from: 'Mekor Habracha <Info@MekorHabracha.org>',
  subject: 'This Shabbos at Mekor',
  date: '2026-10-11T13:00:00.000Z',
  text: 'Shabbos Noach. Shacharis 9:00am, Mincha 12:20pm. Kiddush sponsored by the Cohens.',
  attachment: null,
}
const opts = { apiKey: 'k', communityName: 'Philadelphia', where: { timezone: 'America/New_York', mapCenter: { lat: 39.95, lng: -75.16 } }, now: NOW }

type Time = { tefillah: string; days: string[]; time: string; date?: string }
/** What the AI reads off the newsletter: its times, and that it's the
 *  shul's schedule (every minyan it has) or a time or two it mentions. */
const reading = (times: Time[], more: Record<string, unknown> = {}) => ({
  kind: 'week',
  complete: true,
  shape: 'schedule',
  heading: null,
  season: null,
  title: null,
  startsOn: null,
  from: null,
  to: null,
  times: times.map((t, i) => ({ id: `t${i}`, quote: `${t.tefillah} ${t.time}`, checked: true, ...t })),
  model: 'x',
  ...more,
})
// Shabbos Noach's whole schedule, Shacharis moved to 9:00. Friday night
// is in it: a Shabbos without one isn't the whole of Shabbos (isWhole).
const shabbos = reading([
  { tefillah: 'mincha_maariv', days: ['fri'], time: '6:00pm' },
  { tefillah: 'shacharis', days: ['sat'], time: '9:00am' },
  { tefillah: 'mincha', days: ['sat'], time: '12:20pm' },
])
const nothing = { proposals: [], model: 'x', ms: 0, usage: { input: 0, cachedInput: 0, output: 0 } }

/** What a filing gives the shul on a date, as the listing shows it. */
function on(details: Record<string, unknown>, date: string): string[] {
  const usual = details.minyanim as Minyan[]
  const day = resolveDay(usual, readSchedules(details.minyanim_schedules), { date, weekday: weekdayOfDate(date), yomTov: false, cholHamoed: false, festival: null, name: null })
  const rows = [...day.rows, ...(day.skip ? [] : usual.filter((x) => x.days.includes(weekdayOfDate(date))))]
  return rows.map((x) => `${x.tefillah} ${x.time}`).sort()
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(Date.parse(NOW))
  onTestFinished(() => void vi.useRealTimers())
  m.getWatchByUrl.mockResolvedValue(watch)
  m.listWatches.mockResolvedValue({ available: true, watches: [watch] })
  m.addWatch.mockImplementation(async (_c: string, w: Partial<Watch>) => ({ ...watch, ...w, id: 'new' }))
  m.updateWatch.mockResolvedValue(undefined)
  m.listApprovedResources.mockResolvedValue([shul, store])
  m.listCategories.mockResolvedValue([shuls, groceries])
  m.readRegular.mockResolvedValue(shabbos)
  m.leaveOut.mockImplementation(async (times: unknown[]) => ({ times: [...times], left: [] }))
  m.readMessage.mockResolvedValue(nothing)
  m.submitListingUpdate.mockResolvedValue({ id: 'sub' })
  m.submitListingCreate.mockResolvedValue({ id: 'new-event' })
  m.upload.mockResolvedValue({ error: null })
  m.notify.mockResolvedValue(undefined)
})

describe('receiveNewsletter: who it’s from', () => {
  // Nov 29: the off switch used to work only by leaving a shul out of what
  // the Gmail script was asked to send. The site's own address receives
  // everything, so the switch is read here, where each email arrives.
  it('reads nothing where Minyan times is turned off', async () => {
    m.listWatches.mockResolvedValue({ available: true, watches: [watch, { ...watch, id: 'off', createdBy: JOB_OFF_CREATOR, url: jobOffUrl('newsletters'), active: false }] })
    expect(await receiveNewsletter('philly', email, opts)).toEqual({ status: 'paused' })
    expect(m.readRegular).not.toHaveBeenCalled()
    expect(m.readMessage).not.toHaveBeenCalled()
  })

  // A stranger's email is not a new newsletter here: it adds no row.
  it('leaves a sender no one added alone: adds no watch and reads nothing', async () => {
    m.getWatchByUrl.mockResolvedValue(null)
    expect(await receiveNewsletter('philly', email, opts)).toEqual({ status: 'unknown' })
    expect(m.getWatchByUrl).toHaveBeenCalledWith('philly', 'mailto:info@mekorhabracha.org')
    expect(m.addWatch).not.toHaveBeenCalled()
    expect(m.readRegular).not.toHaveBeenCalled()
    expect(m.readMessage).not.toHaveBeenCalled()
  })

  it('leaves an email from an unlinked sender to wait, a paused one and an ignored one alone', async () => {
    m.getWatchByUrl.mockResolvedValue({ ...watch, resourceId: null, active: false })
    expect(await receiveNewsletter('philly', email, opts)).toEqual({ status: 'unlinked', watchId: 'w1' })
    m.getWatchByUrl.mockResolvedValue({ ...watch, active: false })
    expect(await receiveNewsletter('philly', email, opts)).toEqual({ status: 'paused' })
    m.getWatchByUrl.mockResolvedValue({ ...watch, resourceId: null, active: false, createdBy: NEWSLETTER_IGNORED_CREATOR })
    expect(await receiveNewsletter('philly', email, opts)).toEqual({ status: 'ignored' })
    expect(m.readRegular).not.toHaveBeenCalled()
    expect(m.submitListingUpdate).not.toHaveBeenCalled()
  })

  it('reads the same email once, however many times it’s sent', async () => {
    m.getWatchByUrl.mockResolvedValue({ ...watch, pageHash: emailHash('gmail-123') })
    expect(await receiveNewsletter('philly', email, opts)).toEqual({ status: 'already' })
    expect(m.readRegular).not.toHaveBeenCalled()
  })

  // A mailing list sends each email from whoever posted it: the list's own
  // address is the one a watch can have.
  it('a list’s email is the list’s, whoever posted it', async () => {
    m.getWatchByUrl.mockImplementation(async (_c: string, url: string) => (url === 'mailto:mekor@groups.io' ? { ...watch, url, pageHash: emailHash('gmail-123') } : null))
    expect(await receiveNewsletter('philly', { ...email, from: 'Rabbi Cohen <rabbi=gmail.com@groups.io>', list: 'mekor@groups.io' }, opts)).toEqual({ status: 'already' })
    expect(m.getWatchByUrl).toHaveBeenCalledWith('philly', 'mailto:rabbi=gmail.com@groups.io')
  })

  // Dec 2: JCOR's Chanukah post came with no List-Post to go by and was
  // forwarded. A list's post is addressed to the list.
  it('knows the list by who it was sent to, when no header says', async () => {
    m.getWatchByUrl.mockImplementation(async (_c: string, url: string) => (url === 'mailto:mekor@groups.io' ? { ...watch, url, pageHash: emailHash('gmail-123') } : null))
    expect(await receiveNewsletter('philly', { ...email, from: 'Rabbi Cohen <rabbi=gmail.com@groups.io>', list: null, recipients: ['philly@phillyjewishguide.com', 'mekor@groups.io'] }, opts)).toEqual({ status: 'already' })
  })

  it('has nothing to do with an email without a sender’s address', async () => {
    expect(await receiveNewsletter('philly', { ...email, from: 'Mekor Habracha' }, opts)).toEqual({ status: 'not_newsletter' })
    expect(m.getWatchByUrl).not.toHaveBeenCalled()
  })
})

describe('receiveNewsletter: what it changes', () => {
  it('files the shul’s week as from the shul, and the watch remembers the email', async () => {
    expect(await receiveNewsletter('philly', email, opts)).toEqual({ status: 'read', filed: 1 })
    expect(m.readRegular).toHaveBeenCalledWith({ text: email.text }, expect.anything(), 'Mekor Habracha', { apiKey: 'k', describe: true })
    const [community, target, payload, note, by] = m.submitListingUpdate.mock.calls[0]
    expect([community, target, by]).toEqual(['philly', SHUL, { name: NEWSLETTER_WATCH_NAME }])
    expect(on(payload.details, '2026-10-17')).toEqual(['mincha 12:20pm', 'shacharis 9:00am'])
    // Approved, the shul's date says "Confirmed by Mekor Habracha".
    expect(payload.source).toMatchObject({ readBy: 'ai', from: 'Mekor Habracha’s newsletter', named: 'Mekor Habracha', original: email.text, note: email.subject })
    expect(note).toContain('From Mekor Habracha’s newsletter: “This Shabbos at Mekor” (Oct 11).')
    expect(note).toContain('Their whole schedule for Shabbos')
    expect(m.updateWatch).toHaveBeenCalledWith(
      'philly',
      'w1',
      expect.objectContaining({ lastFiled: 1, lastOkAt: opts.now, failingSince: null, pageHash: emailHash('gmail-123'), pageChangedAt: email.date }),
    )
  })

  // The user, Oct 22: Shul times showed a newsletter's update the old way,
  // not in the box for the times it changes.
  it('files its week as this week’s part, as a website’s reading is', async () => {
    await receiveNewsletter('philly', email, opts)
    const payload = m.submitListingUpdate.mock.calls[0][2]
    expect(payload.source.part).toMatchObject({ part: 'week', field: 'minyanim' })
    expect(payload.source.part.schedules).toHaveLength(1)
  })

  // Item 82, step 4: a newsletter is about its week. Its times went into
  // the usual ones when it didn't name dates (the old path).
  it('never changes the usual times', async () => {
    m.readRegular.mockResolvedValue(
      reading([{ tefillah: 'shacharis', days: ['mon', 'tue', 'wed', 'thu', 'fri'], time: '7:00am' }, ...shabbos.times], { kind: 'schedule' }),
    )
    expect(await receiveNewsletter('philly', email, opts)).toEqual({ status: 'read', filed: 1 })
    const payload = m.submitListingUpdate.mock.calls[0][2]
    expect(payload.details.minyanim).toEqual(regular)
    expect(payload.source.part.part).toBe('week')
    expect(on(payload.details, '2026-10-13')).toEqual(['shacharis 7:00am'])
  })

  // Item 82, step 4: the rule (Nov 19), as the website's weeks have it. A
  // day left out of a schedule kept the times we had (mergeReadWeek).
  it('a day its weekday schedule leaves out has no minyan', async () => {
    m.readRegular.mockResolvedValue(reading([{ tefillah: 'shacharis', days: ['sun', 'mon', 'tue', 'thu', 'fri'], time: '7:00am' }]))
    expect(await receiveNewsletter('philly', email, opts)).toEqual({ status: 'read', filed: 1 })
    const { details } = m.submitListingUpdate.mock.calls[0][2]
    expect(on(details, '2026-10-13')).toEqual(['shacharis 7:00am'])
    expect(on(details, '2026-10-14')).toEqual([])
    // Shabbos, which it didn't give, keeps the usual times.
    expect(on(details, '2026-10-17')).toEqual(['mincha 12:20pm', 'shacharis 9:15am'])
  })

  // A time or two it mentions is checked against the usual times, and
  // takes nothing off.
  it('a time it only mentions takes nothing off', async () => {
    m.readRegular.mockResolvedValue(reading([{ tefillah: 'shacharis', days: ['sat'], time: '9:00am' }], { shape: 'highlight', complete: false }))
    await receiveNewsletter('philly', email, opts)
    for (const [, , payload] of m.submitListingUpdate.mock.calls) expect(on(payload.details, '2026-10-17')).toContain('mincha 12:20pm')
  })

  // Item 82, step 4: its week takes the place of one an earlier newsletter
  // filed for the part, rather than being merged into it day by day.
  it('replaces the week an earlier newsletter filed', async () => {
    const earlier = {
      id: 's-old',
      name: 'Shabbos Noach',
      kind: 'week',
      from: '2026-10-11',
      to: '2026-10-17',
      mode: 'replace',
      whole: true,
      postedAt: '2026-10-09T12:00:00Z',
      minyanim: [
        { id: 'o1', tefillah: 'shacharis', time: '8:30am', on: ['2026-10-17'] },
        { id: 'o2', tefillah: 'maariv', time: '7:00pm', on: ['2026-10-17'] },
      ],
    }
    m.listApprovedResources.mockResolvedValue([{ ...shul, minyanim_schedules: [earlier] }, store])
    expect(await receiveNewsletter('philly', email, opts)).toEqual({ status: 'read', filed: 1 })
    expect(on(m.submitListingUpdate.mock.calls[0][2].details, '2026-10-17')).toEqual(['mincha 12:20pm', 'shacharis 9:00am'])
  })

  it('files a later week’s dated times as that week', async () => {
    m.readRegular.mockResolvedValue(reading([...shabbos.times, { tefillah: 'shacharis', days: ['sat'], date: '2026-10-24', time: '8:45am' }], { namesDates: true }))
    await receiveNewsletter('philly', email, opts)
    const filed = m.submitListingUpdate.mock.calls.map((c) => c[2].details)
    expect(filed.some((d) => on(d, '2026-10-24').includes('shacharis 8:45am'))).toBe(true)
    expect(filed.some((d) => on(d, '2026-10-17').includes('shacharis 9:00am'))).toBe(true)
  })

  it('files nothing when its week is what the shul already has', async () => {
    m.readRegular.mockResolvedValue(reading([{ tefillah: 'shacharis', days: ['sat'], time: '9:15am' }, { tefillah: 'mincha', days: ['sat'], time: '12:20pm' }], { shape: 'highlight', complete: false }))
    expect(await receiveNewsletter('philly', email, opts)).toEqual({ status: 'read', filed: 0 })
  })

  // Mekor's newsletter, Oct 23: "2:00pm Mincha at 1818 Market or Mikveh
  // Israel", Mikveh Israel's own Mincha. The admin is told, once, what was
  // left out, and the check is handed the guide's listings.
  it('says what it left out as another shul’s, once, and hands the check the guide', async () => {
    m.leaveOut.mockImplementation(async (times: unknown[]) => ({ times: [...times], left: ['Left out: Mincha 2:00pm, already on Kahal Kadosh Mikveh Israel'] }))
    expect(await receiveNewsletter('philly', email, opts)).toEqual({ status: 'read', filed: 1 })
    expect(m.submitListingUpdate.mock.calls[0][3]).toContain('Left out: Mincha 2:00pm, already on Kahal Kadosh Mikveh Israel')
    const { others } = m.leaveOut.mock.calls[0][1] as { others: () => Promise<{ id: string }[]> }
    expect((await others()).map((l) => l.id)).toContain(SHUL)
  })

  it('files no times from a newsletter with none', async () => {
    m.readRegular.mockResolvedValue(reading([], { complete: false, shape: 'event' }))
    expect(await receiveNewsletter('philly', email, opts)).toEqual({ status: 'read', filed: 0 })
    expect(m.submitListingUpdate).not.toHaveBeenCalled()
  })

  it('reads the times off its PDF when the words have none, and keeps the PDF for the admin', async () => {
    const pdf = { mime: 'application/pdf', b64: Buffer.from('%PDF').toString('base64') }
    m.readRegular.mockImplementation(async (source: Record<string, string>) => (source.pdf ? shabbos : reading([], { complete: false })))
    expect(await receiveNewsletter('philly', { ...email, attachment: pdf }, opts)).toEqual({ status: 'read', filed: 1 })
    expect(m.readRegular).toHaveBeenCalledWith({ pdf: pdf.b64 }, expect.anything(), 'Mekor Habracha', { apiKey: 'k', describe: true })
    expect(m.upload).toHaveBeenCalledWith(expect.stringMatching(/^newsletter-source\/.+\.pdf$/), expect.any(Buffer), { contentType: 'application/pdf', upsert: false })
    expect(m.submitListingUpdate.mock.calls[0][2].source.photoUrl).toMatch(/^https:\/\/kept\/newsletter-source\//)
  })

  it('files what it says about another place, not as from the shul, and skips what it couldn’t place', async () => {
    m.readRegular.mockResolvedValue(reading([], { complete: false }))
    m.readMessage.mockResolvedValue({
      ...nothing,
      proposals: [
        { kind: 'fields', listingId: STORE, asWritten: 'Spruce Market', ask: null, changes: [{ key: 'website', value: 'https://new.example' }], note: null, quote: 'q', checked: true },
        // A best guess with a question attached: no one is here to answer it.
        {
          kind: 'fields',
          listingId: STORE,
          asWritten: 'the market',
          ask: { question: 'Which?', choices: [{ label: 'Spruce', listingId: STORE }] },
          changes: [{ key: 'website', value: 'https://other.example' }],
          note: null,
          quote: 'q',
          checked: true,
        },
        { kind: 'new_place', category: 'grocery', place: { name: 'New Place' }, items: [], note: null, maybe: [], quote: 'q', checked: true },
      ],
    })
    expect(await receiveNewsletter('philly', email, opts)).toEqual({ status: 'read', filed: 1 })
    expect(m.readMessage).toHaveBeenCalledWith({ text: email.text, images: [] }, expect.anything(), { apiKey: 'k', communityName: 'Philadelphia', about: SHUL, events: true })
    const [, target, payload] = m.submitListingUpdate.mock.calls[0]
    expect(target).toBe(STORE)
    expect(payload.details.website).toBe('https://new.example')
    expect(payload.source.named).toBeUndefined()
  })

  // Dec 7: an event the newsletter announces is filed as a new event,
  // put on by the shul unless it names another place.
  it('files a one-time event it announces as a new event the shul puts on', async () => {
    m.readRegular.mockResolvedValue(reading([], { complete: false }))
    const events = makeCategory({ id: 'events', label: 'Events', hasAddress: true, capabilities: { add: true, edit: true, report: true, directorySearch: true, map: true }, detailFields: [{ key: 'when', label: 'When', type: 'when' }, { key: 'host', label: 'Hosted by', type: 'host' }] })
    m.eventsContext.mockImplementation(async (_c, _cats, listings: { id: string }[], o: { hostId: string; source: string }) => ({
      page: events,
      byId: new Map(listings.map((l) => [l.id, l])),
      sentOn: '2026-10-11',
      today: '2026-10-11',
      onPage: [],
      pending: [],
      hostId: o.hostId,
      source: o.source,
    }))
    m.readMessage.mockResolvedValue({
      ...nothing,
      proposals: [
        { kind: 'new_event', listingId: null, event: { name: 'Sukkah Hop', date: 'Wednesday, October 14', start: '7pm', end: null, address: null, about: null }, quote: 'Sukkah Hop', checked: true },
        { kind: 'new_event', listingId: null, event: { name: 'Shabbos Mincha', date: 'Shabbos', start: null, end: null, address: null, about: null }, quote: 'Mincha', checked: true },
      ],
    })
    expect(await receiveNewsletter('philly', email, opts)).toEqual({ status: 'read', filed: 1 })
    expect(m.eventsContext).toHaveBeenCalledWith({ slug: 'philly', timezone: 'America/New_York' }, expect.anything(), expect.anything(), expect.objectContaining({ sentAt: email.date, hostId: SHUL, source: watch.url }))
    const [community, submission, note] = m.submitListingCreate.mock.calls[0]
    expect(community).toBe('philly')
    expect(submission).toMatchObject({ category: 'events', name: 'Sukkah Hop', details: { when: { date: '2026-10-14' }, host: { id: SHUL, name: 'Mekor Habracha' } }, submittedBy: { name: NEWSLETTER_WATCH_NAME } })
    expect(note).toContain('A new event.')
    expect(m.submitListingCreate).toHaveBeenCalledOnce()
  })

  it('files nothing when a reader fails, and the watch says so: the email is sent again next time', async () => {
    m.readMessage.mockRejectedValue(new Error('Message reader: 500'))
    await expect(receiveNewsletter('philly', email, opts)).rejects.toThrow('Message reader: 500')
    expect(m.submitListingUpdate).not.toHaveBeenCalled()
    const patch = m.updateWatch.mock.calls.at(-1)![2]
    expect(patch).toMatchObject({ failingSince: opts.now, lastError: expect.stringContaining('This Shabbos at Mekor') })
    expect(patch.pageHash).toBeUndefined()
  })
})

// Jan 1: Mekor Habracha's and the Shtiebel's emails both came on Dec 31,
// both reads stopped partway, and nothing on the watch said one had come.
describe('an email is kept as not read until it is', () => {
  let row: Watch
  const unread = () => row.lastCheck?.unreadEmails ?? []
  beforeEach(() => {
    row = { ...watch }
    m.getWatchByUrl.mockImplementation(async () => row)
    m.updateWatch.mockImplementation(async (_c: string, _id: string, patch: Partial<Watch>) => void (row = { ...row, ...patch }))
  })
  const came = { ...email, receivedId: 'em_9' }

  it('is on the watch before the read starts, so a read cut off leaves it there', async () => {
    let during: unknown
    m.readRegular.mockImplementation(async () => ((during = unread()), shabbos))
    await receiveNewsletter('philly', came, opts)
    expect(during).toEqual([expect.objectContaining({ messageId: 'gmail-123', receivedId: 'em_9', at: email.date, tries: 1, error: null })])
    expect(unread()).toEqual([])
    expect(row.pageHash).toBe(emailHash('gmail-123'))
  })

  it('keeps why a read failed, and can be read again', async () => {
    m.readMessage.mockRejectedValueOnce(new Error('Message reader: 500'))
    await expect(receiveNewsletter('philly', came, opts)).rejects.toThrow()
    expect(unread()).toMatchObject([{ error: 'Message reader: 500', tries: 1 }])
    expect(await receiveNewsletter('philly', came, opts)).toEqual({ status: 'read', filed: 1 })
    expect(unread()).toEqual([])
    expect(row.lastError).toBeNull()
  })

  it('stops a read that never ends, says what it was doing, and files nothing if it ends later', async () => {
    vi.useFakeTimers()
    let finish: (r: typeof shabbos) => void = () => {}
    m.readRegular.mockReturnValue(new Promise((done) => (finish = done)))
    const failed = expect(receiveNewsletter('philly', came, opts)).rejects.toThrow('Took too long reading its words')
    await vi.advanceTimersByTimeAsync(EMAIL_READ_LIMIT_MS)
    await failed
    finish(shabbos)
    await vi.advanceTimersByTimeAsync(1000)
    expect(m.submitListingUpdate).not.toHaveBeenCalled()
    expect(unread()).toMatchObject([{ error: 'Took too long reading its words' }])
  })

  it('is marked before anything is filed, so it isn’t filed twice by a retry', async () => {
    let during: unknown
    m.submitListingUpdate.mockImplementation(async () => ((during = unread()[0].filing), { id: 'sub' }))
    await receiveNewsletter('philly', came, opts)
    expect(during).toBe(true)
  })

  it('an older one read late leaves the newer as the last that came', async () => {
    row = { ...row, pageHash: 'newer', pageChangedAt: '2026-10-12T00:00:00.000Z' }
    await receiveNewsletter('philly', came, opts)
    expect(row).toMatchObject({ pageHash: 'newer', pageChangedAt: '2026-10-12T00:00:00.000Z' })
    expect(unread()).toEqual([])
  })

  it('keeps another of its emails that came while this one was read', async () => {
    const other = { messageId: 'b', receivedId: 'em_b', subject: 'B', at: '2026-10-11T13:30:00.000Z', tries: 1, triedAt: NOW, error: null }
    m.readRegular.mockImplementation(async () => {
      row = { ...row, lastCheck: { ...row.lastCheck!, unreadEmails: [...unread(), other] } }
      return shabbos
    })
    await receiveNewsletter('philly', came, opts)
    expect(unread()).toEqual([other])
  })
})

// Dec 7, boards N1-N2b: a newsletter from a sender the guide doesn't have
// waits in To do, one card per sender, showing its latest email.
describe('a sender waiting for its place', () => {
  const stranger = { ...email, receivedId: 'em_1', from: 'Shul Office <ShulOffice@gmail.com>', subject: 'Shabbos Vayeshev' }

  it('is kept as one, with its email, and nothing is read', async () => {
    m.addWatch.mockImplementation(async (_c: string, w: Partial<Watch>) => ({ ...watch, ...w, id: 'new' }))
    expect(await keepNewSender('philly', stranger, NOW)).toEqual({ status: 'waiting', watchId: 'new' })
    expect(m.addWatch).toHaveBeenCalledWith('philly', expect.objectContaining({ url: 'mailto:shuloffice@gmail.com', resourceId: null, label: 'Shul Office', createdBy: NEWSLETTER_WATCH_CREATOR, active: false }))
    expect(m.updateWatch.mock.calls[0][2].lastCheck.email).toEqual({ subject: 'Shabbos Vayeshev', from: stranger.from, at: email.date, receivedId: 'em_1', count: 1, since: email.date })
    expect(m.readRegular).not.toHaveBeenCalled()
    expect(m.readMessage).not.toHaveBeenCalled()
  })

  it('is kept by the list a post came through', async () => {
    await keepNewSender('philly', { ...stranger, list: 'mekor@groups.io' }, NOW)
    expect(m.addWatch.mock.calls[0][1].url).toBe('mailto:mekor@groups.io')
  })

  it('counts a second email on the same card when two arrive at once', async () => {
    const first = { subject: 'Earlier', from: stranger.from, at: '2026-10-10T13:00:00.000Z', receivedId: 'em_0', count: 1, since: '2026-10-10T13:00:00.000Z' }
    m.addWatch.mockResolvedValue(null)
    m.getWatchByUrl.mockResolvedValue({ ...watch, id: 'there', resourceId: null, active: false, lastCheck: { email: first } })
    expect(await keepNewSender('philly', stranger, NOW)).toEqual({ status: 'waiting', watchId: 'there' })
    expect(m.updateWatch.mock.calls[0][2].lastCheck.email).toMatchObject({ subject: 'Shabbos Vayeshev', count: 2, since: first.since })
  })

  it('shows the next email on its card, still unread', async () => {
    const first = { subject: 'Earlier', from: stranger.from, at: '2026-10-10T13:00:00.000Z', receivedId: 'em_0', count: 1, since: '2026-10-10T13:00:00.000Z' }
    m.getWatchByUrl.mockResolvedValue({ ...watch, resourceId: null, active: false, lastCheck: { email: first } })
    expect(await receiveNewsletter('philly', stranger, opts)).toEqual({ status: 'unlinked', watchId: 'w1' })
    expect(m.updateWatch).toHaveBeenCalledWith('philly', 'w1', expect.objectContaining({ lastCheck: expect.objectContaining({ email: expect.objectContaining({ subject: 'Shabbos Vayeshev', count: 2 }) }) }))
    expect(m.readMessage).not.toHaveBeenCalled()
  })
})

// The user, Dec 24: a new sender whose address is at one place's own
// website links itself to that place, and its email is read for it. What
// the email says still waits in To do. Made-up places and senders.
describe('a new sender at a place’s own website', () => {
  const ELM = '3c9a7e10-5d24-4b6f-8a31-2f6e0d9b7c45'
  const elm = makeListing({ id: ELM, category: 'synagogue', name: 'Elm Street Shul', website: 'https://www.elmstreetshul.example/minyanim', minyanim: regular, minyanim_schedules: [] })
  const deli = makeListing({ id: STORE, category: 'grocery', name: 'Pine Deli', website: 'https://pinedeli.example' })
  const SERVER = 'receive.forge.rmta.net'
  const sent = (domain: string) => ({ auth: `${SERVER}; dkim=pass header.d=${domain}; spf=pass smtp.mailfrom=bounces.mailer.example`, authServers: [SERVER] })
  const fromElm = { ...email, messageId: 'elm-1', receivedId: 'em_9', from: 'Elm Street Shul <Office@ElmStreetShul.example>', subject: 'Shabbos at Elm Street', ...sent('elmstreetshul.example') }
  const reading = { apiKey: 'k', communityName: 'Riverton', where: opts.where }
  const waiting = (more: Partial<Watch> = {}): Watch => ({ ...watch, id: 'elm-w', url: 'mailto:office@elmstreetshul.example', resourceId: null, active: false, label: 'Elm Street Shul', ...more })
  /** The watch table, one row: what a link, a read and a card leave on it. */
  let row: Watch | null
  const links = () => m.updateWatch.mock.calls.filter((c) => 'resourceId' in c[2]).map((c) => c[2])

  beforeEach(() => {
    row = null
    m.listApprovedResources.mockResolvedValue([elm, deli])
    m.getWatchByUrl.mockImplementation(async (_c: string, url: string) => (row && row.url === url ? row : null))
    m.addWatch.mockImplementation(async (_c: string, w: Partial<Watch>) => (row = { ...watch, lastCheck: null, ...w, id: 'elm-w' } as Watch))
    m.updateWatch.mockImplementation(async (_c: string, _id: string, patch: Partial<Watch>) => void (row = row && { ...row, ...patch }))
    m.listWatches.mockImplementation(async () => ({ available: true, watches: row ? [row] : [] }))
  })

  it('links itself to that place, and its first email is read for it, with no question in To do', async () => {
    expect(await keepNewSender('riverton', fromElm, NOW, reading)).toEqual({ status: 'read', filed: 1 })
    expect(links()).toEqual([{ resourceId: ELM, active: true }])
    expect(row).toMatchObject({ resourceId: ELM, active: true, createdBy: NEWSLETTER_WATCH_CREATOR, pageHash: emailHash('elm-1') })
    const { isWaitingSender, placeNewsletters } = await import('./newsletter')
    expect(isWaitingSender(row!)).toBe(false)
    // On the place like one an admin linked: its rows name it, and stop it.
    expect(placeNewsletters([row!]).get(ELM)).toEqual([expect.objectContaining({ id: 'elm-w', url: 'mailto:office@elmstreetshul.example', active: true })])
  })

  it('files what the email says for an admin to approve, as a linked sender’s is', async () => {
    await keepNewSender('riverton', fromElm, NOW, reading)
    expect(m.submitListingUpdate).toHaveBeenCalledTimes(1)
    const [, listingId, submission, , by] = m.submitListingUpdate.mock.calls[0]
    expect(listingId).toBe(ELM)
    expect(submission.source).toMatchObject({ readBy: 'ai', from: 'Elm Street Shul’s newsletter', named: 'Elm Street Shul' })
    expect(by).toEqual({ name: NEWSLETTER_WATCH_NAME })
  })

  it('links a sender already waiting in To do when its next email comes', async () => {
    row = waiting({ lastCheck: { email: { subject: 'Earlier', from: fromElm.from, at: '2026-10-04T13:00:00.000Z', receivedId: 'em_0', count: 1, since: '2026-10-04T13:00:00.000Z' } } as Watch['lastCheck'] })
    expect(await receiveNewsletter('riverton', fromElm, opts)).toEqual({ status: 'read', filed: 1 })
    expect(links()).toEqual([{ resourceId: ELM, active: true }])
  })

  it('waits in To do, unread, at a mail provider’s address', async () => {
    const gmail = { ...fromElm, from: 'Elm Street Shul <elmstreetshul@gmail.com>', ...sent('gmail.com') }
    m.listApprovedResources.mockResolvedValue([{ ...elm, website: 'https://gmail.com' }, deli])
    expect(await keepNewSender('riverton', gmail, NOW, reading)).toEqual({ status: 'waiting', watchId: 'elm-w' })
    expect(links()).toEqual([])
    expect(m.submitListingUpdate).not.toHaveBeenCalled()
    expect(row!.lastCheck?.email).toMatchObject({ subject: 'Shabbos at Elm Street', count: 1 })
  })

  it('waits when the address is only under the website’s domain', async () => {
    const mail = { ...fromElm, from: 'Elm Street Shul <news@mail.elmstreetshul.example>', ...sent('mail.elmstreetshul.example') }
    expect(await keepNewSender('riverton', mail, NOW, reading)).toEqual({ status: 'waiting', watchId: 'elm-w' })
    expect(links()).toEqual([])
  })

  it('waits when two places share the site, or none has it', async () => {
    m.listApprovedResources.mockResolvedValue([elm, { ...deli, website: 'elmstreetshul.example/kiddush' }])
    expect(await keepNewSender('riverton', fromElm, NOW, reading)).toEqual({ status: 'waiting', watchId: 'elm-w' })
    row = null
    m.listApprovedResources.mockResolvedValue([{ ...elm, website: 'https://mapleshul.example' }, deli])
    expect(await keepNewSender('riverton', fromElm, NOW, reading)).toEqual({ status: 'waiting', watchId: 'elm-w' })
    expect(links()).toEqual([])
    expect(m.readRegular).not.toHaveBeenCalled()
  })

  it('waits when the receiving server didn’t find that site sent it: a From line is only words', async () => {
    expect(await keepNewSender('riverton', { ...fromElm, ...sent('mailer.example') }, NOW, reading)).toEqual({ status: 'waiting', watchId: 'elm-w' })
    row = null
    expect(await keepNewSender('riverton', { ...fromElm, auth: null }, NOW, reading)).toEqual({ status: 'waiting', watchId: 'elm-w' })
    row = null
    expect(await keepNewSender('riverton', { ...fromElm, authServers: ['mx.elsewhere.example'] }, NOW, reading)).toEqual({ status: 'waiting', watchId: 'elm-w' })
    expect(links()).toEqual([])
  })

  it('links to any kind of place: a store’s newsletter, to the store', async () => {
    const fromDeli = { ...fromElm, messageId: 'deli-1', from: 'Pine Deli <hello@pinedeli.example>', ...sent('pinedeli.example') }
    expect(await keepNewSender('riverton', fromDeli, NOW, reading)).toMatchObject({ status: 'read' })
    expect(links()).toEqual([{ resourceId: STORE, active: true }])
  })

  // The user, Dec 24: "eruv should do it like any other category". A
  // place with a Status field takes its sender as where its status comes
  // from, as "Link it" on its listing does, and this email is read for it.
  describe('of a place with a Status field', () => {
    const boundaries = makeCategory({ id: 'boundary', label: 'Boundaries', detailFields: [{ key: 'state', label: 'Status', type: 'eruvStatus' }, { key: 'website', label: 'Website', type: 'url' }] })
    const RIVER = '9e4b2d7a-1c35-4f80-b6a9-5d3c2e1f0a98'
    const river = makeListing({ id: RIVER, category: 'boundary', name: 'Riverton Eruv', website: 'https://rivertoneruv.example' })
    const fromRiver = { ...fromElm, messageId: 'river-1', from: 'Riverton Eruv <status@rivertoneruv.example>', subject: 'The eruv is up', ...sent('rivertoneruv.example') }
    const eruv = (more: Record<string, unknown> = {}) => ({ id: RIVER, name: 'Riverton Eruv', statusUrl: null, statusEmail: null, ...more })
    beforeEach(() => {
      m.listCategories.mockResolvedValue([shuls, groceries, boundaries])
      m.listApprovedResources.mockResolvedValue([elm, deli, river])
      m.listEruvimForAdmin.mockResolvedValue({ eruvim: [eruv()], available: true })
      m.receiveEruvEmail.mockResolvedValue({ status: 'eruv', eruv: RIVER, read: 'up' })
    })

    it('becomes where its status comes from, and its email is read for the status', async () => {
      expect(await keepNewSender('riverton', fromRiver, NOW, reading)).toEqual({ status: 'eruv', eruv: RIVER, read: 'up' })
      expect(m.updateEruv).toHaveBeenCalledWith('riverton', RIVER, { statusEmail: 'status@rivertoneruv.example' }, expect.objectContaining({ id: RIVER }))
      expect(m.removeWatch).toHaveBeenCalledWith('riverton', 'elm-w')
      expect(m.receiveEruvEmail).toHaveBeenCalledWith('riverton', fromRiver, { timezone: 'America/New_York', now: NOW })
      // Never a newsletter of the place: nothing is read by the AI or filed.
      expect(links()).toEqual([])
      expect(m.readMessage).not.toHaveBeenCalled()
      expect(m.submitListingUpdate).not.toHaveBeenCalled()
    })

    it('links one already waiting when its next email comes', async () => {
      row = waiting({ url: 'mailto:status@rivertoneruv.example' })
      expect(await receiveNewsletter('riverton', fromRiver, opts)).toEqual({ status: 'eruv', eruv: RIVER, read: 'up' })
      expect(m.updateEruv).toHaveBeenCalledTimes(1)
    })

    it('waits when something gives its status already, a page or another address', async () => {
      for (const has of [{ statusUrl: 'https://rivertoneruv.example/status' }, { statusEmail: 'alerts@lists.example' }]) {
        row = null
        m.listEruvimForAdmin.mockResolvedValue({ eruvim: [eruv(has)], available: true })
        expect(await keepNewSender('riverton', fromRiver, NOW, reading)).toEqual({ status: 'waiting', watchId: 'elm-w' })
      }
      expect(m.updateEruv).not.toHaveBeenCalled()
      expect(m.removeWatch).not.toHaveBeenCalled()
    })

    it('waits by the same rules: a mail provider’s address, an unproven sender, one an admin answered about', async () => {
      expect(await keepNewSender('riverton', { ...fromRiver, from: 'Riverton Eruv <rivertoneruv@gmail.com>', ...sent('gmail.com') }, NOW, reading)).toMatchObject({ status: 'waiting' })
      row = null
      expect(await keepNewSender('riverton', { ...fromRiver, auth: null }, NOW, reading)).toMatchObject({ status: 'waiting' })
      row = waiting({ url: 'mailto:status@rivertoneruv.example', lastCheck: { answered: true } as Watch['lastCheck'] })
      expect(await receiveNewsletter('riverton', fromRiver, opts)).toMatchObject({ status: 'unlinked' })
      expect(m.updateEruv).not.toHaveBeenCalled()
    })
  })

  it('never links a sender an admin answered about: a place, events only, neither, or one taken off', async () => {
    const answered: [Partial<Watch>, string][] = [
      [{ resourceId: STORE, active: false }, 'paused'],
      [{ createdBy: NEWSLETTER_EVENTS_ONLY_CREATOR, active: false }, 'paused'],
      [{ createdBy: NEWSLETTER_IGNORED_CREATOR }, 'ignored'],
      [{ lastCheck: { answered: true } as Watch['lastCheck'] }, 'unlinked'],
    ]
    for (const [more, status] of answered) {
      row = waiting(more)
      expect((await receiveNewsletter('riverton', fromElm, opts)).status).toBe(status)
      expect(links()).toEqual([])
    }
    // Asked about again in To do, still marked.
    expect(row!.lastCheck).toMatchObject({ answered: true, email: { subject: 'Shabbos at Elm Street' } })
    expect(m.submitListingUpdate).not.toHaveBeenCalled()
  })
})

// Board N2b: "No place, events only". Board N6d: the Events watch's ✕ on a
// shul's newsletter stops its events and nothing else.
describe('a newsletter read for events', () => {
  const eventsPage = makeCategory({ id: 'events', label: 'Events', hasAddress: true, capabilities: { add: true, edit: true, report: true, directorySearch: true, map: true }, detailFields: [{ key: 'when', label: 'When', type: 'when' }, { key: 'host', label: 'Hosted by', type: 'host' }] })
  const sukkahHop = { kind: 'new_event', listingId: null, event: { name: 'Sukkah Hop', date: 'Wednesday, October 14', start: '7pm', end: null, address: null, about: null }, quote: 'Sukkah Hop', checked: true }
  beforeEach(() => {
    m.eventsContext.mockImplementation(async (_c, _cats, listings: { id: string }[], o: { hostId: string | null; source: string }) => ({
      page: eventsPage,
      byId: new Map(listings.map((l) => [l.id, l])),
      sentOn: '2026-10-11',
      today: '2026-10-11',
      onPage: [],
      pending: [],
      hostId: o.hostId,
      source: o.source,
    }))
    m.readMessage.mockResolvedValue({ ...nothing, proposals: [sukkahHop] })
  })

  it('files only its events when it has no place, and reads no times', async () => {
    const eventsOnly = { ...watch, resourceId: null, label: 'Tribe 12', url: 'mailto:hello@tribe12.org', createdBy: NEWSLETTER_EVENTS_ONLY_CREATOR }
    m.getWatchByUrl.mockResolvedValue(eventsOnly)
    expect(await receiveNewsletter('philly', email, opts)).toEqual({ status: 'read', filed: 1 })
    expect(m.readRegular).not.toHaveBeenCalled()
    expect(m.readMessage).toHaveBeenCalledWith(expect.anything(), expect.anything(), { apiKey: 'k', communityName: 'Philadelphia', events: true })
    expect(m.eventsContext).toHaveBeenCalledWith(expect.anything(), expect.anything(), expect.anything(), expect.objectContaining({ hostId: null }))
    expect(m.submitListingCreate.mock.calls[0][1]).toMatchObject({ name: 'Sukkah Hop' })
    expect(m.submitListingUpdate).not.toHaveBeenCalled()
  })

  it('goes by the Events switch, not Minyan times', async () => {
    const eventsOnly = { ...watch, resourceId: null, createdBy: NEWSLETTER_EVENTS_ONLY_CREATOR }
    m.getWatchByUrl.mockResolvedValue(eventsOnly)
    const off = (job: 'events' | 'newsletters') => ({ ...watch, id: job, createdBy: JOB_OFF_CREATOR, url: jobOffUrl(job), active: false })
    m.listWatches.mockResolvedValue({ available: true, watches: [off('newsletters')] })
    expect(await receiveNewsletter('philly', email, opts)).toEqual({ status: 'read', filed: 1 })
    m.listWatches.mockResolvedValue({ available: true, watches: [off('events')] })
    expect(await receiveNewsletter('philly', { ...email, messageId: 'other' }, opts)).toEqual({ status: 'paused' })
  })

  it('still keeps its shul current with its events turned off, and files no event', async () => {
    m.getWatchByUrl.mockResolvedValue({ ...watch, createdBy: NEWSLETTER_NO_EVENTS_CREATOR })
    expect(await receiveNewsletter('philly', email, opts)).toEqual({ status: 'read', filed: 1 })
    expect(m.submitListingUpdate.mock.calls[0][1]).toBe(SHUL)
    expect(m.readMessage).toHaveBeenCalledWith(expect.anything(), expect.anything(), expect.objectContaining({ about: SHUL, events: false }))
    expect(m.submitListingCreate).not.toHaveBeenCalled()
  })
})

// Dec 3, the user: what arrives on its own is emailed as it arrives, as a
// person's suggestion is; only what the scheduled checks find waits for the
// morning email. A newsletter arrives on its own.
describe('receiveNewsletter: telling the admins', () => {
  it('emails the admins each suggestion as it’s filed, when it came in by email', async () => {
    expect(await receiveNewsletter('philly', email, { ...opts, tellAdmins: true })).toEqual({ status: 'read', filed: 1 })
    expect(m.notify).toHaveBeenCalledTimes(1)
    expect(m.notify).toHaveBeenCalledWith({ id: 'sub' })
  })

  it('emails no one for an admin’s own Read now', async () => {
    await receiveNewsletter('philly', email, opts)
    expect(m.submitListingUpdate).toHaveBeenCalled()
    expect(m.notify).not.toHaveBeenCalled()
  })

  it('emails no one when it files nothing, or has been read before', async () => {
    m.readRegular.mockResolvedValue(reading([]))
    expect(await receiveNewsletter('philly', email, { ...opts, tellAdmins: true })).toMatchObject({ status: 'read', filed: 0 })
    m.getWatchByUrl.mockResolvedValue({ ...watch, pageHash: emailHash(email.messageId) })
    expect(await receiveNewsletter('philly', email, { ...opts, tellAdmins: true })).toEqual({ status: 'already' })
    expect(m.notify).not.toHaveBeenCalled()
  })

  it('still counts the email read when the admin email fails', async () => {
    m.notify.mockRejectedValue(new Error('Resend down'))
    expect(await receiveNewsletter('philly', email, { ...opts, tellAdmins: true })).toEqual({ status: 'read', filed: 1 })
    expect(m.reportServerError).toHaveBeenCalled()
    expect(m.updateWatch).toHaveBeenCalledWith('philly', 'w1', expect.objectContaining({ pageHash: emailHash('gmail-123') }))
  })
})
