import { describe, expect, it } from 'vitest'
import { chooseLinked, choosePlace, doorsOff, partOf, sameName, sameSpot, sellsFood, sharesName, streetNumber, streetOf, type GooglePlace } from './placeMatch'

const g = (name: string, address: string, types: string[] = ['restaurant', 'food'], status = 'OPERATIONAL'): GooglePlace => ({ placeId: `${name}|${address}`, name, address, status, types })
const anywhere = { inArea: () => true, areaKnown: true, areaLabel: 'PA' }
const inState = (state: string) => (a: string) => new RegExp(`, ${state} \\d{5}|, ${state},|, ${state}$`).test(a)

describe('streetNumber', () => {
  it('reads the number a building is at', () => {
    expect(streetNumber('2471 Albany Ave., West Hartford, CT')).toBe('2471')
    expect(streetNumber('Roosevelt Mall, 2329 Cottman Ave, Philadelphia, PA')).toBe('2329')
    expect(streetNumber('Hahaganah 21, Jerusalem, ISRAEL')).toBe('21')
    expect(streetNumber('80-02 Kew Gardens Rd')).toBe('8002')
    expect(streetNumber('4032-34 Spruce St.')).toBe('4032')
    expect(streetNumber('1 Penn Plaza')).toBe('1')
  })

  it('never takes a road’s number, a suite, a floor or a ZIP for it', () => {
    expect(streetNumber('Route 9, Howell, NJ')).toBeNull()
    expect(streetNumber('Rt 70 & Kings Hwy')).toBeNull()
    expect(streetNumber('Suite 200, 45 Main St')).toBe('45')
    expect(streetNumber('2nd Floor, 1500 Walnut St')).toBe('1500')
    expect(streetNumber('Lakewood, NJ 08701, USA')).toBeNull()
    expect(streetNumber('2373 US-9, Toms River, NJ 08755')).toBe('2373')
    expect(streetNumber('200 PA-183, Schuylkill Haven, PA 17972')).toBe('200')
    expect(streetNumber('290 8th Avenue')).toBe('290')
    expect(streetNumber('85 Tomlinson Rd. Unit 4, Huntingdon Valley')).toBe('85')
  })
})

describe('streetOf and sameSpot', () => {
  it('names the street after the number, whichever way it is written', () => {
    expect(streetOf('3540 West Peterson Avenue, Chicago, IL')).toBe('peterson')
    expect(streetOf('3542 W Peterson Ave')).toBe('peterson')
    expect(streetOf('145 S 13th St')).toBe('13th')
    expect(streetOf('500 Fifth Ave')).toBe('5th')
    // A direction that is the street's own name (Garde n Grille, Pawtucket).
    expect(streetOf('727 East Avenue, Pawtucket, RI')).toBe('east')
    expect(streetOf('727 East Ave, Pawtucket, RI 02860, USA')).toBe('east')
    expect(streetOf('150 East Broadway, New York')).toBe('broadway')
    expect(streetOf('Hahaganah 21, Jerusalem')).toBeNull()
  })

  it('is the same number on the same street, not the same number on another', () => {
    expect(sameSpot('2240 Marlton Tpke, Cherry Hill, NJ', '2240 Marlton Pike West, Cherry Hill Township, NJ 08002, USA')).toBe(true)
    // A direction written out (Portland's list, Dec 31).
    expect(sameSpot('4397 Southwest Vermont Street, Portland, OR', '4397 SW Vermont St, Portland, OR 97219, USA')).toBe(true)
    expect(sameSpot('150 East Broadway, New York, NY', '150 Ocean Ave, Brooklyn, NY')).toBe(false)
    expect(sameSpot('Hahaganah 21, Jerusalem', 'Ha-Hagana St 21, Jerusalem')).toBe(true)
    // A street's first word written short (Mikvah Mei Sara, Fort Washington).
    expect(sameSpot('1311 Fort Washington Avenue, Fort Washington, PA 19034', '1311 Ft Washington Ave, Fort Washington, PA 19034, USA')).toBe(true)
    // One street written as one word or two (Southside, Lakewood).
    expect(sameSpot('315 Cedar Bridge Ave, Lakewood, NJ 08701', '315 Cedarbridge Ave., Lakewood, NJ 08701')).toBe(true)
  })

  it('finds the same building numbered a few doors off, on the same street only', () => {
    expect(doorsOff('349 Montgomery Ave, Bala Cynwyd, PA', '345 Montgomery Ave, Bala Cynwyd, PA 19004')).toBe(345)
    expect(doorsOff('349 Montgomery Ave', '345 Lancaster Ave')).toBeNull()
    expect(doorsOff('349 Montgomery Ave', '348 Montgomery Ave')).toBeNull()
  })
})

