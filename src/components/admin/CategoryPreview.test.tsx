// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type ReactNode } from 'react'
import type { DirectoryResource } from '@/types'
import type { CategoryConfig } from '@/lib/categories'
import { PREVIEW_SEND_ERROR } from '@/lib/previewSend'
import { makeListing } from '@/test/providerFixtures'
import { FOOD } from '@/test/editorFixtures'
import { renderWithProviders } from '@/test/renderWithProviders'
import { mockRouter } from '@/test/nextNavigationMock'
import TellUsSheet from '@/components/TellUsSheet'
import BoxEditSheet from '@/components/resources/BoxEditSheet'
import CategoryPreview from './CategoryPreview'

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/test-community',
  useSearchParams: () => new URLSearchParams(),
}))

// The bot check configured, as on the live site, and a challenge that never
// finishes, as in the preview's about:blank frame: nothing here may wait for
// one (a send that did sat on "Sending…" for good).
vi.hoisted(() => vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', 'test-site-key'))
vi.mock('@/components/TurnstileWidget', () => ({ default: () => null }))
vi.mock('@/lib/useIsMobile', () => ({ useIsMobile: () => true, useMeasuredIsMobile: () => true }))
vi.mock('@vercel/analytics', () => ({ track: vi.fn() }))

// The frame is an iframe portal and the header/footer are the site's own;
// none of that is what's under test here. The directory is a stub listing
// each item with an Edit, so what's tested is the preview's own wiring:
// which editor Edit opens, and where its Send goes. Beside it, the two
// things on the real page that open their own senders, the real ones: the
// page's "+" (the "+ Add" box, TellUsSheet) and a box's own Edit on an
// opened listing (BoxEditSheet), here the Website box.
vi.mock('./DevicePreviewFrame', () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }))
vi.mock('@/components/SiteHeader', () => ({ default: () => null }))
vi.mock('@/components/SiteFooter', () => ({ default: () => null }))
vi.mock('@/components/resources/GenericDirectory', () => ({
  default: function Directory({ category, items, onEdit }: { category: CategoryConfig; items: DirectoryResource[]; onEdit: (item: DirectoryResource) => void }) {
    const [adding, setAdding] = useState(false)
    const [boxOf, setBoxOf] = useState<DirectoryResource | null>(null)
    const website = category.detailFields.find((f) => f.key === 'website')!
    return (
      <>
        <ul data-testid="directory">
          {items.map((item) => (
            <li key={item.id}>
              {item.name} · {item.phone} · {String(item.website ?? '')}
              <button type="button" onClick={() => onEdit(item)}>
                Edit {item.name}
              </button>
              <button type="button" onClick={() => setBoxOf(item)}>
                Edit {item.name}’s website
              </button>
            </li>
          ))}
        </ul>
        <button type="button" aria-label="Add" onClick={() => setAdding(true)} />
        {adding && <TellUsSheet isOpen onClose={() => setAdding(false)} category={category} />}
        {boxOf && <BoxEditSheet item={boxOf} category={category} edit={{ title: 'Website', fields: [website] }} onClose={() => setBoxOf(null)} />}
      </>
    )
  },
}))

const bakery = makeListing({ id: 'sweet-box', category: 'restaurant', name: 'Sweet Box Bakery', address: '339 S 13th St', phone: '(267) 975-1711', website: 'https://shopsweetbox.com' })

/** Every request the preview made, by URL and method. Reads of the guide's
 *  listings answer with the bakery; anything else answers `{ ok: true }`,
 *  so a send that slipped through would look like it worked. */
function stubFetch() {
  const calls: { url: string; method: string }[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), method: init?.method ?? 'GET' })
      const body = String(url).includes('/api/resources') ? { ok: true, resources: [bakery] } : { ok: true, ids: [] }
      return new Response(JSON.stringify(body), { status: 200 })
    }),
  )
  return calls
}

// Next's router as it behaves here: the entry written as it lands (at once).
beforeEach(() => {
  mockRouter.push.mockImplementation((url: string) => window.history.pushState({}, '', url))
  mockRouter.replace.mockImplementation((url: string) => window.history.replaceState({}, '', url))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  mockRouter.push.mockReset()
  mockRouter.replace.mockReset()
})

