import { describe, expect, it } from 'vitest'
import { findLogo } from './logoFinder'

const page = 'https://www.shul.example/about/'

describe('findLogo', () => {
  it('takes the picture the header calls a logo, by class, alt or file name', () => {
    expect(findLogo('<header><a href="/"><img class="site-logo" src="/img/mark.png" alt="Ohr Chaim"></a></header><img src="/photo.jpg">', page)).toEqual({ url: 'https://www.shul.example/img/mark.png', how: 'img', sure: true })
    expect(findLogo('<header><img src="/photo.jpg"><img src="//cdn.shul.example/files/OC-Logo-2024.svg?v=3"></header>', page)?.url).toBe('https://cdn.shul.example/files/OC-Logo-2024.svg?v=3')
    expect(findLogo('<nav><img alt="Ohr Chaim logo" data-src="logo@2x.png" src="data:image/gif;base64,R0"></nav>', page)?.url).toBe('https://www.shul.example/about/logo@2x.png')
  })

  it('the header’s before a footer’s, and never a partner’s, a payment badge’s or the site builder’s', () => {
    const html = '<header><img class="logo" src="/ours.png"></header><main></main><footer><img class="logo" src="/federation-logo.png" alt="Our partner"></footer>'
    expect(findLogo(html, page)?.url).toBe('https://www.shul.example/ours.png')
    expect(findLogo('<header><img class="logo" src="/img/paypal-logo.png"><img alt="Facebook logo" src="/fb.png"></header>', page)).toBeNull()
    expect(findLogo('<footer><img src="https://images.shulcloud.com/logo.png" alt="Powered by ShulCloud logo"></footer>', page)).toBeNull()
  })

  // Dec 22, the first trial on Philly-area shuls: Mishkan Shalom's page
  // gave its movement's logo, Young Israel of Cherry Hill's header picture
  // is called nothing, and Wix's stock icon came back as Vilna's.
  it('a picture that links to another site is that site’s; one that links home is the place’s', () => {
    const html = '<header><a href="https://www.reconstructingjudaism.org"><img src="/uploads/ReconJudaism_Logo.png" alt="Reconstructing Judaism"></a><a href="https://www.shul.example/"><img srcset="https://static.cdn.example/media/abc.png/v1/fill/w_408,h_132/abc.png 1x"></a></header>'
    expect(findLogo(html, page)).toEqual({ url: 'https://static.cdn.example/media/abc.png/v1/fill/w_408,h_132/abc.png', how: 'img', sure: true })
    expect(findLogo('<header><a href="http://www.ou.org"><img class="logo" src="/ou.png"></a></header>', page)).toBeNull()
    // A link to another page of the site says nothing either way.
    expect(findLogo('<header><a href="/donate"><img src="/give.png"></a></header>', page)).toBeNull()
    expect(findLogo('<link rel="apple-touch-icon" href="https://static.parastorage.com/client/pfavico.ico">', page)).toBeNull()
  })

  it('else the organization’s logo in the page’s structured data', () => {
    const ld = (o: unknown) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`
    expect(findLogo(ld({ '@type': 'Organization', logo: '/static/logo.png' }), page)).toEqual({ url: 'https://www.shul.example/static/logo.png', how: 'schema', sure: true })
    expect(findLogo(ld({ '@graph': [{ '@type': 'WebSite' }, { '@type': 'Restaurant', logo: { '@type': 'ImageObject', url: 'https://cdn.example/x.png' } }] }), page)?.url).toBe('https://cdn.example/x.png')
    expect(findLogo('<script type="application/ld+json">{not json</script>', page)).toBeNull()
  })

  // A Memphis shul's home-screen icon was a stock photo of a book, and would have gone on as its photo (Jan 1).
  it('a stock photo is nobody’s logo', () => {
    expect(findLogo('<link rel="apple-touch-icon" href="/2022/05/cropped-pexels-someone-4034447-180x180.jpg">', page)).toBeNull()
  })

  it('else the home-screen icon, the largest; a share picture only last, and unsure unless it is named a logo', () => {
    expect(findLogo('<link rel="apple-touch-icon" sizes="76x76" href="/i76.png"><link rel="apple-touch-icon" sizes="180x180" href="/i180.png">', page)).toEqual({ url: 'https://www.shul.example/i180.png', how: 'touch-icon', sure: true })
    expect(findLogo('<meta property="og:image" content="https://www.shul.example/building.jpg">', page)).toEqual({ url: 'https://www.shul.example/building.jpg', how: 'share-picture', sure: false })
    expect(findLogo('<meta property="og:image" content="/brand/logo-share.png">', page)?.sure).toBe(true)
    // The page's own logo beats all of them.
    expect(findLogo('<meta property="og:image" content="/building.jpg"><link rel="apple-touch-icon" href="/i.png"><header><img id="logo" src="/l.svg"></header>', page)?.how).toBe('img')
  })

  it('gives nothing for a page that marks none, a favicon alone, or an address that isn’t one', () => {
    expect(findLogo('<link rel="icon" href="/favicon.ico"><img src="/a.jpg" alt="Our sanctuary">', page)).toBeNull()
    expect(findLogo('<img class="logo" src="javascript:alert(1)">', page)).toBeNull()
    expect(findLogo('', page)).toBeNull()
  })
})
