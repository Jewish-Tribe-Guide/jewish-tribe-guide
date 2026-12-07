import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdminEruv } from './eruvStore'

// An email from an eruv's sender, received: its status saved at once, as a
// page read is, and nothing done twice.
const m = vi.hoisted(() => ({ listEmailedEruvim: vi.fn(), saveEmailRead: vi.fn(), reportServerError: vi.fn(), listWatches: vi.fn() }))
vi.mock('@/lib/eruvStore', () => ({ listEmailedEruvim: m.listEmailedEruvim, saveEmailRead: m.saveEmailRead }))
vi.mock('@/lib/watchStore', () => ({ listWatches: m.listWatches }))
vi.mock('@/lib/serverError', () => ({ reportServerError: m.reportServerError }))

const { receiveEruvEmail } = await import('./eruvEmailRun')
const { JOB_OFF_CREATOR, jobOffUrl } = await import('./jobOff')

const TZ = 'America/New_York'
const NE = {
  id: 'northeast',
  name: 'Northeast Eruv',
  statusUrl: null,
  statusEmail: 'jcor-ne-philadelphia@groups.io',
  statusEmailKept: null,
  statusCheckedAt: '2026-10-02T17:00:00.000Z',
  statusErrorAt: null,
  category: 'eruv',
} as unknown as AdminEruv
const email = (over: Record<string, unknown> = {}) => ({
  messageId: 'g1',
  from: 'JCOR NE <JCOR-NE-Philadelphia@groups.io>',
  subject: '[JCOR-NE] The Eruv is UP',
  date: '2026-10-09T17:30:00.000Z',
  text: 'Good Shabbos.',
  attachment: null,
  // Gmail's check of who sent it, as it writes it for groups.io.
  auth: 'mx.google.com; dkim=pass header.i=@groups.io header.s=20240830; spf=pass smtp.mailfrom="bounce+1@groups.io"; dmarc=pass (p=NONE) header.from=groups.io',
  ...over,
})

beforeEach(() => {
  vi.resetAllMocks()
  m.listEmailedEruvim.mockResolvedValue([NE])
  m.saveEmailRead.mockResolvedValue(undefined)
  m.listWatches.mockResolvedValue({ watches: [] })
})