describe('names', () => {
  it('needs every word that says which place it is, for a match on the name alone', () => {
    expect(sameName('Tessler Catering', 'Catering')).toBe(false)
    expect(sameName('Baked by Bracha', 'B Bakes NJ')).toBe(false)
    expect(sameName('Gotts Coffee.com', 'Gots Coffee')).toBe(true)
    expect(sameName('Serengeti dba ERL Food Services', 'Serengeti Steakhouse Baltimore')).toBe(true)
    expect(sameName('Jerky Joy', 'JerkyJoy')).toBe(true)
    expect(sameName('NPGS Main St.', 'NPGS')).toBe(true)
  })

  it('counts a shared word that names the place, never one any food place has', () => {
    expect(sharesName('Rita’s Water Ice - Roosevelt Mall', 'Rita’s Italian Ice & Frozen Custard')).toBe(true)
    expect(sharesName('Dunkin Donuts 3900 W. Dempster, Skokie', 'Dunkin’')).toBe(true)
    expect(sharesName('Kosher Corner', 'Morgan Hall North Food Court')).toBe(false)
    expect(sharesName('Kosher Experience - Marlton Tpke', 'ShopRite of Garden State Pavilion')).toBe(false)
    expect(sharesName('Seed + Mill', 'The Little One')).toBe(false)
    expect(sharesName('The Kosher Bakery', 'Kosher Bakery & Cafe')).toBe(false)
  })
})

describe('sellsFood', () => {
  it('goes by Google’s whole kinds, not letters inside them', () => {
    expect(sellsFood(['bakery', 'store'])).toBe(true)
    expect(sellsFood(['barber_shop', 'point_of_interest'])).toBe(false)
    expect(sellsFood(['book_store', 'store'])).toBe(false)
    expect(sellsFood(['university', 'establishment'])).toBe(false)
  })
})

describe('partOf', () => {
  const wholeFoods = g('Whole Foods Market', '1558 Kings Hwy N, Cherry Hill Township, NJ 08034, USA', ['supermarket', 'grocery_or_supermarket', 'food', 'store'])
  const giant = g('GIANT', '737 Huntingdon Pike, Huntingdon Valley, PA 19006, USA', ['supermarket', 'food', 'store'])

  it('sees a counter or a bakery inside a store', () => {
    expect(partOf({ name: 'Whole Foods - Fresh Fish Counter', address: '1558 Kings Hwy N, Cherry Hill Township, NJ' }, wholeFoods)).toBe(true)
    expect(partOf({ name: 'GIANT - Huntingdon Pike', address: '737 Huntingdon Pike, Huntingdon Valley, PA', storeType: 'Bakery' }, giant)).toBe(true)
  })

  it('leaves a store the list names as the store', () => {
    expect(partOf({ name: 'GIANT - Huntingdon Pike', address: '737 Huntingdon Pike, Huntingdon Valley, PA' }, giant)).toBe(false)
    expect(partOf({ name: 'Evergreen', address: 'Lakewood, NJ' }, g('Evergreen Kosher Market', '945 River Ave, Lakewood, NJ 08701, USA', ['supermarket', 'food']))).toBe(false)
    expect(partOf({ name: 'Rita’s Water Ice', address: '110 Yorktown Plz', storeType: 'Ice Cream & Treats' }, g('Rita’s Italian Ice', '110 Yorktown Plz, Elkins Park, PA', ['food', 'store']))).toBe(false)
  })
})

