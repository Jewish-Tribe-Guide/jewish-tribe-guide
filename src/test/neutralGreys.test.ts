import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// The public site's greys are Apple's, as WhatsApp on an iPhone has them,
// in light and dark (board neutral-greys; the user, Dec 12: "Dark mode
// still seems like it has that blueish thing", then "dark and light").
// Tailwind's slate carries 10 to 20 points of blue out of 255, which is
// what read as blueish; Apple's carry 1 to 3. So every grey the public
// site sets must be near-neutral: its channels within 8 of each other (slate's were 14 to 39).

const CSS = readFileSync('src/app/globals.css', 'utf-8')
const GREYS = ['white', 'surface', 'footer', 'ink', 'muted', ...[50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((n) => `slate-${n}`)]

/** The first `selector { … }` block after `from`, as name → value. */
function block(from: number, selector: string) {
  const start = CSS.indexOf(selector + ' {', from)
  expect(start, `${selector} block`).toBeGreaterThan(-1)
  const body = CSS.slice(start, CSS.indexOf('}', start))
  return Object.fromEntries([...body.matchAll(/--color-([a-z0-9-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]))
}

function spread(hex: string) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return Math.max(...c) - Math.min(...c)
}

describe('the public site’s greys have no blue in them', () => {
  const light = block(0, ':root:has([data-public-site])')
  const dark = block(CSS.indexOf('@media (prefers-color-scheme: dark)'), ':root:has([data-public-site])')

  it.each([['light', light], ['dark', dark]])('%s mode sets every grey, each near-neutral', (_, vars) => {
    for (const name of GREYS) {
      if (name === 'white' && vars === light) continue // a card is plain white
      if (name === 'surface' && vars === light) { expect(vars.surface ?? CSS.match(/--color-surface: (#fff)/)?.[1]).toBeTruthy(); continue }
      expect(vars[name], `--color-${name}`).toMatch(/^#[0-9a-f]{6}$/i)
      expect(spread(vars[name]), `--color-${name} ${vars[name]}`).toBeLessThanOrEqual(8)
    }
  })

  it('dark mode starts from a black page, a card one step up', () => {
    expect(dark.surface).toBe('#000000')
    expect(dark.white).toBe('#1c1c1e')
  })
})
