import { describe, expect, it } from 'vitest'
import { haversineMiles } from '@/lib/geo'
import { markerZIndex, pinHaloStyle, pointsWithinZoomRadius, markerNudge, resolveSelectionZoom, shouldLeaveToSelection, SELECTED_Z_BOOST, USER_PULSE_STYLE, userDot, type MapPoint } from './ResourceMap'

function point(overrides: Partial<MapPoint> = {}): MapPoint {
  return { id: 'p1', lat: 40, lng: -75, name: 'Test Place', color: '#000', ...overrides }
}

// Pure-function coverage for the admin's map zoom radius (site_settings.
// map_zoom_radius_miles) — the piece that decides which points count toward
// the map's automatic "fit everything" framing. The actual fitBounds calls
// that consume this live inside a real google.maps.Map effect, which (like
// the rest of ResourceMap.tsx) isn't unit-testable without the real SDK —
// see ResourceMapView.test.tsx's own note on mocking ResourceMap wholesale
// for that reason. This is the one piece of that logic worth pulling out and
// testing directly.

const CENTER = { lat: 40, lng: -75 }
// Roughly 1 mile north of CENTER (1 degree of latitude ≈ 69 miles).
const NEAR = { lat: 40 + 1 / 69, lng: -75 }
// Roughly 50 miles north of CENTER — a stand-in for a delivery-only listing
// far outside town.
const FAR = { lat: 40 + 50 / 69, lng: -75 }

describe('pointsWithinZoomRadius', () => {
  it('returns every point unchanged when no radius is configured (null)', () => {
    expect(pointsWithinZoomRadius([NEAR, FAR], CENTER, null)).toEqual([NEAR, FAR])
  })

  it('returns every point unchanged when the radius is undefined (not yet migrated/configured)', () => {
    expect(pointsWithinZoomRadius([NEAR, FAR], CENTER, undefined)).toEqual([NEAR, FAR])
  })

  it('excludes a point farther than the configured radius from the anchor', () => {
    expect(pointsWithinZoomRadius([NEAR, FAR], CENTER, 10)).toEqual([NEAR])
  })

  it('includes a point exactly at the radius boundary (<=, not <)', () => {
    const exactDistance = haversineMiles(CENTER, NEAR)
    expect(pointsWithinZoomRadius([NEAR], CENTER, exactDistance)).toEqual([NEAR])
  })

  it('returns an empty array when every point is outside the radius', () => {
    expect(pointsWithinZoomRadius([FAR], CENTER, 1)).toEqual([])
  })

  it('returns an empty array unchanged when given no points', () => {
    expect(pointsWithinZoomRadius([], CENTER, 10)).toEqual([])
  })
})

// AdvancedMarkerElement's own default stacking (screen position, recomputed
// every zoom frame — see markerZIndex's own doc comment) has no stable
// ordering for two markers close enough together to project to nearly the
// same screen Y: which one rounds "in front" can flip frame to frame,
// visible live as the pair swapping which is on top mid-zoom. markerZIndex
// exists to make that deterministic instead.
describe('markerZIndex', () => {
  it('is deterministic — the same point/selection always yields the same value', () => {
    const p = point({ lat: 40.123456 })
    expect(markerZIndex(p, false)).toBe(markerZIndex(p, false))
  })

  it('gives a more-southern point a higher (more "in front") value than a more-northern one', () => {
    const south = point({ lat: 39 })
    const north = point({ lat: 41 })
    expect(markerZIndex(south, false)).toBeGreaterThan(markerZIndex(north, false))
  })

  it('never depends on anything but latitude and selection — same lat, same value regardless of id/lng/name', () => {
    const a = point({ id: 'a', lat: 40, lng: -75, name: 'A' })
    const b = point({ id: 'b', lat: 40, lng: -73, name: 'B' })
    expect(markerZIndex(a, false)).toBe(markerZIndex(b, false))
  })

  it('boosts a selected point above an unselected neighbor regardless of latitude', () => {
    // The selected point is further NORTH — without the boost it would rank
    // BELOW its southern, unselected neighbor; the boost must overcome that.
    const selectedNorth = point({ id: 'sel', lat: 45 })
    const unselectedSouth = point({ id: 'other', lat: 30 })
    expect(markerZIndex(selectedNorth, true)).toBeGreaterThan(markerZIndex(unselectedSouth, false))
  })

  it('applies exactly SELECTED_Z_BOOST on top of the unselected value for the same point', () => {
    const p = point({ lat: 40 })
    expect(markerZIndex(p, true) - markerZIndex(p, false)).toBe(SELECTED_Z_BOOST)
  })
})

