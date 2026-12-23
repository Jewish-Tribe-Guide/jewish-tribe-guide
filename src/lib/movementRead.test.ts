import { describe, expect, it } from 'vitest'
import { movementMessages, tidyMovement } from './movementRead'

const ask = {
  name: 'Ohr Chaim',
  address: '12 Main St',
  denoms: ['Orthodox', 'Conservative', 'Reform', 'Other'],
  nusachs: [],
  parts: ['Ohr Chaim is an Orthodox congregation founded in 1954.\nWe daven Nusach Ashkenaz.', 'We are affiliated with the United Synagogue of Conservative Judaism.'],
}

describe('tidyMovement', () => {
  it('keeps an answer that is one of the choices, on words that are on the site', () => {
    const r = tidyMovement({ denomination: 'Orthodox', denomination_quote: 'an Orthodox congregation', nusach: 'Ashkenaz', nusach_quote: 'We daven Nusach Ashkenaz' }, ask)
    expect(r.denomination).toBe('Orthodox')
    expect(r.nusach).toBe('Ashkenaz')
    expect(r.denominationWhy).toBe('')
  })

  it('takes the choice an answer names, and a movement’s own body as the movement', () => {
    expect(tidyMovement({ denomination: 'an Orthodox congregation', denomination_quote: 'an Orthodox congregation' }, ask).denomination).toBe('Orthodox')
    expect(tidyMovement({ denomination: 'USCJ', denomination_quote: 'United Synagogue of Conservative Judaism' }, ask).denomination).toBe('Conservative')
  })

  it('drops an answer that isn’t a choice, or whose words aren’t on the site, and says why', () => {
    const not = tidyMovement({ denomination: 'Traditional', denomination_quote: 'an Orthodox congregation' }, ask)
    expect(not.denomination).toBe('')
    expect(not.denominationWhy).toMatch(/not one of the choices/)
    const made = tidyMovement({ denomination: 'Reform', denomination_quote: 'a proud Reform temple' }, ask)
    expect(made.denomination).toBe('')
    expect(made.denominationWhy).toMatch(/words that aren’t on the site/)
    expect(tidyMovement({}, ask)).toMatchObject({ denomination: '', nusach: '', denominationWhy: '' })
  })

  it('offers the usual nusachs when the page has no Nusach field', () => {
    expect(movementMessages(ask)[1].content).toContain('Nusachs to choose from: Ashkenaz | Sefard | Ari (Chabad) | Sephardi (Edot HaMizrach)')
  })
})
