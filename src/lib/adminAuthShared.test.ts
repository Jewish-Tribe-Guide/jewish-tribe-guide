import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// adminAuth.test.ts mocks supabase-js; this one runs the real client with
// fetch stubbed, to see what actually goes out. Dec 2: the combined jobs
// read's thirteen routes each checked the token again after its own gate
// had, one more round trip they all waited on.

vi.mock('./communityStore', () => ({ getCommunityAdminEmails: vi.fn(async () => []) }))

const { getAdminUser } = await import('./adminAuth')
const { shareReads } = await import('./supabase/sharedReads')

const asks = vi.fn()
const req = () => new Request('http://x/api/admin/thing', { headers: { authorization: 'Bearer tok' } })

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.example.co')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon')
  vi.stubEnv('SUPERADMIN_EMAILS', 'owner@x.co')
  asks.mockReset()
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    asks(String(input instanceof Request ? input.url : input))
    return Response.json({ id: 'u1', aud: 'authenticated', email: 'owner@x.co', email_confirmed_at: '2026-01-01T00:00:00Z' })
  })
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

const userChecks = () => asks.mock.calls.filter(([u]) => u.includes('/auth/v1/user')).length

describe('the admin sign-in check', () => {
  it('is asked once inside one shared scope, however many times it is checked', async () => {
    await shareReads(async () => {
      expect(await getAdminUser(req())).toEqual({ email: 'owner@x.co' })
      expect(await getAdminUser(req())).toEqual({ email: 'owner@x.co' })
    })
    expect(userChecks()).toBe(1)
  })

  it('is asked every time outside one', async () => {
    await getAdminUser(req())
    await getAdminUser(req())
    expect(userChecks()).toBe(2)
  })
})
