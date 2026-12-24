import { describe, it, expect } from 'vitest'
import { agencyNamed, listLinksOn } from './kosherAgencies'

describe('from a certifier’s name to its list', () => {
  it('knows an agency by the ways a site writes it', () => {
    expect(agencyNamed('Atlanta Kashruth Commission')?.list).toBe('https://akckosher.org/local-info/')
    expect(agencyNamed('Atlanta Kashruth Commission (AKC)')?.agency).toBe('Atlanta Kashruth Commission')
    expect(agencyNamed('Dallas Kosher')?.agency).toBe('Dallas Kosher')
    expect(agencyNamed('the cRc')?.agency).toBe('Chicago Rabbinical Council')
    expect(agencyNamed('Springfield Kosher Council')).toBeNull()
    // Letters that are a word in another name aren't an agency's initials.
    expect(agencyNamed('Vaad of Springfield, Circle K branch')).toBeNull()
  })

  it('finds the page an agency lists its places on, by what the site calls it', () => {
    const html = `<nav><a href="/apply">Get Certified</a><a href="/kosher-alerts">Alerts</a><a href="/establishments/">Kosher Establishments</a><a href="/about">About</a><a href="/products">Certified Products</a><a href="https://elsewhere.example/restaurants">Restaurants</a><a href="/local/where-to-eat">Where to Eat</a></nav>`
    expect(listLinksOn(html, 'https://www.vaad.example/')).toEqual(['https://www.vaad.example/establishments/', 'https://www.vaad.example/local/where-to-eat'])
    expect(listLinksOn('<a href="/about">About us</a>', 'https://www.vaad.example/')).toEqual([])
  })
})
