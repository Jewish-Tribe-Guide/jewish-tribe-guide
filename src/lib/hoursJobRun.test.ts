import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  rows: [] as Record<string, unknown>[],
  communities: [{ slug: 'philly' }] as { slug: string }[],
  listWatches: vi.fn(),
  addWatch: vi.fn(),
  removeWatch: vi.fn(),
  updateWatch: vi.fn(),
  runAndRecord: vi.fn(),
}))
vi.mock('@/lib/watchRunner', () => ({ runAndRecord: m.runAndRecord }))
// No browser in a unit test: a page the fetch can't open stays unopened.
const close = vi.hoisted(() => vi.fn(async () => {}))
vi.mock('@/lib/renderPage', () => ({ pageRenderer: () => ({ render: null, close }) }))

vi.mock('@/lib/supabase/admin', () => ({
  getAdminClient: () => ({
    from: (table: string) => {
      const among: Record<string, unknown[]> = {}
      const q = {
        select: () => q,
        eq: () => q,
        in: (col: string, vals: unknown[]) => ((among[col] = vals), q),
        range: () => q, order: () => q, then: (ok: (v: unknown) => unknown) =>
          Promise.resolve({ data: table === 'community' ? m.communities : m.rows.filter((r) => Object.entries(among).every(([col, vals]) => vals.includes(r[col]))), error: null }).then(ok),
      }
      return q
    },
  }),
}))
vi.mock('@/lib/watchStore', () => ({ listWatches: m.listWatches, addWatch: m.addWatch, removeWatch: m.removeWatch, updateWatch: m.updateWatch }))
vi.mock('@/lib/categoryStore', () => ({
  listCategoriesUncached: async () => [
    {
      id: 'mikvah',
      label: 'Mikvah',
      detailFields: [
        { key: 'hours', label: 'Hours', type: 'hours' },
        { key: 'women_s_hours', label: 'Women’s Hours', type: 'hours' },
        { key: 'men_s_hours', label: 'Men’s Hours', type: 'hours' },
      ],
    },
    { id: 'synagogue', label: 'Shuls', detailFields: [{ key: 'minyanim', label: 'Minyanim', type: 'minyanim' }] },
    {
      id: 'restaurant',
      kind: 'listing',
      label: 'Food',
      hasPhone: true,
      detailFields: [
        { key: 'hours', label: 'Hours', type: 'hours' },
        { key: 'dishes', label: 'Main dishes', type: 'tags', showCountInHeader: true, countLabel: 'main dish' },
      ],
    },
    { id: 'grocery', kind: 'listing', label: 'Grocery', hasPhone: true, detailFields: [{ key: 'hours', label: 'Hours', type: 'hours' }] },
    { id: 'hotel', kind: 'listing', label: 'Hotel', hasPhone: true, detailFields: [] },
    { id: 'cemetery', kind: 'listing', label: 'Cemetery', hasPhone: false, detailFields: [] },
  ],
}))

const { keepPagesRead, readOwnSiteNow, searchHoursPages, syncHoursWatches } = await import('./hoursJobRun')
const { HOURS_FOUND_CREATOR, HOURS_SEARCHED_CREATOR, hoursSearchedUrl } = await import('./hoursJob')

// Lower Merion's home page and two of its links, as they were Oct 21.
const HOME = '<a href="/appointments-and-membership/">Appointments and Membership</a><a href="/mens-mikvah/">Men’s Mikvah</a>'
const PAGES: Record<string, string> = {
  'https://lmcmikvah.org/': 'The mikvah will be open from 7:30PM – 9:30PM every weeknight.',
  'https://lmcmikvah.org/appointments-and-membership/': 'On Shabbos, by appointment only, one hour after candle lighting time.',
  'https://lmcmikvah.org/mens-mikvah/': 'Sunday – Thursday: 4:30 AM – 10 AM',
}
const reach = {
  fetchHome: vi.fn(async (url: string) => (url.includes('lmcmikvah') ? { url: 'https://lmcmikvah.org/', body: HOME } : { error: 'it couldn’t be reached' })),
  readPage: vi.fn(async (url: string) => (PAGES[url] ? { url, text: PAGES[url], pdf: null } : null)),
}
const row = (id: string, name: string, website: string | null, category = 'mikvah') => ({ id, community_id: 'philly', category, name, status: 'approved', details: website ? { website } : {} })

