// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react'
import { mockRouter } from '@/test/nextNavigationMock'
import { renderWithProviders } from '@/test/renderWithProviders'
import { fetchJson, parseOkJson } from '@/lib/fetchJson'
import { resetTodo } from '@/lib/useTodo'
import type { Watch } from '@/lib/watches'
import WatchesManager, { forgetWatchesTab } from './WatchesManager'

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/philly/admin/watches',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/lib/fetchJson', () => ({ fetchJson: vi.fn(), parseOkJson: vi.fn() }))

const NOW = Date.now()
const ago = (days: number) => new Date(NOW - days * 86_400_000).toISOString()
// Step 6: what's read for a shul waits on the Shul times page; a place no
// job reads, in the moderation queue.
const SHUL = { id: 'shul-1', name: 'Lower Merion Synagogue', categoryLabel: 'Synagogue', reads: 'times', job: 'Shul times' }
const MIKVAH = { id: 'mikvah-1', name: 'Mikvah Ohel Rivkah', categoryLabel: 'Mikvah', reads: 'hours' }

type Post = { url: string; body: Record<string, unknown> }
const posts: Post[] = []

async function renderTab(
  watches: Watch[],
  {
    available = true,
    post = {} as Record<string, unknown>,
    eruvim = null as unknown[] | null,
    kosher = null as Record<string, unknown> | null,
    dishes = null as unknown[] | null,
    hospitals = null as unknown[] | null,
    hours = null as unknown[] | null,
    times = null as unknown[] | null,
    google = null as Record<string, unknown> | null,
    runs = null as Record<string, unknown> | null,
    categories = null as unknown[] | null,
    places = null as unknown[] | null,
    sites = null as unknown[] | null,
    links = null as unknown[] | null,
    lookAgain = null as Record<string, unknown> | null,
    /** Google's places as To do reads them, for its broken checks. */
    todoGoogle = [] as unknown[],
  } = {},
) {
  // To do's own reads, for the broken checks it counts (useTodo).
  vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ url: String(url), status: 200 }) as Response))
  vi.mocked(parseOkJson).mockImplementation(async (res) => {
    const url = String((res as Response).url)
    if (url.includes('/api/admin/watches/google')) return { places: todoGoogle }
    if (url.includes('/api/admin/responses')) return { responses: [] }
    if (url.includes('/api/admin/setup')) return { setup: null }
    return { submissions: [] }
  })
  vi.mocked(fetchJson).mockImplementation(async (url, init) => {
    if (init?.method === 'POST') {
      const body = JSON.parse(String(init.body))
      posts.push({ url: String(url), body })
      return { ok: true, ...post }
    }
    if (String(url).includes('/api/admin/watches/look-again')) {
      if (!lookAgain) throw new Error('down')
      return { ok: true, ...lookAgain }
    }
    if (String(url).includes('/api/admin/watches/eruv')) {
      if (!eruvim) throw new Error('down')
      return { ok: true, available: true, timezone: 'America/New_York', eruvim, findings: [], watches: [] }
    }
    if (String(url).includes('/api/admin/watches/runs')) {
      if (!runs) throw new Error('down')
      return { ok: true, ...runs }
    }
    // Its places, to put with the others by kind of place: Google is
    // asked nothing for them (googleJobRun.ts).
    if (String(url).includes('/api/admin/watches/google')) {
      if (!google) throw new Error('down')
      return { ok: true, ...google }
    }
    if (String(url).includes('/api/admin/listings')) {
      if (!places) throw new Error('down')
      return { ok: true, places }
    }
    if (String(url).includes('/api/admin/watches/sites')) {
      if (!sites) throw new Error('down')
      return { ok: true, places: sites }
    }
    if (String(url).includes('/api/admin/watches/links')) {
      if (!links) throw new Error('down')
      return { ok: true, links }
    }
    if (String(url).includes('/api/admin/categories')) {
      if (!categories) throw new Error('down')
      return { ok: true, categories }
    }
    if (String(url).includes('/api/admin/watches/kosher')) {
      if (!kosher) throw new Error('down')
      return { ok: true, ...kosher }
    }
    if (String(url).includes('/api/admin/main-dishes')) {
      if (!dishes) throw new Error('down')
      return { ok: true, places: dishes }
    }
    // Counts only: the tab never asks Refuah.
    if (String(url).includes('/api/admin/watches/hospitals?counts')) {
      if (!hospitals) throw new Error('down')
      return { ok: true, hospitals }
    }
    // Counts only: the tab never waits on a website search.
    if (String(url).includes('/api/admin/watches/hours?counts&job=times')) {
      if (!times) throw new Error('down')
      return { ok: true, name: 'Shul times', places: times }
    }
    if (String(url).includes('/api/admin/watches/hours?counts')) {
      if (!hours) throw new Error('down')
      return { ok: true, name: 'Mikvah hours', places: hours }
    }
    return { ok: true, available, watches, listings: [SHUL, MIKVAH] }
  })
  renderWithProviders(<WatchesManager token="tok" />, { community: { slug: 'philly' } })
  // The jobs' counts come in after the tab's own read.
  await act(() => new Promise((r) => setTimeout(r, 0)))
}

