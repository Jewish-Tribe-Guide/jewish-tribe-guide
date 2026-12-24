import { describe, expect, it } from 'vitest'
import { shortMessages, tidyShort } from './shortDescription'

const ask = { name: 'Green Burger', summary: 'Casual burger spot', kinds: ['restaurant'], listStoreType: 'Restaurant', listFoodType: 'Meat', parts: ['Welcome to Green Burger, a glatt kosher meat restaurant.\nBurgers, fries and shakes.'], examples: '- Bagel Spot: Bagel Shop' }

describe('tidyShort', () => {
  it('keeps a draft, and Meat/Dairy only on words that are on the site', () => {
    const r = tidyShort({ short_description: 'Burger Restaurant', short_from: 'the site', food_type: 'Meat', food_type_quote: 'a glatt kosher meat restaurant' }, ask)
    expect(r).toMatchObject({ short: 'Burger Restaurant', from: 'the site', foodType: 'Meat' })
    const made = tidyShort({ short_description: 'Burger Restaurant', food_type: 'Dairy', food_type_quote: 'our famous dairy shakes' }, ask)
    expect(made.foodType).toBe('')
    expect(made.foodTypeSaid).toBe('Dairy')
  })

  it('drops a draft the place’s list contradicts, and says why', () => {
    const r = tidyShort({ short_description: 'Vegan Cafe', short_from: 'Google' }, ask)
    expect(r.short).toBe('')
    expect(r.from).toMatch(/^not kept: “Vegan Cafe” \(Google\), but /)
  })

  it('gives the AI the name, Google’s words, the list’s kind and the site', () => {
    const [system, user] = shortMessages(ask)
    expect(system.content).toContain('- Bagel Spot: Bagel Shop')
    expect(user.content).toContain('Its kosher list calls it: Restaurant')
    expect(user.content).toContain('a glatt kosher meat restaurant')
  })
})
