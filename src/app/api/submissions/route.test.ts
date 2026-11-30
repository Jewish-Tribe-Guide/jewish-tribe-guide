import { beforeEach, describe, expect, it, vi } from 'vitest'

// Everything the route reaches outside itself is mocked; the pure helpers it
// leans on (honeypot, size limits, URL normalisation, capabilities) are real,
// so these tests describe the route's actual decisions rather than a mock's.
const m = vi.hoisted(() => ({
  enforceRateLimit: vi.fn(),
  verifyTurnstile: vi.fn(),
  resolveCommunity: vi.fn(),
  getResourceById: vi.fn(),
  getCategoryById: vi.fn(),
  listCategories: vi.fn(async () => [] as unknown[]),
  validateSubmission: vi.fn(),
  hasListingChanged: vi.fn(),
  submitListingCreate: vi.fn(),
  submitListingUpdate: vi.fn(),
  submitListingDelete: vi.fn(),
  submitEruvUpdate: vi.fn(),
  submitEruvCreate: vi.fn(),
  listEruvim: vi.fn(),
  listEruvimForAdmin: vi.fn(),
  sendSubmissionNotification: vi.fn(),
  sendSubmissionConfirmation: vi.fn(),
  after: vi.fn(),
  contributions: { add: true, edit: true, report: true },
}))

vi.mock('@/lib/rateLimit', () => ({ enforceRateLimit: m.enforceRateLimit, clientIp: () => '1.2.3.4' }))
vi.mock('@/lib/turnstile', () => ({ verifyTurnstile: m.verifyTurnstile }))
vi.mock('@/lib/communityStore', () => ({
  resolveCommunity: m.resolveCommunity,
  communitySlugFromRequest: (r: Request) => new URL(r.url).searchParams.get('community'),
}))
vi.mock('@/lib/resourceStore', () => ({ getResourceById: m.getResourceById, validateSubmission: m.validateSubmission }))
vi.mock('@/lib/categoryStore', () => ({ getCategoryById: m.getCategoryById, listCategories: m.listCategories }))
vi.mock('@/lib/listingDiff', () => ({ hasListingChanged: m.hasListingChanged }))
vi.mock('@/lib/submissionStore', () => ({
  submitListingCreate: m.submitListingCreate,
  submitListingUpdate: m.submitListingUpdate,
  submitListingDelete: m.submitListingDelete,
  submitEruvUpdate: m.submitEruvUpdate,
  submitEruvCreate: m.submitEruvCreate,
}))
vi.mock('@/lib/eruvStore', () => ({ listEruvim: m.listEruvim, listEruvimForAdmin: m.listEruvimForAdmin }))
vi.mock('@/lib/email', () => ({ sendSubmissionNotification: m.sendSubmissionNotification }))
vi.mock('@/lib/confirmationEmail', () => ({ sendSubmissionConfirmation: m.sendSubmissionConfirmation }))
vi.mock('next/server', () => ({ after: m.after }))
vi.mock('@/lib/uiConfig', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/uiConfig')>()
  return { ...actual, ui: { contributions: m.contributions }, contributionsFor: (own: unknown) => actual.contributionsFor(own, m.contributions) }
})

import { SYNC_INTERNAL_FIELDS } from '@/lib/syncFields'

const { POST } = await import('./route')

const post = (body: unknown, query = '') =>
  POST(new Request(`http://x/api/submissions${query}`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }))

const listing = { name: 'Shul', category: 'synagogue', address: '1 Main St' }
const eruv = {
  id: 'center-city', name: 'Center City Eruv', covers: 'Center City.', website: 'https://www.centercityeruv.com/', hotline: null, alertsUrl: null,
  statusUrl: null, statusDated: false, status: null, statusWords: null, statusPostedOn: null, statusCheckedAt: null, statusErrorAt: null, statusError: null,
}

