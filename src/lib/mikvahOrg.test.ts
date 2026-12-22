import { describe, expect, it } from 'vitest'
import { chooseMikvah, mikvahNameWords, mikvahOrgCards, parseMikvahOrgPage } from './mikvahOrg'
import type { GooglePlace } from './placeMatch'

// Markup as mikvah.org served it, Dec 22, cut to what is read.
const card = (id: string, path: string, name: string, addr: string) => `
  <a href="/mikvaos/${id}/${path}" class="dir-card" data-type="Bor al gabai bor"  data-mikvah-id="${id}" >
    <span class="dir-card__top"><span class="dir-card__name">${name}</span></span>
    <span class="dir-card__addr">${addr}</span>
    <span class="dir-card__meta"><span class="dir-card__meta-item"><svg viewBox="0 0 24 24"><path d="M1 1"/></svg> 818-707-2416</span></span>
  </a>`
const row = (label: string, value: string) => `
  <div class="mikvah-info-row"><div class="mikvah-info-row__body">
    <p class="mikvah-info-row__label">${label}</p>
    <p class="mikvah-info-row__value">${value}</p>
  </div></div>`
const page = `<html><head>
<script type="application/ld+json">{"@type":"LocalBusiness","name":"Mikvah Mayim Chaim","address":{"streetAddress":"11000 Rennard St, Unit 26","addressLocality":"Philadelphia","addressRegion":"Pennsylvania","postalCode":"19116","addressCountry":"United States"},"geo":{"latitude":40.1217399,"longitude":-75.0346233},"telephone":"267-469-0660","email":"mcmikvah@gmail.com","sameAs":["https://www.cbscommunitycenter.com/mikvah"]}</script>
<script type="application/ld+json">{"@type":"BreadcrumbList","itemListElement":[]}</script>
</head><body><h1>Mikvah Mayim Chaim</h1>
${row('Address', '11000 Rennard St, Unit 26<br> <em>(Tomlinson Road)</em><br> Philadelphia, Pennsylvania 19116 <br>United States')}
${row('Phone', '<a href="tel://267-469-0660">267-469-0660</a><br><a href="tel://215-266-7463">215-266-7463</a>')}
${row('Contact', 'Gail Scoufield')}
${row('Schedule', 'By Appointment ')}
${row('Shul', 'Congregation Beth Solomon')}
${row('Supervision', 'Rabbi Mordecai Terebelo')}
${row('Type', 'Built Both Ways: Bor Geshomim Below Immersion Pool And Bor Geshomim On The Side Of The Immersion Pool')}
${row('Website', '<a target="_blank" rel="noopener" href="https://www.cbscommunitycenter.com/mikvah">www.cbscommunitycenter.com</a>')}
${row('Handicap Access', 'Yes &mdash; Handicapped Accessible Preparation Room')}
</body></html>`

describe('mikvahOrgCards', () => {
  it('lists each mikvah on a directory page once, with its name, address and page', () => {
    const html = card('676', 'ca/agoura/mei-menachem-mikvas-devorah', 'Mei Menachem Mikvas Devorah', '5998 Conifer Street, Agoura, CA 91377') + card('1070', 'pennsylvania/philadelphia/mikvah-mayim-chaim', 'Mikvah Mayim Chaim', '11000 Rennard St, Unit 26, Philadelphia, Pennsylvania 19116') + card('676', 'ca/agoura/mei-menachem-mikvas-devorah', 'Mei Menachem Mikvas Devorah', '5998 Conifer Street') + '<a href="/mikvaos/9/x/y/z">not a card</a>'
    expect(mikvahOrgCards(html)).toEqual([
      { id: '676', name: 'Mei Menachem Mikvas Devorah', address: '5998 Conifer Street, Agoura, CA 91377', url: 'https://mikvah.org/mikvaos/676/ca/agoura/mei-menachem-mikvas-devorah' },
      { id: '1070', name: 'Mikvah Mayim Chaim', address: '11000 Rennard St, Unit 26, Philadelphia, Pennsylvania 19116', url: 'https://mikvah.org/mikvaos/1070/pennsylvania/philadelphia/mikvah-mayim-chaim' },
    ])
  })
})

describe('parseMikvahOrgPage', () => {
  it('reads every fact the page gives, each from its own row', () => {
    expect(parseMikvahOrgPage(page, 'https://mikvah.org/mikvaos/1070/x')).toEqual({
      url: 'https://mikvah.org/mikvaos/1070/x',
      name: 'Mikvah Mayim Chaim',
      street: '11000 Rennard St, Unit 26',
      near: 'Tomlinson Road',
      city: 'Philadelphia',
      region: 'Pennsylvania',
      postalCode: '19116',
      country: 'United States',
      address: '11000 Rennard St, Unit 26, Philadelphia, Pennsylvania 19116',
      phones: ['267-469-0660', '215-266-7463'],
      contact: 'Gail Scoufield',
      schedule: 'By Appointment',
      shul: 'Congregation Beth Solomon',
      supervision: 'Rabbi Mordecai Terebelo',
      type: 'Built Both Ways: Bor Geshomim Below Immersion Pool And Bor Geshomim On The Side Of The Immersion Pool',
      email: 'mcmikvah@gmail.com',
      website: 'https://www.cbscommunitycenter.com/mikvah',
      handicapAccess: 'Yes — Handicapped Accessible Preparation Room',
      lat: 40.1217399,
      lng: -75.0346233,
    })
  })

  it('leaves out a fact the page doesn’t give, and isn’t a mikvah’s page without a name and an address', () => {
    const bare = `<html><head><script type="application/ld+json">{"@type":"LocalBusiness","name":"Mikvah X","address":{"streetAddress":"1 Main St","addressLocality":"Town","addressRegion":"NJ"},"geo":{"latitude":0,"longitude":0}}</script></head><body></body></html>`
    expect(parseMikvahOrgPage(bare, 'u')).toMatchObject({ name: 'Mikvah X', address: '1 Main St, Town, NJ', phones: [], schedule: null, shul: null, website: null, lat: null, lng: null })
    expect(parseMikvahOrgPage('<html><body>Page not found</body></html>', 'u')).toBeNull()
  })
})

