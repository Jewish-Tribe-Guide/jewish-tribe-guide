// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { CategoryConfig } from '@/lib/categories'
import type { AdminApi } from '@/lib/adminApi'
import type { Preview } from '@/lib/eruvSiteRead'
import SuggestionLinksRead, { suggestionAsk, withLinks } from './SuggestionLinksRead'

// Board H6 (Dec 1): a suggestion's Status and Map are read on its card,
// from the links given or else its website, so the admin sees the answer
// and the line before saying yes. Found by field kinds: any page with a
// Status or Map field, whatever it's called.

const PAGE = {
  id: 'boundaries',
  label: 'Boundaries',
  detailFields: [
    { key: 'website', label: 'Website', type: 'url' },
    { key: 'status', label: 'Status', type: 'eruvStatus' },
    { key: 'boundary', label: 'Boundary', type: 'mapLine' },
  ],
} as unknown as CategoryConfig

const LINE = { lines: [{ name: 'Main', points: [[40, -75], [40.01, -75], [40.01, -74.99]] as [number, number][] }, { name: 'Park', points: [[40.02, -75], [40.03, -75]] as [number, number][] }] }
const MYMAP = 'https://www.google.com/maps/d/embed?mid=RIV1'

function fakeApi(answer: (body: Record<string, unknown>) => Preview) {
  const post = vi.fn(async (_path: string, body: unknown) => answer(body as Record<string, unknown>))
  return { api: { post } as unknown as AdminApi, post }
}

afterEach(cleanup)

describe('suggestionAsk', () => {
  it('reads what a new place gave, and looks on its website for the rest', () => {
    expect(suggestionAsk(PAGE, { website: 'https://riverdaleeruv.org', status: { page: 'https://riverdaleeruv.org/status' } })).toEqual({
      status: 'https://riverdaleeruv.org/status',
      maps: [],
      website: 'https://riverdaleeruv.org',
      find: ['map'],
      mapBefore: false,
    })
  })
  it('reads only what a change changes, the map before and after', () => {
    const was = { status: { page: 'https://e.org/s' }, boundary: { url: 'https://e.org/old.kml' } }
    expect(suggestionAsk(PAGE, { ...was, boundary: { url: MYMAP } }, was)).toEqual({ maps: ['https://e.org/old.kml', MYMAP], mapBefore: true })
    expect(suggestionAsk(PAGE, { ...was, website: 'https://x.org' }, was)).toBeNull()
  })
  it('is null for a page with no Status or Map', () => {
    expect(suggestionAsk({ detailFields: [{ key: 'website', label: 'Website', type: 'url' }] } as never, { website: 'https://x.org' })).toBeNull()
  })
})

describe('withLinks', () => {
  it('puts a link in, unless the admin changed that field themself', () => {
    const sent = { boundary: null, status: null }
    const links = { boundary: { url: MYMAP }, status: { page: 'https://e.org/s' } }
    expect(withLinks(sent, { details: { boundary: null, status: { page: 'https://typed.org' } } }, links).details).toEqual({ boundary: { url: MYMAP }, status: { page: 'https://typed.org' } })
  })
})

