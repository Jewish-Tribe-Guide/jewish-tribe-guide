// @vitest-environment jsdom
// The header's location pin and the Map's are one button (the user, Dec 11:
// "we're not taking the map one into account when we make changes to the
// other one"). The Map's was a copy and kept a 16px pin with an outline after
// the header's grew to 24px. This renders both and fails on any difference a
// phone would show: the button's look, the pin's size and colour, its fill.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRef } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { HeaderCollapseProvider } from '@/lib/headerVisibility'
import LocationControl, { type LocationControls } from './home/LocationControl'
import MobileMapSearch from './map/MobileMapSearch'

afterEach(() => cleanup())

const HERE = { lat: 39.95, lng: -75.16 }

function header(state: { set: boolean; tracking: boolean }) {
  const c: LocationControls = {
    address: state.set ? '1500 Walnut St' : '',
    coords: state.set ? HERE : null,
    onAddressChange: vi.fn(),
    onCoords: vi.fn(),
    tracking: state.tracking,
    geoError: null,
    geoErrorSilent: false,
    onStartTracking: vi.fn(),
    onStopTracking: vi.fn(),
  }
  const { container } = render(
    <HeaderCollapseProvider>
      <LocationControl controls={c} />
    </HeaderCollapseProvider>,
  )
  return container.querySelector('button')!
}

function map(state: { set: boolean; tracking: boolean }) {
  render(
    <MobileMapSearch
      overlayRef={() => {}}
      backTo={undefined as never}
      inputRef={createRef()}
      input=""
      setInput={() => {}}
      setSearchFocused={() => {}}
      submitSearch={() => {}}
      clearSearch={() => {}}
      nearbySheetRef={createRef()}
      locationButtonRef={createRef()}
      activeLocation={state.set ? HERE : null}
      tracking={state.tracking}
      hasOptions={false}
      dropdownShown={false}
      chips={null}
      suggestions={null}
    />,
  )
  return screen.getByRole('button', { name: /your location/ })
}

// What a phone draws: every class but the computer's own, and the pin's.
function look(button: HTMLElement) {
  const phone = (cls: string | null) => (cls ?? '').split(/\s+/).filter((c) => c && !c.startsWith('desktop:')).sort()
  const mark = button.querySelector('svg, span[aria-hidden="true"]')!
  return {
    button: phone(button.getAttribute('class')),
    mark: mark.tagName,
    markClass: phone(mark.getAttribute('class')),
    fill: mark.getAttribute('fill'),
  }
}

describe('the location button: the header and the Map draw the same one', () => {
  for (const state of [
    { set: false, tracking: false },
    { set: true, tracking: false },
    { set: false, tracking: true },
  ]) {
    it(`${state.tracking ? 'tracking' : state.set ? 'a location set' : 'no location'}`, () => {
      const a = look(header(state))
      cleanup()
      const b = look(map(state))
      expect(b).toEqual(a)
    })
  }

  it('the pin is 24px on both', () => {
    expect(look(map({ set: false, tracking: false })).markClass).toEqual(expect.arrayContaining(['h-6', 'w-6']))
  })
})
