// ─────────────────────────────────────────────────────────────────────────────
// The phone header draws the community's logo bare, with no tile behind it
// (the user, Dec 11, board phone-layout-7: "Build it, bare bell"). Logos are
// usually uploaded on a white square, and a white square on the header's grey,
// or under its frosted glass once scrolled, shows as a square (take 6).
//
// So the white around the artwork is made see-through here: everything
// near-white that touches the edge of the image, and nothing inside the
// artwork (Philly's P is white and stays white, because the bell's outline
// closes it off). Edge pixels between the white and the artwork are made
// part see-through, with the white taken back out of their colour, so the
// outline isn't fringed in white on the grey.
//
// Only a white or near-white background is removed. A logo on a coloured
// square keeps its square: that colour is part of its design. A logo that
// is already see-through comes out as it went in.
// ─────────────────────────────────────────────────────────────────────────────

/** How far from white (the largest of the three channels' gaps) still counts
 *  as background. */
const BACKGROUND = 24
/** Past this, a pixel on the background's edge is artwork, fully opaque. */
const ARTWORK = 140
/** A corner lighter than this on every channel is a white background. */
const WHITE_CORNER = 235

/** Makes the white around a logo see-through. `rgba` is width × height × 4
 *  bytes, changed in place and returned. */
export function cutOutWhite(rgba: Uint8Array, width: number, height: number): Uint8Array {
  const at = (x: number, y: number) => (y * width + x) * 4
  const opaqueWhite = (i: number) => rgba[i + 3] > 200 && rgba[i] >= WHITE_CORNER && rgba[i + 1] >= WHITE_CORNER && rgba[i + 2] >= WHITE_CORNER
  const corners = [at(0, 0), at(width - 1, 0), at(0, height - 1), at(width - 1, height - 1)]
  if (!corners.some(opaqueWhite)) return rgba

  const gap = (i: number) => Math.max(255 - rgba[i], 255 - rgba[i + 1], 255 - rgba[i + 2])
  const seen = new Uint8Array(width * height)
  const stack: number[] = []
  const push = (x: number, y: number) => {
    const p = y * width + x
    if (seen[p]) return
    seen[p] = 1
    stack.push(p)
  }
  for (let x = 0; x < width; x++) {
    push(x, 0)
    push(x, height - 1)
  }
  for (let y = 0; y < height; y++) {
    push(0, y)
    push(width - 1, y)
  }

  while (stack.length) {
    const p = stack.pop()!
    const i = p * 4
    const d = gap(i)
    if (d <= BACKGROUND) {
      rgba[i + 3] = 0
      const x = p % width
      const y = (p - x) / width
      if (x > 0) push(x - 1, y)
      if (x < width - 1) push(x + 1, y)
      if (y > 0) push(x, y - 1)
      if (y < height - 1) push(x, y + 1)
    } else if (d < ARTWORK) {
      // The outline's soft edge: part see-through, and the white it was
      // blended with taken out, so it reads as the artwork's own colour.
      const a = (d - BACKGROUND) / (ARTWORK - BACKGROUND)
      for (let c = 0; c < 3; c++) rgba[i + c] = Math.max(0, Math.min(255, Math.round((rgba[i + c] - (1 - a) * 255) / a)))
      rgba[i + 3] = Math.round(rgba[i + 3] * a)
    }
  }
  return rgba
}
