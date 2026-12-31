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
  usePathname: () => '/philly/admin/places',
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

  // The user, Nov 28: on a computer, Add sits at the right of the filters'
  // row, under the search; a window too narrow for both floats it again.
  it('Add a place is at the end of the filters’ row on a computer', async () => {
    renderPlaces()
    const add = await screen.findByRole('button', { name: 'Add a place' })
    expect(add.className).not.toContain('fixed')
    expect(add).toHaveTextContent(/^Add$/)
    // The filters' shape and height, in blue (the user, Nov 28): the
    // list's chips since Dec 11.
    const menu = screen.getByRole('button', { name: /On the site/ })
    for (const c of ['h-8', 'rounded-full']) {
      expect(menu.className).toContain(c)
      expect(add.className).toContain(c)
    }
    expect(add.className).toContain('bg-primary')
    const row = add.closest('[data-testid="places-filters"]')
    expect(row).not.toBeNull()
    expect(within(row as HTMLElement).getByRole('button', { name: /On the site/ })).toBeTruthy()
    expect(row!.lastElementChild).toBe(add)
  })

  // Board l06 (Nov 28): narrow, the four menus are one Filters button,
  // and Add sits beside it; Add's two ways open at the top (board N2).
  it('in a narrow window, Filters and Add share the row, and Add goes to the top to ask which way', async () => {
    const user = userEvent.setup()
    const scrollTo = vi.fn()
    vi.stubGlobal('scrollTo', scrollTo)
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('1023px'), addEventListener: () => {}, removeEventListener: () => {} }))
    renderPlaces()
    const add = await screen.findByRole('button', { name: 'Add a place' })
    const row = add.closest('[data-testid="places-filters"]') as HTMLElement
    expect(within(row).getAllByRole('button').map((b) => b.textContent)).toEqual(['Filters', 'Add'])
    expect(screen.queryByRole('button', { name: /^On the site/ })).toBeNull()
    await user.click(add)
    expect(scrollTo).toHaveBeenCalledWith(0, 0)
    expect(screen.getByRole('heading', { name: 'Add to the guide' })).toBeInTheDocument()
    expect(screen.getAllByRole('button').filter((b) => /add it|yourself/.test(b.textContent ?? '')).map((b) => b.textContent?.slice(0, 21))).toEqual(['Have the guide add it', 'Fill it in yourselfFo'])
    expect(screen.queryByRole('button', { name: 'Add a place' })).not.toBeInTheDocument()
    vi.unstubAllGlobals()
  })

  it('narrow, the Filters sheet picks as a draft, counts, and narrows on Show', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('1023px'), addEventListener: () => {}, removeEventListener: () => {} }))
    renderPlaces()
    await user.click(await screen.findByRole('button', { name: 'Filters' }))
    const sheet = screen.getByRole('dialog', { name: 'Filters' })
    expect(within(sheet).getAllByRole('combobox').map((c) => c.closest('label')?.firstChild?.textContent)).toEqual(['On the site', 'Category', 'Checked'])
    expect(within(sheet).getByRole('button', { name: 'Show 2 places' })).toBeInTheDocument()
    await user.selectOptions(within(sheet).getByRole('combobox', { name: 'Category' }), 'networking')
    // Still listed behind the sheet, which keeps the page under it out of
    // reach while it's open (`hidden`): the pick is a draft until Show.
    expect(screen.getByRole('button', { name: 'Open Goldie', hidden: true })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Show 1 place' }))
    expect(screen.queryByRole('dialog', { name: 'Filters' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Open Goldie' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Filters · 1' })).toBeInTheDocument()
    expect(window.location.search).toBe('?category=networking')
    vi.unstubAllGlobals()
  })

  it('lists what’s on the site, by name, with what’s wrong first and its category', async () => {
    renderPlaces()
    const list = await screen.findByRole('region', { name: 'Places' })
    expect(within(list).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Open Base Philadelphia', 'Open Goldie'])
    expect(screen.getByRole('button', { name: 'Open Base Philadelphia' })).toHaveTextContent(/^Base PhiladelphiaNo addressNetworking$/)
    expect(screen.getByRole('button', { name: 'Open Goldie' })).toHaveTextContent(/^GoldieFood$/)
    expect(screen.getByText('2 places')).toBeInTheDocument()
    expect(screen.getByText('2 of 2')).toBeInTheDocument()
  })

  it('tells two places with one name apart by their street', async () => {
    renderPlaces([
      place('ACME', { id: 'acme-1', listing: { id: 'acme-1', category: 'food', name: 'ACME', anchorId: 'all', distance: 0, address: '1 Main St, Philadelphia' } }),
      place('ACME', { id: 'acme-2', listing: { id: 'acme-2', category: 'food', name: 'ACME', anchorId: 'all', distance: 0, address: '9 Oak Ave, Bala Cynwyd' } }),
      place('Goldie'),
    ])
    await screen.findByRole('region', { name: 'Places' })
    expect(screen.getByRole('button', { name: 'Open ACME, 1 Main St' })).toHaveTextContent(/^ACME1 Main StFood$/)
    expect(screen.getByRole('button', { name: 'Open ACME, 9 Oak Ave' })).toHaveTextContent(/^ACME9 Oak AveFood$/)
    expect(screen.getByRole('button', { name: 'Open Goldie' })).toHaveTextContent(/^GoldieFood$/)
  })

  it('shows the first 50, all of them, and folds back to 50', async () => {
    const user = userEvent.setup()
    renderPlaces(Array.from({ length: 52 }, (_, i) => place(`Place ${String(i).padStart(2, '0')}`)))
    expect(await screen.findByText('50 of 52')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show all' }))
    expect(screen.getByText('52 of 52')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show fewer' }))
    expect(screen.getByText('50 of 52')).toBeInTheDocument()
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

  // The Watch and Source menus went Dec 24 (boards L0-L6; the user: "do we
  // want watches and source anymore? does an admin think like that"). One
  // filter is left: Not checked.
  describe('Not checked, and no Watch or Source menu', () => {
    const shul = makeCategory({ id: 'food', label: 'Shul', pluralLabel: 'Shuls', detailFields: [{ key: 'minyanim', label: 'Minyanim', type: 'minyanim' }] })
    const shuls = [place('Alpha'), place('Bravo'), place('Charlie')]
    const everyJob = (times: unknown[]): [string, Record<string, unknown>][] => [
      ['hours?counts&job=times', { name: 'Shul times', places: times }],
      ['hours?counts', { name: 'Mikvah hours', places: [] }],
      ['main-dishes', { places: [] }],
      ['watches/hospitals', { hospitals: [] }],
      ['watches/sites', { places: [] }],
      ['watches/eruv', { available: true, eruvim: [] }],
      ['watches/kosher', { lists: [], places: [] }],
      ['watches/google', { counts: {}, places: [] }],
      ['watches/links', { links: [] }],
      // A shul's this-week row asks these (useWeekEmails); unanswered,
      // its read threw after the test and failed CI's run (Nov 26).
      ['watches/newsletters', { newsletters: [] }],
      ['community-email', { email: null }],
    ]
    const page = (id: string, failing = false) => ({ id, name: id, pages: [{ source: '', watch: { active: true, failingSince: failing ? '2026-10-20T00:00:00Z' : null, lastError: failing ? 'down' : null, lastRunAt: new Date().toISOString(), lastOkAt: failing ? null : new Date().toISOString(), lastCheck: null, createdAt: '2026-10-01T00:00:00Z' } }], findings: [], fields: [], off: false })

    function renderShuls(address = '') {
      window.history.replaceState(null, '', `/philly/admin/places${address}`)
      jobsToServe = everyJob([page('Alpha')])
      vi.mocked(fetchJson).mockImplementation(async (url, init) => {
        if (init?.method) return { ok: true }
        if (String(url).includes('/api/admin/listings')) return { ok: true, places: shuls, categories: [shul] }
        if (String(url).includes('/api/admin/categories')) return { ok: true, categories: [shul] }
        const job = jobsToServe.find(([path]) => String(url).includes(path))
        if (job) return { ok: true, ...job[1] }
        return { ok: true, available: true, kinds: [], off: [] }
      })
      renderWithProviders(<PlacesList token="tok" />, { community: { slug: 'philly' } })
    }

    it('has no Watch or Source menu, and a row doesn’t say which watch checks it', async () => {
      renderShuls('?watch=times&source=website')
      expect(await screen.findByRole('button', { name: 'Open Alpha' })).toHaveTextContent(/^AlphaShul$/)
      // An old link to one job's places lands on every place.
      expect(screen.getByRole('button', { name: 'Open Bravo' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /^Watch/ })).toBeNull()
      expect(screen.queryByRole('button', { name: /^Source/ })).toBeNull()
    })

    it('Nothing: what isn’t checked, saying what isn’t', async () => {
      renderShuls('?watch=nothing')
      await waitFor(() => expect(screen.getByRole('button', { name: 'Open Bravo' })).toHaveTextContent('Not checked: minyan times'))
      expect(screen.queryByRole('button', { name: 'Open Alpha' })).toBeNull()
      expect(screen.getByText('2 places')).toBeInTheDocument()
    })

    it('Not checked is one tap: the places nothing checks, kept in the address, and off again', async () => {
      const user = userEvent.setup()
      renderShuls()
      await screen.findByRole('button', { name: 'Open Alpha' })
      const pill = screen.getByRole('button', { name: 'Not checked' })
      await waitFor(() => expect(pill).toBeEnabled())
      expect(pill).toHaveAttribute('aria-pressed', 'false')
      await user.click(pill)
      expect(pill).toHaveAttribute('aria-pressed', 'true')
      expect(screen.queryByRole('button', { name: 'Open Alpha' })).toBeNull()
      expect(screen.getByRole('button', { name: 'Open Bravo' })).toHaveTextContent('Not checked: minyan times')
      expect(window.location.search).toBe('?watch=nothing')
      await user.click(pill)
      expect(screen.getByRole('button', { name: 'Open Alpha' })).toBeInTheDocument()
      expect(window.location.search).toBe('')
    })

    it('has no Checked by any more', async () => {
      renderShuls('?checked=not-watched')
      await screen.findByRole('button', { name: 'Open Bravo' })
      expect(screen.getByRole('button', { name: 'Open Alpha' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /^Checked by/ })).toBeNull()
    })

    it('an opened place’s rows name only the job that reads them', async () => {
      const user = userEvent.setup()
      renderShuls()
      await waitFor(() => expect(screen.getByRole('button', { name: 'Not checked' })).toBeEnabled())
      await user.click(screen.getByRole('button', { name: 'Open Bravo' }))
      renderWithProviders(editor.props!.rowAside!({ id: 'minyans:weekday', title: 'x', kind: 'minyans', fields: [], box: 'weekday' }) as React.ReactElement)
      expect(screen.getByTestId('row-job')).toHaveAttribute('data-job', 'Nothing')
    })
  })

  // Lists (boards L3, L4, Dec 24): the lists added to the site, where their
  // places are. Nothing says "watch" or when one was read.
  describe('Lists', () => {
    const food = makeCategory({ id: 'food', label: 'Food', pluralLabel: 'Food', detailFields: [{ key: 'kosherCert', label: 'Hechsher', type: 'select', holds: 'hechsher', options: [] }] })
    const eats = [place('Alpha'), place('Bravo'), place('Charlie')]
    const kinds = (bad = false) => [{ id: 'kosher', name: 'Kosher certification', tracked: [{ name: 'Keystone-K', status: bad ? 'Not loading since Dec 20' : 'Read Dec 23', bad, page: '', watch: { id: 'w1', active: true, url: 'https://keystone.example/list' } }, { name: 'An old list', status: 'Stopped', bad: false, page: '', watch: { id: 'w0', active: false, url: 'https://old.example/' } }], fixes: [], lastAt: null }]
    const eventsPage = makeCategory({ id: 'events', label: 'Event', pluralLabel: 'Events', detailFields: [{ key: 'when', label: 'When', type: 'when', renderAs: 'row' }] } as never)
    function renderFood(address = '', bad = false, calendars: unknown[] | null = null) {
      window.history.replaceState(null, '', `/philly/admin/places${address}`)
      vi.mocked(fetchJson).mockImplementation(async (url, init) => {
        const u = String(url)
        if (init?.method) return { ok: true }
        const pages = calendars ? [food, eventsPage] : [food]
        if (u.includes('/api/admin/listings')) return { ok: true, places: eats, categories: pages }
        if (u.includes('/api/admin/categories')) return { ok: true, categories: pages }
        if (u.includes('watches/events')) return { ok: true, sources: calendars ?? [] }
        if (u.includes('watches/kosher')) return { ok: true, lists: [], places: [{ id: eats[0].listing.id, on: [{ list: 'keystone', who: 'Keystone-K' }] }, { id: eats[1].listing.id, on: [{ list: 'keystone', who: 'Keystone-K' }] }] }
        if (u.includes('watches/eruv')) return { ok: true, available: true, eruvim: [] }
        if (u.includes('watches/runs')) return { ok: true, available: true, kinds: kinds(bad), off: [] }
        return { ok: true, available: true, kinds: kinds(bad), off: [], places: [], hospitals: [], links: [], newsletters: [], counts: {} }
      })
      renderWithProviders(<PlacesList token="tok" />, { community: { slug: 'philly' } })
    }

    it('a row over the places opens them, each with what it’s a list of and how many; a stopped one isn’t listed', async () => {
      const user = userEvent.setup()
      renderFood()
      const row = await screen.findByTestId('lists-row')
      expect(row).toHaveTextContent(/^Lists1$/)
      await user.click(within(row).getByRole('button'))
      expect(window.location.search).toBe('?lists=')
      const lists = within(screen.getByRole('region', { name: 'Lists added' })).getAllByRole('button')
      await waitFor(() => expect(lists.map((b) => b.textContent)).toEqual(['Keystone-KFood · 2 places']))
      expect(screen.getByTestId('lists-screen')).not.toHaveTextContent(/read|watch/i)
    })

    // Dec 24: a list given in Add's box has no reader of its own, so no
    // coverage names it; its places are those that say its certifier.
    it('a list given in Add’s box is listed like the others, with the places that say its certifier', async () => {
      const vaad = { id: 'kosher', name: 'Kosher certification', tracked: [{ name: 'Made-up Vaad', status: 'Read Dec 23', bad: false, page: '', watch: { id: 'w9', active: true, url: 'https://vaad.example/list' } }], fixes: [], lastAt: null }
      const page = makeCategory({ id: 'food', label: 'Food', pluralLabel: 'Food', detailFields: [{ key: 'kosherCert', label: 'Hechsher', type: 'select', holds: 'hechsher', options: [{ value: 'Made-up Vaad', label: 'Made-up Vaad' }] }] })
      const charlie = place('Charlie')
      const places = [place('Alpha'), { ...charlie, listing: { ...charlie.listing, kosherCert: ['Made-up Vaad'] } }]
      window.history.replaceState(null, '', '/philly/admin/places?lists=')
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
      await waitFor(() => expect(within(screen.getByRole('region', { name: 'Lists added' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Made-up VaadFood · 1 place']))
    })

    // Dec 26, the user: "Yes, show it".
    it('one list names the rows of it that got no draft, and why; a list with none says nothing', async () => {
      const vaad = { id: 'kosher', name: 'Kosher certification', tracked: [{ name: 'Made-up Vaad', status: 'Read Dec 23', bad: false, page: '', watch: { id: 'w9', active: true, url: 'https://vaad.example/list', notFound: ['Nowhere Doughnuts', 'Elm Sourdough'], notToGo: ['Made-up Bottling Co'], notLooked: Array.from({ length: 20 }, (_, i) => `Shop ${i + 1}`) } }], fixes: [], lastAt: null }
      window.history.replaceState(null, '', '/philly/admin/places?lists=Made-up%20Vaad')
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

    it('one list is its places, with its own address to open, and one Remove, then Undo', async () => {
      const user = userEvent.setup()
      renderFood('?lists=Keystone-K')
      const head = await screen.findByTestId('one-list')
      await waitFor(() => expect(screen.getByText('2 places')).toBeInTheDocument())
      expect(screen.getByRole('button', { name: 'Open Alpha' })).toBeInTheDocument()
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

    it('a list that can’t be opened says so; Back goes from a list to Lists to Places', async () => {
      const user = userEvent.setup()
      renderFood('', true)
      await user.click(within(await screen.findByTestId('lists-row')).getByRole('button'))
      const one = within(screen.getByRole('region', { name: 'Lists added' })).getByRole('button')
      expect(one).toHaveTextContent('Not loading since Dec 20')
      await user.click(one)
      expect(window.location.search).toBe('?lists=Keystone-K')
      expect(await screen.findByTestId('one-list')).toHaveTextContent('Not loading since Dec 20')
      await user.click(screen.getByRole('button', { name: /Lists/ }))
      expect(await screen.findByTestId('lists-screen')).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: /Places/ }))
      expect(await screen.findByTestId('lists-row')).toBeInTheDocument()
    })

    it('a calendar is a list too: of events, with Remove and Undo', async () => {
      const user = userEvent.setup()
      renderFood('', false, [{ id: 'c1', url: 'https://shul.example/calendar', label: 'Made-up Shul’s calendar', active: true, lastRunAt: null, lastError: null, read: 'calendar' }, { id: 'c2', url: 'https://old.example/cal', label: 'A stopped one', active: false, lastRunAt: null, lastError: null, read: null }])
      const row = await screen.findByTestId('lists-row')
      await waitFor(() => expect(row).toHaveTextContent(/^Lists2$/))
      await user.click(within(row).getByRole('button'))
      await waitFor(() => expect(within(screen.getByRole('region', { name: 'Lists added' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Keystone-KFood · 2 places', 'Made-up Shul’s calendarEvents']))
      await user.click(screen.getByRole('button', { name: /Made-up Shul’s calendar/ }))
      const head = await screen.findByTestId('one-list')
      expect(within(head).getByRole('link', { name: 'shul.example/calendar' })).toHaveAttribute('href', 'https://shul.example/calendar')
      // No count and no rows: an event doesn't keep which calendar it came from.
      expect(screen.queryByText(/^\d+ places?$/)).toBeNull()
      await user.click(within(head).getByRole('button', { name: 'Remove' }))
      await user.click(await within(head).findByRole('button', { name: 'Undo' }))
      expect(vi.mocked(fetchJson).mock.calls.filter(([, i]) => i?.method === 'POST').map(([, i]) => JSON.parse(String(i!.body)))).toEqual([{ action: 'remove', id: 'c1' }, { action: 'add', url: 'https://shul.example/calendar', label: 'Made-up Shul’s calendar' }])
    })

    it('has no Add of its own: a list or a calendar is added in Add’s box, as a place is', async () => {
      const user = userEvent.setup()
      renderFood()
      await user.click(within(await screen.findByTestId('lists-row')).getByRole('button'))
      expect(within(screen.getByTestId('lists-screen')).queryByRole('button', { name: /Add/ })).toBeNull()
    })

    it('with a search or a filter on, the row is out of the way', async () => {
      const user = userEvent.setup()
      renderFood()
      await screen.findByTestId('lists-row')
      await user.type(screen.getByRole('searchbox', { name: 'Find a place by name' }), 'Al')
      expect(screen.queryByTestId('lists-row')).toBeNull()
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

  const serveEruv = (shown: Omit<typeof eruv, 'statusEmail'> & { statusEmail: string | null }, address: string) => {
      window.history.replaceState(null, '', `/philly/admin/places${address}`)
      vi.mocked(fetchJson).mockImplementation(async (url) => {
        const u = String(url)
        if (u.includes('/api/admin/listings')) return { ok: true, places: withEruv, categories: [...categories, eruvCategory] }
        if (u.includes('/api/admin/categories')) return { ok: true, categories: [...categories, eruvCategory] }
        if (u.includes('watches/eruv')) return { ok: true, available: true, timezone: 'America/New_York', eruvim: [shown], findings: [], watches: [] }
        if (u.includes('hours?counts&job=times')) return { ok: true, name: 'Shul times', places: [] }
        if (u.includes('hours?counts')) return { ok: true, name: 'Mikvah hours', places: [] }
        if (u.includes('main-dishes') || u.includes('watches/sites')) return { ok: true, places: [] }
        if (u.includes('watches/hospitals')) return { ok: true, hospitals: [] }
        if (u.includes('watches/kosher')) return { ok: true, lists: [], places: [] }
        if (u.includes('watches/google')) return { ok: true, counts: {}, places: [] }
        if (u.includes('watches/links')) return { ok: true, links: [] }
        if (u.includes('watches/newsletters')) return { ok: true, newsletters: [] }
        if (u.includes('community-email')) return { ok: true, email: null }
        return { ok: true, available: true, kinds: [], off: [] }
      })
      return renderWithProviders(<PlacesList token="tok" />, { community: { slug: 'philly' } })
    }

    // Nov 28 (the user): Source: Email is a shul's emails and an eruv's.
    // An eruv read only from its emails used to count as watched by nothing.
    it('an eruv whose status is emailed is checked: it isn’t under Not checked', async () => {
      const emailed = { ...eruv, statusEmail: 'eruv@cceruv.org' }
      serveEruv(emailed, '')
      expect(await screen.findByRole('button', { name: 'Open Center City Eruv' })).toBeInTheDocument()
      cleanup()
      serveEruv(emailed, '?watch=nothing')
      await screen.findByText(/places?$/)
      await waitFor(() => expect(screen.queryByRole('button', { name: 'Open Center City Eruv' })).toBeNull())
    })

    // Dec 1 (the user): Not checked is every field a watch could read that
    // nothing reads. An eruv with no status page or emails said nothing.
    it('an eruv nothing reads is Not checked: status', async () => {
      serveEruv(eruv, '?watch=nothing')
      await waitFor(() => expect(screen.getByRole('button', { name: 'Open Center City Eruv' })).toHaveTextContent('Not checked: status'))
    })

    it('are listed under their category, and open on the shared place screen', async () => {
      const user = userEvent.setup()
      renderEruvs()
      await screen.findByRole('button', { name: 'Open Center City Eruv' })
      await choose(/^Category/, /^Eruv/)
      expect(screen.getByRole('button', { name: 'Open Center City Eruv' })).toHaveTextContent(/^Center City EruvEruv/)
      expect(screen.queryByRole('button', { name: 'Open Goldie' })).toBeNull()
      expect(screen.getByText('1 place')).toBeInTheDocument()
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

  it('adds a place to the category picked, or asks which', async () => {
    const user = userEvent.setup()
    renderPlaces()
    await user.click(await screen.findByRole('button', { name: 'Add a place' }))
    await user.click(screen.getByRole('button', { name: /^Fill it in yourself/ }))
    // Board U2 (Nov 26): the categories as rows, a tap goes on; no menu, no Next.
    // Board M4 (Dec 24): each says how many places it has.
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Which page is it for?' })).toBeInTheDocument()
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

    await screen.findByRole('button', { name: /^Category/ })
    await choose(/^Category/, /^Networking/)
    await user.click(screen.getByRole('button', { name: 'Add a place' }))
    await user.click(await screen.findByRole('button', { name: 'Fill it in yourself' }))
    expect(editor.props?.category.id).toBe('networking')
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
    const before = window.history.length
    await user.click(await screen.findByRole('button', { name: 'Open Goldie' }))
    expect(screen.getByRole('heading', { name: 'Goldie' })).toBeInTheDocument()
    await waitFor(() => expect(here()).toBe('/philly/admin/places?place=goldie'))
    expect(window.history.length).toBe(before + 1)
    pop('/philly/admin/places')
    expect(await screen.findByRole('region', { name: 'Places' })).toBeInTheDocument()
    // Forward.
    pop('/philly/admin/places?place=goldie')
    expect(await screen.findByRole('heading', { name: 'Goldie' })).toBeInTheDocument()
  })

  // Board U2 (Nov 26): each step of Add is an entry, so Back steps through
  // them, and once it's added it's back on the list, over both.
  it('Add’s steps are entries: Back from finding it is by hand’s pages, then the two ways, then the list', async () => {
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
    expect(await screen.findByRole('heading', { name: 'Which page is it for?' })).toBeInTheDocument()
    pop('/philly/admin/places?add=')
    expect(await screen.findByRole('heading', { name: 'Add to the guide' })).toBeInTheDocument()
    pop('/philly/admin/places')
    expect(await screen.findByRole('region', { name: 'Places' })).toBeInTheDocument()
    pop('/philly/admin/places?add=food&from=pick')
    expect(await screen.findByRole('heading', { name: 'Add to Food' })).toBeInTheDocument()
  })

  // Boards N2 and M2 (Dec 24): the guide's form is a screen of its own,
  // over the two ways.
  it('the guide’s form is an entry over the two ways, and its Back is the two ways', async () => {
    const user = userEvent.setup()
    renderPlaces()
    await user.click(await screen.findByRole('button', { name: 'Add a place' }))
    await waitFor(() => expect(here()).toBe('/philly/admin/places?add='))
    await user.click(screen.getByRole('button', { name: /^Have the guide add it/ }))
    await waitFor(() => expect(here()).toBe('/philly/admin/places?add=&how=guide'))
    expect(screen.getByRole('heading', { name: 'Have the guide add it' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'What is it?' })).toBeInTheDocument()
    const go = vi.spyOn(window.history, 'go').mockImplementation((n = 0) => {
      expect(n).toBe(-1)
      pop('/philly/admin/places?add=')
    })
    await user.click(screen.getByRole('button', { name: /Add to the guide/ }))
    expect(await screen.findByRole('button', { name: /^Fill it in yourself/ })).toBeInTheDocument()
    go.mockRestore()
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
    expect(await screen.findByRole('heading', { name: 'Which page is it for?' })).toBeInTheDocument()
    go.mockRestore()
  })

  it('a reload on Add’s two ways, or on either way, opens it', async () => {
    window.history.replaceState(null, '', '/philly/admin/places?add=')
    renderPlaces()
    expect(await screen.findByRole('heading', { name: 'Add to the guide' })).toBeInTheDocument()
    cleanup()
    window.history.replaceState(null, '', '/philly/admin/places?add=&how=guide')
    renderPlaces()
    expect(await screen.findByRole('heading', { name: 'Have the guide add it' })).toBeInTheDocument()
    cleanup()
    window.history.replaceState(null, '', '/philly/admin/places?add=&how=hand')
    renderPlaces()
    expect(await screen.findByRole('heading', { name: 'Which page is it for?' })).toBeInTheDocument()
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
