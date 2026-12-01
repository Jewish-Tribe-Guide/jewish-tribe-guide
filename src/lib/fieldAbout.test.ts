import { describe, expect, it } from 'vitest'
import { basicField, fieldAbout, keptCurrent, keptCurrentPhone, NOT_CHECKED } from './fieldAbout'
import { readyCopy } from './readyMade'
import type { CategoryField } from './categories'

// The first box on a ready-made field's screen (canvas, Nov 7).
describe('fieldAbout', () => {
  it('uses a field’s written paragraph, by its name and kind', () => {
    expect(fieldAbout({ key: 'x', label: ' Food type ', type: 'select', options: [] }).about).toBe(
      'Whether a place is meat, dairy or parve. People adding a place pick one. Rows show it under the name.',
    )
    // Another kind by the same name isn't the same field.
    expect(fieldAbout({ key: 'x', label: 'Food Type', type: 'text' }).about).not.toContain('meat, dairy')
  })

  // The user, Nov 9, field by field: each says what it's for.
  it('says what the reviewed fields are for', () => {
    expect(fieldAbout({ key: 'isKosher', label: 'Kosher Store', type: 'select', options: [] }).about).toMatch(/^Whether a store is fully kosher, or isn’t but carries some kosher items\./)
    expect(fieldAbout({ key: 'size', label: 'Size', type: 'select', options: [] }).about).toMatch(/^How big a sukkah is/)
    expect(fieldAbout({ key: 'keilim', label: 'Keilim', type: 'boolean' }).about).toMatch(/keilim mikvah/)
    expect(fieldAbout({ key: 'w', label: 'Women’s Email', type: 'text' }).about).toMatch(/mikvah’s women’s side/)
    expect(fieldAbout({ key: 's', label: 'Short Description', type: 'text', showInHeader: true }).about).toMatch(/under its name on its row/)
  })

  // Nov 30: the kind once called "Map line" is an eruv's boundary; its
  // link is only where the outline comes from, and the phone's map on top
  // follows from it rather than from a switch.
  it('calls the map-line kind an eruv’s boundary, and says the map shows on phones', () => {
    const about = fieldAbout({ key: 'b', label: 'Boundary', type: 'mapLine' }).about
    expect(about).toMatch(/^An eruv’s boundary, drawn on the map\./)
    expect(about).toMatch(/link to the eruv’s map/)
    expect(about).toMatch(/On a page without addresses, the map shows above the list on phones\./)
  })

  it('describes one without a paragraph by what its kind really does', () => {
    expect(fieldAbout({ key: 's', label: 'Seating', type: 'select', multiSelect: true, allowOther: true, options: [] }).about).toBe(
      'One of a set of choices. People adding a place pick any that fit, or type another.',
    )
    expect(fieldAbout({ key: 'm', label: 'Menu', type: 'url', linkLabel: 'See the menu' }).about).toBe(
      'A link. People adding a place paste the link. The listing shows a button that says “See the menu”.',
    )
    // A list that's the page's main one says so; another list doesn't.
    expect(fieldAbout({ key: 'd', label: 'Dietary options', type: 'tags' }).about).not.toContain('Rows name a few')
    expect(fieldAbout({ key: 'd', label: 'Dietary options', type: 'tags', showCountInHeader: true }).about).toContain('Rows name a few')
  })

  it('lists a choice field’s choices, with Other, but not a page’s own', () => {
    const f: CategoryField = {
      key: 'd',
      label: 'Denomination',
      type: 'select',
      allowOther: true,
      options: [
        { value: 'O', label: 'Orthodox' },
        { value: 'C', label: 'Conservative' },
        { value: 'Chabad', label: 'Chabad', own: true },
      ],
    }
    expect(fieldAbout(f).choices).toEqual(['Orthodox', 'Conservative', 'Other, typed in'])
  })

  it('lists Other once: a choice only called Other goes when Other is typed in', () => {
    const f: CategoryField = { key: 'd', label: 'Denomination', type: 'select', allowOther: true, options: [{ value: 'O', label: 'Orthodox' }, { value: 'Other', label: 'Other' }] }
    expect(fieldAbout(f).choices).toEqual(['Orthodox', 'Other, typed in'])
    expect(fieldAbout({ ...f, allowOther: false }).choices).toEqual(['Orthodox', 'Other'])
  })

  // The user, Nov 9: Kosher Certification had "Other Kosher" as well as a
  // typed-in Other.
  it('drops a catch-all “Other …” choice too when Other is typed in', () => {
    const f: CategoryField = { key: 'denomination', label: 'Denomination', type: 'select', allowOther: true, options: [{ value: 'OU', label: 'OU' }, { value: 'Other Kosher', label: 'Other Kosher' }, { value: 'Others Inc', label: 'Otherside' }] }
    expect(fieldAbout(f).choices).toEqual(['OU', 'Otherside', 'Other, typed in'])
  })

  // The two hidden Food fields belong to the hechsher: shown on its screen.
  it('says a hechsher comes with whether everything is kosher and what isn’t', () => {
    const f: CategoryField = { key: 'k', label: 'Kosher Certification', type: 'select', caveat: { flagField: 'p', noteField: 'n' }, options: [{ value: 'OU', label: 'OU' }] }
    expect(fieldAbout(f).comesWith).toEqual(['Everything here is kosher?', 'What isn’t kosher'])
    expect(fieldAbout(f).about).toContain('Which hechsher')
    // Round 3 (Nov 10): what isn't kosher goes with the hechsher, not a box.
    expect(fieldAbout(f).about).toContain('under the hechsher, wherever it is')
    expect(fieldAbout(f).about).not.toContain('box of its own')
    expect(fieldAbout({ ...f, caveat: { ...f.caveat!, title: 'Not under the hechsher' } }).comesWith).toEqual(['Everything here is kosher?', 'Not under the hechsher'])
  })

  it('says what davening times come with', () => {
    expect(fieldAbout({ key: 'm', label: 'Davening Times (Minyanim)', type: 'minyanim' }).comesWith).toEqual(['Usual weekday times', 'Usual Shabbos times', 'This week’s schedule'])
  })

  it('describes a page’s basics before they’re added', () => {
    expect(fieldAbout(basicField('address')).about).toContain('It puts the place on the map')
    expect(fieldAbout(basicField('phone')).about).toContain('Call button')
  })
})