afterEach(() => {
  posts.length = 0
  cleanup()
  vi.mocked(fetchJson).mockReset()
  vi.mocked(parseOkJson).mockReset()
  vi.unstubAllGlobals()
  forgetWatchesTab()
  resetTodo()
})

const view = (over: Record<string, unknown>) => ({ id: 'google', name: 'Google', about: '', when: '2:00 AM', count: '', trouble: null, misses: [], tracked: [], fixes: [], lastAt: ago(0.3), schedule: 'Runs every night at 2:00 AM', ...over })
const shulCategory = { id: 'synagogue', label: 'Shul', pluralLabel: 'Shuls', kind: 'listing', hasAddress: true, detailFields: [{ key: 'minyanim', label: 'Minyanim', type: 'minyanim' }] }
const row = (name: RegExp | string) => screen.getByRole('link', { name })

const read = [{ name: 'x', status: '', bad: false, page: '' }]

// Board L1 (Nov 28): every job under what visitors see, names only, with
// "Off" or "Runs when…" on the right; a search for a job or a source.
describe('WatchesManager', () => {
  const groups = () => screen.getAllByRole('region').map((r) => `${r.getAttribute('aria-label')}: ${within(r).getAllByRole('link').map((a) => a.textContent).join(', ')}`)

  it('every job under what visitors see, each opening its page; running well, a name alone (L1)', async () => {
    const kinds = [view({ id: 'google', tracked: [...read, ...read] }), view({ id: 'times', tracked: read }), view({ id: 'kosher', tracked: read }), view({ id: 'hours', tracked: read }), view({ id: 'hospitals', tracked: read }), view({ id: 'eruvs', tracked: read }), view({ id: 'menus', tracked: read }), view({ id: 'links', tracked: read })]
    await renderTab([], { categories: [shulCategory], runs: { available: true, off: ['links'], kinds } })
    expect(groups()).toEqual([
      'Every place: Basic information',
      'Shuls: Minyan times',
      'Food: Menus, Kosher certification',
      'Events: EventsRuns when a source is added',
      'Mikvahs: Mikvah hours',
      'Hospitals: Bikkur Cholim details',
      'Eruv: Eruv status and map',
      'Links: Broken linksOff',
    ])
    expect(row(/^Basic information/)).toHaveAttribute('href', '/philly/admin/watches/job/google')
    expect(row(/^Minyan times/)).toHaveAttribute('href', '/philly/admin/watches/job/times')
    // Its own tab: no way back to Reports.
    expect(screen.queryByRole('link', { name: /Reports/ })).toBeNull()
  })

  // Dec 11: the paragraph became a one-line banner, as the home's "Kept up
  // by the community" is, and the same words open in a sheet when tapped.
  it('a one-line banner, with no count, opens what every watch has in common', async () => {
    await renderTab([], { categories: [shulCategory], runs: { available: true, off: [], kinds: [view({ id: 'google', tracked: read })] } })
    expect(screen.queryByText(/nothing changes on the site/)).toBeNull()
    const banner = screen.getByRole('button', { name: /How watches work/ })
    expect(banner).toHaveTextContent(/^How watches work$/)
    expect(banner).toHaveAttribute('aria-haspopup', 'dialog')
    fireEvent.click(banner)
    const sheet = await screen.findByTestId('watches-in-common')
    expect(sheet).toHaveTextContent('Nothing changes on the site. The difference goes to To do as a suggestion')
    expect(sheet).toHaveTextContent('Google’s own facts, which Google keeps, and an eruv’s up-or-down email')
    expect(sheet).toHaveTextContent('off means it reads nothing')
  })

  it('a job not running says nothing on its row: that’s the site owner’s to hear (Dec 24)', async () => {
    const whole = { name: 'Minyan times', why: 'Last run failed', page: 'job/times', whole: true }
    await renderTab([], { categories: [shulCategory], runs: { available: true, off: [], kinds: [view({ id: 'times', tracked: read, fixes: [whole] })] } })
    expect(row(/^Minyan times/)).toHaveTextContent(/^Minyan times$/)
  })

  // Nov 29: no community email card first. Every community has the site's
  // own address, so there's no Gmail to set up.
  it('a new community: each row says when it runs, with nothing to set up first (L2f)', async () => {
    await renderTab([], { categories: [], runs: { available: true, off: [], kinds: [] } })
    expect(screen.queryByRole('link', { name: /community email/i })).toBeNull()
    expect(screen.queryByText(/Gmail|Set it up/)).toBeNull()
    expect(row(/^Basic information/)).toHaveTextContent('Runs when the first place is added')
    expect(row(/^Minyan times/)).toHaveTextContent('Runs once the first shul has a website or email')
    expect(row(/^Kosher certification/)).toHaveTextContent('Runs when a kosher list is added')
    expect(row(/^Bikkur Cholim details/)).toHaveTextContent('Runs when the first hospital is added')
  })

  it('the search finds a job by its name, or a source it reads', async () => {
    const kinds = [view({ id: 'google', tracked: read }), view({ id: 'kosher', tracked: [{ name: 'KCL’s list', status: '', bad: false, page: '' }] })]
    await renderTab([], { categories: [], runs: { available: true, off: [], kinds } })
    const box = screen.getByRole('searchbox', { name: 'Find a job, or a source like Google' })
    fireEvent.change(box, { target: { value: 'google' } })
    expect(within(screen.getByRole('region', { name: 'Found' })).getAllByRole('link').map((a) => a.textContent)).toEqual(['Basic informationFrom Google'])
    fireEvent.change(box, { target: { value: 'KCL' } })
    expect(within(screen.getByRole('region', { name: 'Found' })).getByRole('link')).toHaveAttribute('href', '/philly/admin/watches/job/kosher')
    fireEvent.change(box, { target: { value: 'minyan' } })
    expect(within(screen.getByRole('region', { name: 'Found' })).getByRole('link')).toHaveTextContent(/^Minyan times/)
    fireEvent.change(box, { target: { value: 'zzz' } })
    expect(screen.getByText('No job or source called that.')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Shuls' })).toBeNull()
  })

  it('no community email card once it’s set up', async () => {
    await renderTab([], { categories: [], runs: { available: true, off: [], kinds: [view({ tracked: read })] } })
    await screen.findByRole('link', { name: /^Basic information/ })
    expect(screen.queryByRole('link', { name: /The community email/ })).toBeNull()
  })

  it('says so when the jobs couldn’t be loaded', async () => {
    await renderTab([], { categories: [] })
    expect(screen.getByText('Couldn’t load the watches.')).toBeInTheDocument()
  })

  // Regression: a job that couldn't be loaded left its places out of every
  // count, and the page looked complete.
  it('names the jobs that couldn’t be loaded', async () => {
    await renderTab([], { categories: [], hours: [], times: [], runs: { available: true, off: [], kinds: [] } })
    const note = screen.getByTestId('jobs-not-loaded')
    expect(note).toHaveTextContent('Dishes')
    expect(note).not.toHaveTextContent('Mikvah hours')
  })

  it('coming back to it shows what it last showed at once, while it reads again', async () => {
    await renderTab([], { categories: [], runs: { available: true, off: [], kinds: [view({ tracked: read })] } })
    cleanup()
    vi.mocked(fetchJson).mockImplementation(() => new Promise(() => {}))
    renderWithProviders(<WatchesManager token="tok" />, { community: { slug: 'philly' } })
    expect(row(/Basic information/)).toBeInTheDocument()
  })
})
