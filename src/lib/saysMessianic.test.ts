import { describe, it, expect } from 'vitest'
import { saysMessianic } from './saysMessianic'

// Made-up places.
describe('a place that calls itself Messianic', () => {
  it('is told by its name', () => {
    expect(saysMessianic('Beth Example Messianic Synagogue')).toBe('Beth Example Messianic Synagogue')
    expect(saysMessianic('Congregation Yeshua HaMashiach')).not.toBeNull()
  })

  it('is told by what its site says it is, quoted', () => {
    expect(saysMessianic('Beth Example', 'Welcome.\nWe are a Messianic Jewish congregation serving Springfield. Join us on Shabbat.')).toBe('We are a Messianic Jewish congregation serving Springfield')
    expect(saysMessianic('Beth Example', 'Our faith is in Messiah Yeshua.')).toBe('Our faith is in Messiah Yeshua')
  })

  it('a shul whose site only uses the word is not one', () => {
    expect(saysMessianic('Congregation Beth Example', 'Tuesday class: messianic ideas in medieval Jewish thought, with Rabbi Levi.')).toBeNull()
    expect(saysMessianic('Congregation Beth Example', 'May we merit the coming of Mashiach. Shacharis 7:00 AM.')).toBeNull()
    expect(saysMessianic('Chabad of Springfield', 'Learn about the Rebbe’s teachings on the Messianic era.')).toBeNull()
  })
})