describe('what keeps a field up to date', () => {
  // The user, Nov 9: "how do I enable that?", and then: say it explicitly,
  // how often. Each source is a sentence: who reads it, when, and what a
  // place needs for it, never a job's own name.
  const by = (f: CategoryField) => fieldAbout(f).watchedBy
  it('says who reads it, how often, and what a place needs', () => {
    expect(by({ key: 'hours', label: 'Hours', type: 'hours' })).toBe('Google updates it about once a week, for places found on Google. The place’s website is read every night, once its page is added in Places.')
    expect(by({ key: 'minyanim', label: 'Davening Times', type: 'minyanim' })).toBe('The shul’s website is read every night, once its page is added in Places. Its emails are read as they come in, once they’re signed up for in Places.')
    expect(by({ key: 'dishes', label: 'Main dishes', type: 'tags' })).toBe('Its menu is read every night, once its menu link is added in Places.')
    expect(by({ key: 'menu', label: 'Menu', type: 'url' })).toBe('A check every Sunday makes sure the link still works.')
    // Board H4b: what the website watch reads off a place's site says so.
    const SITE = 'The place’s website is read every night, once its page is added in Places.'
    expect(by({ key: 'hotline', label: 'Hotline', type: 'tel' })).toBe(SITE)
    expect(by({ key: 'alerts', label: 'Email alerts', type: 'url' })).toBe(SITE)
    expect(by({ key: 'phone', label: 'Phone', type: 'tel' })).toBe('Google updates it about once a week, for places found on Google.')
  })
  it('says the link check is for a website Google doesn’t give', () => {
    expect(by({ key: 'site', label: 'Website', type: 'url' })).toBe('Google updates it about once a week, for places found on Google. For places not on Google, a check every Sunday makes sure the link still works.')
  })
  it('names the kosher lists as lists', () => {
    expect(by({ key: 'k', label: 'Kosher Certification', type: 'select' })).toBe('Keystone-K’s, Mekor Habracha’s and KCL’s lists are read every night.')
  })
  it('says nothing for a field nothing keeps', () => {
    expect(by({ key: 'size', label: 'Size', type: 'select' })).toBeUndefined()
  })
  it('says what reads an eruv status and a boundary', () => {
    expect(by({ key: 's', label: 'Status', type: 'eruvStatus' })).toMatch(/status page is read every 3 hours/)
    expect(by({ key: 'm', label: 'Boundary', type: 'mapLine' })).toMatch(/map is read every night/)
  })
})

