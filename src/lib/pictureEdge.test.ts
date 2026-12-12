import { describe, expect, it } from 'vitest'
import { fitPicture } from './pictureEdge'

type Rgba = [number, number, number, number]
const WHITE: Rgba = [255, 255, 255, 255]
const BLACK: Rgba = [0, 0, 0, 255]
const RED: Rgba = [220, 40, 40, 255]

/** A size×size picture, each pixel from `at`. */
function picture(size: number, at: (x: number, y: number) => Rgba) {
  const data = new Uint8ClampedArray(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) data.set(at(x, y), (y * size + x) * 4)
  return data
}

describe('fitPicture', () => {
  it('trims white bands off a wide black strip and fills with black (Charlie)', () => {
    const fit = fitPicture(picture(100, (_x, y) => (y >= 25 && y < 75 ? BLACK : WHITE)), 100, 100)
    expect(fit?.fill).toBe('rgb(0, 0, 0)')
    expect(fit?.box).toEqual({ x: 0, y: 0.25, w: 1, h: 0.5, ratio: 2 })
  })

  it('trims a word logo on white and keeps white', () => {
    // Red letters, white between them: the trimmed edges don't agree.
    const fit = fitPicture(picture(100, (x, y) => (x >= 20 && x < 80 && y >= 40 && y < 60 && x % 6 < 3 ? RED : WHITE)), 100, 100)
    expect(fit?.fill).toBe('rgb(255, 255, 255)')
    expect(fit?.box?.x).toBeCloseTo(0.2)
    expect(fit?.box?.y).toBeCloseTo(0.4)
  })

  it('keeps the band’s colour for a badge with round corners (ALDI)', () => {
    const inBadge = (x: number, y: number) => {
      if (x < 20 || x >= 80 || y < 10 || y >= 90) return false
      const cx = x < 30 ? 30 : x > 69 ? 69 : x, cy = y < 20 ? 20 : y > 79 ? 79 : y
      return Math.hypot(x - cx, y - cy) <= 10
    }
    const fit = fitPicture(picture(100, (x, y) => (inBadge(x, y) ? BLACK : WHITE)), 100, 100)
    expect(fit?.box).not.toBeNull()
    expect(fit?.fill).toBe('rgb(255, 255, 255)')
  })

  it('leaves a picture with only a hairline margin untrimmed', () => {
    const fit = fitPicture(picture(100, (x, y) => (x >= 2 && x < 98 && y >= 2 && y < 98 ? BLACK : WHITE)), 100, 100)
    expect(fit).toEqual({ box: null, fill: 'rgb(255, 255, 255)' })
  })

  it('leaves a photo alone: edges that don’t agree', () => {
    const fit = fitPicture(picture(100, (x, y) => [(x * 37) % 256, (y * 53) % 256, ((x + y) * 11) % 256, 255]), 100, 100)
    expect(fit).toBeNull()
  })

  it('leaves a see-through picture alone', () => {
    const fit = fitPicture(picture(100, (x, y) => (x >= 30 && x < 70 && y >= 30 && y < 70 ? BLACK : [0, 0, 0, 0])), 100, 100)
    expect(fit).toBeNull()
  })
})