describe('choosePlace', () => {
  it('takes the place at the list’s number whose name shares a word with it', () => {
    const c = choosePlace({ name: 'Rita’s Water Ice - Roosevelt Mall', address: 'Roosevelt Mall, 2329 Cottman Ave, Philadelphia, PA' }, [g('Rita’s Italian Ice & Frozen Custard', 'Roosevelt Mall, 2329 Cottman Ave, Philadelphia, PA 19149, USA')], anywhere)
    expect(c.place?.name).toBe('Rita’s Italian Ice & Frozen Custard')
    expect(c.how).toBe('at the street number')
  })

  it('never takes another name at that number: it waits, saying what is there (Seed + Mill, Kosher Experience)', () => {
    const seed = choosePlace({ name: 'Seed + Mill', address: '150 East Broadway, New York, NY' }, [g('The Little One', '150 E Broadway, New York, NY 10002, USA')], anywhere)
    expect(seed.place).toBeNull()
    expect(seed.how).toBe('waits for a person: at 150 Google has The Little One, another name')
    const kosher = choosePlace({ name: 'Kosher Experience - Marlton Tpke', address: '2240 Marlton Tpke, Cherry Hill Township, NJ' }, [g('ShopRite of Garden State Pavilion', '2240 Marlton Pike West, Cherry Hill Township, NJ 08002, USA', ['supermarket', 'food'])], anywhere)
    expect(kosher.place).toBeNull()
    expect(kosher.offered.map((o) => o.name)).toEqual(['ShopRite of Garden State Pavilion'])
  })

  it('never takes the same number on another street, or in another state', () => {
    const other = choosePlace({ name: 'Mama’s Pizza', address: '123 Main St, Lakewood, NJ' }, [g('Mama’s Pizza', '123 Ocean Ave, Brooklyn, NY 11225, USA')], { ...anywhere, inArea: inState('NJ') })
    expect(other.place).toBeNull()
    const street = choosePlace({ name: 'Mama’s Pizza', address: '123 Main St, Lakewood, NJ' }, [g('Mama’s Pizza', '123 Clifton Ave, Lakewood, NJ 08701, USA')], { ...anywhere, inArea: inState('NJ') })
    expect(street.place).toBeNull()
  })

  it('leaves a counter inside a store to a person (Whole Foods, GIANT’s bakery)', () => {
    const c = choosePlace({ name: 'Whole Foods - Fresh Fish Counter', address: '1558 Kings Hwy N, Cherry Hill Township, NJ' }, [g('Whole Foods Market', '1558 Kings Hwy N, Cherry Hill Township, NJ 08034, USA', ['supermarket', 'food', 'store'])], anywhere)
    expect(c.place).toBeNull()
    expect(c.how).toBe('waits for a person: it looks like part of Whole Foods Market, not the whole store')
  })

  it('leaves a place Google says has closed for good to a person (Kilwins)', () => {
    const c = choosePlace({ name: 'Kilwins', address: '145 S 13th St, Philadelphia, PA 19107' }, [g('Kilwins Ice Cream - Chocolate - Fudge', '145 S 13th St, Philadelphia, PA 19107, USA', ['food', 'store'], 'CLOSED_PERMANENTLY')], anywhere)
    expect(c.place).toBeNull()
    expect(c.how).toBe('waits for a person: Google says it has closed for good')
  })

  it('leaves a place that isn’t somewhere to buy food to a person', () => {
    const c = choosePlace({ name: 'Shalom', address: '10 Main St, Lakewood, NJ' }, [g('Shalom Barbers', '10 Main St, Lakewood, NJ 08701, USA', ['barber_shop', 'establishment'])], anywhere)
    expect(c.place).toBeNull()
    expect(c.how).toContain('not somewhere to buy food')
  })

  it('takes the same name a few doors off on the same street', () => {
    const c = choosePlace({ name: 'Coco Artisan Sweets Inc.', address: '3540 West Peterson Avenue, Chicago, IL' }, [g('Coco Artisan Sweets', '3542 W Peterson Ave, Chicago, IL 60659, USA', ['bakery', 'food'])], anywhere)
    expect(c.how).toBe('a few doors off (3542, the list says 3540)')
  })

  it('takes the one place with the list’s website, and leaves a chain’s branches to a person (Spicy Moon)', () => {
    const one = g('Soda Club', '95 Avenue A, New York, NY 10009, USA')
    const taken = choosePlace({ name: 'Soda Club', address: '', website: 'https://www.overthrowhospitality.com/location/soda-club/' }, [one], { ...anywhere, websites: new Map([[one.placeId, 'https://overthrowhospitality.com/']]) })
    expect(taken.how).toBe('same website')
    const branches = [g('Spicy Moon East Village', '328 E 6th St, New York, NY'), g('Spicy Moon West Village', '68 W 3rd St, New York, NY'), g('Spicy Moon Bowery', '265 Bowery, New York, NY')]
    const chain = choosePlace({ name: 'Spicy Moon', address: '', website: 'https://www.spicymoonnyc.com/' }, branches, { ...anywhere, websites: new Map(branches.map((b) => [b.placeId, 'https://spicymoonnyc.com/menu'])) })
    expect(chain.place).toBeNull()
    expect(chain.how).toBe('waits for a person: 3 branches share the website the list links')
  })

  it('matches on the name alone only where the list says which town or state', () => {
    const found = [g('Sababa Falafel', '100 Main St, Los Angeles, CA 90001, USA')]
    expect(choosePlace({ name: 'Sababa Falafel', address: '' }, found, { inArea: () => true, areaKnown: false, areaLabel: 'the area' }).how).toBe('waits for a person: the list gives no address, and no town or state to look in')
    expect(choosePlace({ name: 'Sababa Falafel', address: '' }, found, { inArea: inState('PA'), areaKnown: true, areaLabel: 'PA' }).how).toBe('waits for a person: none by that name in PA')
    expect(choosePlace({ name: 'Deli West', address: '' }, [g('Deli West', '136 Hillside Blvd, Lakewood, NJ 08701, USA')], { inArea: inState('NJ'), areaKnown: true, areaLabel: 'NJ' }).how).toBe('by name, the only one in NJ')
    expect(choosePlace({ name: 'Four Corners', address: '' }, [g('Four Corners Kosher Bagel & Cafe', '600 E County Line Rd, Lakewood, NJ 08701, USA'), g('Four Corners Kosher Bagel & Cafe', '1203 River Ave, Lakewood, NJ 08701, USA')], { inArea: inState('NJ'), areaKnown: true, areaLabel: 'NJ' }).how).toBe('waits for a person: 2 by that name')
  })
})