describe('keptCurrent: where a field is kept current from, on its row (board H4b)', () => {
  const on = (f: Pick<CategoryField, 'key' | 'label' | 'type'>, google = false) => keptCurrent(f, { google })
  it('goes by the field’s kind, never the page', () => {
    expect(on({ key: 'a', label: 'Status', type: 'eruvStatus' })).toBe('From its status page or its emails')
    expect(on({ key: 'b', label: 'Boundary', type: 'mapLine' })).toBe('From its map, each night')
    expect(on({ key: 'c', label: 'Hotline', type: 'tel' })).toBe('From its website, each night')
    expect(on({ key: 'd', label: 'Email alerts', type: 'url' })).toBe('From its website, each night')
    expect(on({ key: 'e', label: 'Website', type: 'url' })).toBe('Opened every Sunday to see it still works')
    expect(on({ key: 'f', label: 'Davening Times', type: 'minyanim' })).toBe('From its schedule page or its emails')
  })
  it('names Google on a page whose places are found there', () => {
    expect(on({ key: 'e', label: 'Website', type: 'url' }, true)).toBe('From Google; otherwise opened every Sunday')
    expect(on({ key: 'h', label: 'Hours', type: 'hours' }, true)).toBe('From Google, or its website if Google has none')
    expect(keptCurrentPhone({ google: true })).toBe('From Google, or its website if Google has none')
  })
  it('says Not checked for anything nothing reads, a community’s own field included', () => {
    for (const f of [
      { key: 'g', label: 'Where it goes', type: 'textarea' },
      { key: 'r', label: 'Eruv rabbi', type: 'text' },
      { key: 'z', label: 'Denomination', type: 'select' },
      { key: 'p', label: 'Photo', type: 'image' },
    ] as const)
      expect(on(f)).toBe(NOT_CHECKED)
  })
})

describe('keptCurrent names only the sources on for the page (board J2)', () => {
  const hechsher = { key: 'kosherCert', label: 'Hechsher', type: 'select' } as const
  it('names the kosher lists left on', () => {
    expect(keptCurrent({ ...hechsher, watchOff: ['kosher:kcl'] }, { google: true })).toBe('From Keystone-K’s and Mekor Habracha’s lists, each night')
    expect(keptCurrent({ ...hechsher, watchOff: ['kosher:kcl', 'kosher:mekor'] }, { google: true })).toBe('From Keystone-K’s list, each night')
    expect(keptCurrent(hechsher, { google: true })).toBe('From the kosher lists, each night')
  })
  it('says Not checked when every source is off', () => {
    expect(keptCurrent({ ...hechsher, watchOff: ['kosher:kcl', 'kosher:mekor', 'kosher:keystone'] }, { google: true })).toBe(NOT_CHECKED)
    expect(keptCurrent({ key: 'f', label: 'Davening Times', type: 'minyanim', watchOff: ['site', 'emails'] }, { google: true })).toBe(NOT_CHECKED)
  })
  it('drops one of two', () => {
    expect(keptCurrent({ key: 'f', label: 'Davening Times', type: 'minyanim', watchOff: ['emails'] }, { google: true })).toBe('From its schedule page')
    expect(keptCurrent({ key: 'h', label: 'Hours', type: 'hours', watchOff: ['google'] }, { google: true })).toBe('From its website, each night')
    expect(keptCurrent({ key: 'e', label: 'Website', type: 'url', watchOff: ['google'] }, { google: true })).toBe('Opened every Sunday to see it still works')
  })
})

describe('readyCopy', () => {
  it('gives another page the field without what its page made its own', () => {
    const own: CategoryField = {
      key: 'd',
      label: 'Denomination',
      type: 'select',
      madeHere: true,
      options: [
        { value: 'O', label: 'Orthodox' },
        { value: 'Chabad', label: 'Chabad', own: true },
      ],
    }
    expect(readyCopy(own)).toEqual({ key: 'd', label: 'Denomination', type: 'select', options: [{ value: 'O', label: 'Orthodox' }] })
  })
})
