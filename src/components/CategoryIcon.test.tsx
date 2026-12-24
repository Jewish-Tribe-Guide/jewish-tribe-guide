// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import CategoryIcon from './CategoryIcon'
import type { PictureFit } from '@/lib/pictureEdge'

const fit = vi.hoisted(() => ({ value: null as PictureFit | null, asked: [] as (string | null)[] }))
vi.mock('@/lib/pictureEdge', () => ({
  usePictureFit: (url: string | null) => {
    fit.asked.push(url)
    return fit.value
  },
}))

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  fit.value = null
  fit.asked = []
})

const PHOTO = 'https://abcdefg.supabase.co/storage/v1/object/public/site-assets/listing-photo/p.jpeg'
const img = (c: HTMLElement) => c.querySelector('img')!

// A listing's photo is stored at up to 640px and shown as a 40px avatar in
// every row of every list. It used to be downloaded whole each time (the
// Vercel optimizer is off for uploads); it now asks Supabase Storage for a
// small crop instead — 13.5 KB down to 1.5 KB on a real photo.
describe('CategoryIcon with an uploaded photo', () => {
  it('requests a small Storage-made copy at 2x its size, not the original', () => {
    const { container } = render(<CategoryIcon icon="🛒" color="#123456" iconImageUrl={PHOTO} sizePx={40} />)

    const src = new URL(img(container).getAttribute('src')!)
    expect(src.pathname).toContain('/storage/v1/render/image/public/')
    expect(src.searchParams.get('width')).toBe('80')
  })

  it('falls back to the original photo if the thumbnail fails to load', () => {
    const { container } = render(<CategoryIcon icon="🛒" color="#123456" iconImageUrl={PHOTO} sizePx={40} />)
    expect(img(container).getAttribute('src')).toContain('/render/image/')

    // A project without Storage transformations answers 400.
    fireEvent.error(img(container))

    expect(img(container).getAttribute('src')).toContain('/object/public/')
  })

  it('leaves photos on other hosts exactly as before', () => {
    const { container } = render(
      <CategoryIcon icon="🛒" color="#123456" iconImageUrl="https://images.unsplash.com/photo-1?w=400" sizePx={40} />,
    )
    expect(img(container).getAttribute('src')).not.toContain('supabase')
  })

  it('serves the original when thumbnails are switched off', () => {
    vi.stubEnv('NEXT_PUBLIC_STORAGE_THUMBNAILS_DISABLED', '1')
    const { container } = render(<CategoryIcon icon="🛒" color="#123456" iconImageUrl={PHOTO} sizePx={40} />)
    expect(img(container).getAttribute('src')).toContain('/object/public/')
  })

  it('shows no image at all when there is no photo', () => {
    const { container } = render(<CategoryIcon icon="🛒" color="#123456" />)
    expect(container.querySelector('img')).toBeNull()
  })
})

// A category's icon isn't set any more (the user, Nov 11): the site draws
// its kind's line icon, and one with none of its own gets the plain one. Its
// emoji used to show there instead.
describe('CategoryIcon with no photo', () => {
  it('draws a line icon for a category with no icon of its own, never its emoji', () => {
    const { container } = render(<CategoryIcon icon="📋" categoryId="sukkahs" color="#123456" />)
    expect(container.querySelector('svg')).not.toBeNull()
    expect(container.textContent).not.toContain('📋')
  })

  it('draws the plain line icon with no category at all', () => {
    const { container } = render(<CategoryIcon icon="📍" color="#123456" />)
    expect(container.querySelector('svg')).not.toBeNull()
    expect(container.textContent).not.toContain('📍')
  })
})

// Dec 12: a wide black logo on Activity sat in a white tile, banded white
// above and below, because uploads are cropped square with the margin baked
// in. The margin is trimmed and the tile takes the picture's own edge colour.
describe('CategoryIcon showing a picture whole', () => {
  const whole = (p: object = {}) =>
    render(<CategoryIcon icon="" color="#123456" iconImageUrl={PHOTO} wholePicture shape="square" sizePx={44} {...p} />)
  const tile = (c: HTMLElement) => c.querySelector('[data-whole-picture]') as HTMLElement

  it('fills the tile with the trimmed picture’s colour and shows only the picture', () => {
    // Charlie's strip: full width, from 24% to 77% down.
    fit.value = { box: { x: 0, y: 0.24, w: 1, h: 0.53, ratio: 1 / 0.53 }, fill: 'rgb(0, 0, 0)' }
    const { container } = whole()
    expect(tile(container).style.backgroundColor).toBe('rgb(0, 0, 0)')
    const frame = container.querySelector('[data-trimmed-picture] > span') as HTMLElement
    expect(parseFloat(frame.style.aspectRatio)).toBeCloseTo(1 / 0.53, 3)
    const style = img(container).style
    expect(parseFloat(style.height)).toBeCloseTo(100 / 0.53, 3)
    expect(parseFloat(style.top)).toBeCloseTo(-(0.24 / 0.53) * 100, 3)
    expect(style.width).toBe('100%')
  })

  it('stays white, untrimmed, when the picture gives no fit', () => {
    const { container } = whole()
    expect(tile(container).style.backgroundColor).toBe('rgb(255, 255, 255)')
    expect(container.querySelector('[data-trimmed-picture]')).toBeNull()
  })

  it('reads the picture it shows, and only for a whole picture', () => {
    whole()
    expect(fit.asked.at(-1)).toContain('/render/image/')
    fit.asked = []
    render(<CategoryIcon icon="" color="#123456" iconImageUrl={PHOTO} />)
    expect(fit.asked.every((u) => u === null)).toBe(true)
  })
})

// A listing's own big circle (Dec 12, the WhatsApp-style top): initials
// kept at a row's 13px sat tiny in the middle of a 112px circle.
describe('initials in proportion', () => {
  it('a big circle has big initials, a row’s keeps its own', () => {
    const big = render(<CategoryIcon icon="" color="#123456" initials="KI" sizePx={112} />)
    expect((big.getByText('KI') as HTMLElement).style.fontSize).toBe('36px')
    cleanup()
    const row = render(<CategoryIcon icon="" color="#123456" initials="KI" sizePx={40} />)
    expect((row.getByText('KI') as HTMLElement).style.fontSize).toBe('')
  })
})

// Board category-colour-dec13, 2 (the user, Dec 13): an icon with no picture
// is the home's circle, a pale and a deep shade of the colour, with no ring;
// a picture keeps its ring, which is what survives a white logo.
describe('CategoryIcon’s colour', () => {
  const circle = (c: HTMLElement) => c.firstElementChild as HTMLElement

  it('draws an icon with no picture in the home’s circle shades, with no ring', () => {
    const { container } = render(<CategoryIcon icon="" categoryId="restaurant" color="#076c64" />)
    expect(circle(container)).toHaveClass('category-circle')
    expect(circle(container).style.getPropertyValue('--circle-pale')).toBe('#a0f1e7')
    expect(circle(container).style.getPropertyValue('--circle-deep')).toBe('#00504a')
    expect(circle(container).style.boxShadow).toBe('')
  })

  it('draws initials in the circle’s deep shade, not a colour of their own', () => {
    const { getByText } = render(<CategoryIcon icon="" color="#076c64" initials="KI" />)
    expect((getByText('KI') as HTMLElement).style.color).toBe('')
  })

  it('keeps the ring round a picture', () => {
    const { container } = render(<CategoryIcon icon="" color="#076c64" iconImageUrl={PHOTO} />)
    expect(circle(container)).not.toHaveClass('category-circle')
    expect(circle(container).style.boxShadow).not.toBe('')
  })
})