describe('chooseLinked', () => {
  it('takes the list’s own Google Maps link when name, area and number agree, and says why not otherwise', () => {
    const nj = inState('NJ')
    expect(chooseLinked({ name: 'Magical Sweet Shop', address: '200 White Horse Rd E, Voorhees Township, NJ' }, g('Magical Sweet Shop', '200 White Horse Rd E, Voorhees Township, NJ 08043, USA', ['bakery']), nj)).toMatchObject({ how: 'its own Google Maps link' })
    expect(chooseLinked({ name: 'Shevy’s Babka Paradise - Spring Garden St', address: '2000 Spring Garden St., Philadelphia, PA' }, g('Babka Paradise', '11 NY-340, Orangeburg, NY 10962, USA', ['bakery']), inState('PA'))).toEqual({ refused: 'another area' })
    expect(chooseLinked({ name: 'The Brazilian BBQ', address: '121 Independence Mall East, Philadelphia, PA' }, g('Kahal Kadosh Mikveh Israel', '44 N 4th St, Philadelphia, PA 19106, USA', ['synagogue']), inState('PA'))).toEqual({ refused: 'another name' })
    // A counter inside the store its link opens, and a place that has closed.
    expect(chooseLinked({ name: 'Whole Foods - Fresh Fish Counter', address: '1558 Kings Hwy N, Cherry Hill Township, NJ' }, g('Whole Foods Market', '1558 Kings Hwy N, Cherry Hill Township, NJ 08034, USA', ['supermarket', 'food']), nj)).toMatchObject({ place: null })
    expect(chooseLinked({ name: 'Z Candy Bar', address: '304 Levering Mill Rd #1, Bala Cynwyd, PA' }, g('Z Candy Bar', '304 Levering Mill Rd #1, Bala Cynwyd, PA 19004, USA', ['food', 'store'], 'CLOSED_PERMANENTLY'), inState('PA'))).toMatchObject({ place: null, how: 'waits for a person: Google says it has closed for good' })
  })
})

