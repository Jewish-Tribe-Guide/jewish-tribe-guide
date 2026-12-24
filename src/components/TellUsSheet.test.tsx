// @vitest-environment jsdom
import { STATUS_AND_MAP } from '@/test/eruvPageFixture'
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { requestTellUs } from '@/lib/addHere'
import { makeCategory, makeListing } from '@/test/providerFixtures'
import { renderWithProviders } from '@/test/renderWithProviders'
import { mockRouter } from '@/test/nextNavigationMock'
import SiteAddButton from './SiteAddButton'
import { openSiteAdd } from '@/lib/addHere'
import TellUsSheet, { addableCategories, lookalikesFor, readForEditor } from './TellUsSheet'
import { track } from '@vercel/analytics'

vi.mock('@/components/resources/useListingSubmit', async (original) => ({ ...(await original<object>()), TURNSTILE_ACTIVE: false }))
vi.mock('@/lib/useIsMobile', () => ({ useIsMobile: () => true, useMeasuredIsMobile: () => true }))
vi.mock('@vercel/analytics', () => ({ track: vi.fn() }))
const pathname = vi.hoisted(() => ({ current: '/philly' }))
const mockPathname = (p: string) => (pathname.current = p)
vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => pathname.current,
  useSearchParams: () => new URLSearchParams(),
}))
afterEach(() => {
  cleanup()
  pathname.current = '/philly'
})

const ARCH = { id: 'arch', name: 'Trader Joe’s', address: '1324 Arch St, Philadelphia, PA', category: 'grocery', categoryLabel: 'Grocery' }
const MARKET = { id: 'market', name: 'Trader Joe’s', address: '2121 Market St, Philadelphia, PA', category: 'grocery', categoryLabel: 'Grocery' }
const ground = { name: 'Hamburger Meat', availability: 'always', doubt: null }

// What /api/message/read returned for message #7 and #11 of the Oct 4 test.
const reading = {
  ok: true,
  photoUrls: ['https://x.supabase.co/storage/v1/object/public/site-assets/message-source/1-a.webp'],
  proposals: [
    { kind: 'items', listingId: 'arch', listing: ARCH, asWritten: 'Trader Joe’s on Arch', chain: false, ask: null, items: [ground], lines: ['+ Hamburger Meat'], held: ['Chicken: already listed'], current: { always: ['Chicken', 'Challah'], sometimes: [] }, quote: 'x', checked: true },
    {
      kind: 'items',
      listingId: null,
      listing: null,
      asWritten: 'trader joes',
      chain: false,
      ask: {
        question: 'Which Trader Joe’s?',
        choices: [
          { label: 'Arch St', listingId: 'arch', listing: ARCH, lines: ['+ Ground Turkey, sometimes'], held: [], current: { always: ['Chicken'], sometimes: [] } },
          { label: 'Market St', listingId: 'market', listing: MARKET, lines: ['+ Ground Turkey, sometimes'], held: [], current: { always: ['Chicken'], sometimes: [] } },
        ],
      },
      items: [{ name: 'Ground Turkey', availability: 'sometimes', doubt: null }],
      lines: [],
      held: [],
      quote: 'x',
      checked: true,
    },
    {
      kind: 'new_place',
      category: 'grocery',
      categoryLabel: 'Grocery',
      place: { name: 'South Square Market', kind: null, address: '22nd & South', phone: null, website: null, kosherCert: null, meatDairy: null, notes: null },
      items: [{ name: 'Challah', availability: 'always', doubt: null }],
      maybe: [],
      seed: { name: 'South Square Market', address: '22nd & South', phone: '', m: ['Challah'], m_sometimes: [] },
      quote: 'x',
      checked: true,
      note: null,
    },
  ],
}

