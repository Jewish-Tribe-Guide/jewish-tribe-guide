import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Take back (Dec 12, board take-back): the phone that sent something
// withdraws it while it waits, by the ids it kept.
const m = vi.hoisted(() => ({
  limit: vi.fn(),
  messages: vi.fn(),
  takePost: vi.fn(),
  putPost: vi.fn(),
  withdraw: vi.fn(),
  unwithdraw: vi.fn(),
  email: vi.fn(),
  after: [] as (() => Promise<void>)[],
  rows: { submission: [] as unknown[], sent_message: null as unknown },
}))
vi.mock('next/server', () => ({ after: (fn: () => Promise<void>) => m.after.push(fn) }))
vi.mock('@/lib/rateLimit', () => ({ enforceRateLimit: m.limit }))
vi.mock('@/lib/serverError', () => ({ reportServerError: vi.fn() }))
vi.mock('@/lib/communityStore', () => ({ communitySlugFromRequest: () => 'philly', resolveCommunity: async () => ({ slug: 'philly' }) }))
vi.mock('@/lib/sentMessageStore', () => ({ getSentMessages: m.messages, takeBackPost: m.takePost, putBackPost: m.putPost }))
vi.mock('@/lib/submissionStore', () => ({ withdrawSubmissions: m.withdraw, unwithdrawSubmissions: m.unwithdraw }))
vi.mock('@/lib/email', () => ({ sendTakenBackNotification: m.email }))
// What the email step reads again: only what's still taken back.
vi.mock('@/lib/supabase/admin', () => ({
  getAdminClient: () => ({
    from: (table: 'submission' | 'sent_message') => {
      const q = {
        select: () => q,
        eq: () => q,
        in: () => q,
        maybeSingle: async () => ({ data: m.rows.sent_message }),
        then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: m.rows[table] }).then(ok),
      }
      return q
    },
  }),
}))

const { POST } = await import('./route')
const id = (n: number) => `00000000-aaaa-4aaa-8aaa-${String(n).padStart(12, '0')}`
const ask = (body: unknown) => POST(new Request('http://x/api/updates/take-back?community=philly', { method: 'POST', body: JSON.stringify(body) }))
const post = (status: string, submissionIds: string[], text = 'Mekor has Mincha at 4:15 this week') => ({ id: id(5), status, submissionIds, text })

beforeEach(() => {
  vi.resetAllMocks()
  m.after.length = 0
  m.rows.submission = []
  m.rows.sent_message = null
  m.limit.mockResolvedValue(null)
  m.withdraw.mockImplementation(async (_c: string, ids: string[]) => ids)
  m.unwithdraw.mockImplementation(async (_c: string, ids: string[]) => ids)
  m.takePost.mockResolvedValue(null)
  m.putPost.mockResolvedValue(null)
  m.email.mockResolvedValue(undefined)
})
afterEach(() => vi.useRealTimers())

describe('POST /api/updates/take-back', () => {
  it('takes back a suggestion sent on its own', async () => {
    const res = await ask({ submission: id(1) })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect(m.withdraw).toHaveBeenCalledWith('philly', [id(1)])
    expect(m.after).toHaveLength(1)
  })

  it('says it was already looked at when an admin decided first', async () => {
    m.withdraw.mockResolvedValue([])
    const res = await ask({ submission: id(1) })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ ok: false, decided: true })
    expect(m.after).toHaveLength(0)
  })

  it('takes back one part of a post, by the post’s id', async () => {
    m.messages.mockResolvedValue([post('filed', [id(1), id(2)])])
    expect((await ask({ message: id(5), part: id(2) })).status).toBe(200)
    expect(m.withdraw).toHaveBeenCalledWith('philly', [id(2)])
    expect(m.takePost).not.toHaveBeenCalled()
  })

  it('refuses a part that isn’t the post’s, and a whole post read into several', async () => {
    m.messages.mockResolvedValue([post('filed', [id(1), id(2)])])
    expect((await ask({ message: id(5), part: id(3) })).status).toBe(400)
    expect((await ask({ message: id(5) })).status).toBe(400)
    expect((await ask({ submission: id(1), message: id(5) })).status).toBe(400)
    expect((await ask({ submission: 'nope' })).status).toBe(400)
    expect(m.withdraw).not.toHaveBeenCalled()
  })

  it('takes back a post the AI hasn’t read yet, whole', async () => {
    m.messages.mockResolvedValue([post('reading', [])])
    m.takePost.mockResolvedValue(post('taken_back', []))
    expect((await ask({ message: id(5) })).status).toBe(200)
    expect(m.takePost).toHaveBeenCalledWith('philly', id(5))
  })

  it('puts it back on Undo', async () => {
    m.messages.mockResolvedValue([post('taken_back', [])])
    m.putPost.mockResolvedValue(post('reading', []))
    expect((await ask({ message: id(5), undo: true })).status).toBe(200)
    expect(m.putPost).toHaveBeenCalledWith('philly', id(5))
    expect(m.takePost).not.toHaveBeenCalled()
    expect(m.after).toHaveLength(0)
  })

  it('emails the admins once the Undo has had its time, only about what is still taken back', async () => {
    vi.useFakeTimers()
    m.rows.submission = [{ id: id(1), case_number: 12, payload: { name: 'ACME Markets' } }]
    await ask({ submission: id(1) })
    const sending = m.after[0]()
    await vi.advanceTimersByTimeAsync(5000)
    expect(m.email).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(3000)
    await sending
    expect(m.email).toHaveBeenCalledWith('philly', { id: id(1), caseNumber: 12, name: 'ACME Markets' })
  })

  it('emails nobody about an undone take back, or a post never emailed', async () => {
    vi.useFakeTimers()
    await ask({ submission: id(1) })
    const undone = m.after[0]()
    await vi.advanceTimersByTimeAsync(8000)
    await undone
    m.messages.mockResolvedValue([post('reading', [])])
    m.takePost.mockResolvedValue(post('taken_back', []))
    m.rows.sent_message = { id: id(5) }
    await ask({ message: id(5) })
    const reading = m.after[1]()
    await vi.advanceTimersByTimeAsync(8000)
    await reading
    expect(m.email).not.toHaveBeenCalled()
  })

  it('tells the admins a post they were emailed about was taken back', async () => {
    vi.useFakeTimers()
    m.messages.mockResolvedValue([post('left', [])])
    // As the store returns it: after the update.
    m.takePost.mockResolvedValue(post('taken_back', []))
    m.rows.sent_message = { id: id(5) }
    await ask({ message: id(5) })
    const sending = m.after[0]()
    await vi.advanceTimersByTimeAsync(8000)
    await sending
    expect(m.email).toHaveBeenCalledWith('philly', { id: id(5), name: '“Mekor has Mincha at 4:15 this week”', post: true })
  })
})
