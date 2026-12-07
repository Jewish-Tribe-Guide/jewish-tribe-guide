import { beforeEach, describe, expect, it, vi } from 'vitest'

// To do's Feedback: unhandled form responses, and since tracker 115 what
// was sent with Tell us that the AI read as feedback.
const m = vi.hoisted(() => ({ admin: vi.fn(), newResponses: vi.fn(), forms: vi.fn(), left: vi.fn() }))
vi.mock('@/lib/adminAuth', () => ({ getAdminUserForCommunity: m.admin }))
vi.mock('@/lib/communityStore', () => ({ communitySlugFromRequest: () => 'philly', resolveCommunity: async () => ({ slug: 'philly' }) }))
vi.mock('@/lib/serverError', () => ({ reportServerError: vi.fn() }))
vi.mock('@/lib/formResponseStore', () => ({ listNewAdminResponses: m.newResponses, listFormResponses: vi.fn() }))
vi.mock('@/lib/formStore', () => ({ listFormsForAdmin: m.forms }))
vi.mock('@/lib/sentMessageStore', () => ({ listLeftForAdmin: m.left }))

const { GET } = await import('./route')

beforeEach(() => {
  vi.resetAllMocks()
  m.admin.mockResolvedValue({ email: 'me@x.co' })
  m.newResponses.mockResolvedValue([])
  m.forms.mockResolvedValue([])
  m.left.mockResolvedValue([
    { id: 'fb', text: 'Love the site', photoUrls: [], email: null, left: ['Not an update: thanks'], submissionIds: [], createdAt: 'b' },
    { id: 'post', text: 'TJ has challah', photoUrls: [], email: null, left: ['Which place?'], submissionIds: [], createdAt: 'a' },
  ])
})

describe('/api/admin/responses?new=1', () => {
  it('adds what was sent with Tell us and read as feedback, and nothing else sent', async () => {
    const body = await (await GET(new Request('http://x/api/admin/responses?community=philly&new=1'))).json()
    expect(body.responses).toEqual([{ id: 'fb', title: 'Love the site', line: '', createdAt: 'b', text: ['Love the site'], sent: true }])
  })
})