// Picking a listing from the sidebar/sheet list is supposed to visibly "take
// you there" on the map. With a location set and the pick far away, that
// already forced a zoom-in — but with NO location set at all, the old code
// left the zoom untouched unconditionally, so at a city-wide zoom the pan to
// center the pin was only a few screen-pixels: geometrically correct, but
// indistinguishable from nothing happening. Spotted comparing this branch
// against prod, where the same gap exists.
describe('resolveSelectionZoom', () => {
  it('always zooms in for a pick far from the visitor\'s own location', () => {
    expect(resolveSelectionZoom(true, true, 18)).toBe(15)
  })

  it('zooms in when there is no location set and the current zoom is too far out to show a real pan', () => {
    expect(resolveSelectionZoom(false, false, 11)).toBe(15)
  })

  it('leaves the zoom alone with no location set if already zoomed in close enough to see the pan', () => {
    expect(resolveSelectionZoom(false, false, 16)).toBeNull()
  })

  it('leaves the zoom alone for a nearby pick with a location set', () => {
    expect(resolveSelectionZoom(true, false, 11)).toBeNull()
  })
})

describe('the looping rings without their animation', () => {
  // Reduce Motion (globals.css) runs each animation once for 0.01ms, then the
  // element is drawn in its base style. That base must be nothing at all.
  const base = (css: string) => {
    const decls = Object.fromEntries(css.split(';').map((d) => d.split(':').map((x) => x.trim()) as [string, string]))
    return decls.opacity
  }

  it('the selected pin’s halo is invisible', () => {
    expect(base(pinHaloStyle('#be185d'))).toBe('0')
  })

  it('the visitor’s own dot’s pulse is invisible', () => {
    expect(base(USER_PULSE_STYLE)).toBe('0')
  })
})

// A map link to one place (?place=, a listing's map) opened on the whole
// city: fitting every pin started in the same moment as the place's own
// framing and won (Nov 16). The camera calls need the real SDK, and Google
// refuses the key on CI's localhost, so the rule is pinned here and the
// camera was checked by eye.
describe('shouldLeaveToSelection', () => {
  const pins = [point({ id: 'a' }), point({ id: 'b' })]
  it('stands aside when the picked place is among the pins', () => {
    expect(shouldLeaveToSelection(pins, 'b')).toBe(true)
  })
  it('fits every pin when nothing is picked, or the pick isn’t among them', () => {
    expect(shouldLeaveToSelection(pins, null)).toBe(false)
    expect(shouldLeaveToSelection(pins, undefined)).toBe(false)
    expect(shouldLeaveToSelection(pins, 'gone')).toBe(false)
  })
})

describe('markerNudge', () => {
  it('moves the map by how far the pin sits from the strip’s middle', () => {
    expect(markerNudge({ top: 300, height: 40, width: 30 }, 251)).toBe(69)
  })
  it('leaves a pin not drawn yet where the camera put it', () => {
    // Read as the map's top corner, it moved the map 251px the wrong way.
    expect(markerNudge({ top: 0, height: 0, width: 0 }, 251)).toBeNull()
  })
})

describe('userDot: the map’s dot is where distances are from (Dec 11)', () => {
  const centre = { lat: 39.95, lng: -75.165 }
  it('sits at the community’s centre when nothing is set, and says so', () => {
    expect(userDot(null, null, centre, 'Philadelphia')).toEqual({ position: centre, label: 'Central Philadelphia · distances from here', set: false })
    expect(userDot(undefined, undefined, centre, 'Philadelphia').position).toBe(centre)
  })
  it('names a typed address rather than “You are here”', () => {
    const here = { lat: 39.9, lng: -75.2 }
    expect(userDot(here, '1324 Arch St', centre, 'Philadelphia')).toEqual({ position: here, label: '1324 Arch St', set: true })
    expect(userDot(here, here, centre, 'Philadelphia').label).toBe('Your location')
    expect(userDot(here, '  ', centre, 'Philadelphia').label).toBe('Your location')
  })
})
