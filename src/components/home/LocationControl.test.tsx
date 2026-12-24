// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HeaderCollapseProvider, useCollapseHeader } from '@/lib/headerVisibility'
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

afterEach(() => cleanup())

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

// Regression coverage for: on the mobile map, the popover opened by the
// map's own pin button (while the header is collapsed — see this
// component's own doc on `collapsed`/`mapAnchor`) sometimes painted BENEATH
// the map itself, unclickable, even after it out-ranked the map's z-50 —
// Chromium's own layer-squashing against the map's heavy internal
// compositing (Google Maps) proved unreliable to beat with a z-index alone,
// confirmed live across repeated reloads of a real deployment. Portaling to
// `document.body` sidesteps the question: being the LAST element in the DOM
// guarantees topmost paint order regardless of any ancestor's stacking
// context, the map's included.
function Collapser() {
  useCollapseHeader(true)
  return null
}

describe('LocationControl — collapsed (mobile map)', () => {
  it("portals the popover to document.body, not left as a descendant the map's own layer could still paint over", () => {
    const { container } = render(
      <HeaderCollapseProvider>
        <Collapser />
        <LocationControl controls={controls()} />
      </HeaderCollapseProvider>,
    )

    act(() => {
      document.dispatchEvent(new CustomEvent('jpc:toggle-location', { detail: {} }))
    })

    const popoverHeading = screen.getByText('Where should distances be measured from?')
    expect(container.contains(popoverHeading)).toBe(false)
    expect(document.body.contains(popoverHeading)).toBe(true)
  })

  // The outside-click-closes handler checks DOM containment (`.contains()`)
  // against the popover's own ref — which, once portaled out of this
  // component's own wrapper, is no longer found by walking that wrapper's
  // descendants. Without also checking the portaled node directly, any tap
  // inside the popover (the address field, "Share my live location") read
  // as an outside tap and closed it before the real click could land.
  it('a click inside the portaled popover does not close it', async () => {
    const user = userEvent.setup()
    render(
      <HeaderCollapseProvider>
        <Collapser />
        <LocationControl controls={controls()} />
      </HeaderCollapseProvider>,
    )

    act(() => {
      document.dispatchEvent(new CustomEvent('jpc:toggle-location', { detail: {} }))
    })

    await user.click(screen.getByRole('textbox', { name: 'Your address' }))

    expect(screen.getByText('Where should distances be measured from?')).toBeInTheDocument()
  })
})

// The user, Dec 11: a phone's category page lost its "Distances from
// central Philadelphia" line; the sheet behind the pin says it instead, in
// its address box, as real text ("it should be real since that's the real
// location"), selected on a tap so typing replaces it.
function InCommunity({ start = '' }: { start?: string }) {
  const [address, setAddress] = useState(start)
  return (
    <CommunityProvider community={makeCommunity({ region: 'Philadelphia' })} communities={[]}>
      <HeaderCollapseProvider>
        <LocationControl controls={controls({ address, onAddressChange: setAddress, coords: start ? { lat: 1, lng: 1 } : null })} />
      </HeaderCollapseProvider>
    </CommunityProvider>
  )
}

