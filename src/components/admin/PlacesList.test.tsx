// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'
import { mockRouter } from '@/test/nextNavigationMock'
import { renderWithProviders } from '@/test/renderWithProviders'
import { makeCategory } from '@/test/providerFixtures'
import { ADMIN_AREA_TAPPED } from '@/lib/adminNav'
import { fetchJson } from '@/lib/fetchJson'
import type { AdminPlace } from '@/lib/adminPlaces'
import type ListingEditorScreen from './ListingEditorScreen'
import PlacesList from './PlacesList'
import { forgetWatchJobs } from './useWatchJobs'

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => window.location.pathname,
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/lib/fetchJson', () => ({ fetchJson: vi.fn(), parseOkJson: vi.fn() }))
// The editor is the site's own (ListingEditor's tests cover it); here, what
// Places hands it.
const editor = vi.hoisted(() => ({ props: null as null | ComponentProps<typeof ListingEditorScreen> }))
vi.mock('./ListingEditorScreen', () => ({
  default: (props: ComponentProps<typeof ListingEditorScreen>) => {
    editor.props = props
    return (
      <>
        <h2>{props.heading}</h2>
        {props.adminSave?.beside}
      </>
    )
  },
}))

const day = new Date(2026, 9, 17, 12).toISOString()
const place = (name: string, over: Partial<AdminPlace> = {}): AdminPlace => ({
  id: name.toLowerCase().replace(/\W+/g, '-'),
  name,
  category: 'food',
  status: 'approved',
  hasAddress: true,
  changedAt: day,
  listing: { id: name, category: 'food', name, anchorId: 'all', distance: 0, address: '1 Main St' },
  ...over,
})
const categories = [makeCategory({ id: 'food', label: 'Food', pluralLabel: 'Food' }), makeCategory({ id: 'networking', label: 'Networking', pluralLabel: 'Networking' }), makeCategory({ id: 'map', label: 'Map', pluralLabel: 'Map', kind: 'map' } as never)]
const places = [
  place('Goldie'),
  place('Base Philadelphia', { category: 'networking', hasAddress: false }),
  place('Old Deli', { status: 'archived' }),
]

/** What the jobs answer; none, and nothing's known to check anything. */
let jobsToServe: [string, Record<string, unknown>][] = []

const menu = (name: RegExp) => screen.getByRole('button', { name })
async function choose(name: RegExp, option: RegExp) {
  const user = userEvent.setup()
  await user.click(menu(name))
  await user.click(screen.getByRole('menuitemradio', { name: option }))
}

function renderPlaces(list = places) {
  vi.mocked(fetchJson).mockImplementation(async (url, init) => {
    if (init?.method) return { ok: true }
    if (String(url).includes('/api/admin/listings')) return { ok: true, places: list, categories }
    if (String(url).includes('/api/admin/categories')) return { ok: true, categories }
    const job = jobsToServe.find(([path]) => String(url).includes(path))
    if (job) return { ok: true, ...job[1] }
    throw new Error('down')
  })
  renderWithProviders(<PlacesList token="tok" />, { community: { slug: 'philly' } })
}
const sent = (method: string) =>
  vi
    .mocked(fetchJson)
    .mock.calls.filter(([, init]) => init?.method === method)
    .map(([url]) => url)

// Next's router as it behaves here: the entry written as it lands (at once).
beforeEach(() => {
  window.history.replaceState(null, '', '/philly/admin/places')
  mockRouter.push.mockImplementation((url: string) => window.history.pushState({}, '', url))
  mockRouter.replace.mockImplementation((url: string) => window.history.replaceState({}, '', url))
})
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
  editor.props = null
  jobsToServe = []
  forgetWatchJobs()
})

