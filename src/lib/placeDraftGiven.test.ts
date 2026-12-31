import { describe, it, expect } from 'vitest'
import { carriesAt, addressOnPage, nameCarries, ownSiteFrom, ownWords, agencyChoice, isCalendarAddress, pageGivesAddress, linkedPages, listNames, mapsName, outLinks, readGiven, sameSite, siteName, splitGiven, SHUL_ABOUT_LINKS } from './placeDraftGiven'

describe('what an admin gave', () => {
  it('tells a website, a Maps link and a name apart', () => {
    expect(readGiven('madeupshul.example')).toEqual({ kind: 'website', url: 'https://madeupshul.example/' })
    expect(readGiven(' https://www.madeupgrill.example/menu ')).toEqual({ kind: 'website', url: 'https://www.madeupgrill.example/menu' })
    expect(readGiven('https://maps.app.goo.gl/AbCd123')?.kind).toBe('maps')
    expect(readGiven('https://www.google.com/maps/place/Made-up+Grill/@39.9,-75.1,17z')?.kind).toBe('maps')
    // Google itself, not its maps, is a website like any other.
    expect(readGiven('https://www.google.com/search?q=x')?.kind).toBe('website')
    expect(readGiven('Made-up  Grill, 12 Elm St.')).toEqual({ kind: 'name', name: 'Made-up Grill, 12 Elm St.' })
    expect(readGiven('   ')).toBeNull()
  })

  it('takes several at once, a line each, the same one once', () => {
    expect(splitGiven('a.example\n\n Made-up Grill \na.example')).toEqual(['a.example', 'Made-up Grill'])
    expect(splitGiven(Array.from({ length: 14 }, (_, i) => `place ${i}`).join('\n'))).toHaveLength(10)
  })

  it('reads the place a Maps link names, and none off coordinates', () => {
    expect(mapsName('https://www.google.com/maps/place/Made-up+Grill/@39.9,-75.1,17z')).toBe('Made-up Grill')
    expect(mapsName('https://maps.google.com/?q=Made-up%20Shul')).toBe('Made-up Shul')
    expect(mapsName('https://www.google.com/maps/place/39.95,-75.16/@39.95,-75.16,17z')).toBeNull()
    expect(mapsName('https://www.google.com/maps/@39.9,-75.1,17z')).toBeNull()
  })
})