beforeEach(() => {
  vi.resetAllMocks()
  m.contributions.add = m.contributions.edit = m.contributions.report = true
  m.enforceRateLimit.mockResolvedValue(null)
  m.verifyTurnstile.mockResolvedValue(true)
  m.resolveCommunity.mockResolvedValue({ slug: 'philly' })
  m.getResourceById.mockResolvedValue({ id: 'r1', category: 'synagogue' })
  m.getCategoryById.mockResolvedValue({ id: 'synagogue', detailFields: [], capabilities: undefined })
  m.listCategories.mockResolvedValue([{ id: 'synagogue' }])
  m.validateSubmission.mockReturnValue([])
  m.hasListingChanged.mockReturnValue(true)
  m.submitListingCreate.mockResolvedValue({ id: 's1' })
  m.submitListingUpdate.mockResolvedValue({ id: 's2' })
  m.submitListingDelete.mockResolvedValue({ id: 's3' })
  m.submitEruvUpdate.mockResolvedValue({ id: 's4' })
  m.listEruvim.mockResolvedValue({ available: true, eruvim: [eruv] })
  m.listEruvimForAdmin.mockResolvedValue({ available: true, eruvim: [eruv, { ...eruv, id: 'old-york-road', name: 'Old York Road Eruv', active: false }] })
  m.submitEruvCreate.mockResolvedValue({ id: 's5' })
  m.sendSubmissionNotification.mockResolvedValue(undefined)
  m.sendSubmissionConfirmation.mockResolvedValue(undefined)
})

const nothingStored = () => {
  expect(m.submitListingCreate).not.toHaveBeenCalled()
  expect(m.submitListingUpdate).not.toHaveBeenCalled()
  expect(m.submitListingDelete).not.toHaveBeenCalled()
}

describe('POST /api/submissions — refusals before anything is stored', () => {
  it('returns the rate limiter’s response untouched', async () => {
    m.enforceRateLimit.mockResolvedValue(new Response('slow', { status: 429 }))
    expect((await post({ operation: 'create', payload: listing })).status).toBe(429)
    expect(m.verifyTurnstile).not.toHaveBeenCalled()
    nothingStored()
  })

  it('400s on a body that is not JSON', async () => {
    expect((await post('{nope')).status).toBe(400)
    nothingStored()
  })

  it('413s on an oversized body', async () => {
    const res = await post({ operation: 'create', payload: { ...listing, name: 'x'.repeat(100_000) } })
    expect(res.status).toBe(413)
    nothingStored()
  })

  it('pretends to accept a honeypot hit but stores and verifies nothing', async () => {
    const res = await post({ operation: 'create', payload: listing, company: 'spam inc' })
    expect(await res.json()).toEqual({ ok: true, id: 'ok' })
    expect(m.verifyTurnstile).not.toHaveBeenCalled()
    nothingStored()
  })

  it('403s with code "turnstile" when verification fails, so the client knows a retry can help', async () => {
    m.verifyTurnstile.mockResolvedValue(false)
    const res = await post({ operation: 'create', payload: listing })
    expect(res.status).toBe(403)
    expect((await res.json()).code).toBe('turnstile')
    nothingStored()
  })

  it('refuses category suggestions outright', async () => {
    const res = await post({ operation: 'create', targetType: 'category', payload: listing })
    expect(res.status).toBe(403)
    expect((await res.json()).code).toBeUndefined()
    nothingStored()
  })

  it.each([
    ['create', 'add'],
    ['update', 'edit'],
    ['delete', 'report'],
  ] as const)('403s a %s when the community has turned %s off', async (operation, flag) => {
    m.contributions[flag] = false
    const res = await post({ operation, targetId: 'r1', payload: listing })
    expect(res.status).toBe(403)
    nothingStored()
  })

  // Nov 18 review, item 33: the community's own switch (its row's `ui`) was
  // read by nothing, so only the whole deployment's could turn one off.
  it.each([
    ['create', 'add'],
    ['update', 'edit'],
    ['delete', 'report'],
  ] as const)('403s a %s when this community alone has turned %s off', async (operation, flag) => {
    m.resolveCommunity.mockResolvedValue({ slug: 'ues', ui: { contributions: { [flag]: false } } })
    const res = await post({ operation, targetId: 'r1', payload: listing })
    expect(res.status).toBe(403)
    nothingStored()
  })

  it('400s on an unknown operation', async () => {
    expect((await post({ operation: 'nuke', payload: listing })).status).toBe(400)
    nothingStored()
  })

  it.each(['update', 'delete'])('400s a %s with no target id', async (operation) => {
    expect((await post({ operation, payload: listing })).status).toBe(400)
    nothingStored()
  })

  it.each(['create', 'update'])('400s a %s with no listing details', async (operation) => {
    expect((await post({ operation, targetId: 'r1' })).status).toBe(400)
    nothingStored()
  })

  it('404s an edit aimed at a listing that is not in this community', async () => {
    m.resolveCommunity.mockResolvedValue({ slug: 'ues' })
    m.getResourceById.mockResolvedValue(null)
    const res = await post({ operation: 'update', targetId: 'other-community-id', payload: listing }, '?community=ues')
    expect(res.status).toBe(404)
    // The lookup is scoped to the community the request was made for.
    expect(m.getResourceById).toHaveBeenCalledWith('other-community-id', 'ues')
    expect(m.resolveCommunity).toHaveBeenCalledWith('ues')
    nothingStored()
  })

  // A hidden category's page isn't on the site, so nothing a visitor can
  // reach adds to it (Nov 18 review: a hand-made POST still could).
  it('403s a new place in a hidden category', async () => {
    m.listCategories.mockResolvedValue([{ id: 'grocery' }])
    const res = await post({ operation: 'create', payload: listing })
    expect(res.status).toBe(403)
    expect(m.submitListingCreate).not.toHaveBeenCalled()
  })

  it('403s when the target category has that action switched off', async () => {
    m.getCategoryById.mockResolvedValue({ id: 'synagogue', detailFields: [], capabilities: { add: false } })
    const res = await post({ operation: 'create', payload: listing })
    expect(res.status).toBe(403)
    nothingStored()
  })

  it('400s with the validator’s messages', async () => {
    m.validateSubmission.mockReturnValue(['Name is required.'])
    const res = await post({ operation: 'create', payload: listing })
    expect(res.status).toBe(400)
    expect((await res.json()).errors).toEqual(['Name is required.'])
    nothingStored()
  })

  it('400s an edit that changes nothing', async () => {
    m.hasListingChanged.mockReturnValue(false)
    const res = await post({ operation: 'update', targetId: 'r1', payload: listing })
    expect(res.status).toBe(400)
    expect((await res.json()).errors[0]).toMatch(/No changes/)
    nothingStored()
  })
})

