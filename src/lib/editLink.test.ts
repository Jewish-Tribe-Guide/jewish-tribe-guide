import { describe, expect, it } from 'vitest'
import { editLinkTarget } from './editLink'

// A link that asks to edit a place goes to the place's own editor, the one
// editor it has (Dec 30). It opened a second one, a half sheet or a dialog.
const q = (s: string) => new URLSearchParams(s)

describe('a link that asks to edit a place', () => {
  it('goes to the place’s own editor, at its address', () => {
    expect(editLinkTarget('/philly/grocery/goldi-a1b2c3', q('form=edit'))).toBe('/philly/grocery/goldi-a1b2c3?editing=goldi-a1b2c3%7Elisting')
  })

  it('asking for its removal goes to that screen of it', () => {
    expect(editLinkTarget('/philly/grocery/goldi-a1b2c3', q('form=report'))).toBe('/philly/grocery/goldi-a1b2c3?editing=goldi-a1b2c3%7Eremoval')
  })

  it('keeps the rest of the address’s search', () => {
    expect(editLinkTarget('/philly/grocery/goldi-a1b2c3', q('match=wine&form=edit'))).toBe('/philly/grocery/goldi-a1b2c3?match=wine&editing=goldi-a1b2c3%7Elisting')
  })

  it('leaves every other address alone: a category’s, Add’s, the Map’s', () => {
    expect(editLinkTarget('/philly/grocery', q('form=edit'))).toBeNull()
    expect(editLinkTarget('/philly/grocery/goldi-a1b2c3', q('form=create'))).toBeNull()
    expect(editLinkTarget('/philly/grocery/goldi-a1b2c3', q('q=wine'))).toBeNull()
    expect(editLinkTarget('/philly/grocery/goldi-a1b2c3/more', q('form=edit'))).toBeNull()
    expect(editLinkTarget('/philly', q('form=edit'))).toBeNull()
  })
})
