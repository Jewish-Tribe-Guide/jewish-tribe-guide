import { describe, expect, it } from 'vitest'
import { asFoodType, foodTypeFrom, foodTypesIn, listCaveat, listFoodTypes } from './kosherListFood'

// Made-up lists, in the three shapes the agencies' pages take.
const beside = ['Establishment Listings', 'Golden Wok', 'Meat', '12 Elm St', 'Details', 'Sweet Spoon', 'Dairy, Bakery', '14 Elm St', 'Details', 'Both Sides Catering', 'Meat, Dairy, Catering', '16 Elm St', 'Details', 'Corner Market', 'Grocery', '18 Elm St'].join('\n')
const labelled = ['Golden Wok', '12 Elm St', 'Type: Restaurant', 'Meat or Dairy: Meat', 'More Info', 'Sweet Spoon', '14 Elm St', 'Type: Restaurant', 'Meat or Dairy: Dairy'].join('\n')
const names = ['Golden Wok', 'Sweet Spoon', 'Both Sides Catering', 'Corner Market']

describe('Meat, Dairy or Parve from a kosher list', () => {
  // Dec 30, Keystone-K's list: "Glatt Kosher" is how it says Meat, and
  // "Deli – Glatt Kosher / Bakery – Pareve" was read as Parve alone.
  it('takes Glatt for Meat, so a place the list calls glatt and pareve is both, and neither when only one was read', () => {
    const page = 'Made-up Grill\nKosher Certification: Glatt Kosher & Pas Yisroel\n4 Oak Ave\nMade-up Deli\nKosher Certification: Deli – Glatt Kosher / Bakery – Pareve, Pas Yisroel\n9 Elm St'
    const listed = ['Made-up Grill', 'Made-up Deli']
    expect(listFoodTypes({ name: 'Made-up Grill', kind: 'Restaurant', notes: 'Glatt Kosher & Pas Yisroel', food_types: ['Meat'] }, page, listed).value).toEqual(['Meat'])
    expect(listFoodTypes({ name: 'Made-up Deli', kind: 'Deli and bakery', notes: 'Deli – Glatt Kosher / Bakery – Pareve, Pas Yisroel', food_types: ['Parve'] }, page, listed)).toMatchObject({ value: [], why: expect.stringContaining('it said Parve; the list’s words say Meat, Parve') })
    // Said whole, it is both.
    expect(listFoodTypes({ name: 'Made-up Deli', kind: 'Deli and bakery', notes: 'Deli – Glatt Kosher / Bakery – Pareve, Pas Yisroel', food_types: ['Parve', 'Meat'] }, page, listed).value).toEqual(['Meat', 'Parve'])
    expect(foodTypesIn('Glatt Kosher')).toEqual(['Meat'])
  })

  it('keeps the answer the page’s own word for the place says', () => {
    expect(listFoodTypes({ name: 'Golden Wok', kind: 'Meat', food_types: ['Meat'] }, beside, names)).toMatchObject({ value: ['Meat'], from: 'Meat' })
    expect(listFoodTypes({ name: 'Sweet Spoon', kind: 'Dairy, Bakery', food_types: ['Dairy'] }, beside, names).value).toEqual(['Dairy'])
  })

  it('reads it from what the list says of the place when its kind is silent', () => {
    const page = 'Golden Wok\nChinese Restaurant\nAll items are considered Meat/Meat Utensils'
    expect(listFoodTypes({ name: 'Golden Wok', kind: 'Chinese Restaurant', notes: 'All items are considered Meat/Meat Utensils', food_types: ['Meat'] }, page).value).toEqual(['Meat'])
  })

  it('lets the kind speak over a note that names another in passing', () => {
    const page = 'Sweet Spoon\nPizza Shop, Dairy\nDairy products are cholov yisroel; baked goods are parve'
    expect(listFoodTypes({ name: 'Sweet Spoon', kind: 'Pizza Shop, Dairy', notes: 'Dairy products are cholov yisroel; baked goods are parve', food_types: ['Dairy'] }, page).value).toEqual(['Dairy'])
  })

  // Until Dec 30 a place whose words named two said neither.
  it('a place whose words name two is both, when both were read; neither when one was', () => {
    expect(listFoodTypes({ name: 'Both Sides Catering', kind: 'Meat, Dairy, Catering', food_types: ['Dairy', 'Meat'] }, beside, names).value).toEqual(['Meat', 'Dairy'])
    const r = listFoodTypes({ name: 'Both Sides Catering', kind: 'Meat, Dairy, Catering', food_types: ['Meat'] }, beside, names)
    expect(r.value).toEqual([])
    expect(r.why).toMatch(/it said Meat; the list’s words say Meat, Dairy/)
  })

  it('drops an answer the page’s words don’t give, or give otherwise', () => {
    expect(listFoodTypes({ name: 'Corner Market', kind: 'Grocery', food_types: ['Dairy'] }, beside, names)).toMatchObject({ value: [], why: 'the list’s words for it don’t say' })
    expect(listFoodTypes({ name: 'Golden Wok', kind: 'Meat', food_types: ['Dairy'] }, beside, names).why).toMatch(/it said Dairy; the list’s words say Meat/)
  })

  it('drops words the AI gave that aren’t on the page under the place’s name', () => {
    expect(listFoodTypes({ name: 'Corner Market', kind: 'Dairy cafe', food_types: ['Dairy'] }, 'Corner Market\nGrocery\n18 Elm St').why).toMatch(/isn’t on the page under its name/)
  })

  it('reads a line of the page under the name, a form’s label not counting', () => {
    expect(listFoodTypes({ name: 'Golden Wok', kind: 'Restaurant', food_types: ['Meat'] }, labelled, names)).toMatchObject({ value: ['Meat'], from: 'Meat' })
    expect(listFoodTypes({ name: 'Sweet Spoon', kind: 'Restaurant', food_types: ['Dairy'] }, labelled, names).value).toEqual(['Dairy'])
    // Not the next place's line.
    expect(listFoodTypes({ name: 'Golden Wok', kind: 'Restaurant', food_types: ['Dairy'] }, labelled, names).value).toEqual([])
  })

  // The Vaad of the Five Towns' shape (the rehearsal, Dec 24): a row a
  // place, its name, town, Meat or Dairy and kind on one line.
  it('reads the rest of the name’s own line, where a list is a row a place', () => {
    const rows = ['Name Town Type Kind', 'Golden Wok Elmtown Meat Restaurant', 'Sweet Spoon Rivertown Dairy Restaurant, Cafe', 'Bagel Bin on Main Elmtown Dairy Parve Cafe, Bagels', 'Bagel Bin Hilltown Parve Bakery', 'Corner Market Elmtown Supermarket'].join('\n')
    const listed = ['Golden Wok', 'Sweet Spoon', 'Bagel Bin on Main', 'Bagel Bin', 'Corner Market']
    expect(listFoodTypes({ name: 'Golden Wok', kind: 'Restaurant', food_types: ['Meat'] }, rows, listed)).toMatchObject({ value: ['Meat'] })
    expect(listFoodTypes({ name: 'Sweet Spoon', kind: 'Restaurant, Cafe', food_types: ['Dairy'] }, rows, listed).value).toEqual(['Dairy'])
    // Its own row, not the row of a longer name that begins the same.
    expect(listFoodTypes({ name: 'Bagel Bin', kind: 'Bakery', food_types: ['Parve'] }, rows, listed).value).toEqual(['Parve'])
    // A row that names two says nothing; so does one the AI got wrong, and one that names none.
    expect(listFoodTypes({ name: 'Bagel Bin on Main', kind: 'Cafe, Bagels', food_types: ['Dairy'] }, rows, listed).value).toEqual([])
    expect(listFoodTypes({ name: 'Golden Wok', kind: 'Restaurant', food_types: ['Dairy'] }, rows, listed).value).toEqual([])
    expect(listFoodTypes({ name: 'Corner Market', kind: 'Supermarket', food_types: ['Meat'] }, rows, listed).value).toEqual([])
  })

  it('takes Pareve as Parve, and nothing that isn’t a choice', () => {
    expect(asFoodType('Pareve')).toBe('Parve')
    expect(asFoodType('meat')).toBe('Meat')
    expect(asFoodType('Vegan')).toBe('')
    expect(foodTypesIn('Cholov Yisroel: All Items')).toEqual([])
    expect(foodTypesIn('Kosher Meats, Inc.')).toEqual([])
  })

  it('joins the list and the site: either alone stands, two that differ say nothing', () => {
    expect(foodTypeFrom('Meat', '')).toEqual({ value: 'Meat', why: '' })
    expect(foodTypeFrom('', 'Dairy')).toEqual({ value: 'Dairy', why: '' })
    expect(foodTypeFrom('Dairy', 'Dairy').value).toBe('Dairy')
    expect(foodTypeFrom('Dairy', 'Parve')).toEqual({ value: '', why: 'the list says Dairy, its site Parve' })
  })
})

