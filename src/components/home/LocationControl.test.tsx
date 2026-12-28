// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HeaderCollapseProvider } from '@/lib/headerVisibility'
import LocationControl, { type LocationControls } from './LocationControl'
import { CommunityProvider } from '@/lib/communityContext'
import { makeCommunity } from '@/test/providerFixtures'

// Regression coverage for: typing an address that never resolves to a real
// place (no autocomplete suggestion picked, or one Google couldn't geocode)
// used to still make the header pill read as "location set" — filled pin,
// the typed text shown in place of "Set location" — even though there was no
// coordinate behind it and every distance-sorted category silently showed
// nothing. The pill must only read as "set" once `coords` is actually
// present, never off `address` alone. See locationContext.tsx's `anchor`
// for the other half of this fix.

function controls(overrides: Partial<LocationControls> = {}): LocationControls {
  return {
    address: '',
    coords: null,
    onAddressChange: vi.fn(),
    onCoords: vi.fn(),
    tracking: false,
    geoError: null,
    geoErrorSilent: false,
    onStartTracking: vi.fn(),
    onStopTracking: vi.fn(),
    ...overrides,
  }
}

function renderControl(c: LocationControls) {
  return render(
    <HeaderCollapseProvider>
      <LocationControl controls={c} />
    </HeaderCollapseProvider>,
  )
}

afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

