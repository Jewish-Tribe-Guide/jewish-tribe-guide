import { describe, expect, it } from 'vitest'
import { cutOutWhite } from './logoCutout'

// A 7×7 logo: white all round, a navy ring, white inside the ring (Philly's
// P is white inside the bell's outline), and one pale edge pixel.
const NAVY = [16, 42, 92, 255]
const WHITE = [255, 255, 255, 255]

function logo(background = WHITE): { px: Uint8Array; w: number; h: number; at: (x: number, y: number) => number[] } {
  const w = 7
  const h = 7
  const px = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const ring = x >= 1 && x <= 5 && y >= 1 && y <= 5 && !(x >= 2 && x <= 4 && y >= 2 && y <= 4)
      px.set(ring ? NAVY : x >= 2 && x <= 4 && y >= 2 && y <= 4 ? WHITE : background, (y * w + x) * 4)
    }
  return { px, w, h, at: (x, y) => Array.from(px.slice((y * w + x) * 4, (y * w + x) * 4 + 4)) }
}

describe('cutOutWhite', () => {
  it('makes the white around the artwork see-through and keeps the white inside it', () => {
    const { px, w, h, at } = logo()
    cutOutWhite(px, w, h)
    expect(at(0, 0)[3]).toBe(0)
    expect(at(6, 3)[3]).toBe(0)
    expect(at(1, 1)).toEqual(NAVY)
    expect(at(3, 3)).toEqual(WHITE)
  })

  it('makes a pale edge pixel part see-through, with the white taken out of it', () => {
    const { px, w, h, at } = logo()
    // Half navy, half white, where the ring meets the background.
    px.set([136, 149, 174, 255], (3 * w + 0) * 4)
    cutOutWhite(px, w, h)
    const [r, g, b, a] = at(0, 3)
    expect(a).toBeGreaterThan(0)
    expect(a).toBeLessThan(255)
    // Darker than it was: the white it was blended with is gone.
    expect(r).toBeLessThan(136)
    expect(b).toBeLessThan(174)
    expect(g).toBeLessThan(149)
  })

  it('leaves a logo on a pale coloured square as it is', () => {
    const cream = [250, 235, 180, 255]
    const { px, w, h } = logo(cream)
    const before = px.slice()
    cutOutWhite(px, w, h)
    expect(px).toEqual(before)
  })

  it('leaves a logo that is already see-through as it is', () => {
    const { px, w, h } = logo([255, 255, 255, 0])
    const before = px.slice()
    cutOutWhite(px, w, h)
    expect(px).toEqual(before)
  })
})
