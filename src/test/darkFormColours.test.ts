import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Dark mode, Dec 12 (the user: "tell us… typing letters look weird on dark
// mode", "adding by hand doesn't look great in dark mode").
const read = (p: string) => readFileSync(p, 'utf8')

describe('Tell us and Add by hand in dark mode', () => {
  // A colour written as hex never changes with the theme: Tell us's typed
  // words were navy #13243a on a near-black box.
  it.each(['src/components/TellUsSheet.tsx', 'src/components/intake/AddressInput.tsx'])('%s names theme colours, not hex', (file) => {
    expect(read(file).match(/\b(?:text|bg|border|placeholder:text)-\[#[0-9a-fA-F]{3,8}\]/g)).toBeNull()
  })

  // The reset that keeps a blue button's light colours caught a disabled
  // one too, so Next showed as a pale pill with white words.
  it('lets a disabled button with its own grey keep it', () => {
    const css = read('src/app/globals.css')
    expect(css).toContain("[class~='bg-primary']:not(:disabled[class*='disabled:bg-']),")
    expect(css).toContain("[class~='text-white']:not(:disabled[class*='disabled:text-']),")
  })
})
