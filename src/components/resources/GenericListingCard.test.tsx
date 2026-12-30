// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '@/test/renderWithProviders'
import { makeCategory, makeListing } from '@/test/providerFixtures'
import type { CategoryField } from '@/lib/categories'
import { mockRouter } from '@/test/nextNavigationMock'
import { ForcedViewport } from '@/lib/useIsMobile'
import { GenericListingCard } from './GenericListingCard'
import { NextMinyansContext } from './nextMinyans'
import { placeTime } from '@/test/placeTime'

// The first component test built on the CommunityProvider/ContentProvider
// harness (renderWithProviders) — this was the specific component the
// provider-harness gap was blocking (see the memory note it closes out).
// GenericListingCard is one of the most-used components in the app (every
// row in every category directory), so it doubles as the harness's own
// integration test: if this renders correctly, the harness works.

vi.mock('@vercel/analytics', () => ({ track: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/test-community',
  useSearchParams: () => new URLSearchParams(),
}))

// ListingEditor is covered by its own test file; rendering it for real pulls
// in the Google Maps address widget and Turnstile, which this file has no
// need to exercise. The stub proves the host swaps to it, in place, with the
// right listing — and, where the host passes one, that Send goes into the
// host's floating slot.
vi.mock('./ListingEditor', async () => {
  const { createPortal } = await import('react-dom')
  return {
    default: ({
      item,
      onClose,
      onRemovalOpenChange,
      sendSlot,
      titleSlot,
    }: {
      item: { name: string }
      onClose: () => void
      onRemovalOpenChange?: (open: boolean) => void
      sendSlot?: HTMLElement | null
      titleSlot?: HTMLElement | null
    }) => (
      <div>
        <p>ListingEditor stub — item={item.name}</p>
        <button onClick={onClose}>stub cancel</button>
        {/* Stands in for the editor's Request removal link, for tests that
            prove the HOST's title reacts to it. */}
        <button onClick={() => onRemovalOpenChange?.(true)}>stub open removal</button>
        {sendSlot && createPortal(<button>stub send</button>, sendSlot)}
        {titleSlot && createPortal(<h2>stub title</h2>, titleSlot)}
      </div>
    ),
  }
})

afterEach(() => {
  // Saved state lives in localStorage, and a test that throws before its own
  // cleanup used to poison every test after it — a listing silently pinned
  // turns "Pin" into "Pinned" and adds a second 📌 to the card, which reads
  // as half a dozen unrelated failures somewhere far away. Cleared here so a
  // failure stays where it happened.
  localStorage.clear()
  cleanup()
  // The Edit-history-push tests below leave real entries behind — jsdom's
  // History is a live, module-level object, not reset between tests — so
  // one test's pushState can't leak into the next one's own assertions.
  // Same reset MapPlaceDetail.test.tsx uses for its identical pattern.
  window.history.replaceState(null, '')
})

const requiredHandlers = {
  onTagClick: vi.fn(),
  onFilterOpen: vi.fn(),
  onFilterBool: vi.fn(),
  onFilterSelect: vi.fn(),
}