beforeEach(() => {
  vi.clearAllMocks()
  m.rows = [row('lmc', 'Lower Merion Community Mikvah', 'http://lmcmikvah.org/')]
  m.communities = [{ slug: 'philly' }]
  m.listWatches.mockResolvedValue({ watches: [], available: true })
  m.addWatch.mockImplementation(async () => ({ id: 'new' }))
})

describe('searchHoursPages', () => {
  // Its appointments page has no clock time, but says how Shabbos works:
  // a section's note, read since Oct 22.
  it('keeps the pages with a clock time or appointments on them, from its home page and its links', async () => {
    expect(await searchHoursPages('http://lmcmikvah.org/', 'America/New_York', reach)).toEqual({
      // Best first, as the finder ranks them (pageFinder.ts).
      found: [
        { url: 'https://lmcmikvah.org/', link: null },
        { url: 'https://lmcmikvah.org/mens-mikvah/', link: 'Men’s Mikvah' },
        { url: 'https://lmcmikvah.org/appointments-and-membership/', link: 'Appointments and Membership' },
      ],
      unloaded: [],
    })
  })

  it('says why when its website doesn’t open, and which pages didn’t load', async () => {
    expect(await searchHoursPages('https://philamikvah.org/', 'America/New_York', reach)).toEqual({ error: 'it couldn’t be reached' })
    const slow = { ...reach, readPage: vi.fn(async (url: string) => (url.endsWith('mens-mikvah/') ? null : { url, text: PAGES[url], pdf: null })) }
    expect(await searchHoursPages('http://lmcmikvah.org/', 'America/New_York', slow)).toMatchObject({ unloaded: ['https://lmcmikvah.org/mens-mikvah/'] })
  })
  // Dec 21: the search never drew a page in a browser, so a site that turns
  // a plain request away (Lower Merion's 406) had no pages found.
  it('draws a website in a browser when a plain request is turned away', async () => {
    const refused = { ...reach, fetchHome: vi.fn(async () => ({ error: 'it turned the request away (406)' })) }
    const render = vi.fn(async (url: string) => (url.includes('lmcmikvah') ? { url: 'https://lmcmikvah.org/', body: HOME } : null))
    const got = await searchHoursPages('http://lmcmikvah.org/', 'America/New_York', { ...refused, render })
    expect(got).toMatchObject({ found: expect.arrayContaining([{ url: 'https://lmcmikvah.org/mens-mikvah/', link: 'Men’s Mikvah' }]) })
    expect(render).toHaveBeenCalledWith('http://lmcmikvah.org/')
    // And with no browser, it says why the website didn't open.
    expect(await searchHoursPages('http://lmcmikvah.org/', 'America/New_York', { ...refused, render: null })).toEqual({ error: 'it turned the request away (406)' })
  })

  // Beth Zion-Beth Israel as Oct 21's check of every shul page found it:
  // five pages read, all showing its calendar's week, two of them its High
  // Holy Days pages; and the Rosenbach, a museum, read for its opening hours.
  it('a shul’s: its pages with davening times, its calendar read once, no holiday pages', async () => {
    const week = ['2026-10-22 (Thu) 7:45 AM: Monday & Thursday Morning Minyan']
    const bzbi: Record<string, string> = {
      'https://bzbi.org/': 'Welcome',
      'https://bzbi.org/worship/': 'Weekday Minyan, Monday–Friday 7:45 AM',
      'https://bzbi.org/worship/high-holy-days-sermons/': 'Kol Nidre sermon',
      'https://bzbi.org/worship/shabbat/': 'Shabbat morning',
      'https://bzbi.org/worship/hhd5786/': 'Rosh Hashanah services 9:30AM',
    }
    const shulReach = {
      fetchHome: async (url: string) =>
        url.includes('bzbi')
          ? { url: 'https://bzbi.org/', body: ['/worship/|Worship', '/worship/high-holy-days-sermons/|High Holy Days Sermons', '/worship/shabbat/|Shabbat', '/worship/hhd5786/|High Holy Days 2026/5787'].map((l) => `<a href="${l.split('|')[0]}">${l.split('|')[1]}</a>`).join('') }
          : { url: 'https://www.rosenbach.org/', body: '<a href="/about">About Us</a><a href="/visit">Visit in Person</a>' },
      readPage: async (url: string) =>
        url.includes('bzbi')
          ? { url, text: [...week, '', bzbi[url]].join('\n'), pdf: null, weeks: [{ sunday: '2026-10-18', from: '2026-10-21', to: '2026-10-24', lines: week }] }
          : { url, text: 'Thursday: 10:30am — 6:00pm\nSunday: 10:30am — 4:30pm', pdf: null },
    }
    expect(await searchHoursPages('http://www.bzbi.org/', 'America/New_York', shulReach, 'times')).toEqual({ found: [{ url: 'https://bzbi.org/worship/', link: 'Worship' }], unloaded: [] })
    expect(await searchHoursPages('http://rosenbach.org/', 'America/New_York', shulReach, 'times')).toEqual({ found: [], unloaded: [] })
  })
})