// Made-up places. Pittsburgh's rehearsal, Dec 31: a brewery drafted as certified whose list certifies only its beer.
describe('what a list says isn’t certified at a place', () => {
  const page = ['Made-up Brewery', 'Only beer of the Made-up brand is certified.', 'Made-up Grill', '555-0100', 'Glatt', 'Made-up Bar (drinks not supervised)', 'Made-up Deli', 'The bar includes some uncertified drinks. Learn more'].join('\n')
  const names = ['Made-up Brewery', 'Made-up Grill', 'Made-up Bar', 'Made-up Deli']

  it('is the page’s own words, under the place’s name or on its own line', () => {
    expect(listCaveat({ name: 'Made-up Brewery', all_kosher: false, not_kosher_quote: 'Only beer of the Made-up brand is certified.' }, page, names)).toBe('Only beer of the Made-up brand is certified.')
    expect(listCaveat({ name: 'Made-up Bar', all_kosher: false, not_kosher_quote: 'drinks not supervised' }, page, names)).toBe('drinks not supervised')
    expect(listCaveat({ name: 'Made-up Deli', all_kosher: false, not_kosher_quote: 'The bar includes some  uncertified drinks.' }, page, names)).toBe('The bar includes some uncertified drinks.')
  })

  it('is nothing when the reader’s words aren’t the page’s, or are another place’s', () => {
    expect(listCaveat({ name: 'Made-up Grill', all_kosher: false, not_kosher_quote: 'The bar is not supervised' }, page, names)).toBe('')
    // The brewery's line, said of the grill under it.
    expect(listCaveat({ name: 'Made-up Grill', all_kosher: false, not_kosher_quote: 'The bar includes some uncertified drinks.' }, page, names)).toBe('')
  })

  it('is nothing unless the reader said the place isn’t all under the supervision', () => {
    expect(listCaveat({ name: 'Made-up Brewery', all_kosher: null, not_kosher_quote: 'Only beer of the Made-up brand is certified.' }, page, names)).toBe('')
    expect(listCaveat({ name: 'Made-up Brewery', all_kosher: false }, page, names)).toBe('')
  })
})
