import type { CSSProperties } from 'react'

// ── A category's circle on the home (board home-colour-dec13b, C; the user,
// Dec 13: "Yes, build C") ───────────────────────────────────────────────
// The category's colour as a pale and a deep shade of the same hue, from
// Google's Material colour tool (material-color-utilities, tones 90 and 30).
// Light mode: the pale one is the circle, the deep one the icon. Dark mode
// swaps them (globals.css, .category-circle), so the circle is still clearly
// its colour on black. Fading the pin colour itself over the page, as the
// first board did, went muddy in dark mode.
//
// A table, not the tool: the tool is about 14 KB a phone would download for
// twenty colours that never change. Every colour a category can have is one
// of PALETTE's (categoryColor.ts) or the slate fallback;
// categoryCircle.test.ts works each out again with the tool and fails if
// one is missing or differs. A colour stored some other way (the API takes
// any hex) gets an approximation mixed in CSS.

/** [pale, deep] for each colour, lowercase. */
export const CIRCLE_SHADES: Readonly<Record<string, readonly [string, string]>> = {
  '#2657bf': ['#dae2ff', '#003fa3'],
  '#2c8c47': ['#98f8a6', '#005321'],
  '#7a36bf': ['#efdbff', '#6419a9'],
  '#c55526': ['#ffdbcf', '#802a00'],
  '#257d96': ['#b6ebff', '#004e60'],
  '#b63167': ['#ffd9e2', '#8c0848'],
  '#ad7c29': ['#ffddb0', '#614000'],
  '#423fb8': ['#e2dfff', '#3733ae'],
  '#267e75': ['#9ff1e6', '#005049'],
  '#5d8d28': ['#bcf381', '#2c5000'],
  '#a11956': ['#ffd9e2', '#8e0148'],
  '#9a6a0d': ['#ffddaf', '#614000'],
  '#352ba4': ['#e3dfff', '#3c33ab'],
  '#076c64': ['#a0f1e7', '#00504a'],
  '#4c7b0d': ['#bbf37b', '#2e4f00'],
  '#1544ab': ['#dbe1ff', '#093ea5'],
  '#117a36': ['#97f8a4', '#005320'],
  '#691fab': ['#f0dbff', '#6519a7'],
  '#b1420c': ['#ffdbce', '#802a00'],
  '#056b84': ['#b7eaff', '#004e61'],
  '#64748b': ['#d3e4fe', '#38485d'],
}

/** The circle's two shades as CSS variables, for an element with the
 *  `category-circle` class. */
export function categoryCircleStyle(color: string): CSSProperties {
  const shades = CIRCLE_SHADES[color.trim().toLowerCase()]
  const [pale, deep] = shades ?? [`color-mix(in oklab, ${color} 20%, #fff)`, `color-mix(in oklab, ${color} 70%, #000)`]
  return { '--circle-pale': pale, '--circle-deep': deep } as CSSProperties
}