describe('syncHoursWatches', () => {
  // Nov 18 review: a job a community turned off wasn't read, but its
  // places' websites were still searched for its pages every night.
  it('searches no website for a job the community turned off', async () => {
    m.listWatches.mockResolvedValue({ watches: [{ id: 'off', url: 'https://guide.invalid/job-off/hours', resourceId: null, createdBy: 'job off', active: false }], available: true })
    await syncHoursWatches(reach)
    expect(reach.fetchHome).not.toHaveBeenCalled()
    expect(m.addWatch).not.toHaveBeenCalled()
  })

  // And it could take most of the morning run: every place, every night.
  it('starts no place’s search after its stop time, and takes the places in turn each night', async () => {
    m.rows = [row('lmc', 'Lower Merion Community Mikvah', 'http://lmcmikvah.org/'), row('mei', 'Mikvah Mei Shalva', 'https://philamikvah.org/')]
    expect(await syncHoursWatches(reach, undefined, Date.now() - 1)).toEqual([{ community: 'philly', added: 0, removed: 0 }])
    expect(reach.fetchHome).not.toHaveBeenCalled()
    // Not reached isn't "searched and found nothing": no reason kept.
    expect(m.updateWatch).not.toHaveBeenCalled()
    vi.useFakeTimers({ toFake: ['Date'] })
    const firstOn = async (iso: string) => {
      vi.setSystemTime(Date.parse(iso))
      reach.fetchHome.mockClear()
      await syncHoursWatches(reach)
      return reach.fetchHome.mock.calls[0][0]
    }
    expect(await firstOn('2026-11-17T08:00:00Z')).not.toBe(await firstOn('2026-11-18T08:00:00Z'))
    vi.useRealTimers()
  })

  // The search has one minute for every community (Nov 20, the scale
  // sweep). Taken in the same order each night, the first could use all of
  // it, and the second's places were never searched.
  it('takes the communities in turn each night too', async () => {
    m.communities = [{ slug: 'philly' }, { slug: 'ues' }]
    vi.useFakeTimers({ toFake: ['Date'] })
    const firstOn = async (iso: string) => {
      vi.setSystemTime(Date.parse(iso))
      m.listWatches.mockClear()
      await syncHoursWatches(reach)
      return m.listWatches.mock.calls[0][0]
    }
    const first = [await firstOn('2026-11-17T08:00:00Z'), await firstOn('2026-11-18T08:00:00Z')]
    vi.useRealTimers()
    expect(new Set(first)).toEqual(new Set(['philly', 'ues']))
  })

  // And a website's candidate pages were read all in one moment.
  it('reads a website’s pages a few at a time', async () => {
    const links = Array.from({ length: 10 }, (_, i) => `<a href="/hours-${i}/">Hours ${i}</a>`).join('')
    let now = 0
    let most = 0
    const busy = {
      fetchHome: async () => ({ url: 'https://lmcmikvah.org/', body: links }),
      readPage: async (url: string) => {
        most = Math.max(most, ++now)
        await new Promise((r) => setTimeout(r, 5))
        now--
        return { url, text: 'Sunday 9 AM – 5 PM', pdf: null }
      },
    }
    await searchHoursPages('http://lmcmikvah.org/', 'America/New_York', busy)
    expect(most).toBeGreaterThan(1)
    expect(most).toBeLessThanOrEqual(3)
  })

  it('watches each place’s hours pages, marked as found', async () => {
    expect(await syncHoursWatches(reach)).toEqual([{ community: 'philly', added: 3, removed: 0 }])
    expect(m.addWatch).toHaveBeenCalledWith('philly', {
      kind: 'website',
      url: 'https://lmcmikvah.org/mens-mikvah/',
      resourceId: 'lmc',
      label: 'Lower Merion Community Mikvah · Men’s Mikvah',
      createdBy: HOURS_FOUND_CREATOR,
    })
  })

  it('leaves a place alone when its website doesn’t open, it has none, or it takes too long', async () => {
    const own = { id: 'own', url: 'https://philamikvah.org/hours/', resourceId: 'mei', createdBy: HOURS_FOUND_CREATOR, active: true }
    m.rows = [row('mei', 'Mikvah Mei Shalva', 'https://philamikvah.org/'), row('none', 'No Website Mikvah', null)]
    m.listWatches.mockResolvedValue({ watches: [own], available: true })
    expect(await syncHoursWatches(reach)).toEqual([{ community: 'philly', added: 0, removed: 0 }])
    expect(m.removeWatch).not.toHaveBeenCalled()

    m.rows = [row('lmc', 'Lower Merion Community Mikvah', 'http://lmcmikvah.org/')]
    const never = { ...reach, fetchHome: () => new Promise<never>(() => {}) }
    expect(await syncHoursWatches(never, 10)).toEqual([{ community: 'philly', added: 0, removed: 0 }])
  })

  // The user, Oct 22: the job's page shows what the search found, rather
  // than search again each time it's opened. Since Dec 21 a search that
  // found pages is kept too, with no reason, for when it's due again.
  it('keeps each place’s search: when, the website, and why it was left with no page', async () => {
    const searched = { id: 's1', url: hoursSearchedUrl('lmc', 'hours'), resourceId: 'lmc', createdBy: HOURS_SEARCHED_CREATOR, active: false }
    m.rows = [row('mei', 'Mikvah Mei Shalva', 'https://philamikvah.org/'), row('none', 'No Website Mikvah', null), row('lmc', 'Lower Merion Community Mikvah', 'http://lmcmikvah.org/')]
    m.listWatches.mockResolvedValue({ watches: [searched], available: true })
    m.addWatch.mockImplementation(async (_s: string, w: { url: string }) => ({ id: w.url }))
    await syncHoursWatches(reach)
    expect(m.addWatch).toHaveBeenCalledWith('philly', { kind: 'website', url: hoursSearchedUrl('mei', 'hours'), resourceId: 'mei', label: 'Mikvah Mei Shalva: hours searched', createdBy: HOURS_SEARCHED_CREATOR, active: false })
    const why = Object.fromEntries(m.updateWatch.mock.calls.map(([, id, patch]) => [id, patch.lastError]))
    expect(why).toEqual({ [hoursSearchedUrl('mei', 'hours')]: 'Its website wouldn’t open: it couldn’t be reached.', [hoursSearchedUrl('none', 'hours')]: 'No website on Google.', s1: null })
    // Lower Merion's search found its pages: kept, with no reason.
    expect(m.removeWatch).not.toHaveBeenCalled()
    const site = Object.fromEntries(m.updateWatch.mock.calls.map(([, id, patch]) => [id, patch.pageHash]))
    expect(site).toEqual({ [hoursSearchedUrl('mei', 'hours')]: 'https://philamikvah.org/', [hoursSearchedUrl('none', 'hours')]: null, s1: 'http://lmcmikvah.org/' })
  })

  // Dec 21: every place was searched every night. Now only one with a
  // reason (searchDue): its pages are still read every night.
  it('searches only the places due, by their kept searches', async () => {
    const at = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    const kept = (id: string, website: string | null, lastError: string | null) => ({ id: `s-${id}`, url: hoursSearchedUrl(id, 'hours'), resourceId: id, createdBy: HOURS_SEARCHED_CREATOR, active: false, lastRunAt: at, lastError, pageHash: website })
    m.rows = [row('lmc', 'Lower Merion Community Mikvah', 'http://lmcmikvah.org/'), row('mei', 'Mikvah Mei Shalva', 'https://philamikvah.org/')]
    // Searched yesterday, both: neither is due.
    m.listWatches.mockResolvedValue({ watches: [kept('lmc', 'http://lmcmikvah.org/', null), kept('mei', 'https://philamikvah.org/', 'Read its website: no hours on it.')], available: true })
    await syncHoursWatches(reach)
    expect(reach.fetchHome).not.toHaveBeenCalled()
    expect(m.updateWatch).not.toHaveBeenCalled()
    // Lower Merion's website changed since: it alone is searched.
    m.listWatches.mockResolvedValue({ watches: [kept('lmc', 'http://old-lmc.org/', null), kept('mei', 'https://philamikvah.org/', 'Read its website: no hours on it.')], available: true })
    await syncHoursWatches(reach)
    const opened = reach.fetchHome.mock.calls.map((c) => c[0])
    expect(opened[0]).toBe('http://lmcmikvah.org/')
    expect(opened.some((u) => u.includes('philamikvah'))).toBe(false)
  })

  // Shuls (the user, Oct 21): their pages found by what a shul's website
  // calls them, Lower Merion's mikvah's by what a mikvah's does.
  it('watches each shul’s pages with times, found by the links a shul’s website has', async () => {
    const shul = '<a href="/davening">Davening</a><a href="/mens-mikvah/">Men’s Mikvah</a>'
    const shulReach = {
      fetchHome: vi.fn(async (url: string) => (url.includes('kesher') ? { url: 'https://kesher.org/', body: shul } : reach.fetchHome(url))),
      readPage: vi.fn(async (url: string) => (url === 'https://kesher.org/davening' ? { url, text: 'Shacharis 8:00 AM', pdf: null } : reach.readPage(url))),
    }
    m.rows = [row('lmc', 'Lower Merion Community Mikvah', 'http://lmcmikvah.org/'), row('kesher', 'Kesher Israel', 'https://kesher.org/', 'synagogue')]
    expect(await syncHoursWatches(shulReach)).toEqual([{ community: 'philly', added: 4, removed: 0 }])
    expect(m.addWatch).toHaveBeenCalledWith('philly', { kind: 'website', url: 'https://kesher.org/davening', resourceId: 'kesher', label: 'Kesher Israel · Davening', createdBy: HOURS_FOUND_CREATOR })
    // A shul's website isn't searched for a mikvah's links.
    expect(m.addWatch).not.toHaveBeenCalledWith('philly', expect.objectContaining({ resourceId: 'kesher', url: expect.stringContaining('mikvah') }))
  })

  // Main dishes board 3: a food place's website, for what Google doesn't keep.
  it('watches a food place’s website when Google keeps neither its hours nor its phone, unsearched', async () => {
    m.rows = [
      row('cv', 'Chalavita', 'chalavita.com', 'restaurant'),
      { ...row('goog', 'Googled Grill', 'https://grill.example/', 'restaurant'), details: { website: 'https://grill.example/', placeId: 'g', googleFields: ['hours', 'phone'] } },
    ]
    expect(await syncHoursWatches(reach)).toEqual([{ community: 'philly', added: 1, removed: 0 }])
    expect(m.addWatch).toHaveBeenCalledWith('philly', { kind: 'website', url: 'https://chalavita.com/', resourceId: 'cv', label: 'Chalavita · its website', createdBy: HOURS_FOUND_CREATOR })
    expect(reach.fetchHome).not.toHaveBeenCalled()
  })

  // Oct 25 (the user): every kind of place, only where Google doesn't have it.
  it('watches any kind of place’s website for what Google doesn’t keep', async () => {
    m.rows = [
      { ...row('gr', 'Corner Grocery', 'https://grocery.example/', 'grocery'), details: { website: 'https://grocery.example/', placeId: 'g', googleFields: ['phone'] } },
      { ...row('ho', 'Hotel Kept', 'https://hotel.example/', 'hotel'), details: { website: 'https://hotel.example/', placeId: 'g2', googleFields: ['phone'] } },
      row('hn', 'Hotel New', 'https://hotelnew.example/', 'hotel'),
      row('ce', 'Cemetery', 'https://cemetery.example/', 'cemetery'),
    ]
    expect(await syncHoursWatches(reach)).toEqual([{ community: 'philly', added: 2, removed: 0 }])
    expect(m.addWatch.mock.calls.map((c) => c[1].resourceId)).toEqual(['gr', 'hn'])
  })

  // Nov 4: Zevi's Bakery's menu link is its website, so its menu watch was
  // on that page and nothing ever read its hours or phone.
  it('takes over its own menu watch on its website, to read the page for both', async () => {
    m.rows = [row('zv', 'Zevi’s Bakery', 'https://www.zevisbakery.com/home', 'restaurant')]
    m.listWatches.mockResolvedValue({ watches: [{ id: 'menu', url: 'https://www.zevisbakery.com/home', resourceId: 'zv', createdBy: 'menu links', active: true, pageHash: 'h' }], available: true })
    expect(await syncHoursWatches(reach)).toEqual([{ community: 'philly', added: 1, removed: 0 }])
    expect(m.addWatch).not.toHaveBeenCalled()
    expect(m.updateWatch).toHaveBeenCalledWith('philly', 'menu', { createdBy: HOURS_FOUND_CREATOR, label: 'Zevi’s Bakery · its website', pageHash: null })
  })

  it('takes away its own page it no longer finds', async () => {
    m.listWatches.mockResolvedValue({ watches: [{ id: 'old', url: 'https://lmcmikvah.org/old-hours/', resourceId: 'lmc', createdBy: HOURS_FOUND_CREATOR, active: true }], available: true })
    expect(await syncHoursWatches(reach)).toEqual([{ community: 'philly', added: 3, removed: 1 }])
    expect(m.removeWatch).toHaveBeenCalledWith('philly', 'old')
  })
})

