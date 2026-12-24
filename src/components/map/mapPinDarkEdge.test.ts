import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// The dark Map's pins once had a white halo (three white drop-shadows) on
// top of Google's own white border, which made every pin look light and
// glowing beside the home's circles. The user chose no halo, the same as
// light mode (board map-halo-dec13, C). Read from the stylesheet: a real
// browser can't check it in CI, where Google refuses the Maps key on
// localhost and no pin is drawn.
const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8')
const pinRules = [...css.matchAll(/([^{}]*\[data-map-pin\][^{}]*)\{([^}]*)\}/g)].map((m) => ({ selector: m[1].trim(), body: m[2] }))

describe('the dark Map’s pins', () => {
  it('have a stylesheet rule to check', () => {
    expect(pinRules.length).toBeGreaterThan(0)
  })

  it('get no white halo', () => {
    for (const r of pinRules) expect(r.body, r.selector).not.toMatch(/#fff\b|#ffffff\b|white|rgb\(255/i)
  })

  it('keep the soft dark shadow', () => {
    expect(pinRules.some((r) => /drop-shadow\([^)]*rgb\(0 0 0/.test(r.body))).toBe(true)
  })
})