describe('a site, by code', () => {
  it('takes a website’s own name for itself', () => {
    expect(siteName('<meta property="og:site_name" content="Made-up Shul &amp; Center"><title>Home</title>')).toBe('Made-up Shul & Center')
    expect(siteName('<title>Home | Made-up Shul</title>')).toBe('Made-up Shul')
    expect(siteName('<title>Made-up Grill – Kosher Steakhouse</title>')).toBe('Made-up Grill')
    expect(siteName('<title>Welcome</title>')).toBe('')
  })

  it('knows the same site, www or not', () => {
    expect(sameSite('https://www.madeup.example/a', 'http://madeup.example')).toBe(true)
    expect(sameSite('https://madeup.example', 'https://other.example')).toBe(false)
    expect(sameSite(null, null)).toBe(false)
  })

  it('finds the pages for who a place is, on its own site only', () => {
    const html = '<a href="/about-us">Who we are</a><a href="https://other.example/about">About</a><a href="/files/about.pdf">About</a><a href="/t">Davening Times</a><a href="/about-us">About again</a>'
    expect(linkedPages(html, 'https://madeup.example/', SHUL_ABOUT_LINKS)).toEqual(['https://madeup.example/about-us', 'https://madeup.example/t'])
    expect(outLinks(html + '<a href="https://www.ou.org/">OU</a>', 'https://madeup.example/')).toEqual(['other.example', 'www.ou.org'])
  })

  it('a list names a place by its whole name, and not by a short one inside another', () => {
    const list = 'Establishments: Made-Up Grill & Bar, 12 Elm St. Zoe’s Kitchen, 4 Oak Ave.'
    expect(listNames(list, 'Made-up Grill and Bar')).toBe(true)
    expect(listNames(list, 'Made-up Bakery')).toBe(false)
    expect(listNames(list, 'Zoe')).toBe(false)
    expect(listNames(list, 'Zoes Kitchen')).toBe(true)
  })

  it('a page gives an address by its number and its street’s own name', () => {
    expect(pageGivesAddress('Visit us: 1500 Walnut Street, Suite 206', '1500 Walnut St #206, Made-up City, PA')).toBe(true)
    expect(pageGivesAddress('Find us at 12 N. Elm Ave.', '12 N Elm Ave, Made-up City, PA')).toBe(true)
    expect(pageGivesAddress('Founded in 1500. We meet on Walnut Street.'.replace('1500.', '1500, long ago, back in the old country, and since then'), '1500 Walnut St, Made-up City, PA')).toBe(false)
    expect(pageGivesAddress('Call 215-555-1500 or visit Oak Lane', '1500 Walnut St, Made-up City, PA')).toBe(false)
    expect(pageGivesAddress('anything', '')).toBe(false)
  })

  it('a calendar is known by its address, and a home page isn’t one', () => {
    for (const u of ['https://madeupshul.example/calendar', 'https://madeupshul.example/events/', 'https://madeupshul.example/upcoming-events', 'https://calendar.google.com/calendar/embed?src=x', 'https://madeupshul.example/feed.ics']) expect(isCalendarAddress(u), u).toBe(true)
    for (const u of ['https://madeupshul.example/', 'https://madeupshul.example/about', 'https://eventspace.example/', 'https://madeupshul.example/prevention']) expect(isCalendarAddress(u), u).toBe(false)
  })

  it('an agency is one of the field’s choices, or none', () => {
    const options = [{ value: 'keystone', label: 'Keystone-K' }, { value: 'Community Kashrus', label: 'Community Kashrus' }]
    expect(agencyChoice('Keystone-K Kosher Supervision', options)).toBe('keystone')
    expect(agencyChoice('Community Kashrus', options)).toBe('Community Kashrus')
    expect(agencyChoice('Atlanta Kashruth Commission', options)).toBe('')
    expect(agencyChoice('', options)).toBe('')
  })
})

// The rehearsal, Dec 24: "Agudas Achim Lawrence Mikvah" was taken for a
// neighbouring mikvah that shared the words "Lawrence" and "Mikvah". Made-up
// names below, in the same shapes.
describe('a place found for a name given', () => {
  const at = (address: string) => ({ address, region: 'Bigcity, NY' })

  it('the name’s own words: not its kind, not where it is', () => {
    expect(ownWords('Ohr Made-up Elmtown Mikvah', at('5 Oak St, Rivertown, NY 11000, USA'))).toEqual(['ohr', 'made', 'elmtown'])
    expect(ownWords('Made-up Grill Elmtown', at('9 Main St, Elmtown, NY 11000, USA'))).toEqual(['made', 'grill'])
    expect(ownWords('Elmtown Mikvah', at('9 Main St, Elmtown, NY 11000, USA'))).toEqual([])
  })

  it('a neighbour that shares a town and a kind of place is not it', () => {
    expect(nameCarries('The Rivertown - Elmtown Community Mikvah', 'Ohr Madeup Elmtown Mikvah', at('5 Oak St, Rivertown, NY 11000, USA'))).toBe(false)
    expect(nameCarries('Congregation Ohr Chadash', 'Ohr Madeup Elmtown', at('5 Oak St, Rivertown, NY'))).toBe(false)
  })

  it('the place itself is, however it spells or pads its name', () => {
    expect(nameCarries('Madeup Grill', 'Madeup Grill Elmtown', at('9 Main St, Elmtown, NY 11000, USA'))).toBe(true)
    // What a list adds in brackets isn't the name (Providence's list, Dec 31).
    expect(nameCarries('MADEUP Bakers', 'Madeup Bakers (formerly Oldname Bakery)', at('63 Commercial Way, Elmtown, RI, USA'))).toBe(true)
    expect(nameCarries('Grove Lane Mikva', 'Grove Lane Mikvah Elmtown', at('1 Grove Ave, Elmtown, NY'))).toBe(true)
    expect(nameCarries('Agudath Israel of the Made-up Towns', 'Agudas Israel of Made-up Towns', at('8 Elm Blvd, Elmtown, NY'))).toBe(true)
    expect(nameCarries('Congregation Beth Madeup', 'Bais Madeup', at('8 Elm Blvd, Elmtown, NY'))).toBe(true)
    expect(nameCarries('David’s Madeup Pizza', "David's Madeup Pizza Elmtown", at('8 Elm Blvd, Elmtown, NY'))).toBe(true)
  })

  it('a name of two own words needs both; a longer one, most', () => {
    expect(nameCarries('Beth Israel', 'Beth Madeup', at(''))).toBe(false)
    expect(nameCarries('Young Israel of Elmtown Heights', 'Young Israel of Elmtown Heights North', at(''))).toBe(true)
  })

  it('a name with no words of its own is matched whole', () => {
    expect(nameCarries('Elmtown Mikvah', 'Elmtown Mikvah', at('9 Main St, Elmtown, NY'))).toBe(true)
    expect(nameCarries('Rivertown Mikvah', 'Elmtown Mikvah', at('9 Main St, Elmtown, NY'))).toBe(false)
  })
})

