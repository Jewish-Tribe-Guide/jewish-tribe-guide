'use client'

import { useEffect, useState } from 'react'

/** How to show a picture whole in a square tile (a logo on Activity).
 *
 *  Uploaded pictures are cropped to a square, so a wide logo arrives with
 *  its own plain margin baked in: Charlie's black strip came with white
 *  bands above and below, which sat on the dark page as a white tile (the
 *  user, Dec 12: "white fill in what isn't filled in"). So the margin is
 *  trimmed (`box`, fractions of the picture), and the tile is filled with
 *  the colour the trimmed picture's own edges agree on (`fill`): black for
 *  Charlie. A logo whose edges don't agree (red words on white) keeps the
 *  margin's colour; a photo, or anything see-through, is left as it was
 *  (null), on the tile's white. */
export type PictureFit = {
  /** `ratio` is the trimmed region's width over its height. */
  box: { x: number; y: number; w: number; h: number; ratio: number } | null
  fill: string | null
}

type Rgb = [number, number, number]

/** The colour the rim of the region agrees on, or null: all four sides, or
 *  only its top and bottom rows, or only its left and right columns. */
function rimColor(
  data: ArrayLike<number>, width: number, x0: number, y0: number, x1: number, y1: number,
  sides: 'all' | 'rows' | 'cols' = 'all',
): Rgb | null {
  const pixels: Rgb[] = []
  let clear = 0
  const take = (x: number, y: number) => {
    const i = (y * width + x) * 4
    if (data[i + 3] < 250) clear++
    else pixels.push([data[i], data[i + 1], data[i + 2]])
  }
  if (sides !== 'cols') for (let x = x0; x <= x1; x++) { take(x, y0); take(x, y1) }
  if (sides !== 'rows') for (let y = y0 + 1; y < y1; y++) { take(x0, y); take(x1, y) }
  if (!pixels.length || clear > (pixels.length + clear) * 0.1) return null
  const mean = [0, 1, 2].map((c) => pixels.reduce((s, p) => s + p[c], 0) / pixels.length) as Rgb
  const near = pixels.filter((p) => dist(p, mean) <= 24).length
  return near >= pixels.length * 0.95 ? mean : null
}

const dist = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const css = (c: Rgb) => `rgb(${c.map(Math.round).join(', ')})`

/** Margins thinner than this (a fraction of the side) are left alone. */
const MIN_MARGIN = 0.04

export function fitPicture(data: ArrayLike<number>, width: number, height: number): PictureFit | null {
  if (width < 4 || height < 4) return null
  // A wide logo cropped square is banded above and below only, so the band
  // colour is what the top and bottom rows agree on (or, for a tall one,
  // the side columns).
  const rim = (sides: 'all' | 'rows' | 'cols') => rimColor(data, width, 0, 0, width - 1, height - 1, sides)
  const margin = rim('all') ?? rim('rows') ?? rim('cols')
  if (!margin) return null

  // The smallest box holding everything that isn't the margin's colour.
  let left = width, right = -1, top = height, bottom = -1
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (dist([data[i], data[i + 1], data[i + 2]], margin) > 40) {
        if (x < left) left = x
        if (x > right) right = x
        if (y < top) top = y
        if (y > bottom) bottom = y
      }
    }
  if (right < 0) return { box: null, fill: css(margin) } // all one colour

  const trims =
    left / width >= MIN_MARGIN || (width - 1 - right) / width >= MIN_MARGIN ||
    top / height >= MIN_MARGIN || (height - 1 - bottom) / height >= MIN_MARGIN
  if (!trims) return { box: null, fill: css(margin) }

  // Read the trimmed picture's edge a little inside it: the row where it
  // meets the band is a blend of the two (a JPEG's, a resize's).
  const inset = Math.max(1, Math.round(Math.min(width, height) * 0.02))
  const [l, t, r, b] = [left + inset, top + inset, right - inset, bottom - inset]
  let inner = r - l >= 2 && b - t >= 2 ? rimColor(data, width, l, t, r, b) : null
  // Only a picture that's square to its corners is filled out to the tile
  // in its own colour. A badge with round corners (ALDI's) sits on the
  // band's colour, or the tile would look like one big badge.
  if (inner) {
    const c = inner
    const corner = (x: number, y: number) => {
      const i = (y * width + x) * 4
      return dist([data[i], data[i + 1], data[i + 2]], c) <= 40
    }
    if (![corner(l, t), corner(r, t), corner(l, b), corner(r, b)].every(Boolean)) inner = null
  }
  return {
    box: { x: left / width, y: top / height, w: (right - left + 1) / width, h: (bottom - top + 1) / height, ratio: (right - left + 1) / (bottom - top + 1) },
    fill: css(inner ?? margin),
  }
}

const found = new Map<string, PictureFit | null>()

/** Reads how to fit `url` in the browser, once per picture. A host that
 *  doesn't allow reading its pixels (no CORS) or a failed load leaves it
 *  null: the picture shows as it always did. */
export function usePictureFit(url: string | null): PictureFit | null {
  const [fit, setFit] = useState<{ url: string; value: PictureFit | null } | null>(null)
  useEffect(() => {
    if (!url || found.has(url)) return
    let live = true
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      let value: PictureFit | null = null
      try {
        const scale = Math.min(1, 128 / Math.max(img.naturalWidth, img.naturalHeight))
        const w = Math.max(4, Math.round(img.naturalWidth * scale))
        const h = Math.max(4, Math.round(img.naturalHeight * scale))
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h)
          value = fitPicture(ctx.getImageData(0, 0, w, h).data, w, h)
        }
      } catch {
        value = null // a host that doesn't allow reading its pixels
      }
      found.set(url, value)
      if (live) setFit({ url, value })
    }
    img.onerror = () => {
      found.set(url, null)
    }
    img.src = url
    return () => {
      live = false
    }
  }, [url])
  if (!url) return null
  return fit?.url === url ? fit.value : found.get(url) ?? null
}
