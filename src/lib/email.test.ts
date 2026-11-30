import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Resend } from 'resend'
import type { ContactHospitalData, SubmissionRow } from '@/types'
import { adminAppUrl, escapeHtml, namedSender, sendAdminMagicLink, sendEmail, sendForwardedEmail, sendInboxMagicLink, sendNightlyEmail, sendNotification, sendReviewActionNotification, sendStatusChangeDigest, sendSubmissionNotification } from './email'

const minimalContact: ContactHospitalData = {
  fullName: '',
  phone: '',
  email: '',
  preferredContact: '',
  hospitalId: '',
  unitFloorRoom: '',
}

const mockGetCommunityNotifyRecipients = vi.hoisted(() => vi.fn())
const mockGetCommunityAdminEmails = vi.hoisted(() => vi.fn(async () => [] as string[]))
const mockGetReviewActionRecipients = vi.hoisted(() => vi.fn())
const mockListCommunities = vi.hoisted(() => vi.fn())
const mockResolveCommunity = vi.hoisted(() => vi.fn())
vi.mock('./communityStore', () => ({
  getCommunityNotifyRecipients: mockGetCommunityNotifyRecipients,
  getCommunityAdminEmails: mockGetCommunityAdminEmails,
  getReviewActionRecipients: mockGetReviewActionRecipients,
  listCommunities: mockListCommunities,
  resolveCommunity: mockResolveCommunity,
}))

const mockGetCategoryById = vi.hoisted(() => vi.fn())
vi.mock('./categoryStore', () => ({ getCategoryById: mockGetCategoryById }))

const mockGetResourceRowById = vi.hoisted(() => vi.fn())
vi.mock('./resourceStore', () => ({ getResourceRowById: mockGetResourceRowById }))

const mockListEruvimForAdmin = vi.hoisted(() => vi.fn())
vi.mock('./eruvStore', () => ({ listEruvimForAdmin: mockListEruvimForAdmin }))

// escapeHtml is the only thing standing between a submitter's free-typed name/
// notes and raw HTML in an admin's inbox — an XSS vector, not just cosmetics.

describe('escapeHtml', () => {
  it('escapes the five HTML-significant characters', () => {
    expect(escapeHtml('<script>alert("x")</script> & "quoted"')).toBe(
      '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &quot;quoted&quot;',
    )
  })

  it('leaves plain text untouched', () => {
    expect(escapeHtml('Rivka Cohen')).toBe('Rivka Cohen')
  })

  it('escapes & before the other entities, so it never double-escapes them', () => {
    expect(escapeHtml('&lt;')).toBe('&amp;lt;')
  })

  it('coerces non-string values instead of throwing', () => {
    expect(escapeHtml(42)).toBe('42')
    expect(escapeHtml(true)).toBe('true')
    expect(escapeHtml(null)).toBe('null')
    expect(escapeHtml(undefined)).toBe('undefined')
  })
})

// A preview deployment's admin-notification link used to always point at
// APP_URL (the production domain), because a Vercel Preview build submits to
// a separate Supabase project — a reviewer clicking that link lands on
// production admin, which has no idea the submission exists. VERCEL_URL is
// Vercel's own per-deployment URL, correct for preview without any config.
describe('adminAppUrl', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('prefers VERCEL_URL over APP_URL when not running in production', () => {
    vi.stubEnv('VERCEL_ENV', 'preview')
    vi.stubEnv('VERCEL_URL', 'my-app-git-branch-team.vercel.app')
    vi.stubEnv('APP_URL', 'https://production.example.org')
    expect(adminAppUrl()).toBe('https://my-app-git-branch-team.vercel.app')
  })

  it('prefers APP_URL over VERCEL_URL in production, for a custom domain', () => {
    vi.stubEnv('VERCEL_ENV', 'production')
    vi.stubEnv('VERCEL_URL', 'my-app.vercel.app')
    vi.stubEnv('APP_URL', 'https://production.example.org')
    expect(adminAppUrl()).toBe('https://production.example.org')
  })

  it('falls back to APP_URL when VERCEL_URL is unset (local dev)', () => {
    vi.stubEnv('VERCEL_ENV', '')
    vi.stubEnv('VERCEL_URL', '')
    vi.stubEnv('APP_URL', 'https://production.example.org')
    expect(adminAppUrl()).toBe('https://production.example.org')
  })

  it('returns a falsy value when neither is set, so the email link is omitted', () => {
    vi.stubEnv('VERCEL_ENV', '')
    vi.stubEnv('VERCEL_URL', '')
    vi.stubEnv('APP_URL', '')
    expect(adminAppUrl()).toBeFalsy()
  })
})

vi.mock('resend', () => ({ Resend: vi.fn() }))