describe('GenericListingCard — collapsed', () => {
  it('shows the listing name and a "category · address" subtitle', () => {
    const category = makeCategory()
    const item = makeListing({ name: 'Acme Grocery', address: '1 Main St, Philadelphia, PA 19104' })
    renderWithProviders(
      <GenericListingCard item={item} category={category} {...requiredHandlers} />,
      { content: { categories: [category] } },
    )

    expect(screen.getByText('Acme Grocery')).toBeInTheDocument()
    expect(screen.getByText('Grocery Store · 1 Main St, Philadelphia')).toBeInTheDocument()
  })

  // Job 15 (Dec 16): a place added this month wears "New" beside its name,
  // as Google Maps marks a new place, instead of a feed of every update.
  it('marks a place added this month New, and an older one not', () => {
    const category = makeCategory()
    const day = 24 * 60 * 60 * 1000
    const fresh = makeListing({ id: 'fresh', name: 'Fresh Bakery', addedAt: new Date(Date.now() - 3 * day).toISOString() })
    const old = makeListing({ id: 'old', name: 'Old Bakery', addedAt: new Date(Date.now() - 90 * day).toISOString() })
    renderWithProviders(
      <>
        <GenericListingCard item={fresh} category={category} {...requiredHandlers} />
        <GenericListingCard item={old} category={category} {...requiredHandlers} />
      </>,
      { content: { categories: [category] } },
    )
    const labels = screen.getAllByTestId('new-label')
    expect(labels).toHaveLength(1)
    expect(labels[0].closest('[data-testid="row-name"]')?.textContent ?? labels[0].parentElement?.textContent).toContain('Fresh Bakery')
    expect(labels[0]).toHaveTextContent('New')
  })

  // Events are all added just before they happen: on a page of dated things
  // (a When field) every one would say New, so none does.
  it('never marks a dated listing New', () => {
    const events = makeCategory({ id: 'events', detailFields: [{ key: 'when', label: 'When', type: 'when' } as CategoryField] })
    const item = makeListing({ id: 'talk', name: 'Book Talk', category: 'events', addedAt: new Date().toISOString() })
    renderWithProviders(
      <GenericListingCard item={item} category={events} {...requiredHandlers} />,
      { content: { categories: [events] } },
    )
    expect(screen.getByText('Book Talk')).toBeInTheDocument()
    expect(screen.queryByTestId('new-label')).toBeNull()
  })

  // Board H2 (the user, Dec 24): every row of a page of places says when
  // its place was checked, after a green tick; an old date or none is
  // said plainly, with no tick. Not a page of dated things.
  describe('Checked under the row', () => {
    const places = makeCategory({ id: 'restaurant', detailFields: [{ key: 'hours', label: 'Hours', type: 'hours' } as CategoryField] })
    const row = (over: Record<string, unknown>, category = places) =>
      renderWithProviders(<GenericListingCard item={makeListing({ id: 'p', name: 'Made-up Deli', category: category.id, ...over })} category={category} {...requiredHandlers} place="Center City" />, { content: { categories: [category] } })

    it('a place checked lately: a tick and its date', async () => {
      row({ googleSyncedAt: new Date(Date.now() - 2 * 86_400_000).toISOString() })
      const line = await screen.findByTestId('row-checked')
      expect(line).toHaveTextContent(/^Checked [A-Z][a-z]{2} \d{1,2}$/)
      const tick = within(line).getByTestId('row-checked-tick')
      // Grey, as its words are: green is for "Open" (the user, Dec 24).
      expect(tick.getAttribute('class')).not.toMatch(/green/)
      expect(line.className).not.toMatch(/green/)
    })

    // The user, Dec 24: honest, and not alarming. An old date looks as a
    // new one does; a place nothing dates has no line and no note.
    it('a place checked months ago says its date, the same quiet way; one never checked says nothing', async () => {
      row({ confirmedAt: new Date(Date.now() - 100 * 86_400_000).toISOString() })
      const line = await screen.findByTestId('row-checked')
      expect(line).toHaveTextContent(/^Checked [A-Z][a-z]{2} \d{1,2}$/)
      expect(within(line).getByTestId('row-checked-tick')).toBeInTheDocument()
      expect(line.className).not.toMatch(/soon|amber|semibold/)
      cleanup()
      row({})
      await screen.findByText('Made-up Deli')
      expect(screen.queryByTestId('row-checked')).toBeNull()
      expect(screen.queryByText(/Not checked/)).toBeNull()
    })

    it('a dated thing isn’t checked, it’s posted: no line', () => {
      const events = makeCategory({ id: 'events', detailFields: [{ key: 'when', label: 'When', type: 'when' } as CategoryField] })
      row({ googleSyncedAt: new Date().toISOString() }, events)
      expect(screen.queryByTestId('row-checked')).toBeNull()
    })
  })

  // Board H4 (Nov 11): a step bigger on a computer, to sit with the
  // home's bigger cards; a phone's rows stay as they were.
  it('is a step bigger on a computer: an 18px name and a 48px picture', () => {
    const category = makeCategory()
    renderWithProviders(
      <GenericListingCard item={makeListing({ name: 'Acme Grocery' })} category={category} {...requiredHandlers} />,
      { content: { categories: [category] } },
    )
    const name = screen.getByTestId('row-name')
    expect(name).toHaveClass('desktop:text-[1.125rem]')
    expect(name).not.toHaveClass('text-[1.125rem]')
    const picture = document.querySelector('.desktop\\:h-12.desktop\\:w-12')
    expect(picture).not.toBeNull()
    expect(picture).toHaveClass('h-13', 'w-13')
  })

  // The row opens nothing itself: a tap says so, and its page goes to the
  // place's own address (GenericDirectory, the search screen).
  it('says it was tapped, by its button or anywhere on the row, and opens nothing itself', async () => {
    const user = userEvent.setup()
    const onOpen = vi.fn()
    renderWithProviders(<GenericListingCard item={makeListing({ name: 'Acme Grocery' })} category={makeCategory()} onOpen={onOpen} {...requiredHandlers} />)

    // The button is the accessible way in: the row itself is a plain div
    // (it holds other real interactive children, so it can't also be an
    // ARIA button).
    await user.click(screen.getByRole('button', { name: /show details for/i }))
    expect(onOpen).toHaveBeenCalledTimes(1)
    await user.click(screen.getByText('Acme Grocery'))
    expect(onOpen).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /show details for/i })).not.toHaveAttribute('aria-expanded')
  })

  // A place has one address, its own, and its row is a link to it (Dec
  // 30). Until then a tapped row wrote `?item=<id>` onto its category's
  // address by hand, and the row was a button.
  it('given its place’s address, is a link there: a tap anywhere on the row presses it, once', async () => {
    const user = userEvent.setup()
    const onOpen = vi.fn()
    renderWithProviders(
      <GenericListingCard item={makeListing({ name: 'Acme Grocery' })} category={makeCategory()} href="/philly/grocery/acme-grocery-abc123" onOpen={onOpen} {...requiredHandlers} />,
    )
    const link = screen.getByRole('link', { name: 'Show details for Acme Grocery' })
    expect(link).toHaveAttribute('href', '/philly/grocery/acme-grocery-abc123')
    expect(screen.queryByRole('button', { name: /show details for/i })).not.toBeInTheDocument()
    const pressed = vi.fn((e: Event) => e.preventDefault())
    link.addEventListener('click', pressed)

    await user.click(screen.getByText('Acme Grocery'))
    expect(pressed).toHaveBeenCalledTimes(1)
    expect(onOpen).toHaveBeenCalledTimes(1)
    await user.click(link)
    expect(pressed).toHaveBeenCalledTimes(2)
    expect(onOpen).toHaveBeenCalledTimes(2)
  })

  // The outer card wrapper stretches to match its row-mates in the desktop
  // grid (CSS Grid's default row-stretch — see the wrapper's own h-full
  // comment), but a plain block child doesn't inherit that automatically.
  // Without h-full on this inner row too, a card shorter than its tallest
  // neighbor left a dead strip at the card's own bottom — inside the visible
  // border, past where this div's content ended — with no onClick and no
  // hover state, which is what read as "the whole card isn't clickable."
  it('the clickable row stretches to fill the card (h-full), not just its own content', () => {
    const category = makeCategory()
    const item = makeListing()
    renderWithProviders(
      <GenericListingCard item={item} category={category} {...requiredHandlers} />,
    )

    const toggle = screen.getByRole('button', { name: /show details for/i })
    const row = toggle.closest('div[class*="cursor-pointer"]')
    expect(row).not.toBeNull()
    expect(row).toHaveClass('h-full')
  })

  // The corner group is absolutely positioned (right-1, top-1/2
  // -translate-y-1/2) against the relative wrapper spanning the whole
  // pre-badge-divider block, not just the icon/name/address row it used to
  // share a flex row with — self-centering WITHIN that row only matched the
  // row's own short height, and still pinned the group near the top of a
  // taller card once a header text field or an upvote/distance row added
  // real height below it. That reasoning outlived the kebab: the group still
  // holds the invisible toggle, and it still has to sit at the card's true
  // vertical middle.
  // What DID change is the wrapper's `pr-8` — the reserve existed to keep
  // the name clear of the kebab, and with the kebab gone the name takes
  // those 32px back (346px -> 378px on a real card at phone width).
  it('centers the corner group against the full pre-badge block, with no reserve left for a kebab', () => {
    renderWithProviders(
      <GenericListingCard item={makeListing({ name: 'Goldi Market' })} category={makeCategory()} {...requiredHandlers} />,
    )

    const toggle = screen.getByRole('button', { name: /show details for Goldi Market/i })
    const positioned = toggle.closest('div[class*="absolute"]')
    expect(positioned).not.toBeNull()
    expect(positioned).toHaveClass('absolute', 'right-1', 'top-1/2', '-translate-y-1/2')

    const wrapper = positioned!.parentElement!
    expect(wrapper).toHaveClass('relative')
    expect(wrapper.className).not.toContain('pr-8')
  })

  // The two tests that used to sit here — "a tap dismissing the kebab must
  // not also expand the card", on this card and on a neighbouring one — are
  // gone with the kebab itself. The behaviour they guarded is not: it belongs
  // to the invisible backdrop a popup of listing actions used, and went with
  // the last such popup (the ••• fan, Oct 15). Deleted rather than rewritten
  // because a card with no kebab cannot exercise any of it.

  it('shows an "Open" badge only when a listing has hours saying so', () => {
    const category = makeCategory({ detailFields: [{ key: 'hours', label: 'Hours', type: 'hours', renderAs: 'row' }] })
    // hours as a plain string the app doesn't understand reads as closed —
    // good enough to prove the badge is absent without a fragile hours fixture.
    const item = makeListing({ hours: 'not a real schedule' })
    renderWithProviders(
      <GenericListingCard item={item} category={category} {...requiredHandlers} />,
    )
    expect(screen.queryByText('Open')).not.toBeInTheDocument()
  })

  // The Open badge is the most time-sensitive thing on the card, and it used
  // to be computed once from `new Date()` during render and never revisited —
  // nothing in the app ticked, and nothing listened for the tab coming back.
  // A phone backgrounded in a hospital corridor at 4pm and looked at again at
  // 10pm still showed "Open" for a shop that had closed at 5.
  it('says when it opens next instead of open once the listing has closed, when the tab comes back', () => {
    vi.useFakeTimers()
    try {
      // A Friday, mid-afternoon, for a place open 09:00–17:00 that day.
      vi.setSystemTime(placeTime(2026, 7, 28, 14, 0))
      const category = makeCategory({
        detailFields: [{ key: 'hours', label: 'Hours', type: 'hours', renderAs: 'row' }],
      })
      const item = makeListing({ hours: { fri: { open: '09:00', close: '17:00' } } })

      renderWithProviders(
        <GenericListingCard item={item} category={category} {...requiredHandlers} />,
      )
      expect(screen.getByText('Open until 5 PM')).toBeInTheDocument()

      // Away past closing time. A hidden tab doesn't tick, so this has to be
      // the visibilitychange that corrects it, not an interval.
      Object.defineProperty(document, 'hidden', { value: true, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
      act(() => void vi.advanceTimersByTime(5 * 60 * 60 * 1000))
      Object.defineProperty(document, 'hidden', { value: false, configurable: true })
      act(() => document.dispatchEvent(new Event('visibilitychange')))

      expect(screen.queryByText('Open until 5 PM')).not.toBeInTheDocument()
      // A row says Closed (the user, Dec 12); when it opens, Friday's hours
      // being the only ones, next week's, is its title.
      expect(screen.getByText('Closed')).toHaveAttribute('title', 'Opens Fri 9 AM')
    } finally {
      Object.defineProperty(document, 'hidden', { value: false, configurable: true })
      vi.useRealTimers()
    }
  })

  // Google keeps a temporarily-closed place's posted hours exactly as they
  // were, so before this the card read those hours, showed a green "Open"
  // chip, and gave no hint the shop was shut — the closure notice existed only
  // once you expanded the card.
  it('shows a closure on the collapsed card, and never an Open badge with it', () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(placeTime(2026, 7, 31, 12, 0)) // a Monday, midday
      const category = makeCategory({
        detailFields: [{ key: 'hours', label: 'Hours', type: 'hours', renderAs: 'row' }],
      })
      const item = makeListing({
        hours: { mon: { open: '09:00', close: '17:00' } },
        businessStatus: 'CLOSED_TEMPORARILY',
      })

      renderWithProviders(
        <GenericListingCard item={item} category={category} {...requiredHandlers} />,
      )

      expect(screen.getByText('Temporarily closed')).toBeInTheDocument()
      expect(screen.queryByText(/^Open/)).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  // Nothing is remembered between syncs — businessStatus is rewritten on every
  // run — so the badge has to disappear on its own the day Google reopens it.
  it('goes back to open once the status is OPERATIONAL again', () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(placeTime(2026, 7, 31, 12, 0))
      const category = makeCategory({
        detailFields: [{ key: 'hours', label: 'Hours', type: 'hours', renderAs: 'row' }],
      })
      const item = makeListing({
        hours: { mon: { open: '09:00', close: '17:00' } },
        businessStatus: 'OPERATIONAL',
      })

      renderWithProviders(
        <GenericListingCard item={item} category={category} {...requiredHandlers} />,
      )

      expect(screen.getByText('Open until 5 PM')).toBeInTheDocument()
      expect(screen.queryByText('Temporarily closed')).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('calls onNameClick instead of expanding when the name itself is clicked, in a mixed-category list', async () => {
    const user = userEvent.setup()
    const onNameClick = vi.fn()
    const category = makeCategory()
    const item = makeListing({ name: 'Acme Grocery' })
    renderWithProviders(
      <GenericListingCard
        item={item}
        category={category}
        onNameClick={onNameClick}
        {...requiredHandlers}
      />,
    )

    await user.click(screen.getByText('Acme Grocery'))

    expect(onNameClick).toHaveBeenCalledTimes(1)
    // Expanding is a separate, unrelated interaction — clicking the name
    // alone shouldn't also toggle the row.
    expect(screen.getByRole('button', { name: /show details for/i })).toBeInTheDocument()
  })

  // SavedBadge on the avatar — same treatment NearbyList's own left icon
  // gets (see that file's identical test).
  it('shows the saved badge on the avatar only once the listing is saved', () => {
    localStorage.setItem('jpc:pinned-listings', JSON.stringify([{ id: 'listing-1', categoryId: 'grocery' }]))
    const category = makeCategory({ id: 'grocery' })
    const item = makeListing({ id: 'listing-1', name: 'Acme Grocery' })
    renderWithProviders(
      <GenericListingCard item={item} category={category} {...requiredHandlers} />,
    )

    expect(screen.getByTestId('saved-badge')).toBeInTheDocument()
    localStorage.clear()
  })

  it('shows no saved badge for a listing not saved', () => {
    const category = makeCategory()
    const item = makeListing({ name: 'Acme Grocery' })
    renderWithProviders(
      <GenericListingCard item={item} category={category} {...requiredHandlers} />,
    )

    expect(screen.queryByTestId('saved-badge')).not.toBeInTheDocument()
  })
})

describe('GenericListingCard — showInHeader text/textarea fields', () => {
  // `text` keeps the single-line truncate a header field always had — a
  // short tagline has a sensible one-line-or-nothing shape.
  it('truncates a showInHeader "text" field to one line', () => {
    const category = makeCategory({
      detailFields: [{ key: 'note', label: 'Note', type: 'text', showInHeader: true }],
    })
    const item = makeListing({ note: 'Sit-down glatt kosher steakhouse' })
    renderWithProviders(
      <GenericListingCard item={item} category={category} {...requiredHandlers} />,
    )

    // One copy, for both viewports, cut to one line.
    expect(screen.getByText('Sit-down glatt kosher steakhouse')).toHaveStyle({ whiteSpace: 'nowrap', textOverflow: 'ellipsis' })
  })

  // `textarea` clamps to a few lines instead — a real free-form description
  // (Networking's listings are just a name and a website otherwise) has no
  // sensible one-line-or-nothing shape, and truncating it to one line would
  // cut it off after a handful of words.
  it('clamps a showInHeader "textarea" field to a few lines instead of truncating', () => {
    const category = makeCategory({
      detailFields: [{ key: 'd', label: 'Description', type: 'textarea', showInHeader: true }],
    })
    const item = makeListing({ d: 'A network of young leaders and philanthropists giving back as they build connections and community.' })
    renderWithProviders(
      <GenericListingCard item={item} category={category} {...requiredHandlers} />,
    )

    // Inline style, not a `line-clamp-3` className — see
    // headerTextClampStyle's own comment on why className-based line-clamp
    // silently did nothing here (a `desktop:block`/`desktop:hidden` display
    // utility on the same element won the cascade over line-clamp's own
    // required `display: -webkit-box`).
    for (const description of screen.getAllByText(/A network of young leaders/)) {
      expect(description).toHaveStyle({ WebkitLineClamp: '2', display: '-webkit-box' })
      expect(description).not.toHaveClass('truncate')
    }
  })

  // A no-address category (WhatsApp Groups, Networking) is just a name plus
  // a website, so on a phone the description would be the longest thing on
  // the card and one listing would dwarf its neighbours. Desktop keeps it.
  it('keeps the description off phones for a category with no address', () => {
    const category = makeCategory({
      hasAddress: false,
      detailFields: [{ key: 'd', label: 'Description', type: 'textarea', showInHeader: true }],
    })
    const item = makeListing({ d: 'A network of young leaders and philanthropists giving back as they build connections and community.' })
    renderWithProviders(
      <GenericListingCard item={item} category={category} {...requiredHandlers} />,
    )

    expect(screen.getByText(/A network of young leaders/).closest('p')).toHaveClass('hidden', 'desktop:block')
  })

  it('shows it on every viewport for a category with addresses', () => {
    const category = makeCategory({ detailFields: [{ key: 'note', label: 'Note', type: 'text', showInHeader: true }] })
    renderWithProviders(
      <GenericListingCard item={makeListing({ note: 'Sit-down glatt kosher steakhouse' })} category={category} {...requiredHandlers} />,
    )

    expect(screen.getByText('Sit-down glatt kosher steakhouse').closest('p')).not.toHaveClass('hidden')
  })
})

// A search result shows what it matched, so a list of stores for "wine" says
// wine without opening each one.
describe('GenericListingCard — items a search matched', () => {
  it('shows each matched item on the collapsed card, marking "sometimes" ones', () => {
    const category = makeCategory({
      detailFields: [{ key: 'items', label: 'Kosher items available', type: 'tags', showCountInHeader: true, countLabel: 'kosher item' }],
    })
    const item = makeListing({ items: ['Wine', 'Bread'], items_sometimes: ['Challah'] })
    renderWithProviders(
      <GenericListingCard
        item={item}
        category={category}
        {...requiredHandlers}
        found={{ terms: ['wine'], items: [{ tag: 'Wine', sometimes: false }, { tag: 'Challah', sometimes: true }], fields: [] }}
      />,
    )

    expect(screen.getByText('Wine')).toBeInTheDocument()
    expect(screen.getByText('Challah · sometimes')).toBeInTheDocument()
  })

  it('a restaurant’s dishes: on a line of their own, but a matched one is named and dated by its menu instead (the user, Dec 16)', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-09T17:30:00Z'))
    try {
      const badge = (key: string): CategoryField => ({ key, label: key, type: 'select', renderAs: 'badge', filterable: true })
      const category = makeCategory({ detailFields: [badge('t'), badge('cert'), { key: 'dishes', label: 'Main dishes', type: 'tags', showCountInHeader: true, countLabel: 'dish' }] })
      const item = makeListing({ t: 'Meat', cert: 'OU', dishes: ['Burgers', 'Steak'], itemMenu: { dishes: { Burgers: '2026-10-02T15:00:00Z' } } })
      const props = { item, category, ...requiredHandlers }
      const { unmount } = renderWithProviders(<GenericListingCard {...props} />)
      expect(screen.getByTestId('row-items')).toHaveTextContent('Burgers, steak')
      expect(screen.getByTestId('row-facts')).not.toHaveTextContent('Burgers')
      unmount()
      // Asked for one: the chip names it.
      renderWithProviders(<GenericListingCard {...props} found={{ terms: ['burger'], items: [{ tag: 'Burgers', sometimes: false }], fields: [] }} />)
      expect(screen.getByText('Burgers · seen Oct 2')).toBeInTheDocument()
      expect(screen.queryByTestId('row-items')).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('says when each matched item was last seen there, amber once it’s 90 days old (agreed Oct 1)', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-09T17:30:00Z'))
    try {
      const category = makeCategory({ detailFields: [{ key: 'items', label: 'Kosher items available', type: 'tags', showCountInHeader: true }] })
      const item = makeListing({ items: ['Wine', 'Challah', 'Bread'], itemSeen: { items: { Wine: '2026-10-09T14:00:00Z', Challah: '2026-07-02T14:00:00Z' } } })
      renderWithProviders(
        <GenericListingCard
          item={item}
          category={category}
          {...requiredHandlers}
          found={{ terms: ['x'], items: [{ tag: 'Wine', sometimes: false }, { tag: 'Challah', sometimes: false }, { tag: 'Bread', sometimes: false }], fields: [] }}
        />,
      )
      expect(screen.getByText('Wine · seen today')).toBeInTheDocument()
      expect(screen.getByText('Challah · seen Jul 2')).toHaveClass('text-caution')
      expect(screen.getByText('Wine · seen today')).not.toHaveClass('text-caution')
      expect(screen.getByText('Bread')).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('GenericListingCard — the field a search matched, when no item did', () => {
  it('says what it matched on, with the words asked for in bold', () => {
    const category = makeCategory({ detailFields: [{ key: 'kosherCert', label: 'Hechsher', type: 'text' }] })
    renderWithProviders(
      <GenericListingCard
        item={makeListing({ kosherCert: 'OU' })}
        category={category}
        {...requiredHandlers}
        found={{ terms: ['ou'], items: [], fields: [{ label: 'Hechsher', text: 'OU', describes: false }] }}
      />,
    )
    // The label is its own muted span; the line is its parent.
    const reason = screen.getByText('Hechsher:', { exact: false }).parentElement!
    expect(reason).toHaveTextContent('Hechsher: OU')
    expect(reason.querySelector('mark')?.textContent).toBe('OU')
  })
})

describe('GenericListingCard — items on the row', () => {
  // How many, not their names (the user, Dec 12: names get cut off and
  // are a lot to take in).
  const itemsField = { key: 'items', label: 'Kosher items available', type: 'tags' as const, showCountInHeader: true, countLabel: 'kosher item' }

  it('counts the items on line two, sometimes ones included (the user, Dec 12)', () => {
    const category = makeCategory({ detailFields: [itemsField] })
    const item = makeListing({ items: ['Milk', 'Bread'], items_sometimes: ['Cheese'] })
    renderWithProviders(<GenericListingCard item={item} category={category} {...requiredHandlers} />)

    // Line two, WhatsApp's (board rows-whatsapp-height, Dec 12).
    expect(screen.getByTestId('row-items')).toHaveTextContent('3 kosher items')
    expect(screen.getByTestId('row-facts')).toContainElement(screen.getByTestId('row-items'))
    expect(screen.getByTestId('row-facts')).not.toHaveTextContent('Milk')
  })

  it('shows nothing extra when the tags field has no items, but keeps the replaced badge', () => {
    const category = makeCategory({
      detailFields: [
        { key: 'isKosher', label: 'Kosher', type: 'boolean', renderAs: 'badge', filterable: true },
        { ...itemsField, countReplacesKey: 'isKosher' },
      ],
    })
    const item = makeListing({ isKosher: true, items: [] })
    renderWithProviders(
      <GenericListingCard item={item} category={category} {...requiredHandlers} />,
    )

    expect(screen.queryByText(/kosher item/)).not.toBeInTheDocument()
    expect(screen.getByText('Kosher')).toBeInTheDocument()
  })

  // Beside a list of kosher items, a "Kosher" badge says nothing more.
  it('drops the badge the items already say once there are items', () => {
    const category = makeCategory({
      detailFields: [
        { key: 'isKosher', label: 'Kosher', type: 'boolean', renderAs: 'badge', filterable: true },
        { ...itemsField, countReplacesKey: 'isKosher' },
      ],
    })
    const item = makeListing({ isKosher: true, items: ['Milk', 'Bread'] })
    renderWithProviders(
      <GenericListingCard item={item} category={category} {...requiredHandlers} />,
    )

    expect(screen.getByText('2 kosher items')).toBeInTheDocument()
    expect(screen.queryByText('Kosher')).not.toBeInTheDocument()
  })
})

// ── The empty distance slot ───────────────────────────────────────────────────
//
// The distance column used to render only when there was a distance to show,
// so with no location set it wasn't empty — it was absent. Every card looked
// complete, and nothing on the page hinted that distances existed at all. The
// only clue was one pill at the top of the directory, which reads like the
// first-load location popup the visitor already dismissed.
//
// Holding the slot open puts the hint in the row, where the eye already is,
// repeated down the whole list — without interrupting anything.

// ── The row: name, a facts line, where it is ─────────────────────────────
// What goes on the facts line, and in what order, is lib/listingRow.ts's
// (tested there). These check the row shows it: as text, not chips.
describe('GenericListingCard — the row', () => {
  it('puts the facts on one line under the name, as plain text', () => {
    const category = makeCategory({
      detailFields: [{ key: 'type', label: 'Type', type: 'select', renderAs: 'badge', filterable: true, options: [{ value: 'Parve', label: 'Parve' }] }],
    })
    renderWithProviders(
      <GenericListingCard item={makeListing({ milesFromAddress: 0.42, type: 'Parve' })} category={category} {...requiredHandlers} />,
    )

    const line = screen.getByTestId('row-facts')
    expect(line).toHaveTextContent('Parve')
    // How far is at the right of the name, the list being nearest first
    // (board rows-distance-right, Dec 12), not on the facts line.
    expect(line).not.toHaveTextContent('mi')
    expect(screen.getByTestId('row-name').parentElement).toContainElement(screen.getByTestId('row-distance'))
    expect(screen.getByTestId('row-distance')).toHaveTextContent('0.4 mi')
    // Not a filter chip any more: the row itself is what you tap.
    expect(within(line).queryByRole('button')).not.toBeInTheDocument()
  })

  it('says a hechsher doesn’t cover everything on a line of its own, with what isn’t on hover', () => {
    const category = makeCategory({
      detailFields: [
        { key: 'cert', label: 'Hechsher', type: 'select', renderAs: 'badge', filterable: true, caveat: { flagField: 'partial', noteField: 'note' } },
        { key: 'partial', label: 'Not everything here is kosher', type: 'boolean', renderAs: 'hidden' },
      ],
    })
    renderWithProviders(
      <GenericListingCard item={makeListing({ cert: 'IKC', partial: true, note: 'Only the bakery case' })} category={category} {...requiredHandlers} />,
    )

    // A phone can't hover, so a caveat carried only by a colour and a title
    // was never seen there.
    const note = screen.getByTestId('row-note')
    expect(note).toHaveTextContent('Some items not certified')
    // Dec 12: the words grey, only the ⚠ orange, so it isn't "Closes
    // soon"'s colour and the row's one colour is open or closed.
    expect(note).not.toHaveClass('text-caution')
    expect(note).toHaveClass('text-slate-600')
    expect(screen.getByTestId('row-note-icon')).toHaveClass('text-caution')
    expect(note).toHaveAttribute('title', 'Only the bakery case')
    expect(within(screen.getByTestId('row-facts')).getByText('IKC')).not.toHaveClass('text-caution')
  })

  describe('on a category page (place given)', () => {
    const category = makeCategory({
      detailFields: [{ key: 'notes', label: 'Notes', type: 'textarea', showInHeader: true }],
    })
    const item = makeListing({ name: 'Cambria', address: '219 S Broad St, Philadelphia, PA 19107, USA', notes: 'Reception will open the door', confirmedAt: '2026-09-01T00:00:00Z' })

    // Oct 16: on a phone, :active flashed the row as a swipe began. Pressed
    // is SwipeRow's data-pressed there, after a finger rests; a mouse keeps
    // :active, gated to a pointer that can hover.
    it('looks pressed by data-pressed, not a bare :active a swipe would flash', () => {
      renderWithProviders(<GenericListingCard item={item} category={category} {...requiredHandlers} place="Center City" />)
      const row = screen.getByText('Cambria').closest('.group\\/row')!
      expect(row.className).toContain('data-pressed:bg-slate-100')
      expect(row.className.split(' ')).not.toContain('active:bg-slate-100')
    })

    // Dec 12, board rows-distance-right: the area is on the facts line,
    // last, as on the listing's top, not beside the name.
    it('says where it is last on the facts line, in place of the address line', () => {
      renderWithProviders(<GenericListingCard item={{ ...item, milesFromAddress: 0.3 }} category={category} {...requiredHandlers} place="Center City" />)
      expect(screen.getByTestId('row-name')).toHaveTextContent(/^Cambria$/)
      // Its own words take the second line, so the area goes to the listing.
      expect(screen.getByTestId('row-facts')).toHaveTextContent(/^·?“Reception will open the door”$/)
      expect(screen.getByTestId('row-distance')).toHaveTextContent('0.3 mi')
      expect(screen.queryByText(/219 S Broad St/)).not.toBeInTheDocument()
    })


    // Sorted by most liked, the likes take the right; the distance stays
    // on the facts line.
    it('keeps the distance on the facts line while the likes are at the right', () => {
      renderWithProviders(<GenericListingCard item={{ ...item, milesFromAddress: 0.3 }} category={category} {...requiredHandlers} place="Center City" likes={2} />)
      expect(screen.queryByTestId('row-distance')).not.toBeInTheDocument()
      expect(screen.getByTestId('row-facts')).toHaveTextContent('0.3 mi')
      expect(screen.getByLabelText('2 likes')).toBeInTheDocument()
    })

    // Dec 16, the user: the hechsher and Meat, Dairy or Parve are what a
    // row is read for, and most people never open the place. They go on
    // line two, and the place's own words on a line under them; where it
    // has none, its first dishes. The area stays the listing's.
    it('says the status and the badges on line two, and its own words, or its dishes, under them', () => {
      const food = makeCategory({
        detailFields: [
          { key: 'hours', label: 'Hours', type: 'hours' },
          { key: 'diet', label: 'Type', type: 'select', renderAs: 'badge', filterable: true, options: [{ value: 'Parve', label: 'Parve' }, { value: 'Meat', label: 'Meat' }] },
          { key: 'cert', label: 'Hechsher', type: 'select', renderAs: 'badge', filterable: true },
          { key: 'tagline', label: 'Tagline', type: 'text', showInHeader: true, headerMaxLength: 40 },
          { key: 'dishes', label: 'Main dishes', type: 'tags', showCountInHeader: true, countLabel: 'dish' },
        ],
      })
      const { unmount } = renderWithProviders(<GenericListingCard item={makeListing({ diet: 'Parve', cert: 'IKC', tagline: 'Vegan Fast Food', dishes: ['Burgers'], milesFromAddress: 0.3 })} category={food} {...requiredHandlers} place="Rittenhouse" />)
      expect(screen.getByTestId('row-facts')).toHaveTextContent(/Parve/)
      expect(screen.getByTestId('row-facts')).toHaveTextContent(/IKC/)
      expect(screen.getByTestId('row-facts')).not.toHaveTextContent(/Vegan Fast Food|Rittenhouse/)
      expect(screen.getByTestId('row-words')).toHaveTextContent(/^Vegan Fast Food$/)
      expect(screen.getByTestId('row-facts')).not.toContainElement(screen.getByTestId('row-words'))
      expect(screen.queryByTestId('row-items')).not.toBeInTheDocument()
      unmount()
      renderWithProviders(<GenericListingCard item={makeListing({ diet: 'Meat', cert: 'IKC', dishes: ['Burgers', 'Steak', 'Wings', 'Ribs', 'Fries'], milesFromAddress: 0.3 })} category={food} {...requiredHandlers} place="Bala Cynwyd" />)
      expect(screen.getByTestId('row-facts')).toHaveTextContent(/Meat.*IKC|IKC.*Meat/)
      expect(screen.getByTestId('row-items')).toHaveTextContent(/^Burgers, steak, wings\s*\+2$/)
      expect(screen.queryByText(/Bala Cynwyd/)).not.toBeInTheDocument()
      expect(screen.getByTestId('row-distance')).toHaveTextContent('0.3 mi')
    })

    // Dec 12, the user: one fact per kind of place. A page with no words of
    // its own on the row (shuls, schools, a mikvah) says what the admin put
    // under the name instead: a denomination, which mikvahs it has.
    it('says the choices put under the name on a page whose rows have no words of their own', () => {
      const shuls = makeCategory({
        detailFields: [{ key: 'denomination', label: 'Denomination', type: 'select', renderAs: 'badge', filterable: true, options: [{ value: 'Orthodox', label: 'Orthodox' }] }],
      })
      renderWithProviders(<GenericListingCard item={makeListing({ denomination: 'Orthodox' })} category={shuls} {...requiredHandlers} place="Center City" />)
      expect(screen.getByTestId('row-facts')).toHaveTextContent('Orthodox')
    })

    it('quotes the admin’s note on the third line; elsewhere the note keeps its own place', () => {
      const { unmount } = renderWithProviders(
        <GenericListingCard item={item} category={category} {...requiredHandlers} place="Center City" />,
      )
      // Dec 12: on the second line, after the status, as WhatsApp's last
      // message (board rows-whatsapp-height).
      expect(screen.getByTestId('row-words')).toHaveTextContent('“Reception will open the door”')
      expect(screen.getByTestId('row-facts')).toContainElement(screen.getByTestId('row-words'))
      expect(screen.queryByTestId('row-note')).not.toBeInTheDocument()
      unmount()

      renderWithProviders(<GenericListingCard item={item} category={category} {...requiredHandlers} />)
      expect(screen.queryByTestId('row-note')).not.toBeInTheDocument()
      expect(screen.getByText('Reception will open the door')).toBeInTheDocument()
      expect(screen.getByText(/219 S Broad St/)).toBeInTheDocument()
    })

    // A tester, Dec 6: on a row that said "Not everything here is kosher",
    // the line saying what the place is had gone.
    it('keeps the short description, with the kosher caveat under it', () => {
      const food = makeCategory({
        detailFields: [
          { key: 'cert', label: 'Hechsher', type: 'select', renderAs: 'badge', caveat: { flagField: 'partial', noteField: 'note' } },
          { key: 'partial', label: 'Not everything here is kosher', type: 'boolean', renderAs: 'hidden' },
          { key: 's', label: 'Short description', type: 'text', showInHeader: true },
        ],
      })
      renderWithProviders(
        <GenericListingCard item={makeListing({ cert: 'IKC', partial: true, s: 'Coffee bar', confirmedAt: '2026-09-01T00:00:00Z' })} category={food} {...requiredHandlers} place="Center City" />,
      )
      // Dec 12: its words on line two, the warning whole on line three.
      expect(screen.getByTestId('row-words')).toHaveTextContent('Coffee bar')
      expect(screen.getAllByTestId('row-note').map((l) => l.textContent)).toEqual(['Some items not certified'])
    })

    it('shows likes beside the name only when given, and never zero', () => {
      const { unmount } = renderWithProviders(
        <GenericListingCard item={item} category={category} {...requiredHandlers} place={null} likes={3} />,
      )
      // The canvas's grey outline thumb, not the 👍 emoji.
      expect(screen.getByLabelText('3 likes')).toContainElement(screen.getByTestId('row-likes-icon'))
      expect(screen.getByLabelText('3 likes')).not.toHaveTextContent('👍')
      unmount()
      const { unmount: again } = renderWithProviders(
        <GenericListingCard item={item} category={category} {...requiredHandlers} place={null} likes={0} />,
      )
      expect(screen.queryByLabelText(/likes?$/)).not.toBeInTheDocument()
      again()
      // Sorted by likes, a place with none keeps its distance on line two,
      // as the liked ones do: the right is the likes' column on every row.
      const { unmount: none } = renderWithProviders(
        <GenericListingCard item={{ ...item, milesFromAddress: 0.3 }} category={category} {...requiredHandlers} place="Center City" likes={0} />,
      )
      expect(screen.queryByTestId('row-distance')).not.toBeInTheDocument()
      expect(screen.getByTestId('row-facts')).toHaveTextContent('0.3 mi')
      none()
      renderWithProviders(<GenericListingCard item={item} category={category} {...requiredHandlers} place={null} />)
      expect(screen.queryByLabelText('3 likes')).not.toBeInTheDocument()
    })

    it('is its own card, or a plain row of the page’s flat list', () => {
      const { container, unmount } = renderWithProviders(<GenericListingCard item={item} category={category} {...requiredHandlers} place={null} />)
      expect(container.firstElementChild).toHaveClass('border', 'rounded-lg', 'shadow-sm')
      unmount()
      const flat = renderWithProviders(<GenericListingCard item={item} category={category} {...requiredHandlers} place={null} look="list" />)
      expect(flat.container.firstElementChild).not.toHaveClass('border')
      expect(flat.container.firstElementChild).not.toHaveClass('shadow-sm')
      expect(flat.container.querySelector('.rounded-lg')).toBeNull()
    })

    it('leaves out the field its group heading says', () => {
      const shuls = makeCategory({
        detailFields: [{ key: 'denomination', label: 'Denomination', type: 'select', renderAs: 'badge', filterable: true }],
      })
      const shul = makeListing({ denomination: 'Reform', milesFromAddress: 1 })
      renderWithProviders(
        <GenericListingCard item={shul} category={shuls} {...requiredHandlers} place={null} omitKey="denomination" />,
      )
      expect(screen.getByTestId('row-distance')).toHaveTextContent('1 mi')
      expect(screen.queryByText('Reform')).not.toBeInTheDocument()
    })
  })

  // Oct 15: shuls list like everything else; their times are the Minyanim
  // view's and the opened listing's, not a line on every row.
  it('has no davening line on a shul’s row, even when the list works one out', () => {
    const item = makeListing({ id: 'shul-1', milesFromAddress: 1 })
    renderWithProviders(
      <NextMinyansContext.Provider value={{ 'shul-1': { text: 'Mincha 6:34 PM', tone: 'minyan', note: 'On Zoom' } }}>
        <GenericListingCard item={item} category={makeCategory()} {...requiredHandlers} />
      </NextMinyansContext.Provider>,
    )

    expect(screen.getByTestId('row-distance')).toHaveTextContent('1 mi')
    expect(screen.queryByText('Mincha 6:34 PM')).not.toBeInTheDocument()
    expect(screen.queryByText('On Zoom')).not.toBeInTheDocument()
  })

  it('shows initials for a place with no photo of its own, not the category’s icon', () => {
    const category = makeCategory({ cardBandImageUrl: 'https://example.com/category.png' })
    renderWithProviders(
      <GenericListingCard item={makeListing({ name: "Shlomo's Fish Market" })} category={category} {...requiredHandlers} />,
    )

    expect(screen.getByText('SF')).toBeInTheDocument()
    // The category's picture stays off the row.
    expect(document.querySelector('img[src*="category.png"]')).toBeNull()
  })

  it('shows the place’s photo on the row, or its initials once the admin takes the photo off the card', () => {
    const photo = { key: 'photo', label: 'Photo', type: 'image' as const, renderAs: 'row' as const }
    const item = makeListing({ name: "Shlomo's Fish Market", photo: 'https://example.com/shlomo.jpg' })
    const { unmount } = renderWithProviders(
      <GenericListingCard item={item} category={makeCategory({ detailFields: [photo] })} {...requiredHandlers} />,
    )
    expect(document.querySelector('img[src*="shlomo.jpg"]')).not.toBeNull()
    unmount()

    renderWithProviders(
      <GenericListingCard item={item} category={makeCategory({ detailFields: [{ ...photo, onCard: false }] })} {...requiredHandlers} />,
    )
    expect(screen.getByText('SF')).toBeInTheDocument()
    expect(document.querySelector('img[src*="shlomo.jpg"]')).toBeNull()
  })

})

// ── The collapsed row's actions ──────────────────────────────────────────
// These used to live in a kebab in the card's corner. The kebab is gone:
// people open a ⋯ expecting Share and Save, never expecting to author
// anything, which is exactly why Edit spent so long invisible in there.
// Save and Share are reached by swiping the row on mobile; Edit and
// Set-as-location live on an opened listing (the edit bar, the row under the
// address). The swipe is a SHORTCUT — the opened listing's own buttons are
// where every visitor can reach these,
// which is what makes it safe for the card's own copies to be invisible
// until asked for. A desktop row showed the two on hover too, until hovering
// a row came to light its pin on the map beside the list.
describe('GenericListingCard — collapsed row actions', () => {
  it('no longer renders a kebab on either viewport', () => {
    renderWithProviders(
      <GenericListingCard item={makeListing()} category={makeCategory()} {...requiredHandlers} />,
    )
    expect(screen.queryByRole('button', { name: /more actions for/i })).not.toBeInTheDocument()
    cleanup()

    renderWithProviders(
      <ForcedViewport isMobile>
        <GenericListingCard item={makeListing()} category={makeCategory()} {...requiredHandlers} />
      </ForcedViewport>,
    )
    expect(screen.queryByRole('button', { name: /more actions for/i })).not.toBeInTheDocument()
  })

  // They used to appear over the row's corner on hover, hiding its likes.
  // Now a desktop row's hover lights its pin on the map, and the likes stay.
  it('has no Save or Share on a desktop row, and never hides its likes', () => {
    renderWithProviders(
      <ForcedViewport isMobile={false}>
        <GenericListingCard item={makeListing({ name: 'Goldi Market' })} category={makeCategory()} likes={3} {...requiredHandlers} />
      </ForcedViewport>,
    )
    for (const name of ['Save Goldi Market', 'Share Goldi Market']) {
      expect(screen.queryByRole('button', { name, hidden: true })).not.toBeInTheDocument()
    }
    const likes = screen.getByLabelText('3 likes')
    expect(likes.className).not.toMatch(/opacity-0/)
  })

  // Set-as-location re-sorts the whole directory — a deliberate act, not a
  // scanning one — so it is deliberately NOT one of the card's two.
  it('keeps Set as location off the card, where only scanning actions belong', () => {
    renderWithProviders(
      <GenericListingCard item={makeListing()} category={makeCategory()} {...requiredHandlers} />,
    )
    expect(screen.queryByRole('button', { name: /set as location/i })).not.toBeInTheDocument()
  })

  // This assertion used to read `expect(toggle.className).toContain(
  // 'pointer-events-none')`, and it is worth saying why it is gone rather
  // than just deleting it. The toggle carries no icon and no onClick — it
  // exists so a keyboard or screen-reader visitor has a real control to
  // activate — and once the kebab's `pr-8` reserve came off, making it
  // transparent to pointers looked like a free win: a click landing on an
  // invisible spacer would fall through to the name beneath.
  //
  // It was not free, and the test could not have told us. With pointer
  // events off, hit-testing at the button's own centre returns the
  // absolutely-positioned group around it, so the button stopped being
  // clickable as itself — five listing-detail e2e tests that open a listing
  // by clicking `Show details for ...` failed on it, across both viewports.
  // The old test asserted the CSS class that WAS the bug, so it passed the
  // whole time: jsdom loads no stylesheet, so nothing here can observe a
  // computed `pointer-events` or a hit test, and a class-name assertion is
  // not a substitute for either. Pointer-clickability is covered where it
  // is real, in e2e/listing-detail.spec.ts.
  //
  // What this file CAN still guarantee is the part that made the button
  // worth keeping: it is in the DOM, it is reachable by keyboard, and it
  // reports its state.
  it('keeps the invisible button in the DOM, keyboard-reachable', () => {
    renderWithProviders(
      <GenericListingCard item={makeListing({ name: 'Goldi Market' })} category={makeCategory()} {...requiredHandlers} />,
    )
    const toggle = screen.getByRole('button', { name: /show details for Goldi Market/i })
    expect(toggle).not.toHaveAttribute('tabindex', '-1')
  })
})

// ── Swipe to reveal, on mobile ───────────────────────────────────────────
// A gesture is invisible and unreachable by keyboard, so everything here is
// a SHORTCUT: Save is also at the top of an opened listing, Share among its buttons,
// which is the route that works for everyone. The gesture itself is
// SwipeRow, shared with the map's nearby list, and its own rules are tested
// there (SwipeRow.test.tsx). These check the card's side: that it's wired
// in, on mobile only, and that a swipe never also counts as opening the card.
describe('GenericListingCard — swipe actions', () => {
  const onOpen = vi.fn()
  function renderRow() {
    onOpen.mockClear()
    renderWithProviders(
      <ForcedViewport isMobile>
        <GenericListingCard item={makeListing({ name: 'Goldi Market' })} category={makeCategory()} onOpen={onOpen} {...requiredHandlers} />
      </ForcedViewport>,
    )
    return screen.getByRole('button', { name: /show details for Goldi Market/i }).closest('div[class*="cursor-pointer"]')!
  }

  // SwipeRow treats a fast release as a flick and commits it regardless of
  // distance, reading each event's timeStamp — which jsdom takes from
  // Date.now() in whole milliseconds. Fired back to back, two events usually
  // share a millisecond (no velocity), but not always: one tick apart turns
  // any drag into a flick, and a drag meant to spring back opens instead.
  // So the clock is frozen here, and every drag takes a deliberate 300ms —
  // unmistakably slow — instead of whatever the machine happened to allow.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  function drag(row: Element, from: { x: number; y: number }, to: { x: number; y: number }) {
    fireEvent.pointerDown(row, { pointerType: 'touch', clientX: from.x, clientY: from.y })
    vi.setSystemTime(Date.now() + 300)
    fireEvent.pointerMove(row, { pointerType: 'touch', clientX: to.x, clientY: to.y })
    fireEvent.pointerUp(row, { pointerType: 'touch', clientX: to.x, clientY: to.y })
  }

  it('reveals Save and Share when dragged far enough left', () => {
    const row = renderRow()
    drag(row, { x: 300, y: 100 }, { x: 180, y: 100 })

    expect(screen.getByRole('button', { name: 'Save Goldi Market' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Share Goldi Market' })).toBeInTheDocument()
  })

  // Releasing past the threshold settles at the panels' FULL width, not
  // wherever the finger happened to stop — a row resting at some arbitrary
  // offset leaves the panels partly clipped and reads as broken.
  it('snaps open to the actions\' full width on release, not to where the drag ended', () => {
    const row = renderRow()
    drag(row, { x: 300, y: 100 }, { x: 180, y: 100 })

    // Two 66px actions — the same strip the map's nearby list reveals.
    expect(row.getAttribute('style')).toContain('translateX(-132px)')
  })

  it('springs back when the drag stops short, rather than half-opening', () => {
    const row = renderRow()
    drag(row, { x: 300, y: 100 }, { x: 280, y: 100 })

    expect(screen.queryByRole('button', { name: 'Save Goldi Market' })).not.toBeInTheDocument()
  })

  // The row sits in a scrolling list. A drag that is mostly vertical has to
  // stay a scroll — ties go to vertical on purpose, because a scroll that
  // fails is far more annoying than a swipe that fails.
  it('ignores a mostly-vertical drag so the list can still scroll', () => {
    const row = renderRow()
    drag(row, { x: 300, y: 100 }, { x: 240, y: 260 })

    expect(screen.queryByRole('button', { name: 'Save Goldi Market' })).not.toBeInTheDocument()
  })

  // iOS treats a drag from the left screen edge as "go back", and this app is
  // an installed PWA, so that gesture is live. Competing with it would mean
  // losing sometimes and, worse, winning sometimes.
  // A drag ends by dispatching a click. Without swallowing it, a swipe would
  // also expand the card underneath in the same motion.
  //
  // The drag here is deliberately SHORT — below the commit threshold, so the
  // row springs back shut. A long drag cannot test this: it leaves the panels
  // open, and the click then hits the "tap dismisses the panels" branch,
  // which returns early for its own reasons. Written the obvious way first,
  // this test passed with the guard deleted; only the springs-back case
  // actually isolates it.
  it('does not open the place on the click ending a drag that sprang back', () => {
    const row = renderRow()
    drag(row, { x: 300, y: 100 }, { x: 275, y: 100 })
    fireEvent.click(row)

    expect(screen.queryByRole('button', { name: 'Save Goldi Market' })).not.toBeInTheDocument()
    expect(onOpen).not.toHaveBeenCalled()
  })

  // Once the actions are up, the next tap on the row puts them away — the
  // same "first tap dismisses" rule any open menu follows — instead of
  // expanding the card. One tap, not a synthetic post-drag click plus a tap:
  // a phone only turns a touch into a click when it barely moved, so a swipe
  // long enough to open the row ends with no click at all.
  it('closes the actions on the next tap, without opening the place', () => {
    const row = renderRow()
    drag(row, { x: 300, y: 100 }, { x: 180, y: 100 })
    expect(screen.getByRole('button', { name: 'Save Goldi Market' })).toBeInTheDocument()
    // A real tap, pointerdown first — see SwipeRow.test.tsx's tap() for why
    // a bare click can't reach the rule this checks.
    fireEvent.pointerDown(row, { pointerType: 'touch', clientX: 200, clientY: 100 })
    fireEvent.pointerUp(row, { pointerType: 'touch', clientX: 200, clientY: 100 })
    fireEvent.click(row)

    expect(screen.queryByRole('button', { name: 'Save Goldi Market' })).not.toBeInTheDocument()
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('has no swipe on desktop', () => {
    renderWithProviders(
      <ForcedViewport isMobile={false}>
        <GenericListingCard item={makeListing({ name: 'Goldi Market' })} category={makeCategory()} {...requiredHandlers} />
      </ForcedViewport>,
    )
    const row = screen.getByRole('button', { name: /show details for Goldi Market/i }).closest('div[class*="cursor-pointer"]')!
    drag(row, { x: 300, y: 100 }, { x: 180, y: 100 })

    expect(row.getAttribute('style') ?? '').not.toContain('translateX')
  })
})