describe('SuggestionLinksRead', () => {
  it('a new place: says what its website gave, with where, and hands it to the approval', async () => {
    const { api, post } = fakeApi(() => ({
      status: { url: 'https://riverdaleeruv.org/status', status: 'up', words: 'The eruv is up' },
      maps: [{ url: MYMAP, file: LINE }],
      site: { url: 'https://riverdaleeruv.org', status: 'https://riverdaleeruv.org/status', map: MYMAP },
    }))
    const onLinks = vi.fn()
    render(<SuggestionLinksRead api={api} category={PAGE} proposed={{ website: 'https://riverdaleeruv.org' }} onLinks={onLinks} />)
    expect(screen.getAllByText('Reading its website…')).toHaveLength(2)
    expect(await screen.findByTestId('suggestion-status')).toHaveTextContent('Up· “The eruv is up”')
    expect(screen.getByText('From riverdaleeruv.org/status, found on its website')).toBeTruthy()
    expect(screen.getByTestId('eruv-map-preview')).toBeTruthy()
    expect(screen.getByText('From the Google map on riverdaleeruv.org')).toBeTruthy()
    expect(post).toHaveBeenCalledWith('/api/admin/watches/eruv', { action: 'preview', maps: [], website: 'https://riverdaleeruv.org', find: ['status', 'map'] }, expect.any(String))
    // Handed over in an effect, a moment after it's drawn: checked at once,
    // this caught the empty first call on a busy machine (CI and a full
    // local run, Dec 24).
    await waitFor(() => expect(onLinks).toHaveBeenLastCalledWith({ status: { page: 'https://riverdaleeruv.org/status' }, boundary: { url: MYMAP } }))
  })

  it('not found: says so, and a pasted link is read here before it counts', async () => {
    const { api, post } = fakeApi((body) =>
      body.maps && (body.maps as string[]).length ? { status: null, maps: [{ url: MYMAP, file: LINE }], site: null } : { status: null, maps: [], site: { url: 'https://riverdaleeruv.org', status: null, map: null } },
    )
    const onLinks = vi.fn()
    render(<SuggestionLinksRead api={api} category={PAGE} proposed={{ website: 'https://riverdaleeruv.org' }} onLinks={onLinks} />)
    expect(await screen.findByText('No map found on riverdaleeruv.org')).toBeTruthy()
    expect(screen.getByText('Not found on riverdaleeruv.org')).toBeTruthy()
    expect(onLinks).toHaveBeenLastCalledWith({})
    const box = screen.getByLabelText('A Google My Maps link, or the map file’s address')
    await userEvent.type(box, MYMAP)
    await userEvent.click(within(box.closest('form')!).getByRole('button', { name: 'Read it' }))
    expect(await screen.findByTestId('eruv-map-preview')).toBeTruthy()
    expect(post).toHaveBeenLastCalledWith('/api/admin/watches/eruv', { action: 'preview', maps: [MYMAP] }, expect.any(String))
    await waitFor(() => expect(onLinks).toHaveBeenLastCalledWith({ boundary: { url: MYMAP } }))
  })

  it('a change to the map: draws it before and after, and names a part left off', async () => {
    const was = { boundary: { url: 'https://e.org/old.kml' } }
    const { api } = fakeApi(() => ({ status: null, maps: [{ url: 'https://e.org/old.kml', file: LINE }, { url: MYMAP, file: LINE }], site: null }))
    render(<SuggestionLinksRead api={api} category={PAGE} proposed={{ boundary: { url: MYMAP, leaveOut: ['Park'] } }} current={was} onLinks={() => {}} />)
    const now = await screen.findByTestId('map-now')
    const after = screen.getByTestId('map-suggested')
    expect(within(now).getByTestId('eruv-map-preview')).toBeTruthy()
    expect(within(after).getByTestId('eruv-map-preview')).toBeTruthy()
    expect(within(after).getByText('Left off (dashed): Park')).toBeTruthy()
    expect(within(now).queryByText(/Left off/)).toBeNull()
    expect(screen.queryByText('Status')).toBeNull()
  })

  it('a status page that won’t read: says why, with a box for another', async () => {
    const { api } = fakeApi(() => ({ status: { url: 'https://e.org/s', error: 'it answered 404' }, maps: [], site: null }))
    render(<SuggestionLinksRead api={api} category={PAGE} proposed={{ status: { page: 'https://e.org/s' }, boundary: { url: MYMAP } }} onLinks={() => {}} />)
    expect(await screen.findByText('Couldn’t read e.org/s: it answered 404')).toBeTruthy()
    expect(screen.getByLabelText('Its status page')).toBeTruthy()
  })
})