describe('sendEmail', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.clearAllMocks()
  })

  it('throws without sending when RESEND_API_KEY is unset', async () => {
    vi.stubEnv('RESEND_API_KEY', '')
    await expect(sendEmail({ to: 'a@example.com', subject: 'Hi', html: '<p>hi</p>' })).rejects.toThrow(
      /RESEND_API_KEY/,
    )
    expect(Resend).not.toHaveBeenCalled()
  })

  describe('with an API key configured', () => {
    let sendSpy: ReturnType<typeof vi.fn>

    beforeEach(() => {
      vi.stubEnv('RESEND_API_KEY', 'key_123')
      // Stubbed to the live site here so these tests exercise send mechanics
      // (from/replyTo/errors) independent of the [DEV] tagging behavior,
      // which has its own dedicated tests below.
      vi.stubEnv('NODE_ENV', 'production')
      vi.stubEnv('VERCEL_ENV', 'production')
      sendSpy = vi.fn().mockResolvedValue({ data: { id: 'abc' }, error: null })
      vi.mocked(Resend).mockImplementation(
        function () { return { emails: { send: sendSpy } } } as unknown as typeof Resend,
      )
    })

    it('sends from the sandbox address when RESEND_FROM is unset', async () => {
      vi.stubEnv('RESEND_FROM', '')
      await sendEmail({ to: 'a@example.com', subject: 'Hi', html: '<p>hi</p>' })
      expect(sendSpy).toHaveBeenCalledWith(
        expect.objectContaining({ from: 'onboarding@resend.dev', to: 'a@example.com', subject: 'Hi', html: '<p>hi</p>' }),
      )
    })

    // The user, Nov 15: the emails arrived from a bare "notifications@…".
    it('sends in the name of the community the email is about', async () => {
      vi.stubEnv('RESEND_FROM', 'notifications@ourdomain.org')
      mockResolveCommunity.mockImplementation(async (slug: string) => ({ slug, name: slug === 'ues' ? 'UES Jewish Guide' : 'Philly Jewish Guide' }))
      await sendEmail({ to: 'a@example.com', subject: 'Hi', html: '<p>hi</p>', community: 'ues' })
      expect(mockResolveCommunity).toHaveBeenCalledWith('ues')
      expect(sendSpy).toHaveBeenCalledWith(expect.objectContaining({ from: '"UES Jewish Guide" <notifications@ourdomain.org>' }))
      mockResolveCommunity.mockReset()
    })

    it('still sends, from the bare address, when the community can\'t be read', async () => {
      vi.stubEnv('RESEND_FROM', 'notifications@ourdomain.org')
      mockResolveCommunity.mockRejectedValue(new Error('supabase down'))
      await sendEmail({ to: 'a@example.com', subject: 'Hi', html: '<p>hi</p>', community: 'philly' })
      expect(sendSpy).toHaveBeenCalledWith(expect.objectContaining({ from: 'notifications@ourdomain.org' }))
      mockResolveCommunity.mockReset()
    })

    // Tracker 100, the user Nov 27: one address a visitor sees everywhere,
    // and Reply comes back to it.
    it('sends from the community’s own address once the site receives mail, and sign-in links from RESEND_FROM', async () => {
      vi.stubEnv('RESEND_FROM', 'notifications@ourdomain.org')
      vi.stubEnv('INBOUND_EMAIL_DOMAIN', 'ourdomain.org')
      mockResolveCommunity.mockImplementation(async (slug?: string) => ({ slug: slug ?? 'philly', name: slug === 'ues' ? 'UES Jewish Guide' : 'Philly Jewish Guide' }))
      await sendEmail({ to: 'a@example.com', subject: 'Hi', html: '<p>hi</p>', community: 'ues' })
      expect(sendSpy).toHaveBeenLastCalledWith(expect.objectContaining({ from: '"UES Jewish Guide" <ues@ourdomain.org>' }))
      await sendEmail({ to: 'a@example.com', subject: 'Hi', html: '<p>hi</p>' })
      expect(sendSpy).toHaveBeenLastCalledWith(expect.objectContaining({ from: '"Philly Jewish Guide" <notifications@ourdomain.org>' }))
      mockResolveCommunity.mockReset()
    })

    it('sends from RESEND_FROM when set', async () => {
      vi.stubEnv('RESEND_FROM', 'noreply@ourdomain.org')
      await sendEmail({ to: 'a@example.com', subject: 'Hi', html: '<p>hi</p>' })
      expect(sendSpy).toHaveBeenCalledWith(expect.objectContaining({ from: 'noreply@ourdomain.org' }))
    })

    it('omits replyTo entirely when not given, rather than sending it undefined', async () => {
      await sendEmail({ to: 'a@example.com', subject: 'Hi', html: '<p>hi</p>' })
      const call = sendSpy.mock.calls[0]![0]
      expect('replyTo' in call).toBe(false)
    })

    it('includes replyTo when given', async () => {
      await sendEmail({ to: 'a@example.com', subject: 'Hi', html: '<p>hi</p>', replyTo: 'reply@example.com' })
      expect(sendSpy).toHaveBeenCalledWith(expect.objectContaining({ replyTo: 'reply@example.com' }))
    })

    it('accepts an array of recipients, for a community with several notify addresses', async () => {
      await sendEmail({ to: ['a@example.com', 'b@example.com'], subject: 'Hi', html: '<p>hi</p>' })
      expect(sendSpy).toHaveBeenCalledWith(expect.objectContaining({ to: ['a@example.com', 'b@example.com'] }))
    })

    it('throws when Resend reports an error', async () => {
      sendSpy.mockResolvedValue({ data: null, error: { message: 'invalid domain' } })
      await expect(sendEmail({ to: 'a@example.com', subject: 'Hi', html: '<p>hi</p>' })).rejects.toThrow(
        /Resend email failed/,
      )
    })

    // Both submission-notification paths (a form response, a resource
    // suggestion) route to whichever community the submission belongs to —
    // not a single site-wide inbox. Added after a real bug: every
    // community's submissions used to email the same fixed NOTIFICATION_TO
    // address regardless of which community they were for.
    describe('per-community notification routing', () => {
      afterEach(() => mockGetCommunityNotifyRecipients.mockReset())

      it('sendNotification emails the submitting community\'s configured notify list', async () => {
        mockGetCommunityNotifyRecipients.mockResolvedValue(['ues-admin@example.com'])
        await sendNotification(
          { requestType: 'Feedback', contact: minimalContact, formData: { message: 'hi' } },
          'REQ-1',
          '2026-01-01',
          'ues',
        )
        expect(mockGetCommunityNotifyRecipients).toHaveBeenCalledWith('ues')
        expect(sendSpy).toHaveBeenCalledWith(expect.objectContaining({ to: ['ues-admin@example.com'] }))
      })

      // Nov 29: a community always has an admin (needsAnAdmin.ts), so the
      // site-wide fallback, which ended at the guide's old Gmail, went.
      // Every admin muted still emails someone: all of them.
      it('sendNotification emails every admin when all have muted it, never a site-wide address', async () => {
        mockGetCommunityNotifyRecipients.mockResolvedValue([])
        mockGetCommunityAdminEmails.mockResolvedValueOnce(['a@example.com', 'b@example.com'])
        vi.stubEnv('NOTIFICATION_TO', 'fallback@example.com')
        await sendNotification(
          { requestType: 'Feedback', contact: minimalContact, formData: { message: 'hi' } },
          'REQ-1',
          '2026-01-01',
          'ues',
        )
        expect(sendSpy).toHaveBeenCalledWith(expect.objectContaining({ to: ['a@example.com', 'b@example.com'] }))
        expect(JSON.stringify(sendSpy.mock.calls)).not.toMatch(/fallback@example\.com|phillyjewishguide@gmail\.com/)
      })

      // Same bug as sendSubmissionNotification's own admin link above, in two
      // more spots that build the "Open in admin" button: Feedback and a
      // custom form response both used to link to the bare /admin/responses
      // (no community segment) for every community.
      it('sendNotification links Feedback to the submitting community\'s own Responses tab', async () => {
        mockGetCommunityNotifyRecipients.mockResolvedValue(['ues-admin@example.com'])
        vi.stubEnv('VERCEL_ENV', 'production')
        vi.stubEnv('APP_URL', 'https://example.org')
        await sendNotification(
          { requestType: 'Feedback', contact: minimalContact, formData: { message: 'hi' } },
          'REQ-1',
          '2026-01-01',
          'ues',
        )
        const html = sendSpy.mock.calls[0]![0].html as string
        expect(html).toContain('href="https://example.org/ues/admin/responses"')
      })

      it('sendNotification links a custom form response to the submitting community\'s own Responses tab', async () => {
        mockGetCommunityNotifyRecipients.mockResolvedValue(['ues-admin@example.com'])
        vi.stubEnv('VERCEL_ENV', 'production')
        vi.stubEnv('APP_URL', 'https://example.org')
        await sendNotification(
          { requestType: 'Custom Form', formId: 'form-1', contact: minimalContact, formData: { message: 'hi' } },
          'REQ-1',
          '2026-01-01',
          'ues',
        )
        const html = sendSpy.mock.calls[0]![0].html as string
        expect(html).toContain('href="https://example.org/ues/admin/responses"')
      })

      it('sendSubmissionNotification reads the notify list off the submission\'s own community_id', async () => {
        mockGetCommunityNotifyRecipients.mockResolvedValue(['ues-admin@example.com'])
        const submission: SubmissionRow = {
          id: 's1',
          community_id: 'ues',
          operation: 'create',
          target_type: 'category',
          target_id: null,
          payload: { label: 'New Category', firstListing: { name: 'A Shul', anchorId: '', distance: null, address: '', phone: '' } },
          note: null,
          status: 'pending',
          submitted_by: null,
          created_at: '2026-01-01T00:00:00Z',
          reviewed_at: null,
          reviewed_by: null,
          case_number: 1,
        }
        await sendSubmissionNotification(submission)
        expect(mockGetCommunityNotifyRecipients).toHaveBeenCalledWith('ues')
        expect(sendSpy).toHaveBeenCalledWith(expect.objectContaining({ to: ['ues-admin@example.com'] }))
      })

      // So a later "X approved/rejected this" email (sendReviewActionNotification)
      // can be recognized as the same submission — see submissionRef's own
      // comment on why this exists. Leads the subject, not tucked in a
      // bracket at the end, since a long subject usually truncates from
      // the right in an inbox row.
      it("sendSubmissionNotification's own subject leads with the submission's plain case number", async () => {
        mockGetCommunityNotifyRecipients.mockResolvedValue(['ues-admin@example.com'])
        const submission: SubmissionRow = {
          id: 'abc123de-f000-0000-0000-000000000000',
          community_id: 'ues',
          operation: 'create',
          target_type: 'category',
          target_id: null,
          payload: { label: 'New Category', firstListing: { name: 'A Shul', anchorId: '', distance: null, address: '', phone: '' } },
          note: null,
          status: 'pending',
          submitted_by: null,
          created_at: '2026-01-01T00:00:00Z',
          reviewed_at: null,
          reviewed_by: null,
          case_number: 77,
        }
        await sendSubmissionNotification(submission)
        expect(sendSpy).toHaveBeenCalledWith(expect.objectContaining({ subject: expect.stringMatching(/^#77 /) }))
      })

      // A fix to an eruv's listing (Oct 13): the rows it changes, before
      // and after, as the queue shows them.
      it('sendSubmissionNotification shows an eruv suggestion’s changed rows against the eruv', async () => {
        mockGetCommunityNotifyRecipients.mockResolvedValue(['admin@example.com'])
        mockListEruvimForAdmin.mockResolvedValue({ available: true, eruvim: [{ id: 'center-city', name: 'Center City Eruv', covers: 'Center City.', website: 'https://old.example', hotline: null, alertsUrl: null }] })
        const submission: SubmissionRow = {
          id: 's2',
          community_id: 'philly',
          operation: 'update',
          target_type: 'eruv',
          target_id: null,
          payload: { eruvId: 'center-city', name: 'Center City Eruv', covers: 'Center City.', website: 'https://new.example', hotline: null, alertsUrl: null },
          note: null,
          status: 'pending',
          submitted_by: null,
          created_at: '2026-01-01T00:00:00Z',
          reviewed_at: null,
          reviewed_by: null,
          case_number: 12,
        }
        await sendSubmissionNotification(submission)
        const sent = sendSpy.mock.calls[0]![0] as { subject: string; html: string }
        expect(sent.subject).toBe('#12 Eruv Edit Suggestion — Center City Eruv')
        expect(sent.html).toContain('https://old.example')
        expect(sent.html).toContain('https://new.example')
        // The row it doesn't change isn't listed as a change.
        expect(sent.html).not.toContain('Where it goes')
      })

      // Nov 9: a new eruv a visitor suggests: each row it gives, its
      // status and map, never compared with an eruv.
      it('sendSubmissionNotification lists a new eruv’s rows, its status and map', async () => {
        mockGetCommunityNotifyRecipients.mockResolvedValue(['admin@example.com'])
        const submission: SubmissionRow = {
          id: 's3',
          community_id: 'philly',
          operation: 'create',
          target_type: 'eruv',
          target_id: null,
          payload: { eruvId: 'overbrook', name: 'Overbrook <Eruv>', covers: 'Overbrook.', website: null, hotline: null, alertsUrl: null, statusAt: 'https://overbrookeruv.org/status', map: null },
          note: null,
          status: 'pending',
          submitted_by: null,
          created_at: '2026-01-01T00:00:00Z',
          reviewed_at: null,
          reviewed_by: null,
          case_number: 13,
        }
        await sendSubmissionNotification(submission)
        const sent = sendSpy.mock.calls[0]![0] as { subject: string; html: string }
        expect(sent.subject).toBe('#13 New Eruv Suggestion — Overbrook <Eruv>')
        expect(sent.html).toContain('Overbrook &lt;Eruv&gt;')
        expect(sent.html).not.toContain('Overbrook <Eruv>')
        expect(sent.html).toContain('Where it goes')
        expect(sent.html).toContain('https://overbrookeruv.org/status')
        expect(sent.html).not.toContain('Hotline')
        expect(sent.html).not.toContain('>Map<')
        expect(mockListEruvimForAdmin).not.toHaveBeenCalled()
      })

      // Real bug, in every notification email this app has ever sent: the
      // case_number migration was never applied to any project, so `*` came
      // back without the column, `submission.case_number` was undefined, and
      // the subject read "#undefined Approved — South Philadelphia Shtiebel".
      //
      // types.ts declared it `case_number: number`, non-optional, so nothing
      // in TypeScript objected — the Supabase row is cast to SubmissionRow,
      // and the type simply asserted a column that wasn't there. Every test
      // built its submission in memory with the field set, so the whole suite
      // agreed with the type rather than with the database.
      //
      // The subject must degrade to no reference at all rather than printing
      // the word "undefined" at a moderator.
      it.each([
        ['a missing case number', undefined],
        ['a null case number', null],
      ])('omits the reference entirely given %s', async (_label, caseNumber) => {
        mockGetCommunityNotifyRecipients.mockResolvedValue(['ues-admin@example.com'])
        const submission = {
          id: 'abc123de-f000-0000-0000-000000000000',
          community_id: 'ues',
          operation: 'create',
          target_type: 'category',
          target_id: null,
          payload: { label: 'New Category', firstListing: { name: 'A Shul', anchorId: '', distance: null, address: '', phone: '' } },
          note: null,
          status: 'pending',
          submitted_by: null,
          created_at: '2026-01-01T00:00:00Z',
          reviewed_at: null,
          reviewed_by: null,
          case_number: caseNumber,
        } as unknown as SubmissionRow

        await sendSubmissionNotification(submission)

        const { subject } = sendSpy.mock.calls.at(-1)![0] as { subject: string }
        expect(subject).not.toMatch(/undefined|null|#\s/)
        expect(subject).toMatch(/^New Category Suggestion — New Category$/)
      })

      // Real bug: the "Review in admin" button linked to the bare /admin
      // superadmin console — which has no moderation queue of its own — for
      // every community, instead of that submission's own /{community}/admin.
      it("sendSubmissionNotification's admin link points at the submitting community's own console, not the bare superadmin one", async () => {
        mockGetCommunityNotifyRecipients.mockResolvedValue(['ues-admin@example.com'])
        vi.stubEnv('VERCEL_ENV', 'production')
        vi.stubEnv('APP_URL', 'https://example.org')
        const submission: SubmissionRow = {
          id: 's1',
          community_id: 'ues',
          operation: 'create',
          target_type: 'category',
          target_id: null,
          payload: { label: 'New Category', firstListing: { name: 'A Shul', anchorId: '', distance: null, address: '', phone: '' } },
          note: null,
          status: 'pending',
          submitted_by: null,
          created_at: '2026-01-01T00:00:00Z',
          reviewed_at: null,
          reviewed_by: null,
          case_number: 1,
        }
        await sendSubmissionNotification(submission)
        const html = sendSpy.mock.calls[0]![0].html as string
        expect(html).toContain('href="https://example.org/ues/admin"')
        expect(html).not.toContain('href="https://example.org/admin"')
      })

      // Real bug: a listing's detail rows were built straight from
      // Object.entries(payload.details) — always the raw JSON key as the
      // label ("type" instead of "Type", or "t" for a field whose key got
      // mangled — see CategoryFieldEditor's own fix) and the raw stored
      // *value* for a select/tags field, never the admin-configured option
      // label. SubmissionCard.tsx's moderation-queue card already resolved
      // both through the category's own field config; this notification
      // now does too.
      afterEach(() => mockGetCategoryById.mockReset())

      it("resolves a listing's detail rows through the category's own field labels and option text, not the raw JSON", async () => {
        mockGetCommunityNotifyRecipients.mockResolvedValue(['ues-admin@example.com'])
        mockGetCategoryById.mockResolvedValue({
          id: 'cemetery',
          label: 'Cemetery',
          pluralLabel: 'Cemeteries',
          icon: 'cemetery',
          description: '',
          kind: 'listing',
          detailFields: [{ key: 'type', label: 'Type', type: 'select', options: [{ value: 'jewish', label: 'Jewish Cemetery' }] }],
        })
        const submission: SubmissionRow = {
          id: 's1',
          community_id: 'ues',
          operation: 'create',
          target_type: 'listing',
          target_id: null,
          payload: {
            category: 'cemetery',
            name: 'A Cemetery',
            anchorId: '',
            distance: null,
            address: '',
            phone: '',
            details: { type: 'jewish' },
          },
          note: null,
          status: 'pending',
          submitted_by: null,
          created_at: '2026-01-01T00:00:00Z',
          reviewed_at: null,
          reviewed_by: null,
          case_number: 1,
        }
        await sendSubmissionNotification(submission)
        const html = sendSpy.mock.calls[0]![0].html as string
        expect(html).toContain('Type')
        expect(html).toContain('Jewish Cemetery')
        // Neither the raw key nor the raw stored value on their own.
        expect(html).not.toMatch(/>type</)
        expect(html).not.toMatch(/>jewish</)
      })
    })

    // Real bug: every community's Google status changes used to email one
    // hardcoded address (NOTIFICATION_TO, or phillyjewishguide@gmail.com)
    // regardless of which community the listing belonged to, or which
    // admins had actually signed up for notifications — see
    // sendStatusChangeDigest's own comment.
    describe('sendStatusChangeDigest — per-community routing', () => {
      afterEach(() => mockGetCommunityNotifyRecipients.mockReset())

      it('routes each community\'s changes through its own configured notify list', async () => {
        mockGetCommunityNotifyRecipients.mockImplementation((slug: string) =>
          Promise.resolve(slug === 'philly' ? ['philly-admin@example.com'] : ['ues-admin@example.com']),
        )
        await sendStatusChangeDigest([
          { name: 'Kosher Bite', category: 'restaurant', from: 'OPERATIONAL', to: 'CLOSED_TEMPORARILY', communitySlug: 'philly' },
          { name: 'Bagel Shop', category: 'restaurant', from: 'OPERATIONAL', to: 'CLOSED_PERMANENTLY', communitySlug: 'ues' },
        ])

        expect(sendSpy).toHaveBeenCalledTimes(2)
        const calls = sendSpy.mock.calls.map((c) => c[0])
        expect(calls).toContainEqual(
          expect.objectContaining({ to: ['philly-admin@example.com'], subject: 'Kosher Bite is now temporarily closed' }),
        )
        expect(calls).toContainEqual(
          expect.objectContaining({ to: ['ues-admin@example.com'], subject: 'Bagel Shop is now permanently closed' }),
        )
      })

      it('never mixes one community\'s listings into another\'s digest email', async () => {
        mockGetCommunityNotifyRecipients.mockResolvedValue(['philly-admin@example.com'])
        await sendStatusChangeDigest([
          { name: 'Kosher Bite', category: 'restaurant', from: 'OPERATIONAL', to: 'CLOSED_TEMPORARILY', communitySlug: 'philly' },
          { name: 'Bagel Shop', category: 'restaurant', from: 'OPERATIONAL', to: 'CLOSED_PERMANENTLY', communitySlug: 'ues' },
        ])

        const phillyCall = sendSpy.mock.calls.find((c) => (c[0].html as string).includes('Kosher Bite'))!
        expect(phillyCall[0].html).not.toContain('Bagel Shop')
      })

      it('with no admin at all (from before the rule), sends nothing rather than to a site-wide address', async () => {
        mockGetCommunityNotifyRecipients.mockResolvedValue([])
        vi.stubEnv('NOTIFICATION_TO', 'fallback@example.com')
        await sendStatusChangeDigest([
          { name: 'Kosher Bite', category: 'restaurant', from: 'OPERATIONAL', to: 'CLOSED_TEMPORARILY', communitySlug: 'philly' },
        ])
        expect(sendSpy).not.toHaveBeenCalled()
      })
    })

    // Opt-in — nobody gets emailed about another admin's decision unless
    // they've turned it on (see the notify_review_emails migration's own
    // comment on why the default differs from new-submission notifications).
    describe('sendReviewActionNotification', () => {
      afterEach(() => mockGetReviewActionRecipients.mockReset())

      const listingSubmission: SubmissionRow = {
        id: 's1',
        community_id: 'ues',
        operation: 'create',
        target_type: 'listing',
        target_id: null,
        payload: { name: 'A Shul', anchorId: '', distance: null, address: '', phone: '' },
        note: null,
        status: 'approved',
        submitted_by: null,
        created_at: '2026-01-01T00:00:00Z',
        reviewed_at: '2026-01-01T00:05:00Z',
        reviewed_by: 'jane@example.com',
        case_number: 42,
      }

      it('emails every opted-in admin except the acting one', async () => {
        mockGetReviewActionRecipients.mockResolvedValue(['sam@example.com'])
        await sendReviewActionNotification(listingSubmission, 'approved', 'jane@example.com')
        expect(mockGetReviewActionRecipients).toHaveBeenCalledWith('ues', 'jane@example.com')
        expect(sendSpy).toHaveBeenCalledWith(
          expect.objectContaining({ to: ['sam@example.com'], subject: '#42 Approved — A Shul' }),
        )
      })

      // Subject leads with the plain case number, then the decision — the
      // two things someone scanning an inbox actually needs to know. WHO
      // did it is in the body instead, not the subject.
      it('leads the subject with the submission\'s own case number and the decision, capitalized', async () => {
        mockGetReviewActionRecipients.mockResolvedValue(['sam@example.com'])
        await sendReviewActionNotification(listingSubmission, 'rejected', 'jane@example.com')
        expect(sendSpy).toHaveBeenCalledWith(expect.objectContaining({ subject: '#42 Rejected — A Shul' }))
      })

      it("puts who acted in the body, not the subject", async () => {
        mockGetReviewActionRecipients.mockResolvedValue(['sam@example.com'])
        await sendReviewActionNotification(listingSubmission, 'approved', 'jane@example.com')
        const call = sendSpy.mock.calls[0]![0]
        expect(call.subject).not.toContain('jane@example.com')
        expect(call.html).toContain('approved by jane@example.com')
      })

      it('sends nothing when nobody has opted in', async () => {
        mockGetReviewActionRecipients.mockResolvedValue([])
        await sendReviewActionNotification(listingSubmission, 'rejected', 'jane@example.com')
        expect(sendSpy).not.toHaveBeenCalled()
      })

      it('names a category submission by its own label, not "a listing"', async () => {
        mockGetReviewActionRecipients.mockResolvedValue(['sam@example.com'])
        const categorySubmission: SubmissionRow = {
          ...listingSubmission,
          target_type: 'category',
          payload: { label: 'Kosher Butchers' },
        }
        await sendReviewActionNotification(categorySubmission, 'approved', 'jane@example.com')
        expect(sendSpy).toHaveBeenCalledWith(
          expect.objectContaining({ subject: '#42 Approved — Kosher Butchers' }),
        )
      })
    })

    // A local dev run now points at the same disposable Supabase project the
    // write-test suites use, so a real Resend send can fire from ordinary
    // local clicking-around — this is what lets a real inbox filter those out.
    describe('[DEV] subject tagging', () => {
      it('sends the subject unprefixed in production', async () => {
        await sendEmail({ to: 'a@example.com', subject: 'New listing suggestion', html: '<p>hi</p>' })
        expect(sendSpy).toHaveBeenCalledWith(expect.objectContaining({ subject: 'New listing suggestion' }))
      })

      it('prefixes the subject with [DEV] in any non-production environment', async () => {
        vi.stubEnv('NODE_ENV', 'development')
        vi.stubEnv('VERCEL_ENV', '')
        await sendEmail({ to: 'a@example.com', subject: 'New listing suggestion', html: '<p>hi</p>' })
        expect(sendSpy).toHaveBeenCalledWith(
          expect.objectContaining({ subject: '[DEV] New listing suggestion' }),
        )
      })

      // A Vercel preview, and the test suites' `next start`, are production
      // builds: NODE_ENV says 'production' there too. A preview reads the dev
      // database, so its emails went out looking like the live site's (the
      // health sweep, Nov 20). Only Vercel's own VERCEL_ENV tells live apart.
      it.each([
        ['a Vercel preview', 'preview'],
        ['a production build run locally (the test suites)', ''],
      ])('prefixes [DEV] on %s, though NODE_ENV is production', async (_where, vercelEnv) => {
        vi.stubEnv('NODE_ENV', 'production')
        vi.stubEnv('VERCEL_ENV', vercelEnv)
        await sendEmail({ to: 'a@example.com', subject: 'New listing suggestion', html: '<p>hi</p>' })
        expect(sendSpy).toHaveBeenCalledWith(
          expect.objectContaining({ subject: '[DEV] New listing suggestion' }),
        )
      })
    })
  })
})

// An "edit" notification used to list the PROPOSED listing and nothing else —
// every field, with no indication which one the submitter actually touched.
// A phone-number correction arrived as a full copy of the listing, and the
// only way to learn what was being suggested was to open the console. That is
// the same defect the moderation queue had and fixed; the email never got it.
describe('sendSubmissionNotification — an edit shows what changed', () => {
  const category = {
    id: 'restaurant',
    label: 'Food',
    detailFields: [{ key: 'website', type: 'url', label: 'Website' }],
  }

  const current = {
    id: 'listing-1',
    community_id: 'philly',
    category: 'restaurant',
    name: 'Luhv Vegan Bistro',
    anchor_id: 'community',
    distance: null,
    address: '1131 S 19th St, Philadelphia',
    phone: '(215) 555-0100',
    details: { website: 'https://old.example.com' },
    status: 'approved',
  }

  const submission = {
    id: 'sub-1',
    community_id: 'philly',
    operation: 'update',
    target_type: 'listing',
    target_id: 'listing-1',
    payload: {
      category: 'restaurant',
      name: 'Luhv Vegan Bistro',
      anchorId: 'community',
      distance: null,
      address: '1131 S 19th St, Philadelphia',
      phone: '(215) 555-0199',
      details: { website: 'https://old.example.com' },
    },
    note: null,
    status: 'pending',
    submitted_by: null,
    created_at: '2026-01-01T00:00:00Z',
    reviewed_at: null,
    reviewed_by: null,
    case_number: 1064,
  } as unknown as SubmissionRow

  let sendSpy: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.stubEnv('RESEND_API_KEY', 'key_123')
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('VERCEL_ENV', 'production')
    sendSpy = vi.fn().mockResolvedValue({ data: { id: 'abc' }, error: null })
    vi.mocked(Resend).mockImplementation(
      function () { return { emails: { send: sendSpy } } } as unknown as typeof Resend,
    )
    mockGetCommunityNotifyRecipients.mockResolvedValue(['admin@example.com'])
    mockGetCategoryById.mockResolvedValue(category)
    mockGetResourceRowById.mockResolvedValue(current)
  })

  afterEach(() => vi.unstubAllEnvs())

  function bodyOf(): string {
    return (sendSpy.mock.calls.at(-1)![0] as { html: string }).html
  }

  it('shows the changed field as before → after', async () => {
    await sendSubmissionNotification(submission)
    const html = bodyOf()
    expect(html).toContain('(215) 555-0100')
    expect(html).toContain('(215) 555-0199')
    expect(html).toContain('→')
  })

  it('leaves the untouched fields out of the diff', async () => {
    await sendSubmissionNotification(submission)
    // The website is identical in both, so it is not part of what this edit
    // proposes — listing it is the noise that made the old email unreadable.
    expect(bodyOf()).not.toContain('https://old.example.com')
  })

  // Best-effort email: a listing that has since been deleted, or a read that
  // fails, must still produce a usable notification rather than throwing
  // inside a .catch()-ed background call and sending nothing at all.
  it('still sends when the current listing cannot be read', async () => {
    mockGetResourceRowById.mockRejectedValue(new Error('gone'))
    await sendSubmissionNotification(submission)
    expect(bodyOf()).toContain('Luhv Vegan Bistro')
  })
})

// ── Bodies, not just routing ─────────────────────────────────────────────────
//
// Everything above this point tested who an email goes to, what its subject
// says, and that sending works. Almost nothing tested what is actually IN the
// body — which is how "#undefined" reached real moderators and stayed there,
// and how an edit notification could list a whole listing without ever saying
// which field changed. Routing being right is not the same as the email being
// usable.

function harness() {
  const state = { spy: vi.fn() }
  beforeEach(() => {
    vi.stubEnv('RESEND_API_KEY', 'key_123')
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('VERCEL_ENV', 'production')
    state.spy = vi.fn().mockResolvedValue({ data: { id: 'x' }, error: null })
    vi.mocked(Resend).mockImplementation(
      function () { return { emails: { send: state.spy } } } as unknown as typeof Resend,
    )
  })
  afterEach(() => vi.unstubAllEnvs())
  return {
    last: () => state.spy.mock.calls.at(-1)![0] as { to: string | string[]; subject: string; html: string },
  }
}

describe('magic-link emails', () => {
  const h = harness()
  // A sign-in link IS the credential. If it never reaches the body intact,
  // nobody can get into the admin console at all — and these two functions are
  // near-identical, which is exactly the shape a copy/paste error hides in.
  const link = 'https://example.com/auth/callback?token_hash=abc123&type=magiclink'

  it('puts the admin link in the body, intact, addressed to the requester', async () => {
    await sendAdminMagicLink('admin@example.com', link)
    const { to, html } = h.last()
    expect(to).toBe('admin@example.com')
    // &amp; is the correct encoding of & inside an href — the browser decodes
    // it — so assert on the token rather than the raw ampersand.
    expect(html).toContain('token_hash=abc123')
    expect(html).toContain('type=magiclink')
    expect(html).toMatch(/<a href="https:\/\/example\.com\/auth\/callback\?token_hash=abc123&amp;type=magiclink"/)
  })

  it('does not cross the two sign-in emails', async () => {
    await sendAdminMagicLink('admin@example.com', link)
    const admin = h.last()
    await sendInboxMagicLink('viewer@example.com', link)
    const inbox = h.last()

    expect(admin.subject).toContain('Resource Moderation')
    expect(admin.html).toContain('Sign in to Resource Moderation')
    expect(inbox.subject).toContain('Inbox')
    expect(inbox.html).toContain('Sign in to the Inbox')
    // The distinguishing half, asserted in both directions: an inbox link that
    // says "Resource Moderation" tells the recipient they are signing in to
    // something they may not have access to.
    expect(inbox.html).not.toContain('Resource Moderation')
    expect(admin.html).not.toContain('Sign in to the Inbox')
  })

  it('names the address the link is bound to, so a forwarded one is obviously wrong', async () => {
    await sendInboxMagicLink('viewer@example.com', link)
    expect(h.last().html).toContain('viewer@example.com')
  })
})

describe('sendStatusChangeDigest — the body', () => {
  const h = harness()
  beforeEach(() => {
    mockGetCommunityNotifyRecipients.mockResolvedValue(['admin@example.com'])
  })

  it('renders each change as name, category, and from → to', async () => {
    await sendStatusChangeDigest([
      { name: "Goldi's", category: 'Food', from: 'OPERATIONAL', to: 'CLOSED_PERMANENTLY', communitySlug: 'philly' },
    ])
    const { html } = h.last()
    // Apostrophes are left as-is: escapeHtml covers & < > " only, which is
    // sufficient because every attribute in these templates is double-quoted.
    expect(html).toContain("Goldi's")
    expect(html).toContain('Food')
    // Words, not Google's enum — "OPERATIONAL → CLOSED_PERMANENTLY" is not
    // something an admin should have to translate at a glance.
    expect(html).toContain('open')
    expect(html).toContain('permanently closed')
    expect(html).not.toContain('OPERATIONAL')
  })

  it('names the single listing in the subject, and counts them when there are several', async () => {
    await sendStatusChangeDigest([
      { name: 'Solo Cafe', category: 'Food', from: 'OPERATIONAL', to: 'CLOSED_TEMPORARILY', communitySlug: 'philly' },
    ])
    expect(h.last().subject).toBe('Solo Cafe is now temporarily closed')

    await sendStatusChangeDigest([
      { name: 'A', category: 'Food', from: 'OPERATIONAL', to: 'CLOSED_TEMPORARILY', communitySlug: 'philly' },
      { name: 'B', category: 'Food', from: 'CLOSED_TEMPORARILY', to: 'OPERATIONAL', communitySlug: 'philly' },
    ])
    expect(h.last().subject).toBe('2 listings changed status on Google')
  })

  it('lists every change, not just the first', async () => {
    await sendStatusChangeDigest([
      { name: 'First Place', category: 'Food', from: 'OPERATIONAL', to: 'CLOSED_TEMPORARILY', communitySlug: 'philly' },
      { name: 'Second Place', category: 'Grocery', from: 'CLOSED_TEMPORARILY', to: 'OPERATIONAL', communitySlug: 'philly' },
    ])
    const { html } = h.last()
    expect(html).toContain('First Place')
    expect(html).toContain('Second Place')
  })
})

// One email a night per community (Nov 12, nightlyEmail.ts) goes to that
// community's admins, as every per-watch email before it did.
describe('sendNightlyEmail — to the community’s admins', () => {
  const h = harness()
  beforeEach(() => mockGetCommunityNotifyRecipients.mockResolvedValue(['admin@example.com']))

  it('sends the subject and body it is given to that community’s admins', async () => {
    await sendNightlyEmail('philly', { subject: 'Philly Jewish Guide · Nightly watches: 5 to check', html: '<p>hi</p>' })
    expect(mockGetCommunityNotifyRecipients).toHaveBeenCalledWith('philly')
    expect(h.last()).toMatchObject({ to: ['admin@example.com'], html: '<p>hi</p>' })
    expect(h.last().subject).toContain('Nightly watches: 5 to check')
  })
})

// escapeHtml is unit-tested in isolation at the top of this file, which proves
// the function works and nothing about whether it is actually APPLIED. These
// values are attacker-controlled: anyone on the internet can submit a listing.
describe('user-supplied text never reaches an inbox as live HTML', () => {
  const h = harness()
  const XSS = '<script>alert(1)</script>'

  beforeEach(() => {
    mockGetCommunityNotifyRecipients.mockResolvedValue(['admin@example.com'])
    mockGetCategoryById.mockResolvedValue({ id: 'restaurant', label: 'Food', detailFields: [] })
    mockGetResourceRowById.mockResolvedValue(null)
  })

  it('escapes a submitted listing name and note in the admin notification', async () => {
    await sendSubmissionNotification({
      id: 's1', community_id: 'philly', operation: 'create', target_type: 'listing', target_id: null,
      payload: { category: 'restaurant', name: XSS, anchorId: 'community', distance: null, address: '1 Main St', phone: '', details: {} },
      note: XSS, status: 'pending', submitted_by: { name: XSS },
      created_at: '2026-01-01T00:00:00Z', reviewed_at: null, reviewed_by: null, case_number: 1,
    } as unknown as SubmissionRow)
    const { html } = h.last()
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;')
  })

  it('escapes a listing name in the status digest', async () => {
    await sendStatusChangeDigest([
      { name: XSS, category: XSS, from: 'OPERATIONAL', to: 'CLOSED_TEMPORARILY', communitySlug: 'philly' },
    ])
    expect(h.last().html).not.toContain('<script>')
  })
})


describe('namedSender', () => {
  it('puts the name before a bare address', () => {
    expect(namedSender('notifications@x.org', 'Philly Jewish Guide')).toBe('"Philly Jewish Guide" <notifications@x.org>')
  })
  it('leaves an address that already has a name, and one with no name to add', () => {
    expect(namedSender('Guide <notifications@x.org>', 'Philly Jewish Guide')).toBe('Guide <notifications@x.org>')
    expect(namedSender('notifications@x.org', null)).toBe('notifications@x.org')
    expect(namedSender('notifications@x.org', '  ')).toBe('notifications@x.org')
  })
  it('keeps quotes, brackets and line breaks in a name from breaking the header', () => {
    expect(namedSender('n@x.org', 'The "Best" <Guide>\r\nBcc: a@b.c')).toBe('"The Best GuideBcc: a@b.c" <n@x.org>')
  })
})

// Every email is about a community, so every send says which, and goes out
// in its name; only the two sign-in links have none (they get the default
// community's). Read from the source, so a new email can't be added without.
describe('every sendEmail call names its community', () => {
  it.each(['email.ts', 'confirmationEmail.ts', 'subscriberEmail.ts'])('%s', async (file) => {
    const { readFileSync } = await import('node:fs')
    const src = readFileSync(new URL(`./${file}`, import.meta.url), 'utf8')
    const calls = [...src.matchAll(/(?<!function )sendEmail\(\{/g)].map((m) => {
      let depth = 0
      let i = m.index! + 'sendEmail('.length
      for (; i < src.length; i++) {
        if (src[i] === '{') depth++
        else if (src[i] === '}' && --depth === 0) break
      }
      return src.slice(m.index!, i + 1)
    })
    expect(calls.length).toBeGreaterThan(0)
    const without = calls.filter((c) => !/\bcommunity:/.test(c) && !/sign-in link/.test(c))
    expect(without).toEqual([])
  })
})

// Tracker 100 (Nov 27): a person's email to the community's own address,
// passed to the admins so a Reply answers the sender.
describe('sendForwardedEmail', () => {
  let sendSpy: ReturnType<typeof vi.fn>
  beforeEach(() => {
    vi.stubEnv('RESEND_API_KEY', 'key_123')
    vi.stubEnv('VERCEL_ENV', 'production')
    sendSpy = vi.fn().mockResolvedValue({ data: { id: 'abc' }, error: null })
    vi.mocked(Resend).mockImplementation(function () { return { emails: { send: sendSpy } } } as unknown as typeof Resend)
    mockGetCommunityNotifyRecipients.mockResolvedValue(['admin@example.com'])
    mockResolveCommunity.mockResolvedValue({ name: 'Philly Jewish Guide' })
  })
  afterEach(() => vi.unstubAllEnvs())

  it('goes to the admins, Reply-To the sender, once per received email', async () => {
    await sendForwardedEmail('philly', { emailId: 'em_1', from: 'Dana <dana@gmail.com>', to: 'philly@in.example.org', subject: 'Re: your listing', date: '2026-11-27T15:00:00Z', text: 'They close at 3 <Fridays>', attachments: ['menu.pdf'] })
    const [email, options] = sendSpy.mock.calls[0]
    expect(email).toMatchObject({ to: ['admin@example.com'], replyTo: 'dana@gmail.com', subject: 'Fwd: Re: your listing' })
    expect(options).toEqual({ idempotencyKey: 'forward/em_1' })
    expect(email.html).toContain('They close at 3 &lt;Fridays&gt;')
    expect(email.html).toContain('menu.pdf')
    expect(email.html).toContain('Dana &lt;dana@gmail.com&gt;')
  })
})
