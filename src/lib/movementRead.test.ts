import { describe, expect, it } from 'vitest'
import { agreedMovement, movementInLinks, movementInName, movementMessages, tidyMovement } from './movementRead'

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

describe('what needs no reading', () => {
  const denoms = ['Orthodox', 'Conservative', 'Reform', 'Reconstructionist', 'Non-Denominational', 'Other']
  const quiet = { address: '', denoms, nusachs: ['Ashkenaz', 'Sefard', 'Ari (Chabad)', 'Sephardi (Edot HaMizrach)'], parts: ['Welcome. Shacharis is at 7:00.'] }

  it('takes the movement a name says, and none from a name that says none or isn’t sure', () => {
    expect(movementInName('Young Israel of Oak Park', denoms)).toBe('Orthodox')
    expect(movementInName('Chabad of the Main Line', denoms)).toBe('Orthodox')
    expect(movementInName('Central Reform Temple', denoms)).toBe('Reform')
    expect(movementInName('Kol HaLev, a Reconstructionist Community', denoms)).toBe('Reconstructionist')
    expect(movementInName('Congregation Agudath Israel', denoms)).toBe('')
    expect(movementInName('Temple Israel', denoms)).toBe('')
    expect(movementInName('Young Israel of Oak Park', ['Sephardic', 'Ashkenazic'])).toBe('')
  })

  it('takes the one movement a site links to, not a kosher site, chabad.org or a page linking two', () => {
    expect(movementInLinks(['https://www.uscj.org/', 'facebook.com'], denoms)).toEqual({ value: 'Conservative', host: 'www.uscj.org' })
    expect(movementInLinks(['oukosher.org', 'www.chabad.org'], denoms).value).toBe('')
    expect(movementInLinks(['urj.org', 'uscj.org'], denoms).value).toBe('')
    expect(movementInLinks(undefined, denoms).value).toBe('')
  })

  it('fills a silent reading from the name, then from a link, and says which', () => {
    const yi = tidyMovement({}, { ...quiet, name: 'Young Israel of Oak Park' })
    expect(yi.denomination).toBe('Orthodox')
    expect(yi.denominationQuote).toBe('its name, Young Israel of Oak Park')
    const linked = tidyMovement({}, { ...quiet, name: 'Temple Beth Shalom', links: ['urj.org'] })
    expect(linked.denomination).toBe('Reform')
    expect(linked.denominationQuote).toBe('its site links to urj.org')
    expect(tidyMovement({}, { ...quiet, name: 'Temple Beth Shalom' }).denomination).toBe('')
  })

  it('gives a Chabad house the Chabad rite, and keeps a rite the site states', () => {
    expect(tidyMovement({}, { ...quiet, name: 'Chabad of Oak Park' }).nusach).toBe('Ari (Chabad)')
    expect(tidyMovement({}, { ...quiet, name: 'Young Israel of Oak Park' }).nusach).toBe('')
  })

  it('says nothing when the name and the site’s words disagree', () => {
    const r = tidyMovement({ denomination: 'Conservative', denomination_quote: 'a Conservative congregation' }, { ...quiet, name: 'Beth El Reform Temple', parts: ['Beth El is a Conservative congregation.'] })
    expect(r.denomination).toBe('')
    expect(r.denominationWhy).toMatch(/the name says Reform/)
  })

  it('never says Other from a site’s words', () => {
    const r = tidyMovement({ denomination: 'Other', denomination_quote: 'an Episcopal parish' }, { ...quiet, name: 'Emmanuel', parts: ['We are an Episcopal parish.'] })
    expect(r.denomination).toBe('')
    expect(r.denominationWhy).toMatch(/can’t say/)
  })

  it('doesn’t take Sephardic for a movement', () => {
    const r = tidyMovement({ denomination: 'Non-Denominational', denomination_quote: 'a proud Sephardic house of worship' }, { ...quiet, name: 'Ohel Yaakov', parts: ['We are a proud Sephardic house of worship.'] })
    expect(r.denomination).toBe('')
    expect(r.denominationWhy).toMatch(/about the rite/)
  })
})

describe('agreedMovement', () => {
  const read = (denomination: string, nusach = '') => ({ denomination, denominationQuote: denomination ? 'q' : '', denominationWhy: '', nusach, nusachQuote: '', nusachWhy: '' })
  it('keeps what most readings said, and not what one did', () => {
    expect(agreedMovement([read('Reform'), read(''), read('Reform')]).denomination).toBe('Reform')
    const one = agreedMovement([read('Other'), read(''), read('')])
    expect(one.denomination).toBe('')
    expect(one.denominationWhy).toMatch(/didn’t agree: Other/)
    expect(agreedMovement([read('Orthodox'), read('Conservative'), read('')]).denomination).toBe('')
    expect(agreedMovement([read('Orthodox', 'Sefard'), read('Orthodox'), read('Orthodox', 'Sefard')]).nusach).toBe('Sefard')
  })
})

describe('a movement’s own list (movementLists.ts)', () => {
  const quiet = { ...ask, parts: ['Welcome to Ohr Chaim. Join us for davening and learning.'] }
  const listed = { movement: 'orthodox', list: 'the Orthodox Union’s synagogue list', as: 'Ohr Chaim, Springfield' }

  it('fills a silence the site, the name and the links leave', () => {
    const r = tidyMovement({}, { ...quiet, listed })
    expect(r.denomination).toBe('Orthodox')
    expect(r.denominationQuote).toBe('on the Orthodox Union’s synagogue list, as Ohr Chaim, Springfield')
    expect(tidyMovement({}, quiet).denomination).toBe('')
  })

  it('fills in where the AI said Other', () => {
    expect(tidyMovement({ denomination: 'Other', denomination_quote: 'Welcome to Ohr Chaim' }, { ...quiet, listed }).denomination).toBe('Orthodox')
  })

  it('agrees with the site’s own words, and leaves them as the reason', () => {
    const r = tidyMovement({ denomination: 'Orthodox', denomination_quote: 'an Orthodox congregation' }, { ...ask, listed })
    expect(r.denomination).toBe('Orthodox')
    expect(r.denominationQuote).toBe('an Orthodox congregation')
  })

  it('stays silent against the site’s own words, and says why', () => {
    const r = tidyMovement({ denomination: 'Conservative', denomination_quote: 'United Synagogue of Conservative Judaism' }, { ...ask, listed })
    expect(r.denomination).toBe('')
    expect(r.denominationWhy).toMatch(/Orthodox Union’s synagogue list has it, as Ohr Chaim, Springfield; the site says Conservative/)
  })

  it('doesn’t settle a name and a site that disagree', () => {
    const r = tidyMovement({ denomination: 'Conservative', denomination_quote: 'United Synagogue of Conservative Judaism' }, { ...ask, name: 'Young Israel of Springfield', listed })
    expect(r.denomination).toBe('')
    expect(r.denominationWhy).toMatch(/the name says/)
  })

  it('is nothing where the field has no such choice', () => {
    expect(tidyMovement({}, { ...quiet, denoms: ['Reform', 'Conservative'], listed }).denomination).toBe('')
  })
})