describe('CategoryPreview', () => {
  it('Edit opens the visitors’ editor, and its Send shows the change in the preview without sending it', async () => {
    const u = userEvent.setup()
    const calls = stubFetch()
    renderWithProviders(<CategoryPreview category={FOOD} onClose={() => {}} />)

    await u.click(await screen.findByRole('button', { name: 'Edit Sweet Box Bakery' }))
    expect(screen.getByRole('heading', { name: 'Edit listing' })).toBeInTheDocument()
    await u.click(screen.getByTestId('editor-row-contact'))
    const phone = screen.getByLabelText('Phone')
    await u.clear(phone)
    await u.type(phone, '2676066613')
    await u.click(screen.getByRole('button', { name: 'Done' }))
    await u.click(screen.getByRole('button', { name: 'Send 1 change' }))

    expect(screen.getByTestId('directory')).toHaveTextContent('Sweet Box Bakery · (267) 606-6613')
    // The one read of the category's listings, and nothing sent.
    expect(calls).toEqual([{ url: expect.stringContaining('/api/resources?category=restaurant'), method: 'GET' }])
  })

  // The user, Nov 9: "I'm not seeing an edit listing option in the preview".
  it('A listing has Edit listing at its foot; its Send shows the change there without sending it', async () => {
    const u = userEvent.setup()
    const calls = stubFetch()
    renderWithProviders(<CategoryPreview category={FOOD} view="listing" onClose={() => {}} />)

    await u.click(await screen.findByRole('button', { name: 'Edit listing' }))
    expect(screen.getByRole('heading', { name: 'Edit listing' })).toBeInTheDocument()
    await u.click(screen.getByTestId('editor-row-contact'))
    const phone = screen.getByLabelText('Phone')
    await u.clear(phone)
    await u.type(phone, '2676066613')
    await u.click(screen.getByRole('button', { name: 'Done' }))
    await u.click(screen.getByRole('button', { name: 'Send 1 change' }))

    expect(await screen.findByText(/\(267\) 606-6613/)).toBeInTheDocument()
    expect(screen.queryByText(/\(267\) 975-1711/)).toBeNull()
    expect(calls.filter((c) => c.method !== 'GET')).toEqual([])
  })

  it('a box’s own Edit on an opened listing shows the change in the preview, with nothing in the queue', async () => {
    const u = userEvent.setup()
    const calls = stubFetch()
    renderWithProviders(<CategoryPreview category={FOOD} onClose={() => {}} />)

    await u.click(await screen.findByRole('button', { name: 'Edit Sweet Box Bakery’s website' }))
    const website = screen.getByRole('textbox', { name: 'Website' })
    await u.clear(website)
    await u.type(website, 'https://sweetboxbakery.com')
    await u.click(screen.getByRole('button', { name: 'Send' }))

    // The visitor's own "Sent", and the listing behind it already changed.
    expect(await screen.findByTestId('box-edit-sent')).toHaveTextContent('Sent')
    expect(screen.getByTestId('directory')).toHaveTextContent('Sweet Box Bakery · (267) 975-1711 · https://sweetboxbakery.com')
    expect(calls.filter((c) => c.method !== 'GET')).toEqual([])
  })

  it('the page’s Tell us opens the box, which reads nothing, and filling it in yourself adds the place to the preview only', async () => {
    const u = userEvent.setup()
    const calls = stubFetch()
    renderWithProviders(<CategoryPreview category={FOOD} onClose={() => {}} />)

    await u.click(await screen.findByRole('button', { name: 'Add' }))
    // The box as a visitor sees it, but nothing is sent (it would be kept
    // and read, which is paid for): it says it's the preview, and keeps
    // what was written.
    await u.type(screen.getByLabelText('Your message'), 'Sweet Box has a new phone number')
    await u.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(PREVIEW_SEND_ERROR)
    expect(screen.getByLabelText('Your message')).toHaveValue('Sweet Box has a new phone number')

    // The other path: the by-hand editor, a new place.
    await u.click(screen.getByRole('button', { name: 'Add a place yourself' }))
    await u.type(screen.getByPlaceholderText('Search by name or address…'), 'Kosher Corner')
    await u.click(screen.getByRole('button', { name: 'Next' }))
    // Starts with the name typed.
    expect(screen.getByTestId('editor-row-name')).toHaveTextContent('Kosher Corner')
    await u.click(screen.getByTestId('editor-row-contact'))
    await u.type(screen.getByLabelText('Address'), '1500 Walnut St')
    await u.click(screen.getByRole('button', { name: 'Done' }))
    await u.click(screen.getByRole('button', { name: 'Send' }))

    expect(await screen.findByTestId('editor-sent')).toBeInTheDocument()
    expect(screen.getByTestId('directory')).toHaveTextContent('Kosher Corner')
    // Reads of the guide's listings only: no read of the message, nothing sent.
    expect(calls.filter((c) => c.method !== 'GET')).toEqual([])
    expect(calls.every((c) => c.url.includes('/api/resources'))).toBe(true)
  })

  // The user, Nov 7: beside a field, Adding opens on it. That opened row
  // isn't a screen in the history: beside the page, the admin's Back first
  // closed a row they never saw open, and full size it took the field away
  // again. A row opened by hand, full size, still is one.
  it('opens Adding on the field it’s given, its row not in the history', async () => {
    const u = userEvent.setup()
    stubFetch()
    // A row in the history has its address (stepAddress.ts).
    const editorStep = () => new URLSearchParams(window.location.search).get('row') ?? undefined
    window.history.replaceState({}, '', '/philly/admin/categories/food')
    const { unmount } = renderWithProviders(<CategoryPreview category={FOOD} inline view="adding" focusField="kosherCert" onClose={() => {}} />)
    expect(await screen.findByTestId(/^editor-open-/)).toHaveTextContent('Kosher Certification')
    expect(editorStep()).toBeUndefined()
    unmount()
    const full = renderWithProviders(<CategoryPreview category={FOOD} view="adding" focusField="kosherCert" onClose={() => {}} />)
    expect(await screen.findByTestId(/^editor-open-/)).toHaveTextContent('Kosher Certification')
    expect(editorStep()).toBeUndefined()
    full.unmount()
    renderWithProviders(<CategoryPreview category={FOOD} view="adding" onClose={() => {}} />)
    await u.click(await screen.findByRole('button', { name: 'About' }))
    expect(screen.getByTestId('editor-open-about')).toBeInTheDocument()
    await waitFor(() => expect(editorStep()).toBe('about'))
  })

  // The user, Nov 9: a new page's preview, before anyone adds a place.
  it('shows a made-up place on a page with no places, on Page and A listing, and sends nothing', async () => {
    const calls: { url: string; method: string }[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url: String(url), method: init?.method ?? 'GET' })
        return new Response(JSON.stringify({ ok: true, resources: [] }), { status: 200 })
      }),
    )
    const page = { ...FOOD, label: 'Restaurant', pluralLabel: 'Restaurants' }
    const { unmount } = renderWithProviders(<CategoryPreview category={page} onClose={() => {}} />)
    expect(await screen.findByTestId('made-up-note')).toHaveTextContent('A made-up place')
    expect(screen.getByTestId('directory')).toHaveTextContent('A restaurant · (215) 555-0100')
    unmount()

    renderWithProviders(<CategoryPreview category={page} view="listing" onClose={() => {}} />)
    expect(await screen.findByTestId('made-up-note')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'A restaurant' })).toBeInTheDocument()
    expect(screen.queryByText('No places on this page yet.')).toBeNull()
    expect(calls.filter((c) => c.method !== 'GET')).toEqual([])
  })

  it('shows no made-up place once the page has a real one', async () => {
    stubFetch()
    renderWithProviders(<CategoryPreview category={FOOD} onClose={() => {}} />)
    expect(await screen.findByRole('button', { name: 'Edit Sweet Box Bakery' })).toBeInTheDocument()
    expect(screen.queryByTestId('made-up-note')).toBeNull()
    expect(screen.getByTestId('directory')).not.toHaveTextContent('A place')
  })
})
