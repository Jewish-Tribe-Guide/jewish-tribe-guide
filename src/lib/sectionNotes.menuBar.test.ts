import { describe, it, expect } from 'vitest'
import { isMenuBar, saysNothing } from './sectionNotes'

// A site's top bar filed as a mikvah's notes (the whole-listing test,
// Dec 23). Made-up lines in that shape.
describe('a site’s top bar is not a note', () => {
  it('a phone number and then buttons’ labels says nothing', () => {
    for (const l of ['555-010-0199 Schedule a Visit Support Our Mikvah', '(555) 010-0199 Book Now Donate Contact Us', 'Contact Us ↗ Schedule a Visit ↗', '555-010-0199 Schedule a Visit Support Us Contact Us ↗ Schedule a Visit ↗']) {
      expect(isMenuBar(l), l).toBe(true)
      expect(saysNothing(l), l).toBe(true)
    }
  })

  it('a line that says what to do with a number stays', () => {
    for (const l of ['Call 555-010-0199', 'Call or text 555-010-0199 for an appointment.', 'By appointment only: 555-010-0199', 'Mikvah Attendant 555-010-0199', 'Women’s Mikvah Appointments 555-010-0199', 'Open Sunday to Thursday, 8:00 to 10:00 pm', 'For keilim, text 555-010-0199 a day ahead']) expect(isMenuBar(l), l).toBe(false)
  })
})
