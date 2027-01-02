import { describe, expect, it } from 'vitest'
import { setupLeft, setupSteps, type SetupState } from './setup'

const NEW: SetupState = { logo: false, admins: 1, categories: 0, places: 0 }

describe('setupSteps', () => {
  // Dec 31 (board W1): the first category became two steps, choosing the
  // categories and adding the places the site found.
  it('a new community has four to do, its categories and places first', () => {
    expect(setupSteps({ ...NEW, categories: 3, found: 27 }, '/x/admin').map((s) => [s.name, s.line, s.href, s.done])).toEqual([
      ['Choose your categories', '3 categories on', '/x/admin/setup/categories', false],
      ['Add places', '27 found, ready to add', '/x/admin/setup/places', false],
      ['Your logo', 'At the top of every page', '/x/admin/name', false],
      ['A second admin', 'Someone to share the deciding', '/x/admin/team', false],
    ])
    expect(setupLeft(NEW)).toBe(4)
  })

  // The owner, Dec 31, after the first live city: it wasn't clear it was
  // looking, or when it had finished.
  it('says it is looking, what it has so far, and that it has finished', () => {
    const line = (s: Partial<SetupState>) => setupSteps({ ...NEW, city: 'Memphis', ...s }, '')[1].line
    expect(line({ finding: true })).toBe('Finding places in Memphis')
    expect(line({ finding: true, found: 6 })).toBe('Finding places in Memphis · 6 so far')
    expect(line({ looked: true, found: 16 })).toBe('Finished looking · 16 found, ready to add')
    expect(line({ looked: true })).toBe('Finished looking · Add the first ones')
    expect(line({})).toBe('Add the first ones')
    expect(setupSteps({ ...NEW, categories: 1 }, '')[0].line).toBe('1 category on')
  })

  it('ticks each off by what is saved', () => {
    const done = (s: Partial<SetupState>) => setupSteps({ ...NEW, ...s }, '').filter((x) => x.done).map((x) => x.key)
    expect(done({ logo: true })).toEqual(['logo'])
    expect(done({ admins: 2 })).toEqual(['admins'])
    // The starter pack's are there from the start: chosen is Done pressed.
    expect(done({ categories: 3 })).toEqual([])
    expect(done({ categories: 3, chosen: true })).toEqual(['categories'])
    // A guide from before this step, with places in it, has chosen.
    expect(done({ categories: 1, places: 3 })).toEqual(['categories', 'places'])
    // Places found and not yet decided, or still being looked for.
    expect(done({ categories: 1, places: 3, found: 2 })).toEqual(['categories'])
    expect(done({ categories: 1, places: 3, finding: true })).toEqual(['categories'])
  })

  it('nothing left once all four are done, and nothing counted when it could not be read', () => {
    expect(setupLeft({ logo: true, admins: 2, categories: 1, places: 1 })).toBe(0)
    expect(setupLeft(null)).toBe(0)
  })
})