// Dec 22, the matching exam's first catch: Star-K's "Carltun on the Bay
// Glatt Kosher Caterers at Temple Israel of Great Neck" was taken as
// "Lederman Caterers", another caterer at the temple's address.
describe('a word every caterer has is not a shared name', () => {
  it('"Caterers" and "Glatt" don’t make two caterers one', () => {
    expect(sharesName('Carltun on the Bay Glatt Kosher Caterers at Temple Israel of Great Neck', 'Lederman Caterers')).toBe(false)
    expect(sharesName('Ram Caterers Congregation Old Westbury', 'Ram Caterers of Old Westbury')).toBe(true)
  })
})

// Dec 22, from the set-aside lists (a made-up address here): a half after
// the street number was read as the street.
describe('a half after the street number', () => {
  it('is part of the number, so the street is still the street', () => {
    expect(streetOf('204 1/2 Main St, Springfield, IL')).toBe('main')
    expect(streetNumber('204 1/2 Main St, Springfield, IL')).toBe('204')
    expect(sameSpot('204 1/2 Main St, Springfield, IL', '204 W Main St, Springfield, IL 62701, USA')).toBe(true)
    expect(sameSpot('204 1/2 Main St, Springfield, IL', '204 Oak St, Springfield, IL 62701, USA')).toBe(false)
  })
})