describe('what a page says of itself, and what a web search answered', () => {
  it('a street address a page gives, a street with no "St" included', () => {
    expect(addressOnPage('Visit us. 200 Broadway, Elmtown, NY 11559 Call us')).toBe('200 Broadway, Elmtown, NY 11559')
    expect(addressOnPage('We are at 12 Oak Street Rivertown NY 11000-1234.')).toBe('12 Oak Street, Rivertown, NY 11000')
    expect(addressOnPage('Open daily. Call 555-0100.')).toBeNull()
  })

  // aalawrence.org/mikvah.html (Dec 24): a shul's page of the mikvahs near
  // it, each a name, then when it's open, then an address with no zip.
  it('with no zip, and on a page listing several places, the one after the name', () => {
    const page = 'Mikvah Rivertown Community Mikvah 1121A Sage Street Rivertown, NY Appointments required 555-0100 Ohr Madeup Elmtown Mikvah Friday night/Yomim Tovim 200 Broadway Elmtown, NY Appointments required 555-0100 Grove Lane Mikvah 134 Grove Avenue Hilltown, NY 555-0199'
    expect(addressOnPage(page)).toBe('1121A Sage Street, Rivertown, NY')
    expect(addressOnPage(page, 'Ohr Madeup Elmtown Mikvah')).toBe('200 Broadway, Elmtown, NY')
    expect(addressOnPage(page, 'Grove Lane Mikvah')).toBe('134 Grove Avenue, Hilltown, NY')
    // A place the page doesn't name has no address on it.
    expect(addressOnPage(page, 'Beis Nowhere Mikvah')).toBeNull()
    // A sentence with a number in it is no address.
    expect(addressOnPage('We have 200 Members today, and more each year.')).toBeNull()
  })

  it('a place’s own site from a search’s answer; never a directory or a social page', () => {
    expect(ownSiteFrom('https://www.madeupshul.example/mikvah.html ')).toBe('https://www.madeupshul.example/mikvah.html')
    expect(ownSiteFrom('Its site is https://madeup.example/?utm=x.')).toBe('https://madeup.example/')
    expect(ownSiteFrom('https://www.facebook.com/madeup')).toBeNull()
    expect(ownSiteFrom('https://www.yelp.com/biz/madeup')).toBeNull()
    expect(ownSiteFrom('https://www.mikvah.org/mikvah191')).toBeNull()
    expect(ownSiteFrom('NONE')).toBeNull()
    // A sentence with a map link before the site: the site is still found.
    expect(ownSiteFrom('## [Madeup Mikvah](https://www.google.com/maps/search/Madeup+Mikvah) Its page is https://madeupshul.example/mikvah.html.')).toBe('https://madeupshul.example/mikvah.html')
    expect(ownSiteFrom('## [Madeup Mikvah](https://www.google.com/maps/search/Madeup+Mikvah) is at 200 Broadway.')).toBeNull()
  })
})