// Oct 25 (the user): "CKids Philly doesn't check website once I said it's
// not on google". Its watch came only with the next morning's run.
describe('readOwnSiteNow: a place said to be Not on Google', () => {
  it('watches its website at once and reads it in full', async () => {
    m.rows = [row('ck', 'CKids Philly', 'https://jewishpreschool.org/', 'grocery')]
    m.addWatch.mockImplementation(async (_c: string, w: Record<string, unknown>) => ({ id: 'new', ...w }))
    expect(await readOwnSiteNow('philly', 'ck')).toBe(true)
    expect(m.addWatch).toHaveBeenCalledWith('philly', { kind: 'website', url: 'https://jewishpreschool.org/', resourceId: 'ck', label: 'CKids Philly · its website', createdBy: HOURS_FOUND_CREATOR })
    expect(m.runAndRecord).toHaveBeenCalledWith(expect.objectContaining({ id: 'new', resourceId: 'ck' }), undefined, undefined, { full: true })
  })

  it('nothing for one already watched, one with no website, or a kind whose website isn’t read', async () => {
    m.rows = [row('ck', 'CKids Philly', 'https://jewishpreschool.org/', 'grocery'), row('nw', 'No Website', null, 'grocery'), row('ce', 'Cemetery', 'https://cemetery.example/', 'cemetery')]
    m.listWatches.mockResolvedValue({ watches: [{ id: 'w', url: 'https://jewishpreschool.org/', resourceId: 'ck', createdBy: HOURS_FOUND_CREATOR, active: true }], available: true })
    for (const id of ['ck', 'nw', 'ce', 'gone']) expect(await readOwnSiteNow('philly', id)).toBe(false)
    expect(m.addWatch).not.toHaveBeenCalled()
    expect(m.runAndRecord).not.toHaveBeenCalled()
  })
})

