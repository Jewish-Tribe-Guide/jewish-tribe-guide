import { describe, expect, it } from 'vitest'
import { asFoodType, foodTypeFrom, foodTypeIn, listFoodType } from './kosherListFood'

// Made-up lists, in the three shapes the agencies' pages take.
const beside = ['Establishment Listings', 'Golden Wok', 'Meat', '12 Elm St', 'Details', 'Sweet Spoon', 'Dairy, Bakery', '14 Elm St', 'Details', 'Both Sides Catering', 'Meat, Dairy, Catering', '16 Elm St', 'Details', 'Corner Market', 'Grocery', '18 Elm St'].join('\n')
const labelled = ['Golden Wok', '12 Elm St', 'Type: Restaurant', 'Meat or Dairy: Meat', 'More Info', 'Sweet Spoon', '14 Elm St', 'Type: Restaurant', 'Meat or Dairy: Dairy'].join('\n')
const names = ['Golden Wok', 'Sweet Spoon', 'Both Sides Catering', 'Corner Market']

describe('Meat, Dairy or Parve from a kosher list', () => {
  // Dec 30, Keystone-K's list: "Glatt Kosher" is how it says Meat, and
  // "Deli – Glatt Kosher / Bakery – Pareve" was read as Parve alone.
  it('takes Glatt for Meat, so a place the list calls glatt and pareve says neither', () => {
    const page = 'Made-up Grill\nKosher Certification: Glatt Kosher & Pas Yisroel\n4 Oak Ave\nMade-up Deli\nKosher Certification: Deli – Glatt Kosher / Bakery – Pareve, Pas Yisroel\n9 Elm St'
    const listed = ['Made-up Grill', 'Made-up Deli']
    expect(listFoodType({ name: 'Made-up Grill', kind: 'Restaurant', notes: 'Glatt Kosher & Pas Yisroel', food_type: 'Meat' }, page, listed).value).toBe('Meat')
    expect(listFoodType({ name: 'Made-up Deli', kind: 'Deli and bakery', notes: 'Deli – Glatt Kosher / Bakery – Pareve, Pas Yisroel', food_type: 'Parve' }, page, listed)).toMatchObject({ value: '', why: expect.stringContaining('more than one') })
    expect(foodTypeIn('Glatt Kosher')).toBe('Meat')
  })

  it('keeps the answer the page’s own word for the place says', () => {
    expect(listFoodType({ name: 'Golden Wok', kind: 'Meat', food_type: 'Meat' }, beside, names)).toMatchObject({ value: 'Meat', from: 'Meat' })
    expect(listFoodType({ name: 'Sweet Spoon', kind: 'Dairy, Bakery', food_type: 'Dairy' }, beside, names).value).toBe('Dairy')
  })

  it('reads it from what the list says of the place when its kind is silent', () => {
    const page = 'Golden Wok\nChinese Restaurant\nAll items are considered Meat/Meat Utensils'
    expect(listFoodType({ name: 'Golden Wok', kind: 'Chinese Restaurant', notes: 'All items are considered Meat/Meat Utensils', food_type: 'Meat' }, page).value).toBe('Meat')
  })

  it('lets the kind speak over a note that names another in passing', () => {
    const page = 'Sweet Spoon\nPizza Shop, Dairy\nDairy products are cholov yisroel; baked goods are parve'
    expect(listFoodType({ name: 'Sweet Spoon', kind: 'Pizza Shop, Dairy', notes: 'Dairy products are cholov yisroel; baked goods are parve', food_type: 'Dairy' }, page).value).toBe('Dairy')
  })

  it('says nothing for a place whose words name two', () => {
    const r = listFoodType({ name: 'Both Sides Catering', kind: 'Meat, Dairy, Catering', food_type: 'Meat' }, beside, names)
    expect(r.value).toBe('')
    expect(r.why).toMatch(/more than one/)
  })

  it('drops an answer the page’s words don’t give, or give otherwise', () => {
    expect(listFoodType({ name: 'Corner Market', kind: 'Grocery', food_type: 'Dairy' }, beside, names)).toMatchObject({ value: '', why: 'the list’s words for it don’t say' })
    expect(listFoodType({ name: 'Golden Wok', kind: 'Meat', food_type: 'Dairy' }, beside, names).why).toMatch(/it said Dairy; the list’s words say Meat/)
  })

  it('drops words the AI gave that aren’t on the page under the place’s name', () => {
    expect(listFoodType({ name: 'Corner Market', kind: 'Dairy cafe', food_type: 'Dairy' }, 'Corner Market\nGrocery\n18 Elm St').why).toMatch(/isn’t on the page under its name/)
  })

  it('reads a line of the page under the name, a form’s label not counting', () => {
    expect(listFoodType({ name: 'Golden Wok', kind: 'Restaurant', food_type: 'Meat' }, labelled, names)).toMatchObject({ value: 'Meat', from: 'Meat' })
    expect(listFoodType({ name: 'Sweet Spoon', kind: 'Restaurant', food_type: 'Dairy' }, labelled, names).value).toBe('Dairy')
    // Not the next place's line.
    expect(listFoodType({ name: 'Golden Wok', kind: 'Restaurant', food_type: 'Dairy' }, labelled, names).value).toBe('')
  })

  // The Vaad of the Five Towns' shape (the rehearsal, Dec 24): a row a
  // place, its name, town, Meat or Dairy and kind on one line.
  it('reads the rest of the name’s own line, where a list is a row a place', () => {
    const rows = ['Name Town Type Kind', 'Golden Wok Elmtown Meat Restaurant', 'Sweet Spoon Rivertown Dairy Restaurant, Cafe', 'Bagel Bin on Main Elmtown Dairy Parve Cafe, Bagels', 'Bagel Bin Hilltown Parve Bakery', 'Corner Market Elmtown Supermarket'].join('\n')
    const listed = ['Golden Wok', 'Sweet Spoon', 'Bagel Bin on Main', 'Bagel Bin', 'Corner Market']
    expect(listFoodType({ name: 'Golden Wok', kind: 'Restaurant', food_type: 'Meat' }, rows, listed)).toMatchObject({ value: 'Meat' })
    expect(listFoodType({ name: 'Sweet Spoon', kind: 'Restaurant, Cafe', food_type: 'Dairy' }, rows, listed).value).toBe('Dairy')
    // Its own row, not the row of a longer name that begins the same.
    expect(listFoodType({ name: 'Bagel Bin', kind: 'Bakery', food_type: 'Parve' }, rows, listed).value).toBe('Parve')
    // A row that names two says nothing; so does one the AI got wrong, and one that names none.
    expect(listFoodType({ name: 'Bagel Bin on Main', kind: 'Cafe, Bagels', food_type: 'Dairy' }, rows, listed).value).toBe('')
    expect(listFoodType({ name: 'Golden Wok', kind: 'Restaurant', food_type: 'Dairy' }, rows, listed).value).toBe('')
    expect(listFoodType({ name: 'Corner Market', kind: 'Supermarket', food_type: 'Meat' }, rows, listed).value).toBe('')
  })

  it('takes Pareve as Parve, and nothing that isn’t a choice', () => {
    expect(asFoodType('Pareve')).toBe('Parve')
    expect(asFoodType('meat')).toBe('Meat')
    expect(asFoodType('Vegan')).toBe('')
    expect(foodTypeIn('Cholov Yisroel: All Items')).toBe('')
    expect(foodTypeIn('Kosher Meats, Inc.')).toBe('')
  })

  it('joins the list and the site: either alone stands, two that differ say nothing', () => {
    expect(foodTypeFrom('Meat', '')).toEqual({ value: 'Meat', why: '' })
    expect(foodTypeFrom('', 'Dairy')).toEqual({ value: 'Dairy', why: '' })
    expect(foodTypeFrom('Dairy', 'Dairy').value).toBe('Dairy')
    expect(foodTypeFrom('Dairy', 'Parve')).toEqual({ value: '', why: 'the list says Dairy, its site Parve' })
  })
})