describe('Saw something? Tell us', () => {
  let calls: { url: string; init?: RequestInit }[]
  let respond: (url: string) => unknown
  beforeEach(() => {
    calls = []
    respond = (url) => (url.includes('/read') ? reading : { ok: true, filed: 3 })
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      calls.push({ url: String(url), init })
      return new Response(JSON.stringify(respond(String(url))))
    })
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:${Math.random()}`)
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  const open = (props: Partial<Parameters<typeof TellUsSheet>[0]> = {}) =>
    renderWithProviders(<TellUsSheet isOpen onClose={() => {}} {...props} />, {
      community: { slug: 'philly' },
      content: { categories: [makeCategory({ id: 'grocery', label: 'Grocery', pluralLabel: 'Groceries', detailFields: [{ key: 'm', label: 'Kosher items', type: 'tags' }] })] },
    })
  // The box that still reads while the sender waits, for them to check:
  // a place's menu (Nov 27; the box for any update sends as it is, S1b).
  const MENU = { about: { id: 'arch', name: 'Trader Joe’s' }, kind: 'menu' as const }
  const POST_ID = '44444444-aaaa-4aaa-8aaa-000000000004'

  // Nov 27, boards S1b and S2: a post or photo goes as it is. No read to
  // wait on or check, no AI tag; an admin checks what the AI reads from it.
  it('sends a post with its photos as it is, thanks them with no email asked, and keeps it for Your updates', async () => {
    localStorage.clear()
    respond = (url) => (url.includes('/api/message/queue') ? { ok: true, id: POST_ID } : { ok: true, updated: 1 })
    open()
    expect(screen.queryByTestId('read-by-ai')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'TJ on Arch always has ground beef' } })
    fireEvent.change(screen.getByLabelText('Add a photo'), { target: { files: [new File(['x'], 'a.webp', { type: 'image/webp' })] } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))

    const sent = await screen.findByTestId('tell-us-sent')
    expect(calls.map((c) => c.url)).toEqual(['/api/message/queue?community=philly'])
    const body = calls[0].init!.body as FormData
    expect(body.get('text')).toBe('TJ on Arch always has ground beef')
    expect((body.get('file') as File).name).toBe('a.webp')
    // Board P4: the thanks, who checks it, and two ways on. No email
    // (dropped with the description line, tracker 115).
    expect(sent).toHaveTextContent('Sent. Thank you.')
    expect(sent).toHaveTextContent('Someone who keeps the guide will check it.')
    expect(within(sent).queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('jpc:your-updates:philly')!)).toEqual([{ kind: 'message', id: POST_ID, name: 'TJ on Arch always has ground beef', what: 'Post', at: expect.any(Number), sent: { text: 'TJ on Arch always has ground beef' } }])

    // Tell us something else: an empty box again.
    fireEvent.click(within(sent).getByRole('button', { name: 'Tell us something else' }))
    expect(screen.getByLabelText('Your message')).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
    expect(calls).toHaveLength(1)
  })

  it('opened from a listing, sends it about that listing, named for it on You', async () => {
    localStorage.clear()
    respond = () => ({ ok: true, id: POST_ID })
    open({ about: { id: 'arch', name: 'Trader Joe’s' } })
    fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'ground beef now' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await screen.findByTestId('tell-us-sent')
    expect((calls[0].init!.body as FormData).get('listingId')).toBe('arch')
    expect(JSON.parse(localStorage.getItem('jpc:your-updates:philly')!)[0].name).toBe('Trader Joe’s')
  })

  it('reads what they wrote with their photos, and shows each store as it will be', async () => {
    open(MENU)
    expect(screen.getByRole('button', { name: 'Read the menu' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'TJ on Arch always has ground beef' } })
    fireEvent.change(screen.getByLabelText('Add a photo'), { target: { files: [new File(['x'], 'a.webp', { type: 'image/webp' })] } })
    expect(screen.getByAltText('Photo 1')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Read the menu' }))

    const cards = await screen.findAllByTestId('tell-us-card')
    expect(calls[0].url).toBe('/api/message/read?community=philly')
    const sent = calls[0].init!.body as FormData
    expect(sent.get('text')).toBe('TJ on Arch always has ground beef')
    expect((sent.get('file') as File).name).toBe('a.webp')
    // As the listing shows it: the new item marked, what's there folded.
    const items = within(cards[0]).getByTestId('tell-us-items')
    expect(within(items).getByText('Hamburger Meat')).toBeInTheDocument()
    expect(within(items).getByText('New · seen today')).toBeInTheDocument()
    expect(within(items).getByText('Not changed: Chicken: already listed')).toBeInTheDocument()
    expect(items).toHaveTextContent('Already listed · 2 Chicken, Challah')
    // No intro line (Oct 10): a "Read by AI" tag on the card.
    expect(screen.getByText('Read by AI')).toBeInTheDocument()
    expect(screen.queryByText(/Check it, then send it/)).not.toBeInTheDocument()
  })

  // Oct 5: Back was text at the bottom ("‹ Change what I wrote", "‹ Back"),
  // under whatever the step showed. Now it's the header's chevron, before
  // the title, the same as a listing's own edit.
  it('goes back from what it read to what was written with the header’s chevron', async () => {
    open(MENU)
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'TJ on Arch always has ground beef' } })
    fireEvent.click(screen.getByRole('button', { name: 'Read the menu' }))
    await screen.findAllByTestId('tell-us-card')
    expect(screen.queryByRole('button', { name: /Change what I wrote/ })).not.toBeInTheDocument()
    const back = screen.getByRole('button', { name: 'Back' })
    expect(screen.getByRole('heading', { name: 'Add their menu' }).parentElement).toContainElement(back)
    fireEvent.click(back)
    expect(screen.getByLabelText('Your message')).toHaveValue('TJ on Arch always has ground beef')
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument()
  })

  // Oct 5: on desktop a photo could only be added with the button.
  it('takes a pasted screenshot and dropped photos, up to three, ignoring anything that isn’t one', async () => {
    open()
    const box = screen.getByTestId('tell-us')
    const png = (n: string) => new File(['x'], n, { type: 'image/png' })
    fireEvent.paste(box, { clipboardData: { files: [png('shot.png')] } })
    expect(screen.getByAltText('Photo 1')).toBeInTheDocument()
    fireEvent.dragEnter(box, { dataTransfer: { types: ['Files'] } })
    expect(screen.getByTestId('tell-us-drop')).toHaveTextContent('Drop to add the photo')
    fireEvent.drop(box, { dataTransfer: { types: ['Files'], files: [png('a.png'), new File(['x'], 'notes.txt', { type: 'text/plain' }), png('b.png'), png('c.png')] } })
    expect(screen.queryByTestId('tell-us-drop')).not.toBeInTheDocument()
    expect(screen.getAllByAltText(/^Photo \d$/)).toHaveLength(3)
    // Pasting text is still just typing.
    fireEvent.paste(box, { clipboardData: { files: [] } })
    expect(screen.getAllByAltText(/^Photo \d$/)).toHaveLength(3)
  })

  // Oct 6: opened from a shul's “Update their times”, it's named for that.
  it('takes its first step’s title from what opened it', () => {
    open({ about: { id: 'mekor', name: 'Mekor Habracha' }, heading: 'Update Mekor Habracha’s times' })
    expect(screen.getByRole('heading', { name: 'Update Mekor Habracha’s times' })).toBeInTheDocument()
  })

  // Dec 10: the plain box says what it's for, under its title; a box
  // opened for one thing (a shul's times) doesn't.
  it('says under its title what Tell us is for, on its plain first screen only', () => {
    open()
    expect(screen.getByRole('heading', { name: 'Tell us' })).toBeInTheDocument()
    expect(screen.getByText('Add a place, correct or remove one, or send us feedback.')).toBeInTheDocument()
  })
  it('has no line under a title it was opened with', () => {
    open({ about: { id: 'mekor', name: 'Mekor Habracha' }, heading: 'Update Mekor Habracha’s times' })
    expect(screen.queryByText('Add a place, correct or remove one, or send us feedback.')).not.toBeInTheDocument()
  })

  // Oct 6: a PDF too (a shul's flyer), shown as a file, not a picture.
  it('takes a PDF, shown by its name', () => {
    open()
    fireEvent.change(screen.getByLabelText('Add a photo'), { target: { files: [new File(['x'], 'mekor-shabbos.pdf', { type: 'application/pdf' })] } })
    expect(screen.getByTitle('mekor-shabbos.pdf')).toHaveTextContent('PDF')
    expect(screen.queryByAltText('Photo 1')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled()
  })

  // Agreed Oct 5: several places in one message, one at a time: "1 of 3",
  // ‹ ›, Next and Send. A sent place leaves the count; sending the last
  // shows the one before it.
  it('shows several places one at a time, each sent on its own, asking “which one?” where it must', async () => {
    respond = (url) => (url.includes('/read') ? reading : { ok: true, filed: 1, ids: [`id-${calls.length}`] })
    open(MENU)
    fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'trader joes sometimes has ground turkey' } })
    fireEvent.click(screen.getByRole('button', { name: 'Read the menu' }))
    await screen.findByTestId('tell-us-card')
    expect(screen.getAllByTestId('tell-us-card')).toHaveLength(1)
    expect(screen.getByTestId('tell-us-count')).toHaveTextContent('Trader Joe’s · 1 of 3')

    fireEvent.click(screen.getByRole('button', { name: 'Send to an admin' }))
    expect(await screen.findByText('Sent: Trader Joe’s')).toBeInTheDocument()
    expect(JSON.parse(String(calls[1].init!.body))).toMatchObject({ text: 'trader joes sometimes has ground turkey', photoUrls: reading.photoUrls, stores: [{ listingId: 'arch', items: [ground] }] })
    // The next one slides in: the chain, which waits for its branch.
    expect(screen.getByTestId('tell-us-count')).toHaveTextContent('1 of 2')
    expect(screen.getByRole('button', { name: 'Send to an admin' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Market St' }))
    expect(screen.getByText('Ground Turkey')).toBeInTheDocument()
    expect(screen.getByText(/Not always in stock/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Send to an admin' }))
    await waitFor(() => expect(calls).toHaveLength(3))
    expect(JSON.parse(String(calls[2].init!.body)).stores).toEqual([{ listingId: 'market', items: [{ name: 'Ground Turkey', availability: 'sometimes', doubt: null }] }])
    // One left, the new place: no count, no Next, its own form to send it.
    expect(await screen.findByRole('button', { name: 'Find it and fill it in' })).toBeInTheDocument()
    expect(screen.queryByTestId('tell-us-count')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument()
  })

  it('goes back and forth with ‹ › and Next, and sending the last shows the one before', async () => {
    respond = (url) => (url.includes('/read') ? reading : { ok: true, filed: 1, ids: ['x'] })
    open(MENU)
    fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'trader joes sometimes has ground turkey' } })
    fireEvent.click(screen.getByRole('button', { name: 'Read the menu' }))
    const count = await screen.findByTestId('tell-us-count')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(count).toHaveTextContent('2 of 3')
    fireEvent.click(screen.getByRole('button', { name: 'Previous place' }))
    fireEvent.click(screen.getByRole('button', { name: 'Previous place' }))
    expect(count).toHaveTextContent('South Square Market · 3 of 3')
    fireEvent.click(screen.getByRole('button', { name: 'Previous place' }))
    expect(count).toHaveTextContent('2 of 3')
    fireEvent.click(screen.getByRole('button', { name: 'Market St' }))
    fireEvent.click(screen.getByRole('button', { name: 'Send to an admin' }))
    // 2 of 3 sent: the one after it is 2 of 2.
    expect(await screen.findByText('Sent: Trader Joe’s')).toBeInTheDocument()
    expect(screen.getByTestId('tell-us-count')).toHaveTextContent('South Square Market · 2 of 2')
  })

  it('thanks them with what went in, asking no email', async () => {
    const two = { ...reading, proposals: [reading.proposals[0], { ...reading.proposals[0], listingId: 'market', listing: MARKET }] }
    let n = 0
    respond = (url) => (url.includes('/read') ? two : url.includes('/email') ? { ok: true, updated: 2 } : { ok: true, filed: 1, ids: [`s${++n}`] })
    const onClose = vi.fn()
    open({ onClose, ...MENU })
    fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'both TJs have ground beef' } })
    fireEvent.click(screen.getByRole('button', { name: 'Read the menu' }))
    await screen.findByTestId('tell-us-card')
    fireEvent.click(screen.getByRole('button', { name: 'Send to an admin' }))
    await screen.findByText('Sent: Trader Joe’s')
    fireEvent.click(screen.getByRole('button', { name: 'Send to an admin' }))

    const thanks = await screen.findByTestId('tell-us-sent')
    expect(thanks).toHaveTextContent('Your 2 updates are with an admin.')
    expect(within(thanks).getAllByText('Trader Joe’s')).toHaveLength(2)
    expect(within(thanks).queryByRole('textbox')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(onClose).toHaveBeenCalled()
    expect(calls.some((c) => c.url.includes('/email'))).toBe(false)
  })

  // Agreed Oct 5: once in, one tap to add more by hand. The items are the
  // listing's own section: Remove, "Not always in stock", "+ Add another
  // item" with the guide's names; the rest of the listing one tap away.
  it('lets them fix the items, add another, and open the rest of the listing, sending what they left', async () => {
    const one = { ...reading, proposals: [reading.proposals[0]] }
    respond = (url) => (url.includes('/read') ? one : url.includes('/api/resources') ? { ok: true, resources: [makeListing({ id: 'arch', name: 'Trader Joe’s', category: 'grocery' })] } : { ok: true, filed: 1, ids: ['s1'] })
    open(MENU)
    fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'TJ on Arch has ground beef' } })
    fireEvent.click(screen.getByRole('button', { name: 'Read the menu' }))
    const items = await screen.findByTestId('tell-us-items')
    fireEvent.click(within(items).getByRole('button', { name: 'Change how often Hamburger Meat is in stock' }))
    expect(items).toHaveTextContent('Not always in stock')
    fireEvent.click(within(items).getByRole('button', { name: 'Add another item' }))
    fireEvent.change(screen.getByLabelText('What else did you see?'), { target: { value: 'croutons' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add “croutons” as typed' }))
    expect(within(items).getByText('Croutons')).toBeInTheDocument()
    // Something it already lists is marked, not added again.
    fireEvent.click(within(items).getByRole('button', { name: 'Add another item' }))
    fireEvent.change(screen.getByLabelText('What else did you see?'), { target: { value: 'chall' } })
    expect(screen.getByRole('button', { name: /Challah\s*Already listed here/ })).toBeDisabled()
    // No tiny Cancel (Oct 10): a full-size Add it, and left empty it folds away.
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add it' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('What else did you see?'), { target: { value: '' } })
    fireEvent.blur(screen.getByLabelText('What else did you see?'))
    expect(screen.queryByTestId('tell-us-add-item')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Change something else about Trader Joe’s ›' }))
    expect(await screen.findByTestId('editor-list')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(await screen.findByTestId('tell-us-items')).toHaveTextContent('Croutons')

    fireEvent.click(screen.getByRole('button', { name: 'Send to an admin' }))
    await screen.findByTestId('tell-us-sent')
    const sent = calls.find((c) => c.url === '/api/message/send?community=philly')!
    expect(JSON.parse(String(sent.init!.body)).stores).toEqual([
      { listingId: 'arch', items: [{ name: 'Hamburger Meat', availability: 'sometimes', doubt: null }, { name: 'Croutons', availability: 'always', doubt: null }] },
    ])
  })

  // Said Oct 5: several changes to one place stay in one card. "Croutons,
  // and they close at 3 on Wednesdays now" is read as two proposals for the
  // same Trader Joe's; it's one place to check, and one Send.
  it('keeps a store’s items and its hours in one card, sent together', async () => {
    const hours = {
      kind: 'fields',
      listingId: 'arch',
      listing: ARCH,
      asWritten: 'Trader Joe’s on arch',
      ask: null,
      values: { hours: { wed: { open: '09:00', close: '15:00' } } },
      before: { hours: { wed: { open: '09:00', close: '21:00' } } },
      lines: [],
      held: [],
      notes: [],
      askWhen: null,
    }
    respond = (url) => (url.includes('/read') ? { ...reading, proposals: [reading.proposals[0], hours] } : { ok: true, filed: 2, ids: ['a', 'b'] })
    renderWithProviders(<TellUsSheet isOpen onClose={() => {}} {...MENU} />, {
      community: { slug: 'philly' },
      content: { categories: [makeCategory({ id: 'grocery', label: 'Grocery', pluralLabel: 'Groceries', detailFields: [{ key: 'm', label: 'Kosher items', type: 'tags' }, { key: 'hours', label: 'Hours', type: 'hours' }] })] },
    })
    fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'TJ on Arch has croutons, and closes at 3 on Wednesdays now' } })
    fireEvent.click(screen.getByRole('button', { name: 'Read the menu' }))
    await screen.findByTestId('tell-us-items')
    expect(screen.queryByTestId('tell-us-count')).not.toBeInTheDocument()
    expect(screen.getByTestId('tell-us-week')).toBeInTheDocument()
    expect(screen.getAllByText('Trader Joe’s')).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: /Change something else/ })).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Send to an admin' }))
    await screen.findByTestId('tell-us-sent')
    const body = JSON.parse(String(calls.find((c) => c.url.includes('/send'))!.init!.body))
    expect(body.stores).toEqual([{ listingId: 'arch', items: [ground] }])
    expect(body.edits).toEqual([{ listingId: 'arch', values: { hours: { wed: { open: '09:00', close: '15:00' } } }, notes: [] }])
  })

  // Oct 6: a pasted Refuah page fills a hospital's lists. Each shows as the
  // listing will show it, its form a tap away, not a form per list to read.
  it('shows a list of contacts it read as the listing will, with its form a tap away', async () => {
    const HUP = { id: 'hup', name: 'HUP', address: '3400 Spruce St, Philadelphia', category: 'hospital', categoryLabel: 'Hospital' }
    const pantry = [{ name: '1st floor, Pavilion Building', who: 'Bikur Cholim of Philadelphia', phones: ['215-805-8668'] }, { name: 'Buerger Center' }]
    const fields = {
      kind: 'fields',
      listingId: 'hup',
      listing: HUP,
      asWritten: 'HUP',
      ask: null,
      values: { pantry },
      before: {},
      lines: ['Pantry: + 1st floor, Pavilion Building · Bikur Cholim of Philadelphia · (215) 805-8668', 'Pantry: + Buerger Center'],
      held: [],
      notes: [],
      askWhen: null,
    }
    respond = (url) => (url.includes('/read') ? { ...reading, proposals: [fields] } : { ok: true, filed: 1, ids: ['a'] })
    renderWithProviders(<TellUsSheet isOpen onClose={() => {}} {...MENU} />, {
      community: { slug: 'philly' },
      content: { categories: [makeCategory({ id: 'hospital', label: 'Hospital', pluralLabel: 'Hospitals', detailFields: [{ key: 'pantry', label: 'Pantry', type: 'contacts' }] })] },
    })
    fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'Pantry: 1st floor, Pavilion Building' } })
    fireEvent.click(screen.getByRole('button', { name: 'Read the menu' }))
    const preview = await screen.findByTestId('contacts-preview')
    expect(within(preview).getByRole('heading', { name: 'Pantry · 2' })).toBeInTheDocument()
    expect(within(preview).getByRole('link', { name: '(215) 805-8668' })).toBeInTheDocument()
    expect(screen.getByText('Pantry: + 1st floor, Pavilion Building · Bikur Cholim of Philadelphia · (215) 805-8668')).toBeInTheDocument()
    expect(within(preview).queryByRole('textbox')).not.toBeInTheDocument()
    fireEvent.click(within(preview).getByRole('button', { name: 'Change something in pantry' }))
    fireEvent.change(within(preview).getAllByRole('textbox', { name: 'Name' })[0], { target: { value: 'Pavilion Building, 1st floor' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send to an admin' }))
    // The thank-you names what changed once, not once an entry.
    expect(await screen.findByTestId('tell-us-sent')).toHaveTextContent(/HUP\s*Pantry\s*Done$/)
    const body = JSON.parse(String(calls.find((c) => c.url.includes('/send'))!.init!.body))
    expect(body.edits[0].values.pantry[0].name).toBe('Pavilion Building, 1st floor')
  })

  // Agreed Oct 5: a new place is added with the form of questions, found on
  // Google first, filled in from what was read, and labelled with it.
  it('sends a new place with the add form, from what was read, then goes back to the rest', async () => {
    open(MENU)
    fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'South Square Market on 22nd has challah' } })
    fireEvent.click(screen.getByRole('button', { name: 'Read the menu' }))
    await screen.findByTestId('tell-us-count')
    fireEvent.click(screen.getByRole('button', { name: 'Previous place' }))
    fireEvent.click(screen.getByRole('button', { name: 'Find it and fill it in' }))
    // Searched for already, and added as the grocery it was read as.
    expect(screen.getByPlaceholderText('Search by name or address…')).toHaveValue('South Square Market, 22nd & South')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('dialog', { name: 'Add to Groceries' })).toBeInTheDocument()
    expect(screen.getByTestId('editor-row-name')).toHaveTextContent('South Square Market')
    fireEvent.click(screen.getByTestId('editor-row-name'))
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'South Square Market & Deli' } })
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))

    // Back to the rest, that one out of the count.
    expect(await screen.findByText('Sent: South Square Market')).toBeInTheDocument()
    expect(screen.getByTestId('tell-us-count')).toHaveTextContent('of 2')
    const sent = calls.find((c) => c.url === '/api/message/send?community=philly')!
    const body = JSON.parse(String(sent.init!.body))
    expect(body).toMatchObject({ text: 'South Square Market on 22nd has challah', photoUrls: reading.photoUrls })
    expect(body.forms[0].submission).toMatchObject({ category: 'grocery', name: 'South Square Market & Deli', address: '22nd & South', details: { m: ['Challah'] } })
  })

  // Oct 5: the hechsher and the hours came back "not a change" before the
  // box read any field.
  it('shows a change to other fields with what it was, and asks “every Wednesday?” before sending hours', async () => {
    const SAY = { id: 'say', name: 'Say She Ate', address: '1408 South St, Philadelphia', category: 'restaurant', categoryLabel: 'Food' }
    const week = { wed: { open: '11:00', close: '21:00' } }
    respond = (url) =>
      url.includes('/read')
        ? {
            ok: true,
            photoUrls: [],
            proposals: [
              {
                kind: 'fields',
                listingId: 'say',
                listing: SAY,
                asWritten: 'say she ate',
                ask: null,
                values: { kosherCert: 'Keystone-K', hours: { wed: { open: '11:00', close: '15:00' } } },
                before: { kosherCert: 'IKC', hours: week },
                lines: [],
                held: [],
                notes: [],
                askWhen: { key: 'hours', question: 'Every Wednesday, or just this one?', oneDay: 'Hours, Wednesday, one day only: closes 3:00 PM.' },
              },
            ],
          }
        : { ok: true, filed: 1 }
    renderWithProviders(<TellUsSheet isOpen onClose={() => {}} {...MENU} />, {
      community: { slug: 'philly' },
      content: {
        categories: [
          makeCategory({
            id: 'restaurant',
            label: 'Food',
            detailFields: [
              { key: 'hours', label: 'Hours', type: 'hours' },
              { key: 'kosherCert', label: 'Kosher Certification', type: 'select', options: [{ value: 'IKC', label: 'IKC' }, { value: 'Keystone-K', label: 'Keystone-K' }] },
            ],
          }),
        ],
      },
    })
    fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'Say She Ate is Keystone K now and closes at 3 on Wednesday' } })
    fireEvent.click(screen.getByRole('button', { name: 'Read the menu' }))
    const card = await screen.findByTestId('tell-us-card')
    expect(within(card).getByText('Kosher Certification: IKC → Keystone-K')).toBeInTheDocument()
    // The week as the listing shows it, Wednesday marked, what it was struck.
    const shownWeek = within(card).getByTestId('tell-us-week')
    expect(within(shownWeek).getByText('Wednesday').parentElement).toHaveTextContent('Wednesday11:00 AM–9:00 PM11:00 AM–3:00 PM')
    expect(within(shownWeek).getByText('11:00 AM–9:00 PM')).toHaveClass('line-through')
    expect(within(card).getByText('Was: IKC')).toBeInTheDocument()
    // Not until it's answered.
    expect(screen.getByRole('button', { name: 'Send to an admin' })).toBeDisabled()
    fireEvent.click(within(card).getByRole('button', { name: 'Just this once' }))
    expect(within(card).queryByText(/Hours, Wednesday: 11:00/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Send to an admin' }))
    await screen.findByTestId('tell-us-sent')
    expect(JSON.parse(String(calls[1].init!.body)).edits).toEqual([{ listingId: 'say', values: { kosherCert: 'Keystone-K' }, notes: ['Hours, Wednesday, one day only: closes 3:00 PM.'] }])
  })

  // Oct 10: "Send it as feedback" confused testers (Oct 7). A question says
  // so, with where questions get answered, and nothing to send.
  it('says when it’s a question, not a change, and offers asking the group', async () => {
    respond = (url) => (url.includes('/read') ? { ok: true, photoUrls: [], proposals: [{ kind: 'not_update', note: 'A question' }] } : {})
    open(MENU)
    fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'Where can I get marshmallows?' } })
    fireEvent.click(screen.getByRole('button', { name: 'Read the menu' }))
    expect(await screen.findByTestId('tell-us-why')).toHaveTextContent('This reads like a question, not a change to the guide.')
    expect(screen.getByRole('button', { name: 'Ask in a WhatsApp group' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Send it as feedback' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Send/ })).not.toBeInTheDocument()
  })

  // Oct 6: a Food place's menu, as a link or photos, comes back as its main
  // dishes, said as dishes, with where they were read; Send says so.
  it('shows dishes read off a menu as the place’s main dishes, with the menu, and sends where they came from', async () => {
    const SAY = { id: 'say', name: 'Say She Ate', address: '1408 South St, Philadelphia', category: 'restaurant', categoryLabel: 'Food' }
    const dishes = [{ name: 'Dosas', availability: 'always', doubt: null }, { name: 'Kofta Bowl', availability: 'always', doubt: null }]
    respond = (url) =>
      url.includes('/read')
        ? {
            ok: true,
            photoUrls: [],
            proposals: [
              { kind: 'items', listingId: 'say', listing: SAY, asWritten: 'say she ate', chain: false, ask: null, items: dishes, lines: ['+ Dosas', '+ Kofta Bowl'], held: [], current: { always: ['Salads'], sometimes: [] }, dishes: true, quote: 'x', checked: true, menu: { url: 'https://saysheate.co/menu/', dishes: [] } },
              { kind: 'menu', listing: { ...SAY, id: 'tj', name: 'Taffets' }, asWritten: 'taffets', why: 'ordering_app' },
            ],
          }
        : { ok: true, filed: 1, ids: ['s1'] }
    open(MENU)
    fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'here’s say she ate’s main dishes https://saysheate.co/menu/' } })
    fireEvent.click(screen.getByRole('button', { name: 'Read the menu' }))
    const items = await screen.findByTestId('tell-us-items')
    expect(items).toHaveTextContent('Main dishes here · 3')
    expect(within(items).getAllByText('New · on its menu')).toHaveLength(2)
    expect(items).toHaveTextContent('Always on the menu')
    expect(within(items).getByRole('button', { name: 'Add another dish' })).toBeInTheDocument()
    expect(screen.getByTestId('tell-us-menu')).toHaveTextContent('Read from its menu ↗. Main dishes only, not the whole menu.')
    expect(within(screen.getByTestId('tell-us-menu')).getByRole('link')).toHaveAttribute('href', 'https://saysheate.co/menu/')
    fireEvent.click(screen.getByRole('button', { name: 'Send to an admin' }))
    // Then the next place: the menu it couldn't read, why, and the one
    // thing that works instead as its button (Oct 10).
    expect(await screen.findByTestId('tell-us-why')).toHaveTextContent('Delivery apps don’t let us read their menus.')
    expect(screen.getByRole('button', { name: 'Add a screenshot' })).toBeInTheDocument()
    const sent = calls.find((c) => c.url === '/api/message/send?community=philly')!
    expect(JSON.parse(String(sent.init!.body)).stores).toEqual([{ listingId: 'say', items: dishes, menu: { url: 'https://saysheate.co/menu/' } }])
  })

  // Oct 5: a guess about other stores read as "ask others", which showed
  // nothing at all.
  it('says a guess isn’t something seen, and goes back to the box to say where', async () => {
    respond = (url) =>
      url.includes('/read') ? { ok: true, photoUrls: [], proposals: [{ kind: 'ask_others', listingId: 'arch', listing: ARCH, question: 'Has anyone seen it at Trader Joe’s on Arch?', quote: 'x', checked: true }] } : {}
    open(MENU)
    fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'I’d be surprised if the TJ on Arch has it' } })
    fireEvent.click(screen.getByRole('button', { name: 'Read the menu' }))
    expect(await screen.findByTestId('tell-us-why')).toHaveTextContent('It sounds like news, not something you saw at Trader Joe’s.')
    expect(screen.queryByRole('button', { name: /^Send/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Say where you saw it' }))
    expect(screen.getByLabelText('Your message')).toHaveValue('I’d be surprised if the TJ on Arch has it')
  })

  // Agreed Oct 5: one search for adding and editing, inside the box, with
  // Back at every step.
  // Tracker 115: "Add a place yourself", a quiet row under the box, opens
  // Add a place (board S1), which kind; then "Add to <page>" (S2), what
  // it's called, the guide's own places marked "In the guide".
  describe('Add a place yourself', () => {
    const grocery = makeCategory({ id: 'grocery', label: 'Grocery', pluralLabel: 'Groceries', detailFields: [{ key: 'm', label: 'Kosher items', type: 'tags' }] })
    const shuls = makeCategory({ id: 'synagogue', label: 'Synagogue', pluralLabel: 'Synagogues' })
    const tj = makeListing({ id: 'tj', name: 'Trader Joe’s', category: 'grocery', address: '1324 Arch St, Philadelphia' })
    const yourself = (props: Partial<Parameters<typeof TellUsSheet>[0]> = {}, categories = [grocery, shuls]) => {
      respond = (url) => (url.includes('/api/resources') ? { ok: true, resources: [tj] } : {})
      renderWithProviders(<TellUsSheet isOpen onClose={() => {}} {...props} />, { community: { slug: 'philly' }, content: { categories } })
      fireEvent.click(screen.getByRole('button', { name: 'Add a place yourself' }))
    }

    // Dec 13 (board add-icons-dec13): each kind beside its own coloured
    // circle, as on the home; "Not sure" an outlined one; no chevrons (Dec 10).
    it('lists each kind beside its category circle, with no chevron', () => {
      yourself()
      const rows = within(screen.getByTestId('pick-kind')).getAllByRole('button')
      expect(rows.map((r) => r.textContent)).toEqual(['Grocery', 'Synagogue', 'Not sureTell us in your own words'])
      for (const row of rows) {
        const icon = within(row).getByTestId('kind-icon')
        expect(icon.querySelectorAll('svg')).toHaveLength(1)
        expect(row.querySelectorAll('svg')).toHaveLength(1)
      }
      const [grocery, shul, notSure] = rows.map((r) => within(r).getByTestId('kind-icon'))
      for (const c of [grocery, shul]) {
        expect(c).toHaveClass('category-circle')
        expect(c.style.getPropertyValue('--circle-pale')).not.toBe('')
      }
      expect(grocery.style.getPropertyValue('--circle-deep')).not.toBe(shul.style.getPropertyValue('--circle-deep'))
      expect(notSure).not.toHaveClass('category-circle')
    })

    it('picks the kind, finds a place the guide has and opens its edit, Back stepping out to the box', async () => {
      yourself()
      expect(screen.getByRole('dialog', { name: 'Add a place' })).toBeInTheDocument()
      const kinds = screen.getByTestId('pick-kind')
      fireEvent.click(within(kinds).getByRole('button', { name: 'Grocery' }))
      expect(screen.getByRole('dialog', { name: 'Add to Groceries' })).toBeInTheDocument()
      expect(screen.getByLabelText('What’s it called?')).toBeInTheDocument()
      fireEvent.change(screen.getByPlaceholderText('Search by name or address…'), { target: { value: 'trader j' } })
      fireEvent.click(await screen.findByRole('button', { name: /Trader Joe’s/ }))
      expect(screen.getByRole('dialog', { name: 'Trader Joe’s' })).toBeInTheDocument()
      expect(screen.getByTestId('editor-list')).toBeInTheDocument()
      // A row opened where it is: the header keeps its title, and Back
      // closes the row first.
      fireEvent.click(screen.getByTestId('editor-row-contact'))
      expect(screen.getByTestId('editor-open-contact')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Back' }))
      expect(screen.queryByTestId('editor-open-contact')).not.toBeInTheDocument()
      // The chevron before the title, in the header.
      expect(screen.getByRole('heading', { name: 'Trader Joe’s' }).parentElement).toContainElement(screen.getByRole('button', { name: 'Back' }))
      fireEvent.click(screen.getByRole('button', { name: 'Back' }))
      expect(screen.getByTestId('find-place')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Back' }))
      expect(screen.getByTestId('pick-kind')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Back' }))
      expect(screen.getByLabelText('Your message')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument()
      expect(calls.filter((c) => c.url.includes('/api/resources'))).toHaveLength(1)
    })

    it('searches the kinds, and adds by Next once a name is typed, the form starting with it', () => {
      yourself()
      fireEvent.change(screen.getByPlaceholderText('Bakery, shul, hotel…'), { target: { value: 'syn' } })
      const kinds = screen.getByTestId('pick-kind')
      expect(within(kinds).queryByRole('button', { name: 'Grocery' })).not.toBeInTheDocument()
      fireEvent.click(within(kinds).getByRole('button', { name: 'Synagogue' }))
      expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
      fireEvent.change(screen.getByPlaceholderText('Search by name or address…'), { target: { value: 'Kosher Corner' } })
      fireEvent.click(screen.getByRole('button', { name: 'Next' }))
      expect(screen.getByRole('dialog', { name: 'Add to Synagogues' })).toBeInTheDocument()
      expect(screen.getByTestId('editor-row-name')).toHaveTextContent('Kosher Corner')
    })

    it('says “Not sure” is the box', () => {
      yourself()
      fireEvent.click(within(screen.getByTestId('pick-kind')).getByRole('button', { name: /Not sure/ }))
      expect(screen.getByLabelText('Your message')).toBeInTheDocument()
    })

    it('on a category page, skips the kind: straight to Add to that page', () => {
      yourself({ category: grocery })
      expect(screen.queryByTestId('pick-kind')).not.toBeInTheDocument()
      expect(screen.getByRole('dialog', { name: 'Add to Groceries' })).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Back' }))
      expect(screen.getByLabelText('Your message')).toBeInTheDocument()
    })

    // Dec 7, the user: WhatsApp Groups' Add asked for a name or address.
    // A page with no addresses isn't on Google: its Add is the form.
    it('on a page with no addresses, goes straight to the form, with no search by address', () => {
      const groups = makeCategory({ id: 'whatsapp', label: 'WhatsApp Group', pluralLabel: 'WhatsApp Groups', hasAddress: false })
      yourself({ category: groups }, [grocery, groups])
      expect(screen.getByRole('dialog', { name: 'Add to WhatsApp Groups' })).toBeInTheDocument()
      expect(screen.queryByPlaceholderText('Search by name or address…')).not.toBeInTheDocument()
      expect(screen.getByTestId('editor-row-name')).toBeInTheDocument()
    })

    // Nov 9, the user: "why didn't you just make an add an eruv as an
    // option within the regular add button just like the other categories".
    // Tracker 110 (Nov 30): with a listing's form, its Status a field of it.
    it('offers an eruv as a kind of place where the Eruv page takes additions, with a listing’s form', () => {
      const eruv = makeCategory({ id: 'eruv', ...STATUS_AND_MAP, label: 'Eruv', pluralLabel: 'Eruvim', hasAddress: false })
      yourself({}, [grocery, eruv])
      fireEvent.click(within(screen.getByTestId('pick-kind')).getByRole('button', { name: 'Eruv' }))
      expect(screen.getByRole('dialog', { name: 'Add to Eruvim' })).toBeInTheDocument()
      expect(screen.queryByTestId('eruv-adding')).toBeNull()
      expect(screen.getByTestId('editor-list')).toHaveTextContent('Status')
      // Back goes to the kinds.
      fireEvent.click(screen.getByRole('button', { name: 'Back' }))
      expect(screen.getByTestId('pick-kind')).toBeInTheDocument()
    })

    it('leaves the eruv out where the Eruv page takes none, or is hidden', () => {
      const eruv = (over = {}) => makeCategory({ id: 'eruv', ...STATUS_AND_MAP, label: 'Eruv', ...over })
      expect(addableCategories([grocery, eruv()]).map((c) => c.id)).toEqual(['grocery', 'eruv'])
      expect(addableCategories([grocery, eruv({ capabilities: { add: false } })]).map((c) => c.id)).toEqual(['grocery'])
      expect(addableCategories([grocery, eruv({ active: false })]).map((c) => c.id)).toEqual(['grocery'])
      expect(addableCategories([grocery, makeCategory({ id: 'zmanim', kind: 'zmanim' })]).map((c) => c.id)).toEqual(['grocery'])
    })

    it('isn’t offered over a listing, where it’s that listing’s edit', () => {
      open({ about: { id: 'tj', name: 'Trader Joe’s' }, onEditYourself: () => {} })
      expect(screen.queryByRole('button', { name: 'Add a place yourself' })).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Edit it yourself' })).toBeInTheDocument()
    })
  })

  // Nov 27: every Add opens on Find the place, one list (board R3b), the
  // AI box a row under it (R4), and a read about a place the guide has
  // opens its Edit listing with the read filled in (P6b).
  describe('Add to a page (board S2)', () => {
    const food = makeCategory({
      id: 'restaurant',
      label: 'Food',
      pluralLabel: 'Food',
      detailFields: [
        { key: 'kosherCert', label: 'Kosher Certification', type: 'select', options: [{ value: 'IKC', label: 'IKC' }, { value: 'Keystone-K', label: 'Keystone-K' }] },
        { key: 'website', label: 'Website', type: 'url' },
      ],
    })
    const bagels = makeListing({ id: 'pb', name: 'Philly Bagels', category: 'restaurant', address: '2046 Sansom St, Philadelphia', kosherCert: 'Keystone-K' })
    const add = (props: Partial<Parameters<typeof TellUsSheet>[0]> = {}) => {
      renderWithProviders(<TellUsSheet isOpen onClose={() => {}} add {...props} />, { community: { slug: 'philly' }, content: { categories: [food] } })
    }
    beforeEach(() => {
      respond = (url) => (url.includes('/api/resources') ? { ok: true, resources: [bagels] } : url.includes('/read') ? reading : { ok: true, filed: 1, ids: ['s9'] })
    })

    it('opens on “What’s it called?”, already searching, the guide’s places first, Next the form', async () => {
      add({ category: food, query: 'Bagel' })
      expect(screen.getByRole('dialog', { name: 'Add to Food' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument()
      expect(screen.getByPlaceholderText('Search by name or address…')).toHaveValue('Bagel')
      const ours = await screen.findByTestId('in-guide')
      expect(ours).toHaveTextContent('Philly Bagels2046 Sansom StIn the guide')
      expect(screen.queryByLabelText('Your message')).not.toBeInTheDocument()
      // Ours opens its edit.
      fireEvent.click(ours)
      expect(screen.getByRole('dialog', { name: 'Philly Bagels' })).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Back' }))
      expect(screen.getByRole('dialog', { name: 'Add to Food' })).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Next' }))
      expect(screen.getByTestId('editor-row-name')).toHaveTextContent('Bagel')
    })

    // Counting Add (the plan's step 1, Nov 28): opened once and from where,
    // each way taken, and the send, by the way it went.
    it('counts the open and each way taken on a page', async () => {
      const counts = () => vi.mocked(track).mock.calls.filter(([e]) => String(e).startsWith('add_'))
      vi.mocked(track).mockClear()
      add({ category: food, query: 'Bagel' })
      fireEvent.click(await screen.findByTestId('in-guide'))
      fireEvent.click(screen.getByRole('button', { name: 'Back' }))
      fireEvent.click(screen.getByRole('button', { name: 'Next' }))
      expect(counts()).toEqual([
        ['add_opened', { from: 'category', searched: true }],
        ['add_way', { way: 'place_we_have' }],
        ['add_way', { way: 'by_hand' }],
      ])
    })

    it('counts “Not sure” as a post, and its send', async () => {
      const counts = () => vi.mocked(track).mock.calls.filter(([e]) => String(e).startsWith('add_'))
      vi.mocked(track).mockClear()
      respond = (url) => (url.includes('/api/resources') ? { ok: true, resources: [bagels] } : url.includes('/api/message/queue') ? { ok: true, id: 'm1' } : { ok: true })
      add()
      expect(screen.getByRole('dialog', { name: 'Add a place' })).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: /Not sure/ }))
      fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'Bagel Factory on 5th is kosher' } })
      fireEvent.click(screen.getByRole('button', { name: 'Send' }))
      await screen.findByTestId('tell-us-sent')
      expect(counts()).toEqual([
        ['add_opened', { from: 'site', searched: false }],
        ['add_way', { way: 'post' }],
        ['add_sent', { way: 'post' }],
      ])
    })

    it('counts nothing for a listing’s own update box', () => {
      vi.mocked(track).mockClear()
      renderWithProviders(<TellUsSheet isOpen onClose={() => {}} about={{ id: 'pb', name: 'Philly Bagels' }} />, { community: { slug: 'philly' }, content: { categories: [food] } })
      expect(vi.mocked(track).mock.calls.filter(([e]) => String(e).startsWith('add_'))).toEqual([])
    })

    it('opens a read about a place the guide has in its Edit listing, the change marked, sent as read from the post', async () => {
      const fields = {
        kind: 'fields',
        listingId: 'pb',
        listing: { id: 'pb', name: 'Philly Bagels', address: '2046 Sansom St', category: 'restaurant', categoryLabel: 'Food' },
        asWritten: 'Philly Bagels',
        ask: null,
        values: { kosherCert: 'IKC' },
        before: { kosherCert: 'Keystone-K' },
        lines: ['Kosher Certification: Keystone-K → IKC'],
        held: [],
        notes: [],
        askWhen: null,
      }
      const read = { ok: true, photoUrls: [], proposals: [fields] }
      respond = (url) => (url.includes('/api/resources') ? { ok: true, resources: [bagels] } : url.includes('/read') ? read : { ok: true, filed: 1, ids: ['s9'] })
      const menu = () => renderWithProviders(<TellUsSheet isOpen onClose={() => {}} kind="menu" />, { community: { slug: 'philly' }, content: { categories: [food] } })
      menu()
      fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'Philly Bagels is under IKC now' } })
      fireEvent.click(screen.getByRole('button', { name: 'Read the menu' }))
      expect(await screen.findByRole('dialog', { name: 'Philly Bagels' })).toBeInTheDocument()
      expect(screen.getByTestId('read-into-editor')).toHaveTextContent('Read by AIfrom your post. Tap a row to fix it.')
      expect(screen.queryByTestId('tell-us-card')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /Change something else/ })).not.toBeInTheDocument()
      expect(screen.getAllByText('Changed')).toHaveLength(1)
      fireEvent.click(screen.getByRole('button', { name: 'Send 1 change' }))
      await screen.findByTestId('tell-us-sent')
      const body = JSON.parse(String(calls.find((c) => c.url.includes('/api/message/send'))!.init!.body))
      expect(body).toMatchObject({ text: 'Philly Bagels is under IKC now', forms: [{ targetId: 'pb', submission: { details: { kosherCert: 'IKC' } } }] })
      // Back from the editor is the post, as it was written.
      cleanup()
      menu()
      fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'Philly Bagels is under IKC now' } })
      fireEvent.click(screen.getByRole('button', { name: 'Read the menu' }))
      await screen.findByTestId('read-into-editor')
      fireEvent.click(screen.getByRole('button', { name: 'Back' }))
      expect(screen.getByLabelText('Your message')).toHaveValue('Philly Bagels is under IKC now')
      expect(screen.getByRole('dialog', { name: 'Tell us' })).toBeInTheDocument()
    })

    it('keeps the result’s card for what the editor can’t hold', () => {
      const base = { kind: 'fields', listingId: 'pb', listing: { id: 'pb' }, values: { kosherCert: 'IKC' }, notes: [], askWhen: null }
      const one = (over: object) => readForEditor([{ ...base, ...over }] as never)
      expect(one({})).toEqual({ listingId: 'pb', values: { kosherCert: 'IKC' } })
      expect(one({ notes: ['Closed this Friday only'] })).toBeNull()
      expect(one({ askWhen: { key: 'hours', question: '?', oneDay: 'x' } })).toBeNull()
      expect(one({ listing: null })).toBeNull()
      expect(one({ values: {} })).toBeNull()
      expect(readForEditor([{ ...base }, { ...base }] as never)).toBeNull()
      expect(readForEditor([{ kind: 'items', listingId: 'pb' }] as never)).toBeNull()
    })
  })

  // Dec 5: a page of dated things (Events) opens Add on its own form. An
  // event isn't on Google, and Hosted by finds where it's held.
  describe('Add on a page of dated things', () => {
    const events = makeCategory({
      id: 'events',
      label: 'Event',
      pluralLabel: 'Events',
      detailFields: [
        { key: 'when', label: 'When', type: 'when', required: true },
        { key: 'host', label: 'Hosted by', type: 'host' },
      ],
    })
    const party = makeListing({ id: 'e1', name: 'Chanukah party', category: 'events', when: { date: '2026-12-14' } })
    const purim = makeListing({ id: 'e2', name: 'Purim seudah', category: 'events', when: { date: '2026-03-03' } })
    beforeEach(() => {
      respond = (url) => (url.includes('/api/resources') ? { ok: true, resources: [party, purim] } : { ok: true })
    })

    it('opens on the page’s form, named for what it was searched for, with no Find the place', async () => {
      // Its "already in the guide" counts events still to come, so the day
      // is pinned before the party's (it went red on Dec 15, the day after).
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-12-05T12:00:00-05:00'))
      onTestFinished(() => { vi.useRealTimers() })
      vi.mocked(track).mockClear()
      renderWithProviders(<TellUsSheet isOpen onClose={() => {}} add category={events} query="Chanukah party" />, { community: { slug: 'philly' }, content: { categories: [events] } })
      expect(screen.getByRole('dialog', { name: 'Add to Events' })).toBeInTheDocument()
      expect(screen.queryByPlaceholderText('Search by name or address…')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument()
      // One coming up with the same name is pointed out.
      expect(await screen.findByText('Chanukah party is already in the guide.')).toBeInTheDocument()
      const counts = vi.mocked(track).mock.calls.filter(([e]) => String(e).startsWith('add_'))
      expect(counts).toEqual([
        ['add_opened', { from: 'category', searched: true }],
        ['add_way', { way: 'by_hand' }],
      ])
    })

    it('takes only events still to come for one already there', () => {
      expect(lookalikesFor(events, [party, purim], '2026-12-05').map((l) => l.id)).toEqual(['e1'])
      expect(lookalikesFor(events, [party, purim], '2026-12-15').map((l) => l.id)).toEqual([])
      // Any other page: all of its listings.
      const food = makeCategory({ id: 'restaurant', label: 'Food' })
      const bagels = makeListing({ id: 'pb', name: 'Philly Bagels', category: 'restaurant' })
      expect(lookalikesFor(food, [bagels, party], '2026-12-05').map((l) => l.id)).toEqual(['pb'])
    })
  })

  // Oct 10 (canvas page "AI box").
  describe('the box (boards P2, L2)', () => {
    // From a listing (L2): about it, with a way to take that off, and its
    // own editor the other path.
    it('from a listing, is about it, can be taken off it, and offers editing it yourself, at the foot', () => {
      const edit = vi.fn()
      open({ about: { id: 'arch', name: 'Trader Joe’s' }, onEditYourself: edit })
      expect(screen.getByRole('dialog', { name: 'Tell us' })).toBeInTheDocument()
      expect(screen.getByLabelText('Your message')).toHaveAttribute('placeholder', 'Closed for good, moved, new hours')
      expect(screen.getByTestId('tell-us-about')).toHaveTextContent('Trader Joe’s')
      // Blue is for Send alone (the user, Dec 12): the box is outlined grey
      // and what it's about is a grey chip.
      expect(screen.getByTestId('tell-us-box').className).not.toMatch(/primary/)
      expect(screen.getByTestId('tell-us-about').className).not.toMatch(/primary|blue/)
      // Photo and Send are the box's bar; then the other path.
      expect(screen.getByRole('button', { name: 'Photo' })).toBeInTheDocument()
      const go = screen.getByRole('button', { name: 'Send' })
      const yourself = screen.getByRole('button', { name: 'Edit it yourself' })
      expect(go.compareDocumentPosition(yourself) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      fireEvent.click(yourself)
      expect(edit).toHaveBeenCalled()
      fireEvent.click(screen.getByRole('button', { name: 'Take it off' }))
      expect(screen.queryByTestId('tell-us-about')).not.toBeInTheDocument()
    })

    // Dec 7: with the chip off, the box is about nothing in particular, so
    // its link is the page's own Add, not the listing's editor.
    it('with the listing taken off, offers Add a place yourself, on the page’s own Add', () => {
      const edit = vi.fn()
      const grocery = makeCategory({ id: 'grocery', label: 'Grocery', pluralLabel: 'Groceries', detailFields: [{ key: 'm', label: 'Kosher items', type: 'tags' }] })
      open({ about: { id: 'arch', name: 'Trader Joe’s' }, category: grocery, onEditYourself: edit })
      fireEvent.click(screen.getByRole('button', { name: 'Take it off' }))
      expect(screen.queryByRole('button', { name: 'Edit it yourself' })).not.toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Add a place yourself' }))
      expect(edit).not.toHaveBeenCalled()
      expect(screen.getByRole('dialog', { name: 'Add to Groceries' })).toBeInTheDocument()
    })

    it('from anywhere else, is Tell us, an example to start from, and Add a place yourself', () => {
      open()
      expect(screen.getByRole('dialog', { name: 'Tell us' })).toBeInTheDocument()
      expect(screen.getByLabelText('Your message').getAttribute('placeholder')).toMatch(/^e\.g\. /)
      expect(screen.getByRole('button', { name: 'Add a place yourself' })).toBeInTheDocument()
      expect(screen.queryByTestId('read-by-ai')).not.toBeInTheDocument()
    })

    it('says the reader isn’t answering, keeps what was written, and tries again', async () => {
      respond = (url) => (url.includes('/read') ? { ok: false, code: 'down' } : {})
      open(MENU)
      fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'Acme has challah' } })
      fireEvent.click(screen.getByRole('button', { name: 'Read the menu' }))
      expect(await screen.findByTestId('tell-us-why')).toHaveTextContent('The reader isn’t answering right now.')
      expect(vi.mocked(track)).toHaveBeenCalledWith('tell_us_cant_use', { why: 'down' })
      respond = (url) => (url.includes('/read') ? reading : {})
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
      expect((await screen.findAllByText('Read by AI')).length).toBeGreaterThan(0)
      const reads = calls.filter((c) => c.url.includes('/read'))
      expect(reads).toHaveLength(2)
      expect((reads[1].init!.body as FormData).get('text')).toBe('Acme has challah')
    })

    it('logs what it couldn’t use, and its fix opens the photo picker, the photo going back to the box', async () => {
      respond = (url) => (url.includes('/read') ? { ok: true, photoUrls: [], proposals: [{ kind: 'menu', listing: ARCH, asWritten: 'tj', why: 'wont_open' }] } : {})
      const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {})
      open(MENU)
      fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'tj menu https://tj.example/menu' } })
      fireEvent.click(screen.getByRole('button', { name: 'Read the menu' }))
      expect(await screen.findByTestId('tell-us-why')).toHaveTextContent('Their menu page didn’t open for us.')
      expect(vi.mocked(track)).toHaveBeenCalledWith('tell_us_cant_use', { why: 'menu_wont_open' })
      fireEvent.click(screen.getByRole('button', { name: 'Add a photo of the menu' }))
      expect(click).toHaveBeenCalled()
      const picker = screen.getByLabelText('Add a photo') as HTMLInputElement
      fireEvent.change(picker, { target: { files: [new File(['x'], 'menu.png', { type: 'image/png' })] } })
      expect(screen.getByLabelText('Your message')).toHaveValue('tj menu https://tj.example/menu')
      expect(screen.getByAltText('Photo 1')).toBeInTheDocument()
    })

    it('opens as “Add their menu”: the same box, for a menu, read as one, its do-it-yourself one dish', async () => {
      const one = vi.fn()
      respond = (url) => (url.includes('/read') ? { ok: true, photoUrls: [], proposals: [] } : {})
      open({ about: { id: 'arch', name: 'Shtetl' }, kind: 'menu', placeholder: 'Paste their menu or a link to it, or add photos of it. We’ll try to read the main dishes off it, for you to check.', onEditYourself: one, yourselfLabel: 'Add one dish yourself' })
      expect(screen.getByRole('dialog', { name: 'Add their menu' })).toBeInTheDocument()
      expect(screen.getByText('Shtetl')).toBeInTheDocument()
      expect(screen.getByLabelText('Your message')).toHaveAttribute('placeholder', expect.stringContaining('We’ll try to read the main dishes off it, for you to check.'))
      expect(screen.getByRole('button', { name: 'Photos or PDF' })).toBeInTheDocument()
      fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'shtetl.example/menu' } })
      fireEvent.click(screen.getByRole('button', { name: 'Read the menu' }))
      await waitFor(() => expect(calls.some((c) => c.url.includes('/read'))).toBe(true))
      expect((calls.find((c) => c.url.includes('/read'))!.init!.body as FormData).get('mode')).toBe('menu')
      // Nothing read: its own screen, never a blank one.
      expect(await screen.findByTestId('tell-us-why')).toHaveTextContent('We couldn’t find a change to the guide in this.')
      fireEvent.click(screen.getByRole('button', { name: 'Add one dish yourself' }))
      expect(one).toHaveBeenCalled()
    })
  })

  it('shows the refusal, and stays on what they wrote', async () => {
    respond = () => ({ ok: false, error: 'Write or paste what you saw, or add a photo.' })
    open()
    fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'hey' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Write or paste what you saw')
    expect(screen.getByLabelText('Your message')).toHaveValue('hey')
  })
})

// "How do I add a listing?" in the home search opens this box, as "+ Add"
// does (searchLands.ts, Oct 13).
describe('SiteAddButton — opened by the search', () => {
  it('opens the box on jpc:open-add', async () => {
    renderWithProviders(<SiteAddButton />, { content: { categories: [makeCategory()] }, community: { slug: 'philly' } })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    fireEvent(document, new CustomEvent('jpc:open-add'))
    expect(await screen.findByRole('dialog', { name: 'Tell us' })).toBeInTheDocument()
  })
  // An Add (tracker 115): the home search's nothing-found card opens Add a
  // place, with what was typed kept for its name.
  it('opens on Add a place when an Add asks, and on Tell us from its button', async () => {
    renderWithProviders(<SiteAddButton />, { content: { categories: [makeCategory()] }, community: { slug: 'philly' } })
    act(() => openSiteAdd('Bagel Factory'))
    expect(await screen.findByRole('dialog', { name: 'Add a place' })).toBeInTheDocument()
  })
  // A phone's Tell us is in the header since Dec 11 (board phone-layout-7),
  // so the box draws no floating button of its own, on any screen.
  it('draws no floating Tell us of its own', () => {
    renderWithProviders(<SiteAddButton />, { content: { categories: [makeCategory()] }, community: { slug: 'philly' } })
    expect(screen.queryByRole('button', { name: 'Tell us' })).not.toBeInTheDocument()
  })
  // The header's Tell us opens the box on any screen, the Map included.
  it('opens the box from the header', async () => {
    mockPathname('/philly/map')
    renderWithProviders(<SiteAddButton />, { content: { categories: [makeCategory()] }, community: { slug: 'philly' } })
    act(() => requestTellUs())
    expect(await screen.findByRole('dialog', { name: 'Tell us' })).toBeInTheDocument()
  })
})