describe('Places', () => {
  // Nov 1 (WatchE19): it was at the foot, and went unseen.
  // Nov 25 (item 95): Watches opens from Reports now.
  it('has no Watches row', async () => {
    renderPlaces()
    await screen.findByRole('region', { name: 'Places' })
    expect(screen.queryByRole('link', { name: /Watches/ })).toBeNull()
  })

  // Page E, boards 4 and 5 (Jan 2): the same two menus on a phone and a
  // computer, with Add at the row's right end there and floating on a phone.
  it('has On the site, Category and Add in one row, and no Filters sheet, Not checked or Lists', async () => {
    renderPlaces()
    const add = await screen.findByRole('button', { name: 'Add a place' })
    const row = add.closest('[data-testid="places-filters"]') as HTMLElement
    expect(within(row).getAllByRole('button').map((b) => b.textContent)).toEqual(['On the site', 'Category', 'Add'])
    expect(row.lastElementChild).toBe(add)
    expect(add).toHaveClass('max-md:fixed')
    expect(screen.queryByRole('button', { name: /^Filters|Not checked|^Lists/ })).toBeNull()
  })

  it('Add goes to the top, to one box with Fill it in yourself under it', async () => {
    const user = userEvent.setup()
    const scrollTo = vi.fn()
    vi.stubGlobal('scrollTo', scrollTo)
    renderPlaces()
    await user.click(await screen.findByRole('button', { name: 'Add a place' }))
    expect(scrollTo).toHaveBeenCalledWith(0, 0)
    expect(screen.getByRole('heading', { name: 'Add places' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'A name, or a link to a place or a list' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Fill it in yourself' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add a place' })).not.toBeInTheDocument()
    vi.unstubAllGlobals()
  })

  it('lists what’s on the site, by name, each with its category and what’s wrong', async () => {
    renderPlaces()
    const list = await screen.findByRole('region', { name: 'Places' })
    expect(within(list).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Open Base Philadelphia', 'Open Goldie'])
    expect(screen.getByRole('button', { name: 'Open Base Philadelphia' })).toHaveTextContent(/Base PhiladelphiaNetworking · No address$/)
    expect(screen.getByRole('button', { name: 'Open Goldie' })).toHaveTextContent(/GoldieFood$/)
  })

  it('tells two places with one name apart by their street', async () => {
    renderPlaces([
      place('ACME', { id: 'acme-1', listing: { id: 'acme-1', category: 'food', name: 'ACME', anchorId: 'all', distance: 0, address: '1 Main St, Philadelphia' } }),
      place('ACME', { id: 'acme-2', listing: { id: 'acme-2', category: 'food', name: 'ACME', anchorId: 'all', distance: 0, address: '9 Oak Ave, Bala Cynwyd' } }),
      place('Goldie'),
    ])
    await screen.findByRole('region', { name: 'Places' })
    expect(screen.getByRole('button', { name: 'Open ACME, 1 Main St' })).toHaveTextContent(/ACMEFood · 1 Main St$/)
    expect(screen.getByRole('button', { name: 'Open ACME, 9 Oak Ave' })).toHaveTextContent(/ACMEFood · 9 Oak Ave$/)
    expect(screen.getByRole('button', { name: 'Open Goldie' })).toHaveTextContent(/GoldieFood$/)
  })

  it('shows the first 50, all of them, and folds back to 50', async () => {
    const user = userEvent.setup()
    renderPlaces(Array.from({ length: 52 }, (_, i) => place(`Place ${String(i).padStart(2, '0')}`)))
    const rows = () => within(screen.getByRole('region', { name: 'Places' })).getAllByRole('button').length
    const all = await screen.findByRole('button', { name: 'Show all 52' })
    expect(rows()).toBe(50)
    await user.click(all)
    expect(rows()).toBe(52)
    await user.click(screen.getByRole('button', { name: 'Show fewer' }))
    expect(rows()).toBe(50)
  })

  it('Archived is a choice in the first menu, and says so in the address', async () => {
    renderPlaces()
    await screen.findByRole('region', { name: 'Places' })
    await choose(/^On the site/, /^Archived \(1\)/)
    expect(menu(/^On the site: Archived/)).toHaveTextContent('Archived')
    expect(screen.getByRole('button', { name: 'Open Old Deli' })).toHaveTextContent('Archived Oct 17')
    expect(screen.queryByRole('button', { name: 'Open Goldie' })).toBeNull()
    expect(window.location.search).toBe('?show=archived')
    await choose(/^On the site/, /^No address \(1\)/)
    expect(screen.getByRole('button', { name: 'Open Base Philadelphia' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Open Goldie' })).toBeNull()
  })

  // The user, Oct 31: Map, Eruv and Zmanim aren't places.
  it('the category menu lists only categories of places', async () => {
    const user = userEvent.setup()
    renderPlaces()
    await screen.findByRole('region', { name: 'Places' })
    await user.click(menu(/^Category/))
    const names = screen.getAllByRole('menuitemradio').map((o) => o.textContent)
    expect(names).toEqual(['All categories', 'Food (1)', 'Networking (1)'])
  })

  // The user, Nov 4: "if we are looking at archived and hit category filter
  // it should only show categories that would show up. With a number too."
  it('the category menu lists only the categories under the other menus, with how many', async () => {
    const user = userEvent.setup()
    renderPlaces()
    await screen.findByRole('region', { name: 'Places' })
    await choose(/^On the site/, /^Archived/)
    await user.click(menu(/^Category/))
    expect(screen.getAllByRole('menuitemradio').map((o) => o.textContent)).toEqual(['All categories', 'Food (1)'])
  })

  // Old links to a watch's places, or to Not checked (gone Jan 2), land on
  // every place.
  it('an old ?watch= or ?checked= link shows every place', async () => {
    window.history.replaceState(null, '', '/philly/admin/places?watch=nothing&checked=not-watched')
    renderPlaces()
    expect(await screen.findByRole('button', { name: 'Open Goldie' })).toHaveTextContent(/GoldieFood$/)
    expect(screen.getByRole('button', { name: 'Open Base Philadelphia' })).toBeInTheDocument()
  })

  // Settings' Lists (page E, board 11; in Places until Jan 2): the lists added
  // to the site. Nothing says "watch" or when one was read.
  describe('Lists', () => {
    const food = makeCategory({ id: 'food', label: 'Food', pluralLabel: 'Food', detailFields: [{ key: 'kosherCert', label: 'Hechsher', type: 'select', holds: 'hechsher', options: [] }] })
    const eats = [place('Alpha'), place('Bravo'), place('Charlie')]
    const kinds = (bad = false) => [{ id: 'kosher', name: 'Kosher certification', tracked: [{ name: 'Keystone-K', status: bad ? 'Not loading since Dec 20' : 'Read Dec 23', bad, page: '', watch: { id: 'w1', active: true, url: 'https://keystone.example/list' } }, { name: 'An old list', status: 'Stopped', bad: false, page: '', watch: { id: 'w0', active: false, url: 'https://old.example/' } }], fixes: [], lastAt: null }]
    const eventsPage = makeCategory({ id: 'events', label: 'Event', pluralLabel: 'Events', detailFields: [{ key: 'when', label: 'When', type: 'when', renderAs: 'row' }] } as never)
    function renderFood(address = '', bad = false, calendars: unknown[] | null = null, lists: unknown[] | null = null, then?: () => void) {
      window.history.replaceState(null, '', `/philly/admin/lists${address}`)
      vi.mocked(fetchJson).mockImplementation(async (url, init) => {
        const u = String(url)
        if (init?.method) return { ok: true }
        const pages = calendars ? [food, eventsPage] : [food]
        if (u.includes('/api/admin/listings')) return { ok: true, places: eats, categories: pages }
        if (u.includes('/api/admin/categories')) return { ok: true, categories: pages }
        if (u.includes('watches/events')) return { ok: true, sources: calendars ?? [] }
        if (u.includes('watches/kosher')) return { ok: true, lists: [], places: [{ id: eats[0].listing.id, on: [{ list: 'keystone', who: 'Keystone-K' }] }, { id: eats[1].listing.id, on: [{ list: 'keystone', who: 'Keystone-K' }] }] }
        if (u.includes('watches/eruv')) return { ok: true, available: true, eruvim: [] }
        if (u.includes('watches/runs')) return { ok: true, available: true, kinds: lists ?? kinds(bad), off: [] }
        if (u.includes('api/admin/drafts')) return { ok: true, drafts: [] }
        return { ok: true, available: true, kinds: lists ?? kinds(bad), off: [], places: [], hospitals: [], links: [], newsletters: [], counts: {} }
      })
      then?.()
      renderWithProviders(<PlacesList token="tok" />, { community: { slug: 'philly' } })
    }

    it('are each with the category its places are in; a stopped one isn’t listed', async () => {
      renderFood()
      await waitFor(() => expect(within(screen.getByRole('region', { name: 'Lists added' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Keystone-KFood']))
      expect(screen.getByTestId('lists-screen')).not.toHaveTextContent(/read|watch/i)
    })

    // Dec 24: a list given in Add's box has no reader of its own, so no
    // coverage names it; its places are those that say its certifier.
    it('a list given in Add’s box is listed like the others, with the places that say its certifier', async () => {
      const vaad = { id: 'kosher', name: 'Kosher certification', tracked: [{ name: 'Made-up Vaad', status: 'Read Dec 23', bad: false, page: '', watch: { id: 'w9', active: true, url: 'https://vaad.example/list' } }], fixes: [], lastAt: null }
      const page = makeCategory({ id: 'food', label: 'Food', pluralLabel: 'Food', detailFields: [{ key: 'kosherCert', label: 'Hechsher', type: 'select', holds: 'hechsher', options: [{ value: 'Made-up Vaad', label: 'Made-up Vaad' }] }] })
      const charlie = place('Charlie')
      const places = [place('Alpha'), { ...charlie, listing: { ...charlie.listing, kosherCert: ['Made-up Vaad'] } }]
      window.history.replaceState(null, '', '/philly/admin/lists')
      vi.mocked(fetchJson).mockImplementation(async (url) => {
        const u = String(url)
        if (u.includes('/api/admin/listings')) return { ok: true, places, categories: [page] }
        if (u.includes('/api/admin/categories')) return { ok: true, categories: [page] }
        if (u.includes('watches/events')) return { ok: true, sources: [] }
        if (u.includes('watches/kosher')) return { ok: true, lists: [], places: [] }
        if (u.includes('watches/eruv')) return { ok: true, available: true, eruvim: [] }
        return { ok: true, available: true, kinds: [vaad], off: [], places: [], hospitals: [], links: [], newsletters: [], counts: {} }
      })
      renderWithProviders(<PlacesList token="tok" />, { community: { slug: 'philly' } })
      await waitFor(() => expect(within(screen.getByRole('region', { name: 'Lists added' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Made-up VaadFood']))
      await userEvent.click(screen.getByRole('button', { name: /Made-up Vaad/ }))
      expect(await screen.findByRole('button', { name: 'Open Charlie' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Open Alpha' })).toBeNull()
    })

    // Dec 26, the user: "Yes, show it".
    it('one list names the rows of it that got no draft, and why; a list with none says nothing', async () => {
      const vaad = { id: 'kosher', name: 'Kosher certification', tracked: [{ name: 'Made-up Vaad', status: 'Read Dec 23', bad: false, page: '', watch: { id: 'w9', active: true, url: 'https://vaad.example/list', notFound: ['Nowhere Doughnuts', 'Elm Sourdough'], notToGo: ['Made-up Bottling Co'], notLooked: Array.from({ length: 20 }, (_, i) => `Shop ${i + 1}`) } }], fixes: [], lastAt: null }
      window.history.replaceState(null, '', '/philly/admin/lists?lists=Made-up%20Vaad')
      vi.mocked(fetchJson).mockImplementation(async (url) => {
        const u = String(url)
        if (u.includes('/api/admin/listings')) return { ok: true, places: [], categories: [] }
        if (u.includes('/api/admin/categories')) return { ok: true, categories: [] }
        if (u.includes('watches/events')) return { ok: true, sources: [] }
        if (u.includes('watches/kosher')) return { ok: true, lists: [], places: [] }
        if (u.includes('watches/eruv')) return { ok: true, available: true, eruvim: [] }
        return { ok: true, available: true, kinds: [vaad], off: [], places: [], hospitals: [], links: [], newsletters: [], counts: {} }
      })
      renderWithProviders(<PlacesList token="tok" />, { community: { slug: 'philly' } })
      const head = await screen.findByTestId('one-list')
      expect(within(head).getByTestId('list-not-found')).toHaveTextContent('Not found: Nowhere Doughnuts, Elm Sourdough')
      expect(within(head).getByTestId('list-not-to-go')).toHaveTextContent('Left out, not somewhere to go: Made-up Bottling Co')
      // A long list of names: its first dozen, and how many more.
      expect(within(head).getByTestId('list-not-looked')).toHaveTextContent(/^Only a name on the list, not added: Shop 1, .*Shop 12 and 8 more$/)
    })

    it('a list that isn’t a certifier’s shows the places named on it, and who isn’t added; Undo puts it back as one', async () => {
      const fed = { id: 'kosher', name: 'Kosher certification', tracked: [{ name: 'Elm Federation', status: 'Read Jan 2', bad: false, page: '', watch: { id: 'd1', active: true, url: 'https://fed.example/shuls', named: [{ name: 'Charlie' }, { name: 'Elm Office' }], noPage: ['Elm Office'], tooFar: ['Beth Far'] } }], fixes: [], lastAt: null }
      const user = userEvent.setup()
      renderFood('?lists=Elm%20Federation', false, null, [fed])
      const head = await screen.findByTestId('one-list')
      expect(await screen.findByRole('button', { name: 'Open Charlie' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Open Alpha' })).toBeNull()
      expect(within(head).getByTestId('list-no-page')).toHaveTextContent('Not in any of your categories: Elm Office')
      expect(within(head).getByTestId('list-too-far')).toHaveTextContent('Too far away: Beth Far')
      await user.click(within(head).getByRole('button', { name: 'Remove' }))
      await user.click(await within(head).findByRole('button', { name: 'Undo' }))
      const posted = vi.mocked(fetchJson).mock.calls.filter(([, i]) => i?.method === 'POST').map(([, i]) => JSON.parse(String(i!.body)))
      expect(posted[1]).toEqual({ action: 'add', url: 'https://fed.example/shuls', purpose: 'kosher', of: 'places', label: 'Elm Federation' })
    })

    // Jan 2, the user: "so we can see all the lists the site reads".
    describe('Refuah, which comes with the site', () => {
      const withRefuah = (hospitals: boolean, off: string[] = []) => {
        const answer = vi.mocked(fetchJson).getMockImplementation()!
        vi.mocked(fetchJson).mockImplementation(async (url, init) => {
          const u = String(url)
          const got = (await answer(url, init, undefined as never)) as Record<string, unknown>
          const page = makeCategory({ id: 'hospital', label: 'Hospital', pluralLabel: 'Hospitals', detailFields: [{ key: 'help', label: 'Bikur cholim help', type: 'contacts', holds: hospitals ? 'bikurCholim' : 'people' }] as never })
          if (u.includes('watches/hospitals')) return { ok: true, available: true, refuahError: null, hospitals: [{ id: eats[0].id, name: 'Alpha', watch: { id: 'h1', active: true, url: 'https://refuah.com/hospitals/a' }, findings: [] }, { id: eats[1].id, name: 'Bravo', watch: null, findings: [] }] }
          if (u.includes('watches/runs')) return { ...got, off }
          return Array.isArray(got.categories) ? { ...got, categories: [...got.categories, page] } : got
        })
      }
      const start = (address: string, hospitals = true, off: string[] = []) => {
        renderFood(address, false, null, null, () => withRefuah(hospitals, off))
      }

      it('is a list with the others; its screen has the hospitals matched to it, its site, and no Remove', async () => {
        const user = userEvent.setup()
        start('')
        await user.click(await screen.findByRole('button', { name: /^Refuah/ }))
        const head = await screen.findByTestId('one-list')
        expect(head).toHaveTextContent('Comes with the site')
        expect(within(head).getByRole('link', { name: 'refuah.com' })).toHaveAttribute('href', 'https://refuah.com/')
        expect(within(head).getAllByRole('button').map((b) => b.textContent)).toEqual(['‹ Lists'])
        expect(screen.getByRole('button', { name: 'Open Alpha' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Open Bravo' })).toBeNull()
      })

      it.each([['no page has a bikur cholim field', false, []], ['its job is off', true, ['hospitals']]])('isn’t listed where %s', async (_why, hospitals, off) => {
        start('', hospitals as boolean, off as string[])
        expect(await screen.findByRole('button', { name: /^Keystone-K/ })).toBeInTheDocument()
        await waitFor(() => expect(vi.mocked(fetchJson).mock.calls.some(([u]) => String(u).includes('watches/hospitals'))).toBe(true))
        await new Promise((r) => setTimeout(r, 50))
        expect(screen.queryByRole('button', { name: /^Refuah/ })).toBeNull()
      })
    })

    it('one list is its places, with its own address to open, and one Remove, then Undo', async () => {
      const user = userEvent.setup()
      renderFood('?lists=Keystone-K')
      const head = await screen.findByTestId('one-list')
      expect(await screen.findByRole('button', { name: 'Open Alpha' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Open Bravo' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Open Charlie' })).toBeNull()
      expect(within(head).getByRole('link', { name: 'keystone.example/list' })).toHaveAttribute('href', 'https://keystone.example/list')
      expect(head).not.toHaveTextContent(/read|watch|Dec 23/i)
      expect(within(head).queryByTestId('list-not-found')).toBeNull()
      expect(within(head).queryByTestId('list-not-to-go')).toBeNull()
      // No search or filters here: it's the list's own screen.
      expect(screen.queryByRole('searchbox')).toBeNull()
      const posted = () => vi.mocked(fetchJson).mock.calls.filter(([, i]) => i?.method === 'POST').map(([, i]) => JSON.parse(String(i!.body)))
      // One button, no question: it's removed, and Undo puts it back.
      expect(within(head).getAllByRole('button').map((b) => b.textContent)).toEqual(['‹ Lists', 'Remove'])
      await user.click(within(head).getByRole('button', { name: 'Remove' }))
      expect(posted()).toEqual([{ action: 'remove', id: 'w1' }])
      expect(await within(head).findByTestId('list-removed')).toHaveTextContent('Removed')
      await user.click(within(head).getByRole('button', { name: 'Undo' }))
      // Named, so a list with no reader of its own comes back as that list (placeListWatch.ts).
      expect(posted()[1]).toEqual({ action: 'add', url: 'https://keystone.example/list', purpose: 'kosher', label: 'Keystone-K' })
      expect(await within(head).findByRole('button', { name: 'Remove' })).toBeInTheDocument()
    })

    it('a list that can’t be opened says so; Back goes from a list to Lists, and Lists’ own to Settings', async () => {
      const user = userEvent.setup()
      renderFood('', true)
      const one = within(await screen.findByRole('region', { name: 'Lists added' })).getByRole('button')
      expect(one).toHaveTextContent('Not loading since Dec 20')
      await user.click(one)
      expect(window.location.pathname + window.location.search).toBe('/philly/admin/lists?lists=Keystone-K')
      expect(await screen.findByTestId('one-list')).toHaveTextContent('Not loading since Dec 20')
      await user.click(screen.getByRole('button', { name: /Lists/ }))
      expect(await screen.findByTestId('lists-screen')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: /Settings/ })).toHaveAttribute('href', '/philly/admin/settings')
    })

    it('a calendar is a list too: of events, with Remove and Undo', async () => {
      const user = userEvent.setup()
      renderFood('', false, [{ id: 'c1', url: 'https://shul.example/calendar', label: 'Made-up Shul’s calendar', active: true, lastRunAt: null, lastError: null, read: 'calendar' }, { id: 'c2', url: 'https://old.example/cal', label: 'A stopped one', active: false, lastRunAt: null, lastError: null, read: null }])
      await waitFor(() => expect(within(screen.getByRole('region', { name: 'Lists added' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Keystone-KFood', 'Made-up Shul’s calendarEvents']))
      await user.click(screen.getByRole('button', { name: /Made-up Shul’s calendar/ }))
      const head = await screen.findByTestId('one-list')
      expect(within(head).getByRole('link', { name: 'shul.example/calendar' })).toHaveAttribute('href', 'https://shul.example/calendar')
      // No rows: an event doesn't keep which calendar it came from.
      expect(screen.queryByRole('region', { name: 'Places' })).toBeNull()
      await user.click(within(head).getByRole('button', { name: 'Remove' }))
      await user.click(await within(head).findByRole('button', { name: 'Undo' }))
      expect(vi.mocked(fetchJson).mock.calls.filter(([, i]) => i?.method === 'POST').map(([, i]) => JSON.parse(String(i!.body)))).toEqual([{ action: 'remove', id: 'c1' }, { action: 'add', url: 'https://shul.example/calendar', label: 'Made-up Shul’s calendar' }])
    })

    it('Add opens the one box a place is added in, with Lists under it', async () => {
      const user = userEvent.setup()
      renderFood()
      await user.click(await screen.findByRole('button', { name: 'Add a list' }))
      expect(await screen.findByRole('heading', { name: 'Add places' })).toBeInTheDocument()
      expect(window.location.pathname + window.location.search).toBe('/philly/admin/lists?add=')
      expect(screen.getByRole('button', { name: /Lists/ })).toBeInTheDocument()
    })
  })

  it('opens on Archived from the old tab’s address', async () => {
    window.history.replaceState(null, '', '/philly/admin/places?show=archived')
    renderPlaces()
    expect(await screen.findByRole('button', { name: 'Open Old Deli' })).toBeInTheDocument()
  })

  it('finds by name and narrows by category', async () => {
    const user = userEvent.setup()
    renderPlaces()
    await screen.findByRole('region', { name: 'Places' })
    await choose(/^Category/, /^Networking/)
    expect(screen.getByRole('button', { name: 'Open Base Philadelphia' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Open Goldie' })).toBeNull()
    await user.type(screen.getByLabelText('Find a place by name'), 'gold')
    expect(screen.getByText('No places match.')).toBeInTheDocument()
    expect(window.location.search).toBe('?category=networking')
  })

  it('opens narrowed to the category a category page’s count names', async () => {
    window.history.replaceState(null, '', '/philly/admin/places?category=networking')
    renderPlaces()
    expect(await screen.findByRole('button', { name: 'Open Base Philadelphia' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Open Goldie' })).toBeNull()
    expect(menu(/^Category: Networking/)).toBeInTheDocument()
  })

  it('opens a place in its editor, which updates the listing directly', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"ok":true}')))
    renderPlaces()
    await user.click(await screen.findByRole('button', { name: 'Open Goldie' }))
    expect(screen.getByRole('heading', { name: 'Goldie' })).toBeInTheDocument()
    expect(editor.props?.adminSave?.label).toBe('Update the listing')
    expect(editor.props?.item?.name).toBe('Goldie')
    await editor.props!.adminSave!.via({ payload: { name: 'Goldie’s' } as never, submittedBy: undefined, company: '', turnstileToken: '' })
    expect(fetch).toHaveBeenCalledWith('/api/admin/listings/goldie?community=philly', expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ payload: { name: 'Goldie’s' } }) }))
    vi.unstubAllGlobals()
  })

  it('Archive it asks once, then takes it off the site', async () => {
    const user = userEvent.setup()
    renderPlaces()
    await user.click(await screen.findByRole('button', { name: 'Open Goldie' }))
    await user.click(screen.getByRole('button', { name: 'Archive it' }))
    expect(sent('DELETE')).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Leave it' }))
    expect(sent('DELETE')).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Archive it' }))
    await user.click(screen.getByRole('button', { name: 'Archive it' }))
    await waitFor(() => expect(sent('DELETE')).toEqual(['/api/admin/listings/goldie?community=philly']))
    // Back on the list, read afresh.
    expect(await screen.findByRole('region', { name: 'Places' })).toBeInTheDocument()
  })

  // Nov 1, board PlacesEruv4: eruvs live in their own table, and are places.
  describe('eruvs', () => {
    const eruvCategory = makeCategory({ id: 'eruv-information', label: 'Eruv', pluralLabel: 'Eruv', hasAddress: false, detailFields: [{ key: 'eruvStatus', label: 'Status', type: 'eruvStatus' }] } as never)
    const eruv = { id: 'cc', name: 'Center City Eruv', covers: 'Center City', website: null, hotline: null, alertsUrl: null, statusUrl: null, statusDated: false, status: null, statusWords: null, statusPostedOn: null, statusCheckedAt: null, statusErrorAt: null, statusError: null, lineUrl: null, active: true, rawLine: null, lineReadAt: null, lineError: null, lineLeaveOut: [], lineHidePoints: false, lineMissing: [], statusEmail: null, statusEmailKept: null, updatedAt: day }
    // Its listing in the Eruv page (tracker 110), the eruv's own id.
    const eruvListing = place('Center City Eruv', { id: 'cc', category: 'eruv-information', listing: { id: 'cc', category: 'eruv-information', name: 'Center City Eruv', anchorId: 'all', distance: 0, address: '' } })
    const withEruv = [...places, eruvListing]
    const posted: unknown[] = []
    function renderEruvs(shown: typeof eruv = eruv, page = eruvCategory) {
      vi.mocked(fetchJson).mockImplementation(async (url, init) => {
        if (init?.method) {
          const body = JSON.parse(String(init.body))
          posted.push(body)
          return { ok: true, eruv: { ...eruv, id: 'new-eruv', name: body.name } }
        }
        if (String(url).includes('/api/admin/listings')) return { ok: true, places: withEruv, categories: [...categories, page] }
        if (String(url).includes('/api/admin/categories')) return { ok: true, categories: [...categories, page] }
        if (String(url).includes('/api/admin/watches/eruv')) return { available: true, timezone: 'America/New_York', eruvim: [shown], findings: [], watches: [] }
        throw new Error('down')
      })
      renderWithProviders(<PlacesList token="tok" />, { community: { slug: 'philly' } })
    }
    afterEach(() => {
      posted.length = 0
    })

    it('are listed under their category, and open on the shared place screen', async () => {
      const user = userEvent.setup()
      renderEruvs()
      await screen.findByRole('button', { name: 'Open Center City Eruv' })
      await choose(/^Category/, /^Eruv/)
      expect(screen.getByRole('button', { name: 'Open Center City Eruv' })).toHaveTextContent(/Center City EruvEruv/)
      expect(screen.queryByRole('button', { name: 'Open Goldie' })).toBeNull()
      await user.click(screen.getByRole('button', { name: 'Open Center City Eruv' }))
      await waitFor(() => expect(editor.props?.heading).toBe('Center City Eruv'))
      // Its Status and Map rows are its own kinds of field, drawn inside it.
      expect(editor.props?.adminInput?.({ key: 'eruvMap', label: 'Map', type: 'mapLine' } as never, { url: 'https://cc.example/m.kml' }, () => {})).toBeTruthy()
      expect(editor.props?.adminInput?.({ key: 'eruvStatus', label: 'Status', type: 'eruvStatus' } as never, { page: 'https://cc.example' }, () => {})).toBeTruthy()
      expect(editor.props?.adminInput?.({ key: 'phone', label: 'Phone', type: 'text' } as never, '', () => {})).toBeNull()
    })

    // Tracker 110 (Nov 30): a page with a Status field adds through the
    // same Add a place as every page; there's no Add of its own.
    it('Add a place on a page with a Status field is the shared Add', async () => {
      const user = userEvent.setup()
      renderEruvs()
      await screen.findByRole('button', { name: 'Open Center City Eruv' })
      await choose(/^Category/, /^Eruv/)
      await user.click(screen.getByRole('button', { name: /Add a place/ }))
      await user.click(screen.getByRole('button', { name: 'Fill it in yourself' }))
      await user.click(screen.getByRole('button', { name: /^Eruv/ }))
      await waitFor(() => expect(editor.props?.heading).toMatch(/Eruv/))
      expect(screen.queryByText('Goes live as soon as you add it, with no review.')).toBeNull()
      expect(posted).toEqual([])
    })
  })

  it('brings an archived place back, or deletes it for good after asking', async () => {
    const user = userEvent.setup()
    renderPlaces()
    await screen.findByRole('region', { name: 'Places' })
    await choose(/^On the site/, /^Archived \(1\)/)
    await user.click(screen.getByRole('button', { name: 'Open Old Deli' }))
    await user.click(screen.getByRole('button', { name: 'Delete for good' }))
    expect(screen.getByText('Delete Old Deli for good? This can’t be undone.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Leave it' }))
    await user.click(screen.getByRole('button', { name: 'Bring it back' }))
    await waitFor(() => expect(sent('PATCH')).toEqual(['/api/admin/archived-listings/old-deli?community=philly']))
    expect(sent('DELETE')).toEqual([])
  })

  it('adds a place filled in by hand, asking which category', async () => {
    const user = userEvent.setup()
    renderPlaces()
    await user.click(await screen.findByRole('button', { name: 'Add a place' }))
    await user.click(screen.getByRole('button', { name: /^Fill it in yourself/ }))
    // Board U2 (Nov 26): the categories as rows, a tap goes on; no menu, no Next.
    // Board M4 (Dec 24): each says how many places it has.
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Which category is it for?' })).toBeInTheDocument()
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Map' })).toBeNull()
    await user.click(screen.getByRole('button', { name: /^Food/ }))
    expect(screen.getByRole('heading', { name: 'Add to Food' })).toBeInTheDocument()
    expect(screen.getByText('Step 2 of 3')).toBeInTheDocument()
    expect(screen.getByLabelText('Find the place')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Fill it in yourself' }))
    expect(editor.props?.category.id).toBe('food')
    expect(editor.props?.adminSubmit?.token).toBe('tok')
    expect(editor.props?.rowSource).toBeTypeOf('function')
    editor.props!.adminSubmit!.onAdded!({ id: 'new', category: 'food', name: 'New', anchorId: 'all', distance: 0, address: '' })
  })
})

// The user, Oct 31: "Swiping back from a place goes to To do."
describe('Places, the way back from a place', () => {
  // Nov 9: each a page of its own to the browser, with its own address.
  const here = () => window.location.pathname + window.location.search
  const pop = (url: string) =>
    act(() => {
      window.history.replaceState({}, '', url)
      window.dispatchEvent(new PopStateEvent('popstate', { state: {} }))
    })

  it('swiping back lands on the list, as the place is an entry in the history with its own address', async () => {
    const user = userEvent.setup()
    renderPlaces()
    await user.click(await screen.findByRole('button', { name: 'Open Goldie' }))
    expect(screen.getByRole('heading', { name: 'Goldie' })).toBeInTheDocument()
    await waitFor(() => expect(here()).toBe('/philly/admin/places?place=goldie'))
    expect(mockRouter.push).toHaveBeenCalledTimes(1)
    pop('/philly/admin/places')
    expect(await screen.findByRole('region', { name: 'Places' })).toBeInTheDocument()
    // Forward.
    pop('/philly/admin/places?place=goldie')
    expect(await screen.findByRole('heading', { name: 'Goldie' })).toBeInTheDocument()
  })

  // Board U2 (Nov 26): each step of Add is an entry, so Back steps through
  // them, and once it's added it's back on the list, over both.
  it('Add’s steps are entries: Back from finding it is by hand’s pages, then the box, then the list', async () => {
    const user = userEvent.setup()
    renderPlaces()
    const before = window.history.length
    await user.click(await screen.findByRole('button', { name: 'Add a place' }))
    await waitFor(() => expect(here()).toBe('/philly/admin/places?add='))
    await user.click(screen.getByRole('button', { name: /^Fill it in yourself/ }))
    await waitFor(() => expect(here()).toBe('/philly/admin/places?add=&how=hand'))
    await user.click(screen.getByRole('button', { name: /^Food/ }))
    await waitFor(() => expect(here()).toBe('/philly/admin/places?add=food&from=pick'))
    expect(window.history.length).toBe(before + 3)
    pop('/philly/admin/places?add=&how=hand')
    expect(await screen.findByRole('heading', { name: 'Which category is it for?' })).toBeInTheDocument()
    pop('/philly/admin/places?add=')
    expect(await screen.findByRole('heading', { name: 'Add places' })).toBeInTheDocument()
    pop('/philly/admin/places')
    expect(await screen.findByRole('region', { name: 'Places' })).toBeInTheDocument()
    pop('/philly/admin/places?add=food&from=pick')
    expect(await screen.findByRole('heading', { name: 'Add to Food' })).toBeInTheDocument()
  })

  // Seen in a real browser, Nov 26: the screen's own Back went over both,
  // to the list, as it read the address before the router had written it.
  it('Find’s own Back is by hand’s pages', async () => {
    const user = userEvent.setup()
    renderPlaces()
    await user.click(await screen.findByRole('button', { name: 'Add a place' }))
    await user.click(screen.getByRole('button', { name: /^Fill it in yourself/ }))
    await user.click(screen.getByRole('button', { name: /^Food/ }))
    await screen.findByRole('heading', { name: 'Add to Food' })
    const go = vi.spyOn(window.history, 'go').mockImplementation((n = 0) => {
      expect(n).toBe(-1)
      pop('/philly/admin/places?add=&how=hand')
    })
    await user.click(screen.getAllByRole('button', { name: /Back/ })[0])
    expect(await screen.findByRole('heading', { name: 'Which category is it for?' })).toBeInTheDocument()
    go.mockRestore()
  })

  it('a reload on Add’s box, an old link to the guide’s form, or by hand opens it', async () => {
    window.history.replaceState(null, '', '/philly/admin/places?add=')
    renderPlaces()
    expect(await screen.findByRole('heading', { name: 'Add places' })).toBeInTheDocument()
    cleanup()
    window.history.replaceState(null, '', '/philly/admin/places?add=&how=guide')
    renderPlaces()
    expect(await screen.findByRole('heading', { name: 'Add places' })).toBeInTheDocument()
    cleanup()
    window.history.replaceState(null, '', '/philly/admin/places?add=&how=hand')
    renderPlaces()
    expect(await screen.findByRole('heading', { name: 'Which category is it for?' })).toBeInTheDocument()
  })

  it('a reload on a place opens it', async () => {
    window.history.replaceState(null, '', '/philly/admin/places?place=goldie')
    renderPlaces()
    expect(await screen.findByRole('heading', { name: 'Goldie' })).toBeInTheDocument()
  })

  it('tapping Places in the nav goes back to the list', async () => {
    const user = userEvent.setup()
    renderPlaces()
    await user.click(await screen.findByRole('button', { name: 'Open Goldie' }))
    act(() => {
      window.dispatchEvent(new Event(ADMIN_AREA_TAPPED))
    })
    expect(await screen.findByRole('region', { name: 'Places' })).toBeInTheDocument()
  })
})

describe('Places: a page of dated things (board N7)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-05T17:00:00Z'))
  })
  afterEach(() => vi.useRealTimers())

  it('Events’ Show menu is Coming up and Past, soonest first, each with its day', async () => {
    const events = makeCategory({ id: 'events', label: 'Event', pluralLabel: 'Events', detailFields: [{ key: 'when', label: 'When', type: 'when', renderAs: 'row' }, { key: 'by', label: 'Hosted by', type: 'host', renderAs: 'row' }] })
    categories.push(events)
    const ev = (name: string, date: string) =>
      place(name, { category: 'events', listing: { id: name, category: 'events', name, anchorId: 'all', distance: 0, address: 'Rittenhouse Square, Philadelphia', when: { date }, by: { id: 'c', name: 'Chabad' } } })
    try {
      window.history.replaceState(null, '', '/philly/admin/places?category=events')
      renderPlaces([...places, ev('Carnival', '2026-12-13'), ev('Menorah', '2026-12-06'), ev('Gone', '2026-12-01')])
      const list = await screen.findByRole('region', { name: 'Places' })
      expect(within(list).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Open Menorah', 'Open Carnival'])
      expect(within(list).getByText(/Sun, Dec 6 · Rittenhouse Square · Hosted by Chabad/)).toBeInTheDocument()
      await choose(/Coming up/, /^Past/)
      expect(within(screen.getByRole('region', { name: 'Places' })).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Open Gone'])
      // Past is Events' own: another category is on the site again.
      await choose(/Events/, /All categories/)
      expect(screen.getByRole('button', { name: 'Open Goldie' })).toBeInTheDocument()
    } finally {
      categories.pop()
    }
  })
})