describe('receiveEruvEmail', () => {
  // Its switch: the Eruv watch on Watches (Dec 2: a page has none). It
  // used to change nothing for an email.
  it('is taken in and not read while the Eruv watch is off on Watches', async () => {
    m.listWatches.mockResolvedValue({ watches: [{ createdBy: JOB_OFF_CREATOR, url: jobOffUrl('eruvs') }] })
    expect(await receiveEruvEmail('philly', email(), { timezone: TZ })).toEqual({ status: 'eruv', eruv: 'northeast', read: 'off' })
    expect(m.saveEmailRead).not.toHaveBeenCalled()
  })

  it('is read with the newsletters watch off', async () => {
    m.listWatches.mockResolvedValue({ watches: [{ createdBy: JOB_OFF_CREATOR, url: jobOffUrl('newsletters') }] })
    expect((await receiveEruvEmail('philly', email(), { timezone: TZ }))?.read).toBe('up')
  })

  it('saves an up or down at once, dated by the email, and clears any kept email', async () => {
    expect(await receiveEruvEmail('philly', email(), { timezone: TZ })).toEqual({ status: 'eruv', eruv: 'northeast', read: 'up' })
    expect(m.saveEmailRead).toHaveBeenCalledWith('philly', 'northeast', { ok: true, status: 'up', words: 'The Eruv is UP.', postedOn: '2026-10-09', at: '2026-10-09T17:30:00.000Z' }, null)
  })

  // groups.io sends each email from whoever posted it (the user, Oct 19):
  // the list it came through is the eruv's.
  it('takes an email that came through its list, whoever posted it', async () => {
    const posted = email({ from: 'Moshe Levi via groups.io <mlevi=gmail.com@groups.io>', list: 'jcor-ne-philadelphia@groups.io' })
    expect(await receiveEruvEmail('philly', posted, { timezone: TZ })).toEqual({ status: 'eruv', eruv: 'northeast', read: 'up' })
    expect(await receiveEruvEmail('philly', { ...posted, list: null }, { timezone: TZ })).toBeNull()
  })

  // Dec 7, the security review: To and Cc are written by whoever sends
  // the email, and the check of who sent it is by domain only (emailAuth),
  // so anyone posting through a groups.io list of their own, signed by
  // groups.io, could Cc the eruv's list and set its status. Only From and
  // the list's own headers, which groups.io writes, say whose it is. (The
  // Dec 2 JCOR post without them is read from the original's headers
  // since Dec 3: withOriginalHeaders.)
  it('isn’t taken for the eruv’s by who it was sent to', async () => {
    const forged = email({ from: 'Someone <someone@groups.io>', list: 'someones-own-group@groups.io', recipients: ['jcor-ne-philadelphia@groups.io'], text: 'The Eruv is DOWN.' })
    expect(await receiveEruvEmail('philly', forged, { timezone: TZ })).toBeNull()
    expect(await receiveEruvEmail('philly', { ...forged, list: null }, { timezone: TZ })).toBeNull()
    expect(m.saveEmailRead).not.toHaveBeenCalled()
  })

  // Its From and List-Post are only words in the email (the health sweep,
  // Nov 20): an email written to look like the eruv's isn't read.
  it('an email Gmail didn’t find came from the eruv’s address isn’t read', async () => {
    const spoofed = email({ auth: 'mx.google.com; dkim=pass header.i=@spoofer.example; spf=pass smtp.mailfrom=x@spoofer.example; dmarc=fail header.from=groups.io' })
    expect(await receiveEruvEmail('philly', spoofed, { timezone: TZ })).toEqual({ status: 'eruv', eruv: 'northeast', read: 'unverified' })
    const listed = email({ from: 'Someone <someone@spoofer.example>', list: 'jcor-ne-philadelphia@groups.io', auth: 'mx.google.com; dkim=pass header.i=@spoofer.example; dmarc=pass header.from=spoofer.example' })
    expect(await receiveEruvEmail('philly', listed, { timezone: TZ })).toMatchObject({ read: 'unverified' })
    expect(m.saveEmailRead).not.toHaveBeenCalled()
    expect(m.reportServerError).toHaveBeenCalledTimes(2)
  })

  // A script copied before Nov 20 sends no header, and nothing then vouches
  // for the sender: not read (the user, Nov 21), and Sentry says so.
  it('with no check from Gmail to go by, doesn’t read it, and says so', async () => {
    for (const auth of [undefined, null, '', '  ']) {
      expect(await receiveEruvEmail('philly', email({ auth }), { timezone: TZ })).toMatchObject({ read: 'unverified' })
    }
    expect(m.saveEmailRead).not.toHaveBeenCalled()
    expect(m.reportServerError).toHaveBeenCalledWith(expect.stringContaining('no Authentication-Results'))
  })

  it('is not for it when the sender is no eruv’s: the newsletter reader takes it', async () => {
    expect(await receiveEruvEmail('philly', email({ from: 'Mekor <info@mekor.org>' }), { timezone: TZ })).toBeNull()
    expect(m.saveEmailRead).not.toHaveBeenCalled()
  })

  it('an email no newer than what it shows changes nothing', async () => {
    expect(await receiveEruvEmail('philly', email({ date: '2026-10-01T12:00:00.000Z' }), { timezone: TZ })).toMatchObject({ read: 'already' })
    m.listEmailedEruvim.mockResolvedValue([{ ...NE, statusEmailKept: { messageId: 'g1', subject: 'x', sentAt: '2026-10-09T17:30:00.000Z', text: '', words: null } }])
    expect(await receiveEruvEmail('philly', email(), { timezone: TZ })).toMatchObject({ read: 'already' })
    expect(m.saveEmailRead).not.toHaveBeenCalled()
  })

  it('unclear: the status marked unreadable and the email kept; neither: only kept', async () => {
    await receiveEruvEmail('philly', email({ subject: 'Update', text: 'The eruv is up. The eruv is down on Castor.' }), { timezone: TZ })
    expect(m.saveEmailRead.mock.calls[0][2]).toMatchObject({ ok: false })
    expect(m.saveEmailRead.mock.calls[0][3]).toMatchObject({ messageId: 'g1', subject: 'Update' })
    await receiveEruvEmail('philly', email({ subject: 'Eruv dinner', text: 'Thank our volunteers.' }), { timezone: TZ })
    expect(m.saveEmailRead.mock.calls[1][2]).toBeNull()
    expect(m.saveEmailRead.mock.calls[1][3]).toMatchObject({ subject: 'Eruv dinner' })
  })
})