describe('LocationControl — where distances are from', () => {
  it('shows the community’s centre in the box as real text, selected on a tap', async () => {
    const user = userEvent.setup()
    render(<InCommunity />)
    await user.click(screen.getByRole('button', { name: 'Set location' }))
    const box = screen.getByRole('textbox', { name: 'Your address' }) as HTMLInputElement
    expect(box).toHaveValue('Central Philadelphia')
    await user.click(box)
    expect([box.selectionStart, box.selectionEnd]).toEqual([0, 'Central Philadelphia'.length])
  })

  it('typing replaces it, and deleting back to nothing leaves the box empty', async () => {
    const user = userEvent.setup()
    render(<InCommunity />)
    await user.click(screen.getByRole('button', { name: 'Set location' }))
    const box = screen.getByRole('textbox', { name: 'Your address' })
    await user.click(box)
    await user.keyboard('5')
    expect(box).toHaveValue('5')
    await user.keyboard('{Backspace}')
    expect(box).toHaveValue('')
    expect(box).toHaveAttribute('placeholder', 'Enter your address')
  })

  it('shows an address the visitor set, not the centre', async () => {
    const user = userEvent.setup()
    render(<InCommunity start="232 S 15th St" />)
    await user.click(screen.getByRole('button', { name: '232 S 15th St' }))
    expect(screen.getByRole('textbox', { name: 'Your address' })).toHaveValue('232 S 15th St')
  })

  it('outside a community (the admin’s preview) the box is empty and asks for an address', async () => {
    const user = userEvent.setup()
    renderControl(controls())
    await user.click(screen.getByRole('button', { name: 'Set location' }))
    const box = screen.getByRole('textbox', { name: 'Your address' })
    expect(box).toHaveValue('')
    expect(box).toHaveAttribute('placeholder', 'Enter your address')
  })
})

// The user, Dec 11: tapping a listing to close the location box also
// opened the listing. The tap that closes it must do nothing else.
describe('LocationControl — the tap that closes it', () => {
  it('on a computer, closes the box and does not reach what was under it', async () => {
    const user = userEvent.setup()
    const behind = vi.fn()
    render(
      <>
        <button onClick={behind}>A listing</button>
        <HeaderCollapseProvider>
          <LocationControl controls={controls()} />
        </HeaderCollapseProvider>
      </>,
    )
    await user.click(screen.getByRole('button', { name: 'Set location' }))
    expect(screen.getByText('Where should distances be measured from?')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'A listing' }))
    expect(screen.queryByText('Where should distances be measured from?')).not.toBeInTheDocument()
    expect(behind).not.toHaveBeenCalled()
    // Only that one tap: the next one works.
    await user.click(screen.getByRole('button', { name: 'A listing' }))
    expect(behind).toHaveBeenCalledTimes(1)
  })
})

// A sheet from the bottom was tried on a phone and taken back (the user,
// Dec 11: "still janky… put it back to how it was before where it came
// from up top"): a phone gets the box from the top, like a computer, and
// its closing tap doesn't reach what's under it either.
describe('LocationControl — on a phone, the box from the top', () => {
  const desktopMatchMedia = window.matchMedia
  afterEach(() => { window.matchMedia = desktopMatchMedia })
  function asPhone() {
    window.matchMedia = ((query: string) => ({
      matches: true, media: query, onchange: null,
      addListener: () => {}, removeListener: () => {},
      addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
    })) as typeof window.matchMedia
  }

  it('opens the box with its question, not a sheet', async () => {
    asPhone()
    const user = userEvent.setup()
    renderControl(controls())
    await user.click(screen.getByRole('button', { name: 'Set location' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('Where should distances be measured from?')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Your address' })).toBeInTheDocument()
  })

  it('spans the screen under the header, not hung from the pin', async () => {
    asPhone()
    const user = userEvent.setup()
    const { container } = renderControl(controls())
    await user.click(screen.getByRole('button', { name: 'Set location' }))
    const box = screen.getByText('Where should distances be measured from?').parentElement!
    expect(container.contains(box)).toBe(false)
    expect(box.className.split(' ')).toEqual(expect.arrayContaining(['fixed', 'inset-x-3']))
    expect(box.style.top).toMatch(/px$/)
  })

  it('the tap that closes it does not reach what was under it', async () => {
    asPhone()
    const user = userEvent.setup()
    const behind = vi.fn()
    render(
      <HeaderCollapseProvider>
        <LocationControl controls={controls()} />
        <button type="button" onClick={behind}>A listing</button>
      </HeaderCollapseProvider>,
    )
    await user.click(screen.getByRole('button', { name: 'Set location' }))
    await user.click(screen.getByRole('button', { name: 'A listing' }))
    expect(screen.queryByText('Where should distances be measured from?')).not.toBeInTheDocument()
    expect(behind).not.toHaveBeenCalled()
  })
})