describe('chooseMikvah', () => {
  const g = (name: string, address: string, types = ['place_of_worship'], status = 'OPERATIONAL'): GooglePlace => ({ placeId: name, name, address, status, types })
  const pa = (a: string) => /, PA \d{5}/.test(a)
  const mayim = { name: 'Mikvah Mayim Chaim', address: '11000 Rennard St, Unit 26, Philadelphia, Pennsylvania 19116', region: 'Pennsylvania' }

  it('matches on the words that are the mikvah’s own', () => {
    expect(mikvahNameWords('Center City Community Mikvah Mei Shalvah')).toBe('Center City Mei Shalvah')
  })

  it('takes Google’s place for the mikvah itself, at its address', () => {
    const c = chooseMikvah(mayim, [g('Congregation Beth Solomon', '11000 Rennard St, Philadelphia, PA 19116, USA'), g('Mikvah Mayim Chaim', '11000 Rennard St #26, Philadelphia, PA 19116, USA')], pa)
    expect(c.place?.name).toBe('Mikvah Mayim Chaim')
    expect(c.how).toBe('at the street number')
  })

  // Dec 22, both left for a person though Google had them: the same name
  // a few numbers along the same street.
  it('takes the one mikvah of that name on that street, at another number', () => {
    const c = chooseMikvah(mayim, [g('Mikvah Mayim Chaim', '11024 Rennard St, Philadelphia, PA 19116, USA')], pa)
    expect(c.place?.name).toBe('Mikvah Mayim Chaim')
    expect(c.how).toBe('same name, on the same street (11024, the list says 11000)')
    const oh = (a: string) => /, OH \d{5}/.test(a)
    const miami = chooseMikvah({ name: 'Miami Valley Mikvah', address: '605 Sugar Camp Circle, Dayton, Ohio 45409', region: 'Ohio' }, [g('Miami Valley Mikvah Inc', '600 Sugar Camp Cir, Dayton, OH 45409, USA')], oh)
    expect(miami.place?.name).toBe('Miami Valley Mikvah Inc')
    // Not another mikvah on the street, not that name on another street, not a shul of that name.
    expect(chooseMikvah(mayim, [g('Mikvah Ohel Rochel', '11024 Rennard St, Philadelphia, PA 19116, USA')], pa).place).toBeNull()
    expect(chooseMikvah(mayim, [g('Mikvah Mayim Chaim', '9806 Bustleton Ave, Philadelphia, PA 19115, USA')], pa).place).toBeNull()
    expect(chooseMikvah(mayim, [g('Congregation Mayim Chaim', '11024 Rennard St, Philadelphia, PA 19116, USA', ['synagogue'])], pa).place).toBeNull()
    // Nor when Google has two of that name on the street.
    expect(chooseMikvah(mayim, [g('Mikvah Mayim Chaim', '11024 Rennard St, Philadelphia, PA 19116, USA'), g('Mikvah Mayim Chaim', '11090 Rennard St, Philadelphia, PA 19116, USA')], pa).place).toBeNull()
  })

  it('never takes the shul it is in: it names the building and takes no place', () => {
    const c = chooseMikvah(mayim, [g('Congregation Beth Solomon', '11000 Rennard St, Philadelphia, PA 19116, USA', ['synagogue'])], pa)
    expect(c.place).toBeNull()
    expect(c.building?.name).toBe('Congregation Beth Solomon')
    const named = chooseMikvah({ name: 'Mikvah Ohel Leah at Sons Of Israel', address: '720 Cooper Landing Rd, Cherry Hill, NJ 08002', region: 'NJ' }, [g('Congregation Sons of Israel', '720 Cooper Landing Rd, Cherry Hill, NJ 08002, USA', ['synagogue'])], () => true)
    expect(named.place).toBeNull()
    expect(named.how).toBe('waits for a person: at its address Google has Congregation Sons of Israel, with no place for the mikvah itself')
    expect(named.building?.name).toBe('Congregation Sons of Israel')
  })

  it('takes the one mikvah Google has at the address under another name', () => {
    const c = chooseMikvah({ name: 'Philadelphia Mikvah Association, NE Branch', address: '7525 Loretto Avenue, Philadelphia, Pennsylvania 19111', region: 'Pennsylvania' }, [g('Mikvah Bnos Yisroel', '7525 Loretto Ave, Philadelphia, PA 19111, USA')], pa)
    expect(c.place?.name).toBe('Mikvah Bnos Yisroel')
    expect(c.how).toBe('the only mikvah Google has at its address')
  })

  it('takes nothing at another address or one that has closed for good', () => {
    expect(chooseMikvah(mayim, [g('Mikvah Mayim Chaim', '509 Pine St, Philadelphia, PA 19106, USA')], pa).place).toBeNull()
    expect(chooseMikvah(mayim, [g('Mikvah Mayim Chaim', '11000 Rennard St, Philadelphia, PA 19116, USA', ['place_of_worship'], 'CLOSED_PERMANENTLY')], pa).place).toBeNull()
  })
})