describe('LocationControl — the header pill', () => {
  it('still reads "Set location" for typed text with no resolved coords', () => {
    renderControl(controls({ address: '412', coords: null }))

    expect(screen.getByRole('button', { name: 'Set location' })).toBeInTheDocument()
    expect(screen.queryByText('412')).not.toBeInTheDocument()
  })

  // Blue from Dec 11 to Dec 12, then plain ink like Tell us beside it
  // (the user, Dec 12: "One is blue still and one has circle around").
  it('draws the pin in ink, on a phone as on a computer', () => {
    renderControl(controls({ address: '', coords: null }))
    const pin = screen.getByRole('button', { name: 'Set location' }).querySelector('svg')!
    const cls = pin.getAttribute('class')!.split(' ')
    expect(cls).toContain('text-ink')
    expect(cls.filter((c) => /primary|blue/.test(c))).toEqual([])
  })

  it('shows the address once it has resolved coords', () => {
    renderControl(controls({ address: '412 Main St, Philadelphia, PA', coords: { lat: 39.95, lng: -75.16 } }))

    expect(screen.getByRole('button', { name: '412 Main St, Philadelphia, PA' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Set location' })).not.toBeInTheDocument()
  })
})

// Boards T1 to T3 (Dec 24), drawn from DoorDash's address sheet: one
// list, in a sheet from the bottom on a phone and a window on a computer.
// The community's centre is still said as real text (the user, Dec 11:
// "it should be real since that's the real location"), now as a row.
function InCommunity({ start = '', over = {} }: { start?: string; over?: Partial<LocationControls> }) {
  const [address, setAddress] = useState(start)
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(start ? { lat: 1, lng: 1 } : null)
  return (
    <CommunityProvider community={makeCommunity({ region: 'Philadelphia' })} communities={[]}>
      <HeaderCollapseProvider>
        <LocationControl controls={controls({ address, coords, onAddressChange: setAddress, onCoords: setCoords, ...over })} />
      </HeaderCollapseProvider>
    </CommunityProvider>
  )
}
const use = (...list: { label: string; lat: number; lng: number }[]) => window.localStorage.setItem('jpc:used-locations', JSON.stringify(list))
const rows = (testId: string) => screen.queryAllByTestId(testId).map((r) => r.textContent)

// The user, Dec 24: "on desktop should we say central philadelphia
// instead of set location since we do have a location set?"
describe('LocationControl, the pill with nothing set', () => {
  it('in a community it says the centre, named for what it does, its pin an outline', () => {
    render(<InCommunity />)
    const pill = screen.getByRole('button', { name: 'Set location: Central Philadelphia' })
    expect(pill).toHaveTextContent(/^Central Philadelphia$/)
    expect(pill.querySelector('svg')!.getAttribute('fill')).not.toBe('currentColor')
  })

  it('a place chosen, or live, is what it says instead', () => {
    render(<InCommunity start="Made-up Hospital" />)
    expect(screen.getByRole('button', { name: 'Made-up Hospital' })).toHaveTextContent(/^Made-up Hospital$/)
    cleanup()
    render(
      <CommunityProvider community={makeCommunity({ region: 'Philadelphia' })} communities={[]}>
        <HeaderCollapseProvider>
          <LocationControl controls={controls({ tracking: true, address: 'Current location', coords: { lat: 1, lng: 1 } })} />
        </HeaderCollapseProvider>
      </CommunityProvider>,
    )
    expect(screen.getByRole('button', { name: 'Live' })).toBeInTheDocument()
  })
})

describe('LocationControl, the list', () => {
  it('opens on the search box, then Nearby: current location and the centre, which is in use with nothing set', async () => {
    const user = userEvent.setup()
    render(<InCommunity />)
    await user.click(screen.getByRole('button', { name: /^Set location/ }))
    const list = screen.getByTestId('location-list')
    expect(within(list).getByRole('textbox', { name: 'Search for an address' })).toHaveValue('')
    expect(within(list).getAllByRole('heading').map((h) => h.textContent)).toEqual(['Nearby'])
    expect(rows('location-current')).toEqual(['Use current locationWhere you are now'])
    expect(rows('location-centre')).toEqual(['Central PhiladelphiaDistances count from here'])
    expect(screen.getByTestId('location-centre').dataset.on).toBe('true')
    // No question to read.
    expect(screen.queryByText(/Where should distances/)).toBeNull()
  })

  it('places used before are offered, and picking one sets it and closes', async () => {
    const user = userEvent.setup()
    use({ label: '12 Made-up St, Philadelphia, PA 19100, USA', lat: 2, lng: 3 }, { label: 'Made-up Hospital', lat: 4, lng: 5 })
    const onCoords = vi.fn()
    const onAddressChange = vi.fn()
    render(<InCommunity over={{ onCoords, onAddressChange }} />)
    await user.click(screen.getByRole('button', { name: /^Set location/ }))
    expect(rows('location-used')).toEqual(['12 Made-up StPhiladelphia, PA 19100', 'Made-up Hospital'])
    await user.click(screen.getAllByTestId('location-used')[1])
    expect(onAddressChange).toHaveBeenCalledWith('Made-up Hospital')
    expect(onCoords).toHaveBeenCalledWith({ lat: 4, lng: 5 })
    expect(screen.queryByTestId('location-list')).toBeNull()
    // The one picked is now the first of them.
    expect(JSON.parse(window.localStorage.getItem('jpc:used-locations')!).map((u: { label: string }) => u.label)).toEqual(['Made-up Hospital', '12 Made-up St, Philadelphia, PA 19100, USA'])
  })

  it('the one in use is tinted and says so; the centre row clears it', async () => {
    const user = userEvent.setup()
    use({ label: 'Made-up Hospital', lat: 1, lng: 1 })
    const onCoords = vi.fn()
    render(<InCommunity start="Made-up Hospital" over={{ onCoords }} />)
    await user.click(screen.getByRole('button', { name: 'Made-up Hospital' }))
    expect(rows('location-used')).toEqual(['Made-up HospitalDistances count from here'])
    expect(screen.getByTestId('location-used').dataset.on).toBe('true')
    expect(rows('location-centre')).toEqual(['Central PhiladelphiaThe middle of the community'])
    await user.click(screen.getByTestId('location-centre'))
    expect(onCoords).toHaveBeenCalledWith(null)
    expect(screen.queryByTestId('location-list')).toBeNull()
  })

  it('a place in use that was never kept (a listing’s “I’m here”) is still shown as the one in use', async () => {
    const user = userEvent.setup()
    render(<InCommunity start="Made-up Hotel" />)
    await user.click(screen.getByRole('button', { name: 'Made-up Hotel' }))
    expect(rows('location-used')).toEqual(['Made-up HotelDistances count from here'])
  })

  // Typing used to clear the place in use at the first letter.
  it('typing changes nothing that’s set, and swaps the list for the search', async () => {
    const user = userEvent.setup()
    const onCoords = vi.fn()
    const onAddressChange = vi.fn()
    render(<InCommunity start="Made-up Hospital" over={{ onCoords, onAddressChange }} />)
    await user.click(screen.getByRole('button', { name: 'Made-up Hospital' }))
    await user.type(screen.getByRole('textbox', { name: 'Search for an address' }), '12 Made')
    expect(onCoords).not.toHaveBeenCalled()
    expect(onAddressChange).not.toHaveBeenCalled()
    expect(screen.queryByTestId('location-current')).toBeNull()
    expect(screen.queryByTestId('location-used')).toBeNull()
  })

  it('Use current location starts tracking; live, it’s the one in use, with Stop', async () => {
    const user = userEvent.setup()
    const onStartTracking = vi.fn()
    const onStopTracking = vi.fn()
    renderControl(controls({ onStartTracking }))
    await user.click(screen.getByRole('button', { name: /^Set location/ }))
    await user.click(screen.getByTestId('location-current'))
    expect(onStartTracking).toHaveBeenCalledTimes(1)
    cleanup()
    renderControl(controls({ tracking: true, address: 'Current location', coords: { lat: 1, lng: 1 }, onStopTracking }))
    await user.click(screen.getByRole('button', { name: 'Live' }))
    expect(rows('location-current')).toEqual(['Use current locationLive, updating as you moveStop'])
    expect(screen.getByTestId('location-current').dataset.on).toBe('true')
    await user.click(screen.getByRole('button', { name: 'Stop' }))
    expect(onStopTracking).toHaveBeenCalledTimes(1)
  })

  it('outside a community (the admin’s preview): no centre row, and it still opens', async () => {
    const user = userEvent.setup()
    renderControl(controls())
    await user.click(screen.getByRole('button', { name: /^Set location/ }))
    expect(screen.getByRole('textbox', { name: 'Search for an address' })).toBeInTheDocument()
    expect(screen.queryByTestId('location-centre')).toBeNull()
  })

  it('a reason tracking failed is said under the row, and opens the list by itself unless it was silent', () => {
    renderControl(controls({ geoError: 'Location is turned off for this site.' }))
    expect(screen.getByText('Location is turned off for this site.')).toBeInTheDocument()
    cleanup()
    renderControl(controls({ geoError: 'Location is turned off for this site.', geoErrorSilent: true }))
    expect(screen.queryByTestId('location-list')).toBeNull()
  })
})

describe('LocationControl, what holds the list', () => {
  const desktopMatchMedia = window.matchMedia
  afterEach(() => { window.matchMedia = desktopMatchMedia })
  function asPhone() {
    window.matchMedia = ((query: string) => ({
      matches: true, media: query, onchange: null,
      addListener: () => {}, removeListener: () => {},
      addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
    })) as typeof window.matchMedia
  }

  it('a computer: a window named Set location, the box focused, Done and Escape close it', async () => {
    const user = userEvent.setup()
    render(<InCommunity />)
    await user.click(screen.getByRole('button', { name: /^Set location/ }))
    const dialog = screen.getByRole('dialog', { name: 'Set location' })
    await vi.waitFor(() => expect(within(dialog).getByRole('textbox', { name: 'Search for an address' })).toHaveFocus())
    await user.click(within(dialog).getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('dialog', { name: 'Set location' })).toBeNull()
    await user.click(screen.getByRole('button', { name: /^Set location/ }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Set location' })).toBeNull()
  })

  // Dec 11's sheet was taken back because an iPhone's keyboard came up
  // over it: this one keeps the keyboard down until the box is tapped.
  it('a phone: a sheet named Set location, and the keyboard waits for a tap in the box', async () => {
    asPhone()
    const user = userEvent.setup()
    render(<InCommunity />)
    await user.click(screen.getByRole('button', { name: /^Set location/ }))
    const sheet = screen.getByRole('dialog', { name: 'Set location' })
    expect(within(sheet).getByRole('textbox', { name: 'Search for an address' })).not.toHaveFocus()
    expect(within(sheet).getByRole('button', { name: 'Done' })).toBeInTheDocument()
  })

  it('the Map’s pin and other screens open it by event', () => {
    render(<InCommunity />)
    act(() => void document.dispatchEvent(new CustomEvent('jpc:toggle-location')))
    expect(screen.getByTestId('location-list')).toBeInTheDocument()
    act(() => void document.dispatchEvent(new CustomEvent('jpc:toggle-location')))
    expect(screen.queryByTestId('location-list')).toBeNull()
    act(() => void document.dispatchEvent(new CustomEvent('jpc:open-location')))
    expect(screen.getByTestId('location-list')).toBeInTheDocument()
  })
})
