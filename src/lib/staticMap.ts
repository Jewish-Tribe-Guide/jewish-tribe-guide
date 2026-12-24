// ── A picture of a place on the map: Google's Maps Static API ──────────────
// The listing's map tile (board B1, Nov 16) is one image a view, fetched
// when it scrolls into sight; there's no lookup before it, since the place's
// coordinates are already stored. Google's terms don't allow keeping the
// pictures on our side, so it is always this address.

/** The pin, in the site's blue (`--color-primary`). */
const PIN = '0x1d4ed8'

/** `zoom`: 16 shows a place's street (the listing's tile); about 13 shows
 *  a neighbourhood (an admin's default location). */
/** Google's night look, for a phone or computer set to dark (Dec 12: the
 *  live map already turns dark there; the tile was the one light picture
 *  left). Grounds near the page's dark card, roads a little lighter, water
 *  darkest, words grey. The Static API takes no colour scheme, only
 *  styles. */
const DARK_STYLES = [
  'element:geometry|color:0x242424',
  'element:labels.text.fill|color:0x9a9a9a',
  'element:labels.text.stroke|color:0x1c1c1e',
  'element:labels.icon|visibility:off',
  'feature:poi|element:geometry|color:0x2a2a2a',
  'feature:poi.park|element:geometry|color:0x23302a',
  'feature:road|element:geometry|color:0x3a3a3c',
  'feature:road|element:geometry.stroke|color:0x1c1c1e',
  'feature:road.highway|element:geometry|color:0x4a4a4c',
  'feature:transit|element:geometry|color:0x2f2f31',
  'feature:water|element:geometry|color:0x0e1626',
]

/** The pin in dark: the site's blue as dark mode lightens it. */
const DARK_PIN = '0x7aa0f0'

export function staticMapUrl(geo: { lat: number; lng: number }, key: string, size: { width: number; height: number }, zoom = 16, scheme: 'DARK' | 'LIGHT' = 'LIGHT'): string {
  const dark = scheme === 'DARK'
  const at = `${geo.lat.toFixed(6)},${geo.lng.toFixed(6)}`
  const params = new URLSearchParams({
    center: at,
    zoom: String(zoom),
    // Twice the pixels, for a phone's screen; Google's limit is 640 a side.
    size: `${Math.min(640, Math.round(size.width))}x${Math.min(640, Math.round(size.height))}`,
    scale: '2',
    markers: `color:${dark ? DARK_PIN : PIN}|${at}`,
    key,
  })
  // Without the labels of shops and museums: one sat under the tile's pill
  // on the board, and the pin is the only place it's about.
  params.append('style', 'feature:poi|element:labels|visibility:off')
  params.append('style', 'feature:transit|element:labels|visibility:off')
  if (dark) for (const style of DARK_STYLES) params.append('style', style)
  return `https://maps.googleapis.com/maps/api/staticmap?${params.toString()}`
}

/** "Food's", "Synagogues'". */
export function possessive(name: string): string {
  return /s$/i.test(name) ? `${name}’` : `${name}’s`
}
