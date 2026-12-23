import { describe, expect, it } from 'vitest'
import { addressesInData, addressesInWords, ownAddress } from './ownSiteAddress'

// Made-up sites, built as a restaurant's is.
const here = (a: string) => /Springfield|, IL\b/.test(a)

describe('an address in a site’s structured data', () => {
  it('is read from its PostalAddress, wherever it sits', () => {
    const html = `<script type="application/ld+json">{"@type":"Restaurant","name":"Made-up Grill","address":{"@type":"PostalAddress","streetAddress":"1441 W Norris St","addressLocality":"Springfield","addressRegion":"IL","postalCode":"62701"}}</script>
      <script type="application/ld+json">{"@graph":[{"@type":"WebSite"},{"@type":"LocalBusiness","address":{"streetAddress":"9 Oak Ave","addressLocality":"Springfield","addressRegion":"IL"}}]}</script>
      <script type="application/ld+json">not json</script>`
    expect(addressesInData(html)).toEqual(['1441 W Norris St, Springfield, IL 62701', '9 Oak Ave, Springfield, IL'])
  })
})

describe('an address written in a site’s words', () => {
  it('is a number, a street, a town and its state, on one line or two', () => {
    expect(addressesInWords('Visit us\n1441 W Norris St, Springfield, IL 62701\nOpen daily')).toEqual(['1441 W Norris St, Springfield, IL 62701'])
    expect(addressesInWords('Made-up Grill\n204 1/2 Main Street\nSpringfield, IL')).toEqual(['204 1/2 Main Street, Springfield, IL'])
    expect(addressesInWords('Find us at 80-02 Kew Gardens Road Suite 5, Kew Gardens, NY 11415.')).toEqual(['80-02 Kew Gardens Road Suite 5, Kew Gardens, NY 11415'])
  })

  it('isn’t a number that heads no address', () => {
    expect(addressesInWords('Open since 1998\n24 hours notice for catering\n3 locations to serve you\nCall 555 201 3344')).toEqual([])
    expect(addressesInWords('Copyright 2026 Made-up Grill, Springfield')).toEqual([])
  })
})

describe('the one address a place’s own pages give', () => {
  const page = (html: string, text: string) => ({ html, text })

  it('is the one they give in the list’s area, said once however often it is written', () => {
    const got = ownAddress([page('<script type="application/ld+json">{"address":{"streetAddress":"1441 W Norris St","addressLocality":"Springfield","addressRegion":"IL","postalCode":"62701"}}</script>', 'Made-up Grill\n1441 West Norris Street\nSpringfield, IL'), page('', 'Contact\n1441 W Norris St, Springfield, IL 62701')], here)
    expect(got).toEqual({ address: '1441 W Norris St, Springfield, IL 62701' })
  })

  it('leaves out an address somewhere else: a head office isn’t the place', () => {
    expect(ownAddress([page('', 'Made-up Grill, 9 Oak Ave, Springfield, IL\nCorporate office: 500 Fifth Avenue, New York, NY 10110')], here)).toEqual({ address: '9 Oak Ave, Springfield, IL' })
    expect(ownAddress([page('', 'Corporate office: 500 Fifth Avenue, New York, NY 10110')], here)).toBeNull()
  })

  it('gives every branch when there are several, and picks none', () => {
    expect(ownAddress([page('', 'Downtown: 9 Oak Ave, Springfield, IL\nNorth: 700 Elm Rd, Springfield, IL')], here)).toEqual({ several: ['9 Oak Ave, Springfield, IL', '700 Elm Rd, Springfield, IL'] })
  })
})