// A place's own phone as a second thing to match on (the user, Dec 23:
// "I like the phone idea"). Made-up places.
describe('the list’s phone, tried before a place waits', () => {
  const place = (name: string, address: string, phone?: string, extra: Partial<GooglePlace> = {}): GooglePlace => ({ placeId: name, name, address, status: 'OPERATIONAL', types: ['bakery', 'food'], ...(phone ? { phone } : {}), ...extra })
  const opts = { inArea: (a: string) => /Springfield/.test(a), areaKnown: true, areaLabel: 'its town' }

  it('settles two digits swapped in the street number', () => {
    const line = { name: 'Made-up Bakery', address: '12341 Main St, Springfield', phone: '(555) 201-3344' }
    const g = [place('Made-Up Bakery & Cafe', '12431 Main St, Springfield, IL', '+1 555-201-3344'), place('Corner Deli', '12341 Main St, Springfield, IL', '555-777-0000', { types: ['restaurant', 'food'] })]
    const got = choosePlace(line, g, opts)
    expect(got.place?.name).toBe('Made-Up Bakery & Cafe')
    expect(got.how).toMatch(/^same phone number/)
    // With no phone on the list it waits, as before.
    expect(choosePlace({ ...line, phone: undefined }, g, opts).place).toBeNull()
  })

  it('tells two of one name apart', () => {
    const line = { name: 'Made-up Pizza', address: '', phone: '555.201.9000' }
    const g = [place('Made-up Pizza', '10 Oak Ave, Springfield, IL', '(555) 201-9000', { types: ['restaurant', 'food'] }), place('Made-up Pizza', '900 Elm Rd, Springfield, IL', '(555) 201-9111', { types: ['restaurant', 'food'] })]
    expect(choosePlace(line, g, opts).place?.address).toBe('10 Oak Ave, Springfield, IL')
  })

  it('takes another name at the list’s own street number', () => {
    const line = { name: 'Made-up Sweets', address: '40 Oak Ave, Springfield', phone: '555-201-4000' }
    const g = [place('The Candy Room', '40 Oak Ave, Springfield, IL', '555-201-4000')]
    expect(choosePlace(line, g, opts).place?.name).toBe('The Candy Room')
  })

  it('isn’t enough alone: another name at another address, another town, or a number two places share', () => {
    const line = { name: 'Made-up Caterers', address: '40 Oak Ave, Springfield', phone: '555-201-4000' }
    // A caterer and the hall it works from can share a phone.
    expect(choosePlace(line, [place('Temple Hall', '7 Pine St, Springfield, IL', '555-201-4000')], opts).place).toBeNull()
    expect(choosePlace({ ...line, name: 'Made-up Bakery' }, [place('Made-up Bakery', '40 Oak Ave, Shelbyville, IL', '555-201-4000')], opts).place).toBeNull()
    const chain = [place('Made-up Caterers North', '1 A St, Springfield, IL', '555-201-4000'), place('Made-up Caterers South', '2 B St, Springfield, IL', '555-201-4000')]
    expect(choosePlace(line, chain, opts).place).toBeNull()
  })

  it('never overrides what every taken place must pass', () => {
    const line = { name: 'Made-up Bakery', address: '12341 Main St, Springfield', phone: '555-201-3344' }
    const closed = [place('Made-up Bakery', '12431 Main St, Springfield, IL', '555-201-3344', { status: 'CLOSED_PERMANENTLY' })]
    const got = choosePlace(line, closed, opts)
    expect(got.place).toBeNull()
    expect(got.how).toMatch(/closed for good/)
  })

  it('reads the list’s phone from the lines by the place’s name, and not when the name is there twice', async () => {
    const { phoneBeside, phoneDigits } = await import('./placeMatch')
    const list = 'Made-up Bakery\n12341 Main St\n(555) 201-3344\nCorner Deli\n9 Oak Ave\n555-777-0000\nMade-up Pizza\n10 Oak Ave\n555-201-9000\nSome text\nMore text\nMade-up Pizza\n900 Elm Rd\n555-201-9111'
    expect(phoneBeside(list, 'Made-up Bakery')).toBe('(555) 201-3344')
    expect(phoneBeside(list, 'Corner Deli')).toBe('555-777-0000')
    expect(phoneBeside(list, 'Made-up Pizza')).toBeNull()
    expect(phoneBeside(list, 'Not On It')).toBeNull()
    // A page that says a name as a title, a heading and over its address is one entry.
    expect(phoneBeside('Made-up Deli\nMade-up Deli\nEstablishment Info\nMade-up Deli\n5 Oak Ave, Springfield\n555-201-5000\nNext Place\n555-201-6000', 'Made-up Deli')).toBe('555-201-5000')
    expect(phoneDigits('+1 (555) 201-3344')).toBe('5552013344')
    expect(phoneDigits('201-3344')).toBeNull()
  })
})