// One page at two addresses (the Philly dry run, Dec 23). Made-up words.
describe('one page at two addresses', () => {
  it('is known by its words being an earlier page’s over again', async () => {
    const { sameWordsAsEarlier } = await import('./hoursJobRun')
    const schedule = `Schedule\n${'Shacharis Monday to Friday 7:00 AM\nMincha Sunday to Thursday 10 minutes before sunset\n'.repeat(4)}`
    const other = `Shabbos\n${'Shacharis 9:30 AM, followed by kiddush in the social hall for everyone\n'.repeat(5)}`
    expect(sameWordsAsEarlier([schedule, other, `  ${schedule.replace(/\n/g, '\n\n')} `, null])).toEqual([false, false, true, false])
    // Too few words to tell two pages apart by: never called the same.
    expect(sameWordsAsEarlier(['Loading...', 'Loading...'])).toEqual([false, false])
  })
})

// Washington's rehearsal, Dec 27.
describe('keepPagesRead: the pages a new place’s times were read from', () => {
  const place = { id: 'r1', name: 'Made-up Shul' }
  const pages = [{ url: 'https://madeupshul.example/davening', job: 'times' as const }, { url: 'https://madeupshul.example/week.pdf', job: 'times' as const }]
  beforeEach(() => {
    vi.clearAllMocks()
    m.addWatch.mockImplementation(async (_c: string, w: Record<string, unknown>) => ({ id: `w-${String(w.url).length}`, ...w }))
  })

  it('become its sources, each a page found; and its search is recorded as having found them', async () => {
    m.listWatches.mockResolvedValue({ watches: [], available: true })
    expect(await keepPagesRead('philly', place, 'https://madeupshul.example/', pages)).toBe(2)
    expect(m.addWatch).toHaveBeenCalledWith('philly', { kind: 'website', url: pages[0].url, resourceId: 'r1', label: 'Made-up Shul · its website', createdBy: 'listing pages (found)' })
    expect(m.addWatch).toHaveBeenCalledWith('philly', expect.objectContaining({ url: pages[1].url, createdBy: 'listing pages (found)' }))
    // One search record for the job, not due again: it found pages, on this website.
    expect(m.addWatch).toHaveBeenCalledWith('philly', expect.objectContaining({ url: 'https://guide.invalid/hours-search/times/r1', createdBy: 'hours search', active: false }))
    expect(m.updateWatch).toHaveBeenCalledWith('philly', expect.any(String), expect.objectContaining({ lastError: null, pageHash: 'https://madeupshul.example/' }))
    expect(m.updateWatch).toHaveBeenCalledTimes(1)
  })

  // Dec 27: three of four new places got a card the night they were added.
  it('a page that gave something when the draft was read starts with that reading as its baseline; one that gave nothing doesn’t', async () => {
    m.listWatches.mockResolvedValue({ watches: [], available: true })
    // With what the reader made of it, for the watch's memory (Dec 28).
    const read = [{ ...pages[0], hash: 'ab12cd34ef56ab12cd34', readings: { k1: { kind: 'schedule', times: [] } } }, pages[1]]
    const baseline = { job: 'times' as const, listedAs: 'as-approved', at: '2026-12-27T15:00:00.000Z' }
    await keepPagesRead('philly', place, 'https://madeupshul.example/', read, baseline)
    const set = m.updateWatch.mock.calls.filter((c) => (c[2] as { pageHash?: string }).pageHash === 'ab12cd34ef56ab12cd34')
    expect(set).toHaveLength(1)
    expect(set[0][2]).toEqual({ pageHash: 'ab12cd34ef56ab12cd34', lastCheck: { at: baseline.at, what: 'times', from: null, result: 'agrees', read: [], differences: [], queue: null, listedAs: 'as-approved', readings: { k1: { kind: 'schedule', times: [] } } } })
    // Only that one, and the search's own record.
    expect(m.updateWatch).toHaveBeenCalledTimes(2)
    // With no baseline (the admin changed it first), no page starts as read.
    vi.clearAllMocks()
    m.addWatch.mockImplementation(async (_c: string, w: Record<string, unknown>) => ({ id: `w-${String(w.url).length}`, ...w }))
    m.listWatches.mockResolvedValue({ watches: [], available: true })
    await keepPagesRead('philly', place, null, read, null)
    expect(m.updateWatch).toHaveBeenCalledTimes(1)
  })

  it('a page it has already isn’t added twice; with none, nothing is done', async () => {
    m.listWatches.mockResolvedValue({ watches: [{ id: 'w0', url: pages[0].url, resourceId: 'r1', createdBy: 'listing pages (found)' }], available: true })
    expect(await keepPagesRead('philly', place, null, pages)).toBe(1)
    vi.clearAllMocks()
    expect(await keepPagesRead('philly', place, null, [])).toBe(0)
    expect(m.listWatches).not.toHaveBeenCalled()
  })
})
