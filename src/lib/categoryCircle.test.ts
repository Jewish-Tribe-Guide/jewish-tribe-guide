import { describe, expect, it } from 'vitest'
import { argbFromHex, hexFromArgb, TonalPalette } from '@material/material-color-utilities'
import { PIN_COLORS } from './categoryColor'
import { CIRCLE_SHADES, categoryCircleStyle } from './categoryCircle'

// The table stands in for Google's colour tool, so the tool checks it.
describe('categoryCircle', () => {
  const colours = [...PIN_COLORS, '#64748b']

  it.each(colours)('%s has the pale and deep shade Material gives it', (hex) => {
    const p = TonalPalette.fromInt(argbFromHex(hex))
    expect(CIRCLE_SHADES[hex]).toEqual([hexFromArgb(p.tone(90)), hexFromArgb(p.tone(30))])
  })

  it('covers every colour a category can be given, and nothing else', () => {
    expect(Object.keys(CIRCLE_SHADES).sort()).toEqual([...colours].sort())
  })

  it('sets both shades, whatever the case of the stored colour', () => {
    expect(categoryCircleStyle('#257D96')).toEqual({ '--circle-pale': '#b6ebff', '--circle-deep': '#004e60' })
  })

  it('mixes an approximation for a colour outside the palette', () => {
    const style = categoryCircleStyle('#123456') as Record<string, string>
    expect(style['--circle-pale']).toContain('#123456')
    expect(style['--circle-deep']).toContain('#123456')
  })
})