// Which of a list's places the food page shows (decided Dec 23: counters
// and caterers yes; wholesale, institutions and, for now, a university's
// dining hall no). Made-up lines, worded as agencies word theirs.
describe('the kind of place a list’s line is', () => {
  it('goes by what the list calls it', async () => {
    const { listKind } = await import('./placeMatch')
    expect(listKind({ name: 'Made-up Foods Inc. (Wholesale – with symbol only)' })).toBe('wholesale')
    expect(listKind({ name: 'Cola Bottling Group' })).toBe('wholesale')
    expect(listKind({ name: 'Kosher Dining at Made-up University' })).toBe('dining')
    expect(listKind({ name: 'Cafe 613 at State Hillel' })).toBe('dining')
    expect(listKind({ name: 'The Harvey Enrichment Center' })).toBe('institution')
    expect(listKind({ name: 'Community Food Program' })).toBe('institution')
    expect(listKind({ name: 'Made-up Events', storeType: 'Catering' })).toBe('caterer')
    expect(listKind({ name: 'Glatt Caterers at Temple Example' })).toBe('caterer')
    expect(listKind({ name: 'SuperMart - Fresh Fish Counter' })).toBe('counter')
    expect(listKind({ name: 'Made-up Pizza', storeType: 'Restaurant' })).toBe('shop')
    // A name that only sounds like one of these is a shop.
    expect(listKind({ name: 'The Bagel Center' })).toBe('shop')
    expect(listKind({ name: 'Old School Deli' })).toBe('shop')
    expect(listKind({ name: 'Made-up Hebrew Day School' })).toBe('institution')
  })

  it('leaves wholesale, institutions and dining halls off without weighing Google’s places', () => {
    const place: GooglePlace = { placeId: 'p', name: 'Made-up Foods Inc.', address: '1800 Dock St, Springfield, IL', status: 'OPERATIONAL', types: ['food', 'store'] }
    const opts = { inArea: () => true, areaKnown: true, areaLabel: 'its town' }
    const plant = choosePlace({ name: 'Made-up Foods Inc. (Wholesale – with symbol only)', address: '1800 Dock St, Springfield' }, [place], opts)
    expect(plant.place).toBeNull()
    expect(plant.how).toMatch(/^left off: wholesale/)
    expect(plant.offered).toEqual([])
    const hall = choosePlace({ name: 'Kosher Dining at Made-up University', address: '1800 Dock St, Springfield' }, [place], opts)
    expect(hall.place).toBeNull()
    expect(hall.how).toMatch(/^left off: a university’s or Hillel’s dining hall/)
    expect(hall.offered).toEqual([])
    // A caterer is matched as any place is.
    expect(choosePlace({ name: 'Made-up Foods Catering', address: '1800 Dock St, Springfield', storeType: 'Catering' }, [place], opts).place).toBe(place)
  })
})

// Four right places that waited on Atlanta's list (Dec 23). Made-up
// places, named and addressed the way those were.
describe('right places that waited', () => {
  const place = (name: string, address: string, types: string[]): GooglePlace => ({ placeId: name, name, address, status: 'OPERATIONAL', types })
  const opts = { inArea: () => true, areaKnown: true, areaLabel: 'its town' }

  it('a store under its own name is the store, whatever the list calls its trade', () => {
    const grocer = place('The Made-up Gourmet', '21 Oak Rd NE, Springfield, IL', ['grocery_or_supermarket', 'food', 'store'])
    expect(choosePlace({ name: 'Made-up Gourmet', address: '21 Oak Rd, Springfield', storeType: 'Catering' }, [grocer], opts).place).toBe(grocer)
    const market = place('Tip Top Made-up Market', '22 Oak Rd, Springfield, IL', ['grocery_or_supermarket', 'food', 'store'])
    expect(choosePlace({ name: 'TipTop Made-up Market', address: '22 Oak Rd, Springfield', storeType: 'Restaurant' }, [market], opts).place).toBe(market)
    // A counter in a store still waits.
    const big = place('SuperMart', '30 Oak Rd, Springfield, IL', ['grocery_or_supermarket', 'food', 'store'])
    expect(choosePlace({ name: 'SuperMart - Oak Road', address: '30 Oak Rd, Springfield', storeType: 'Bakery' }, [big], opts).place).toBeNull()
  })

  it('a name whose own word is two letters is Google’s when Google’s begins with all of it', () => {
    const g = place('AB Catering Co. | Kosher Catering | Springfield IL', '52 Elm Dr, Springfield, IL', ['food'])
    expect(choosePlace({ name: 'AB Catering Co', address: '52 Elm Dr, Springfield' }, [g], opts).place).toBe(g)
    expect(sharesName('AB Deli', 'CD Deli')).toBe(false)
  })

  it('a numbered road is one road however it is written', async () => {
    const { roadNumber } = await import('./placeMatch')
    expect(sameSpot('6689 Highway 85, Ste 85, Riverdale, GA', '6689 GA-85 Ste 85, Riverdale, GA 30274, USA')).toBe(true)
    expect(sameSpot('120 Route 9 North, Springfield', '120 US-9, Springfield, NJ')).toBe(true)
    expect(sameSpot('6689 Highway 85, Riverdale, GA', '6689 GA-138, Riverdale, GA')).toBe(false)
    expect(roadNumber('15 Main St, Springfield')).toBeNull()
  })
})
