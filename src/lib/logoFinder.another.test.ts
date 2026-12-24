import { describe, it, expect } from 'vitest'
import { findLogo, isHostsPage } from './logoFinder'

// Two logos that were another body's (the whole-listing test, Dec 23).
// Made-up pages in those shapes.
describe('a logo that is somebody else’s', () => {
  const page = (img: string) => `<html><body><header><nav><a href="/about">About</a></nav></header><main>${'<p>words</p>'.repeat(40)}${img}</main></body></html>`

  it('outside the header, a logo naming another body is not the place’s', () => {
    const html = page('<img src="/uploads/NEC-Logo-4C-centered.jpg" alt="">')
    expect(findLogo(html, 'https://www.the-shul.example/', 'The Shul')).toBeNull()
    // With no name given, as before.
    expect(findLogo(html, 'https://www.the-shul.example/')?.url).toContain('NEC-Logo')
  })

  it('a plain name, the place’s own words, its initials or its site’s name still count', () => {
    for (const src of ['/img/logo8a.avif', '/img/site-logo-white.png', '/img/shaarei-tikvah-logo.png', '/img/RGB_CST_Secondary_Color-Rev.webp', '/img/shaareitikvah_mark_logo.png']) {
      expect(findLogo(page(`<img src="${src}" alt="logo">`), 'https://shaareitikvah.example/', 'Congregation Shaarei Tikvah')?.url, src).toContain(src)
    }
  })

  it('a place whose website is a page inside another’s site gets no logo from it', () => {
    const html = '<html><body><header><a href="/"><img class="logo" src="/the-centre-color-logo.png"></a></header></body></html>'
    expect(isHostsPage('Honey & Rye', 'https://thecentre.example/cafe')).toBe(true)
    expect(findLogo(html, 'https://thecentre.example/cafe', 'Honey & Rye')).toBeNull()
    expect(isHostsPage('Honey & Rye', 'https://honeyandrye.example/menu')).toBe(false)
    expect(isHostsPage('Honey & Rye', 'https://thecentre.example/')).toBe(false)
    expect(isHostsPage('Young Israel of Springfield', 'https://yisp.example/eruv')).toBe(false)
  })
})