describe('POST /api/submissions — accepted submissions', () => {
  it('files a create against the request’s community and returns its id', async () => {
    const res = await post({ operation: 'create', payload: listing, submittedBy: { name: 'A', email: 'a@b.co' } })
    expect(await res.json()).toEqual({ ok: true, id: 's1' })
    expect(m.submitListingCreate).toHaveBeenCalledWith('philly', { ...listing, submittedBy: { email: 'a@b.co' } })
  })

  it('files an update with its note and submitter', async () => {
    const res = await post({ operation: 'update', targetId: 'r1', payload: listing, note: 'moved', submittedBy: { email: ' A@Example.com ' } })
    expect(await res.json()).toEqual({ ok: true, id: 's2' })
    expect(m.submitListingUpdate).toHaveBeenCalledWith('philly', 'r1', listing, 'moved', { email: 'a@example.com' })
  })

  // Which watch or admin sent a change is read off submitted_by.name: the
  // queue says "read automatically from Keystone-K's list", an approval
  // stamps "Confirmed by Keystone-K", and What changed drops "A visitor".
  // So a visitor never names themselves; only the email they typed is kept.
  it('keeps only a submitter’s email, never a name they send', async () => {
    for (const name of ['Keystone-K list (automated)', 'Google Places (automated)', 'a@example.com']) {
      m.submitListingUpdate.mockClear()
      await post({ operation: 'update', targetId: 'r1', payload: listing, submittedBy: { name, email: 'a@example.com' } })
      expect(m.submitListingUpdate.mock.calls[0][4]).toEqual({ email: 'a@example.com' })
    }
    m.submitListingUpdate.mockClear()
    await post({ operation: 'update', targetId: 'r1', payload: listing, submittedBy: { name: 'Keystone-K list (automated)' } })
    expect(m.submitListingUpdate.mock.calls[0][4]).toBeNull()
  })

  // "Read by AI" and an admin's fixes are the site's to say. A visitor who
  // posts them gets an ordinary suggestion, labelled as theirs.
  it('drops a claimed source or admin fix from what a visitor posts', async () => {
    const forged = {
      ...listing,
      source: { readBy: 'ai', from: 'their newsletter', original: 'Mincha 6:20pm' },
      reviewEdit: { by: 'admin@x.co', at: 'now', fields: ['name'], asSent: {} },
    }
    await post({ operation: 'create', payload: forged })
    await post({ operation: 'update', targetId: 'r1', payload: forged })
    expect(m.submitListingCreate.mock.calls[0][1]).not.toHaveProperty('source')
    expect(m.submitListingCreate.mock.calls[0][1]).not.toHaveProperty('reviewEdit')
    expect(m.submitListingUpdate.mock.calls[0][2]).toEqual(listing)
  })

  it('files a report (delete) with a null note when none is given', async () => {
    const res = await post({ operation: 'delete', targetId: 'r1' })
    expect(await res.json()).toEqual({ ok: true, id: 's3' })
    expect(m.submitListingDelete).toHaveBeenCalledWith('philly', 'r1', null, null)
  })

  it('adds the scheme to a bare website in a url detail field before validating and saving', async () => {
    m.getCategoryById.mockResolvedValue({ id: 'synagogue', detailFields: [{ key: 'site', type: 'url' }, { key: 'note', type: 'text' }] })
    await post({ operation: 'create', payload: { ...listing, details: { site: 'example.com', note: 'example.com' } } })
    const saved = m.submitListingCreate.mock.calls[0][1]
    expect(saved.details.site).toMatch(/^https:\/\/example\.com/)
    expect(saved.details.note).toBe('example.com')
    expect(m.validateSubmission.mock.calls[0][0].details.site).toMatch(/^https:/)
  })

  it('stores a list of contacts tidied, as typed in the editor or not', async () => {
    m.getCategoryById.mockResolvedValue({ id: 'hospital', detailFields: [{ key: 'pantry', type: 'contacts' }] })
    await post({ operation: 'create', payload: { ...listing, details: { pantry: [{ name: ' Pavilion ', phones: ['215-805-8668', ' '] }, { name: '' }, 'junk'] } } })
    expect(m.submitListingCreate.mock.calls[0][1].details.pantry).toEqual([{ name: 'Pavilion', phones: ['215-805-8668'] }])
  })

  // Board G2 (Nov 30): a visitor's edit of an eruv says only Up or Down.
  // Where its status is read from stays the listing's (the site never even
  // shows them the email address), and the site times their word.
  it('an eruv listing’s status: where it’s read from stays the listing’s; only Up or Down is the visitor’s', async () => {
    m.getResourceById.mockResolvedValue({ id: 'r1', category: 'eruv-information', eruvStatus: { email: 'ne@groups.example' } })
    m.getCategoryById.mockResolvedValue({ id: 'eruv-information', detailFields: [{ key: 'eruvStatus', type: 'eruvStatus' }] })
    vi.useFakeTimers({ now: new Date('2026-11-27T20:10:00Z'), toFake: ['Date'] })
    try {
      await post({ operation: 'update', targetId: 'r1', payload: { ...listing, category: 'eruv-information', details: { eruvStatus: { emailed: true, page: 'https://evil.example', said: { status: 'down', at: '1999-01-01T00:00:00Z' } } } } })
    } finally {
      vi.useRealTimers()
    }
    expect(m.submitListingUpdate.mock.calls[0][2].details.eruvStatus).toEqual({ email: 'ne@groups.example', said: { status: 'down', at: '2026-11-27T20:10:00.000Z' } })
  })

  // Board G3 (Nov 30): a visitor's note on an eruv's map, timed by the
  // site; what of the map shows stays the listing's.
  it('an eruv listing’s map: a visitor’s note is timed by the site; what shows stays the listing’s', async () => {
    m.getResourceById.mockResolvedValue({ id: 'r1', category: 'eruv-information', eruvMap: { url: 'https://cc.example/map.kml', leaveOut: ['Old'] } })
    m.getCategoryById.mockResolvedValue({ id: 'eruv-information', detailFields: [{ key: 'eruvMap', type: 'mapLine' }] })
    vi.useFakeTimers({ now: new Date('2026-11-30T12:00:00Z'), toFake: ['Date'] })
    try {
      await post({ operation: 'update', targetId: 'r1', payload: { ...listing, category: 'eruv-information', details: { eruvMap: { url: 'https://cc.example/map.kml', notes: [{ at: [39.95, -75.17], text: 'Wire down', on: '1999-01-01T00:00:00Z' }] } } } })
    } finally {
      vi.useRealTimers()
    }
    expect(m.submitListingUpdate.mock.calls[0][2].details.eruvMap).toEqual({ url: 'https://cc.example/map.kml', leaveOut: ['Old'], notes: [{ at: [39.95, -75.17], text: 'Wire down', on: '2026-11-30T12:00:00.000Z' }] })
  })

  it('sends both emails after the response, and a failed email never fails the request', async () => {
    m.sendSubmissionNotification.mockRejectedValue(new Error('resend down'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await post({ operation: 'create', payload: listing })
    expect(res.status).toBe(200)
    expect(m.after).toHaveBeenCalledTimes(1)
    await m.after.mock.calls[0][0]()
    expect(m.sendSubmissionNotification).toHaveBeenCalled()
    expect(m.sendSubmissionConfirmation).toHaveBeenCalled()
  })

  it('502s, and sends no email, when saving fails', async () => {
    m.submitListingCreate.mockRejectedValue(new Error('db down'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await post({ operation: 'create', payload: listing })
    expect(res.status).toBe(502)
    expect(m.after).not.toHaveBeenCalled()
  })
})

// A fix to an eruv's listing (Oct 13): the same queue, its own rows.
describe('POST /api/submissions — an eruv', () => {
  const fix = { operation: 'update', targetType: 'eruv', targetId: 'center-city', payload: { covers: 'Center City.', website: 'centercityeruv.org', hotline: '', alertsUrl: '' } }

  it('files the fix, tidied, with the eruv’s id in it, and its submitter', async () => {
    const res = await post({ ...fix, submittedBy: { email: 'a@b.c' } }, '?community=philly')
    expect(await res.json()).toEqual({ ok: true, id: 's4' })
    expect(m.submitEruvUpdate).toHaveBeenCalledWith(
      'philly',
      { eruvId: 'center-city', name: 'Center City Eruv', covers: 'Center City.', website: 'https://centercityeruv.org', hotline: null, alertsUrl: null },
      null,
      { email: 'a@b.c' },
    )
    expect(m.after).toHaveBeenCalledTimes(1)
  })

  it('404s an eruv not in this community', async () => {
    expect((await post({ ...fix, targetId: 'elsewhere' })).status).toBe(404)
    expect(m.submitEruvUpdate).not.toHaveBeenCalled()
  })

  it('400s a fix that changes nothing', async () => {
    const res = await post({ ...fix, payload: { covers: 'Center City.', website: 'https://www.centercityeruv.com/' } })
    expect(res.status).toBe(400)
    expect((await res.json()).errors).toEqual(['Nothing was changed.'])
    expect(m.submitEruvUpdate).not.toHaveBeenCalled()
  })

  it('no removing an eruv', async () => {
    expect((await post({ ...fix, operation: 'delete' })).status).toBe(400)
    expect(m.submitEruvUpdate).not.toHaveBeenCalled()
  })

  it('403s where the community has edits switched off', async () => {
    m.contributions.edit = false
    expect((await post(fix)).status).toBe(403)
    expect(m.submitEruvUpdate).not.toHaveBeenCalled()
  })
})

// A new eruv (Nov 9, the user: "why can't a user add an eruv?"): anyone can
// suggest one from the Eruv page's "+", as a new place is suggested; it is
// added only when an admin approves it.
describe('POST /api/submissions — a new eruv', () => {
  const eruvPage = { id: 'eruv', label: 'Eruv', pluralLabel: 'Eruv', icon: '', description: '', kind: 'eruv', detailFields: [{ key: 'certifiedBy', label: 'Certified by', type: 'text' }] }
  const add = { operation: 'create', targetType: 'eruv', payload: { name: ' Overbrook  Eruv ', covers: 'Overbrook.', website: 'overbrookeruv.org', statusAt: 'overbrookeruv.org/status', map: 'https://overbrookeruv.org/map.kml', details: { certifiedBy: 'Rabbi A' } } }
  beforeEach(() => m.listCategories.mockResolvedValue([eruvPage]))

  it('files it, tidied, under the id adding it will give it, with its status, map and the page’s own fields', async () => {
    const res = await post({ ...add, note: 'New this year', submittedBy: { email: 'a@b.c' } }, '?community=philly')
    expect(await res.json()).toEqual({ ok: true, id: 's5' })
    expect(m.submitEruvCreate).toHaveBeenCalledWith(
      'philly',
      expect.objectContaining({
        eruvId: 'overbrook',
        name: 'Overbrook Eruv',
        covers: 'Overbrook.',
        website: 'https://overbrookeruv.org',
        statusAt: 'https://overbrookeruv.org/status',
        map: 'https://overbrookeruv.org/map.kml',
        details: { certifiedBy: 'Rabbi A' },
      }),
      'New this year',
      { email: 'a@b.c' },
    )
    expect(m.after).toHaveBeenCalledTimes(1)
    expect(m.submitEruvUpdate).not.toHaveBeenCalled()
  })

  it('keeps an email address as where its status comes from', async () => {
    await post({ ...add, payload: { ...add.payload, statusAt: 'Eruv Committee <status@overbrookeruv.org>' } })
    expect(m.submitEruvCreate.mock.calls[0][1]).toMatchObject({ statusAt: 'status@overbrookeruv.org' })
  })

  it('400s one with no name, or one already listed, hidden ones too', async () => {
    const errors = async (payload: object) => {
      const res = await post({ ...add, payload: { ...add.payload, ...payload } })
      expect(res.status).toBe(400)
      return (await res.json()).errors
    }
    expect(await errors({ name: '  ' })).toEqual(['Give the eruv a name.'])
    expect(await errors({ name: 'center city eruv' })).toEqual(['Center City Eruv is already listed. Suggest an edit to it instead.'])
    expect(await errors({ name: 'Old York Road Eruv' })).toEqual(['Old York Road Eruv is already listed. Suggest an edit to it instead.'])
    expect(m.submitEruvCreate).not.toHaveBeenCalled()
  })

  it('400s a status or map that isn’t a link', async () => {
    const res = await post({ ...add, payload: { ...add.payload, statusAt: 'ask Moshe', map: 'the one on the fridge' } })
    expect(res.status).toBe(400)
    expect((await res.json()).errors).toEqual(['Status isn’t a web address or an email address.', 'Map isn’t a web address.'])
    expect(m.submitEruvCreate).not.toHaveBeenCalled()
  })

  it('403s where adding is off: the community’s switch, the Eruv page’s, or no Eruv page', async () => {
    m.contributions.add = false
    expect((await post(add)).status).toBe(403)
    m.contributions.add = true
    m.listCategories.mockResolvedValue([{ ...eruvPage, capabilities: { add: false } }])
    expect((await post(add)).status).toBe(403)
    m.listCategories.mockResolvedValue([])
    expect((await post(add)).status).toBe(403)
    expect(m.submitEruvCreate).not.toHaveBeenCalled()
  })

  it('502s when it can’t be filed, and tells no one', async () => {
    m.submitEruvCreate.mockRejectedValue(new Error('down'))
    expect((await post(add)).status).toBe(502)
    expect(m.after).not.toHaveBeenCalled()
  })
})

// A hand-made POST could set the app's own keys on a listing — an admin's
// status override, the sync's timestamps, a Directions place id, item dates —
// and the admin approving it saw none of it: the validator ignores keys it
// doesn't know, approval keeps a stored internal only when the edit didn't
// supply one, and the diff hides every one of them. So they come off here.
describe('POST /api/submissions — the app’s own keys never come from a submitter', () => {
  // Every key in the list, so one added there is covered here without an edit.
  const forged = Object.fromEntries(SYNC_INTERNAL_FIELDS.map((k) => [k, 'CLOSED_PERMANENTLY']))
  const createdDetails = () => m.submitListingCreate.mock.calls[0][1].details as Record<string, unknown>
  const updatedDetails = () => m.submitListingUpdate.mock.calls[0][2].details as Record<string, unknown>

  it('strips every one of them from a create, keeping the submitter’s own fields', async () => {
    await post({ operation: 'create', payload: { ...listing, details: { note: 'hi', ...forged } } })
    expect(createdDetails()).toEqual({ note: 'hi' })
  })

  it('strips every one of them from an edit', async () => {
    await post({ operation: 'update', targetId: 'r1', payload: { ...listing, details: { note: 'hi', ...forged } } })
    expect(updatedDetails()).toEqual({ note: 'hi' })
  })

  it('strips them before validating, so nothing downstream ever sees them', async () => {
    await post({ operation: 'create', payload: { ...listing, details: forged } })
    expect(m.validateSubmission.mock.calls[0][0].details).toEqual({})
  })

  it('keeps googleDescription where the category offers it as a real Description field', async () => {
    m.getCategoryById.mockResolvedValue({ id: 'synagogue', detailFields: [{ key: 'googleDescription', type: 'text' }] })
    await post({ operation: 'create', payload: { ...listing, details: { googleDescription: 'A shul.', googleSyncedAt: 'x' } } })
    expect(createdDetails()).toEqual({ googleDescription: 'A shul.' })
  })

  // The intake reads the status off the Google place someone picks, so a new
  // listing isn't published with none. The moderation diff shows it.
  describe('businessStatus, read off a place picked in the form', () => {
    const picked = { placeId: 'place-new', businessStatus: 'CLOSED_PERMANENTLY' }

    it('is kept on a create that picked a place', async () => {
      await post({ operation: 'create', payload: { ...listing, details: picked } })
      expect(createdDetails()).toEqual(picked)
    })

    it('is kept on an edit that picked a different place', async () => {
      m.getResourceById.mockResolvedValue({ id: 'r1', category: 'synagogue', placeId: 'place-old' })
      await post({ operation: 'update', targetId: 'r1', payload: { ...listing, details: picked } })
      expect(updatedDetails()).toEqual(picked)
    })

    it('is dropped on an edit that kept its place, so approval keeps the stored status', async () => {
      m.getResourceById.mockResolvedValue({ id: 'r1', category: 'synagogue', placeId: 'place-new' })
      await post({ operation: 'update', targetId: 'r1', payload: { ...listing, details: picked } })
      expect(updatedDetails()).toEqual({ placeId: 'place-new' })
    })

    it('is dropped without a place to have come from', async () => {
      await post({ operation: 'create', payload: { ...listing, details: { businessStatus: 'CLOSED_PERMANENTLY' } } })
      expect(createdDetails()).toEqual({})
    })

    it('is dropped when it isn’t one of Google’s statuses', async () => {
      await post({ operation: 'create', payload: { ...listing, details: { ...picked, businessStatus: 'CLOSED_FOREVER' } } })
      expect(createdDetails()).toEqual({ placeId: 'place-new' })
    })

    it('is dropped in a category the sync doesn’t cover (no address)', async () => {
      m.getCategoryById.mockResolvedValue({ id: 'synagogue', detailFields: [], hasAddress: false })
      await post({ operation: 'create', payload: { ...listing, details: picked } })
      expect(createdDetails()).toEqual({ placeId: 'place-new' })
    })
  })
})