// A city never read (Memphis, Dec 26): "Zayde’s NYC Deli" was given, and
// Google's "NYC Deli & Market", a corner shop, was drafted for it.
describe('a name is matched by the word it begins with', () => {
  const where = { region: 'Elmtown, PA' }
  it('a place that has the rest of the name and not its first word is another place', () => {
    expect(nameCarries('ELM Deli & Market', 'Zev’s ELM Deli Elmtown', where)).toBe(false)
    expect(nameCarries('Zev’s ELM Deli', 'Zev’s ELM Deli Elmtown', where)).toBe(true)
    // A longer name still allows a word left out, never its first.
    expect(nameCarries('Made-up Israel of Oak Park', 'Made-up Israel of the Oak Park Area', where)).toBe(true)
    expect(nameCarries('Israel of the Oak Park Area', 'Made-up Israel of the Oak Park Area', where)).toBe(false)
  })

  it('a "The" the list writes and Google leaves off is not the word a name begins with', () => {
    expect(nameCarries('Oak Barrel Poultry Co', 'The Oak Barrel Poultry Company', where)).toBe(true)
    expect(nameCarries('Barrel Poultry Co', 'The Oak Barrel Poultry Company', where)).toBe(false)
  })
})

// Memphis's mikvah, Dec 26: its address was on its own page, after a
// welcome, with a space before the comma, and was not read.
describe('an address a little way down a place’s own page', () => {
  it('is read past a welcome, and with a space left before its comma', () => {
    const page = `Made-up Mikvah HOURS DONATE MAKE RESERVATION BECOME A MEMBER Welcome to the newly designed Made-up Mikvah at Elm Street Shul If you have any questions, please contact the Rabbi 555 683 7485 New Modern Design Handicap Accessible Mikvah Location 400 S. Oak Road Elmtown , PA 19000 USA 555 625 1016`
    expect(addressOnPage(page, 'Made-up Mikvah')).toBe('400 S. Oak Road, Elmtown, PA 19000')
  })
})

// Washington, Dec 26: two drafts said "Its site gives another" address
// when the site gave the same one.
describe('a site that gives Google’s address, written its own way', () => {
  it('a number with a letter after it, and a street named by one letter', () => {
    expect(pageGivesAddress('Visit us at 1370B Elmwood Dr., Elmtown, PA 19000', '1370B Elmwood Dr, Elmtown, PA 19000, USA')).toBe(true)
    expect(pageGivesAddress('5787\n2801 N Street, NW Elmtown, DC 20007', '2801 N St NW, Elmtown, DC 20007, USA')).toBe(true)
    // Another street at the same number is still another address.
    expect(pageGivesAddress('2801 Oak Street, Elmtown', '2801 N St NW, Elmtown, DC 20007, USA')).toBe(false)
  })
})

// Washington's directory, Dec 26: places written out on the list and short
// on Maps, at the very same address, were left off Maps.
describe('a place found at the address a list gives, under a name that begins the same', () => {
  const where = { region: 'Elmtown, PA' }
  it('is that place, though the list writes more of the name or spells it its own way', () => {
    expect(carriesAt('Holy Elm!', '1331 Oak Dr, Elmtown, PA 19000, USA', 'Holy Elm Kosher Chinese Takeout, 1331 Oak Drive, Elmtown, PA', where)).toBe(true)
    expect(carriesAt('Signature Caterers', '5412 Ash Rd, Elmtown, PA 19000, USA', 'Signature Catering, 5412 Ash Road, Elmtown', where)).toBe(true)
  })
  it('is not, at another address, under another name at that address, or with no address given', () => {
    expect(carriesAt('Holy Elm!', '77 Far Rd, Elmtown, PA', 'Holy Elm Kosher Chinese Takeout, 1331 Oak Drive, Elmtown, PA', where)).toBe(false)
    expect(carriesAt('Oak Pizza', '1331 Oak Dr, Elmtown, PA', 'Holy Elm Kosher Chinese Takeout, 1331 Oak Drive, Elmtown, PA', where)).toBe(false)
    expect(carriesAt('Holy Elm!', '1331 Oak Dr, Elmtown, PA', 'Holy Elm Kosher Chinese Takeout', where)).toBe(false)
  })
})
