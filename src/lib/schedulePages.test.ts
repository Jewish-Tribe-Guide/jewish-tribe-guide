import { describe, expect, it } from 'vitest'
import { chooseTimes, MIKVAH_LINK_WORDS, pageKey, pastMonths, samePage, scheduleLinks } from './schedulePages'

const home = 'https://www.shul.example/'

describe('scheduleLinks', () => {
  it('ranks the times above where a week is posted, above a newsletter', () => {
    const html = `
      <a href="/news">E-News</a>
      <a href="/calendar/">Calendar</a>
      <a href="/minyan/">Minyan Times</a>
      <a href="/about">About us</a>`
    expect(scheduleLinks(html, home).map((l) => l.url)).toEqual(['https://www.shul.example/minyan/', 'https://www.shul.example/calendar/', 'https://www.shul.example/news'])
  })

  it('reads an address when the link says nothing ("Click here")', () => {
    const [l] = scheduleLinks('<a href="https://shul.example/davening">Click here</a>', home)
    expect(l.url).toBe('https://shul.example/davening')
    expect(l.score).toBeLessThan(5)
  })

  it('never a page about something else that mentions services', () => {
    const html = `
      <a href="/donate">Donate to our services</a>
      <a href="/membership">Membership schedule</a>
      <a href="/bnai-mitzvah">B’nai Mitzvah services</a>`
    expect(scheduleLinks(html, home)).toEqual([])
  })

  it('keeps to the shul’s own site, and leaves out the page itself', () => {
    const html = `
      <a href="https://calendar.google.com/x">Calendar</a>
      <a href="https://events.shul.example/calendar">Calendar</a>
      <a href="http://shul.example">Services</a>
      <a href="mailto:office@shul.example">Schedule</a>`
    expect(scheduleLinks(html, home).map((l) => l.url)).toEqual(['https://events.shul.example/calendar'])
  })

  it('puts one occasion’s page well below the schedule', () => {
    const html = `
      <a href="/event/morning-minyan/2026-12-21/">Morning Minyan</a>
      <a href="/high-holidays">High Holiday Schedule of Services</a>
      <a href="/calendar/">Calendar</a>`
    // In December the High Holidays page isn't the schedule at all (Dec 21).
    expect(scheduleLinks(html, home, '2026-12-20').map((l) => l.url)).toEqual([
      'https://www.shul.example/calendar/',
      'https://www.shul.example/event/morning-minyan/2026-12-21/',
    ])
  })

  it('skips an address that is half a script', () => {
    expect(scheduleLinks(`<a href="' + esc(link) + '">Add this to your calendar</a>`, home)).toEqual([])
  })

  // Young Israel of Hillcrest, Dec 19: its September–October calendar,
  // read in December, gave a different guess at the usual times each read.
  it('leaves out a calendar for months that are over', () => {
    const html = `
      <a href="/wp-content/uploads/2026/09/calSeptemberOctober2026.pdf">Calendar</a>
      <a href="/wp-content/uploads/2026/11/calNovemberDecember2026.pdf">Calendar</a>
      <a href="/winter-schedule">Winter Schedule</a>`
    expect(scheduleLinks(html, home, '2026-12-19').map((l) => l.url)).toEqual([
      'https://www.shul.example/winter-schedule',
      'https://www.shul.example/wp-content/uploads/2026/11/calNovemberDecember2026.pdf',
    ])
  })

  it('gives a page linked twice once, at its best', () => {
    const html = '<a href="/worship">Learn more</a><a href="/worship/">Worship</a>'
    expect(scheduleLinks(html, home)).toEqual([{ url: 'https://www.shul.example/worship/', text: 'Worship', score: 4 }])
  })
})

describe('pageKey', () => {
  it('is one page however it’s written', () => {
    expect(samePage('http://www.bzbi.org/worship/', 'https://bzbi.org/worship')).toBe(true)
    expect(pageKey('https://leyvhair.org/index.cfm?pageId=500')).toBe('leyvhair.org/index.cfm?pageId=500')
    expect(samePage('https://shul.example/a', 'https://shul.example/b')).toBe(false)
  })
})

describe('chooseTimes', () => {
  const home = { url: 'https://shul.example/', lines: ['Shacharis Mon–Fri 7:00 AM', 'Shacharis Sat 9:00 AM', 'Mincha Fri Dec 18 4:20 PM'] }
  const tefillot = { url: 'https://shul.example/tefillot', lines: ['Shacharis Mon–Fri 6:45 AM', 'Mincha & Maariv Sun–Thu 4:30 PM', 'Shacharis Sat 8:30 AM'] }
  const calendar = { url: 'https://shul.example/calendar', lines: ['Shacharis Sat Dec 19 8:30 AM', 'Mincha Fri Dec 18 4:20 PM'] }

  it('takes each usual part from the page that speaks for it, not the home page’s summary', () => {
    const { speaks, lines } = chooseTimes([home, tefillot, calendar])
    expect(speaks).toEqual({ weekday: tefillot.url, shabbos: tefillot.url })
    expect(lines.map((l) => l.line)).toEqual(['Mincha Fri Dec 18 4:20 PM', ...tefillot.lines, 'Shacharis Sat Dec 19 8:30 AM'])
  })

  it('keeps dated lines from every page, each once, as this week’s', () => {
    const { lines } = chooseTimes([home, calendar])
    expect(lines.filter((l) => l.part === 'week')).toEqual([
      { line: 'Mincha Fri Dec 18 4:20 PM', from: home.url, part: 'week' },
      { line: 'Shacharis Sat Dec 19 8:30 AM', from: calendar.url, part: 'week' },
    ])
  })

  // West Hempstead, Dec 19: its schedule page's Rosh Chodesh and fast-day
  // Shacharis named no weekday, so no part kept it.
  it('keeps a Rosh Chodesh, fast-day or holiday time with the weekdays', () => {
    const page = { url: 'https://shul.example/minyan-schedule', lines: ['Shacharis Rosh Chodesh, Fast days 6:30 AM', 'Shacharis Holiday 8:15 AM', 'Shacharis Mon, Thu 6:40 AM', 'Shacharis Sat 9:00 AM'] }
    const { speaks, lines } = chooseTimes([page])
    expect(speaks.weekday).toBe(page.url)
    expect(lines.map((l) => l.line)).toEqual(page.lines)
    expect(lines.slice(0, 2).map((l) => l.part)).toEqual(['weekday', 'weekday'])
  })

  // Riverdale, Dec 19: "Daily" named no weekday either.
  it('keeps a Daily time, for the weekdays and Shabbos', () => {
    const page = { url: 'https://shul.example/davening', lines: ['Shacharis Daily, Holiday 7:30 AM'] }
    const { speaks, lines } = chooseTimes([page])
    expect(speaks).toEqual({ weekday: page.url, shabbos: page.url })
    expect(lines.map((l) => l.line)).toEqual(page.lines)
  })

  // Shomrai Emunah, Dec 18: two Mincha & Maariv at 4:30, in two places,
  // came out as one.
  it('keeps a line a page gives twice, and one two pages each give once', () => {
    const one = { url: 'https://shul.example/davening', lines: ['Mincha & Maariv Fri Dec 18 4:30 PM', 'Mincha & Maariv Fri Dec 18 4:30 PM'] }
    const other = { url: 'https://shul.example/calendar', lines: ['Mincha & Maariv Fri Dec 18 4:30 PM'] }
    expect(chooseTimes([other, one]).lines.map((l) => l.line)).toEqual(['Mincha & Maariv Fri Dec 18 4:30 PM', 'Mincha & Maariv Fri Dec 18 4:30 PM'])
  })

  // Shomrai Emunah, Dec 19: once lines said their room, the Sephardi 5:33
  // came once from each page, worded differently, and was kept twice.
  it('counts a line by its time, not its note', () => {
    const davening = { url: 'https://shul.example/davening', lines: ['Maariv Sat Dec 19 5:33 PM (Belonofsky Sanctuary)', 'Maariv Sat Dec 19 5:33 PM (Large Beit Medrash Sephardi)', 'Mincha Sat Dec 19 4:25 PM'] }
    const shorts = { url: 'https://shul.example/shorts.pdf', lines: ['Maariv Sat Dec 19 5:33 PM (Sephardi, Large Beis Medrash)', 'Mincha Sat Dec 19 4:25 PM (Belonofsky Sanctuary)', 'Mincha Sat Dec 19 4:25 PM (Sephardi, Large Beis Medrash)', 'Mincha Thu Nov 26 (Thanksgiving) 4:25 PM (Social Hall)'] }
    expect(chooseTimes([davening, shorts]).lines.map((l) => l.line)).toEqual([
      ...davening.lines,
      'Mincha Sat Dec 19 4:25 PM (Sephardi, Large Beis Medrash)',
      'Mincha Thu Nov 26 (Thanksgiving) 4:25 PM (Social Hall)',
    ])
  })

  it('falls back to the home page when it is the only one with usual times', () => {
    expect(chooseTimes([home, calendar]).speaks).toEqual({ weekday: home.url, shabbos: home.url })
  })

  it('gives nothing when no page has times', () => {
    expect(chooseTimes([{ url: 'https://shul.example/', lines: [] }])).toEqual({ speaks: {}, lines: [] })
  })
})

describe('pastMonths', () => {
  const today = '2026-12-19'
  it('is over when the last month named, in its year, has ended', () => {
    expect(pastMonths('calseptemberoctober2026 pdf', today)).toBe(true)
    expect(pastMonths('november 2026 schedule', today)).toBe(true)
    expect(pastMonths('december 2025', today)).toBe(true)
    // Hillcrest's home page, Dec 19: a Shabbos a year gone, linked as "minyan".
    expect(pastMonths('young community minyan - shabbos, dec 6, 2025 @ 8:55 am', today)).toBe(true)
    expect(pastMonths('uncategorized young community minyan shabbos nov 15 2025 855 am', today)).toBe(true)
  })
  it('is not over this month, ahead, or across the new year', () => {
    expect(pastMonths('calnovemberdecember2026 pdf', today)).toBe(false)
    expect(pastMonths('december january 2027', today)).toBe(false)
    expect(pastMonths('2026 09 caljanuary2027 pdf', today)).toBe(false)
  })
  it('says nothing without both a month and a year', () => {
    expect(pastMonths('september schedule', today)).toBe(false)
    expect(pastMonths('wp content uploads 2025 03 winter schedule pdf', today)).toBe(false)
    expect(pastMonths('mayan minyan 2025', today)).toBe(false)
    expect(pastMonths('octagon decorations 2025', today)).toBe(false)
  })
})

describe('pages the fresh trial missed (Dec 20)', () => {
  // Shaare Tefilla, Dallas: its times are only in "This Week's Shabbat
  // Bulletin", a PDF ShulCloud keeps on its own file host, and the finder
  // spent five of its six pages on the calendar's other months and weeks.
  const home = 'https://www.shaaretefilla.org/'
  it('keeps the week’s bulletin, a PDF on the site’s file host, ahead of the calendar', () => {
    const html = `<a href="/calendar">View Calendar</a>
      <a href="https://images.shulcloud.com/95/uploads/5787-Bulletins/Vayechi.pdf">Click Here For This Week's Shabbat Bulletin</a>
      <a href="https://www.ou.org/guide.pdf">Shabbat guide</a>`
    const links = scheduleLinks(html, home, '2026-12-20')
    expect(links[0].url).toBe('https://images.shulcloud.com/95/uploads/5787-Bulletins/Vayechi.pdf')
    // Another site's PDF is not the shul's.
    expect(links.map((l) => l.url)).not.toContain('https://www.ou.org/guide.pdf')
  })
  it('takes a calendar’s other months and weeks as the calendar itself', () => {
    const cal = 'https://www.shaaretefilla.org/calendar'
    const html = ['2026-11-01', '2027-01-01', '2026-12-13'].map((d) => `<a href="/calendar?date_start=specific+date&date_start_x=0&date_start_date=${d}">next month</a>`).join('')
    expect(scheduleLinks(html, cal, '2026-12-20')).toEqual([])
    const fromHome = scheduleLinks(`<a href="/calendar">View Calendar</a>${html}`, home, '2026-12-20')
    expect(fromHome.map((l) => l.url)).toEqual([cal])
  })
})

describe('pages the Philly dry run kept wrongly (Dec 20)', () => {
  it('leaves out a page for a Jewish year that is over', () => {
    const html = `<a href="/events-1/selichot-5786">Selichot</a>
      <a href="/calendar/high-holidays-5785">High Holidays</a>
      <a href="/worship/hhd5786">High Holy Days services</a>
      <a href="/worship/">Services</a>
      <a href="https://images.shulcloud.com/95/uploads/5787-Bulletins/Vayechi.pdf">This week's Shabbat bulletin</a>`
    expect(scheduleLinks(html, 'https://shul.example/', '2026-12-20').map((l) => l.url).sort()).toEqual([
      'https://images.shulcloud.com/95/uploads/5787-Bulletins/Vayechi.pdf',
      'https://shul.example/worship/',
    ])
  })
  it('takes a calendar’s day links as the page itself (Ohel Leah’s appointments)', () => {
    const html = ['', '?daynum=19&month=dec&yr=2026', '?daynum=27&month=dec&yr=2026']
      .map((q) => `<a href="/make-an-appointment/${q}">Make an appointment</a>`)
      .join('')
    expect(scheduleLinks(html, 'https://mikvah.example/', '2026-12-20', MIKVAH_LINK_WORDS).map((l) => l.url)).toEqual([
      'https://mikvah.example/make-an-appointment/',
    ])
  })
})

describe('a holiday’s page counts only around its holiday (Dec 21)', () => {
  const html = `<a href="/worship/">Services</a>
    <a href="/worship/hhd5786/">High Holy Days 2026/5787</a>
    <a href="/calendar/chanukah">Chanukah</a>
    <a href="/calendar/holidays-sukkot">Sukkot</a>`
  const on = (today: string) => scheduleLinks(html, 'https://shul.example/', today).map((l) => [l.url.replace('https://shul.example', ''), l.score])
  it('leaves out this year’s holidays once they are over (BZBI’s High Holy Days won over its services page)', () => {
    expect(on('2026-12-20')).toEqual([['/worship/', 4]])
  })
  it('takes a holiday’s page in the month before it, as the schedule, not held down', () => {
    expect(on('2026-11-20')).toEqual([['/worship/', 4], ['/calendar/chanukah', 2.7]])
    expect(on('2026-09-20').map(([u]) => u)).toEqual(['/worship/', '/worship/hhd5786/', '/calendar/holidays-sukkot'])
  })
})

describe('a mikvah’s pages, found by the same finder (Dec 20)', () => {
  const home = 'https://www.mikvah.example/'
  const html = `<a href="/donate">Donate</a><a href="/ladies-mikveh/">Ladies Mikveh</a><a href="/keilim">Keilim</a><a href="/hours">Hours</a><a href="/minyan">Minyan times</a><a href="/contact-us">Contact us</a>`

  it('ranks a mikvah’s hours pages by a mikvah’s words, not a shul’s', () => {
    expect(scheduleLinks(html, home, '2026-12-20', MIKVAH_LINK_WORDS).map((l) => l.url)).toEqual([
      'https://www.mikvah.example/hours',
      'https://www.mikvah.example/ladies-mikveh/',
      'https://www.mikvah.example/keilim',
      'https://www.mikvah.example/contact-us',
    ])
  })

  it('never a page for brides: her appointments are by day, not the mikvah’s hours (Ohel Leah, Dec 21)', () => {
    const brides = `<a href="/brides/">Mikvah for Brides</a><a href="/kallah-appointments/">Kallah appointments</a><a href="/hours">Hours</a>`
    expect(scheduleLinks(brides, home, '2026-12-20', MIKVAH_LINK_WORDS).map((l) => l.url)).toEqual(['https://www.mikvah.example/hours'])
  })

  // Dec 22: a mikvah whose website is a whole Chabad house. "Times" on
  // Chabad Natick's and Tucson's sites is the zmanim, candle lighting and
  // "The Rebbe: Life & Times"; those were read ahead of the mikvah's own
  // pages and gave nothing.
  it('never the zmanim, candle lighting or the Rebbe’s Life & Times: a Chabad house’s other "times"', () => {
    const chabad = `<a href="/calendar/zmanim_cdo/aid/143790/jewish/Zmanim-Halachic-Times.htm">Zmanim - Halachic Times</a><a href="/therebbe/article_cdo/aid/60771/jewish/Life-Times.htm">Life &amp; Times</a><a href="/tools/shared/candlelighting/default_cdo/aid/264483/jewish/Candle-Lighting-Times-on-Your-Website.htm">Candle Lighting Times</a><a href="/library/article_cdo/aid/529865/jewish/About-Lighting-Times.htm">About Lighting Times</a><a href="/mikvah-appointments">Appointments</a><a href="/keilim-mikvah">Keilim Mikvah</a>`
    expect(scheduleLinks(chabad, home, '2026-12-20', MIKVAH_LINK_WORDS).map((l) => l.url)).toEqual(['https://www.mikvah.example/keilim-mikvah', 'https://www.mikvah.example/mikvah-appointments'])
  })

  it('still ranks a shul’s by a shul’s words when given none', () => {
    expect(scheduleLinks(html, home, '2026-12-20').map((l) => l.url)).toEqual(['https://www.mikvah.example/minyan'])
  })
})

// Dec 22: Beth Midrash Harav B'nai Jacob's home page is pictures; its
// whole schedule is a PDF behind a picture button. The finder found no
// page and the shul gave no times.
describe('a schedule behind a picture button', () => {
  const home = 'https://bmhbj.org/'
  const html = '<nav><div><a href="https://www.google.com/maps/dir//7926+Algon+Ave"><img src="images/map.webp" alt="directions"></a></div><div id="schedule"><a href="current-zmanim.pdf"><img src="images/schedule_gray.webp" alt="schedule"></a></div></nav>'

  it('is found by what its picture is called', () => {
    expect(scheduleLinks(html, home, '2026-12-22')).toEqual([{ url: 'https://bmhbj.org/current-zmanim.pdf', text: 'schedule', score: 4 + 1.5 }])
    // "current" in its name puts it first among a site's links (Dec 23).
  })

  it('is found by its address when its picture says nothing', () => {
    const bare = '<a href="current-zmanim.pdf"><img src="images/s.webp" alt=""></a><a href="/gallery"><img src="a.jpg" alt="Purim 2025"></a>'
    expect(scheduleLinks(bare, home, '2026-12-22').map((l) => [l.url, l.score])).toEqual([['https://bmhbj.org/current-zmanim.pdf', 3 * 0.9 + 1.5]])
  })
})


// One of the two shuls of the fourth set-aside batch whose times were
// there and not reached (Dec 23): this week's bulletin, linked as "Open
// PDF" at an address with no ".pdf" on it, was passed over for two files
// from years back. A made-up page.
describe('this week’s bulletin over old files (Dec 23)', () => {
  const today = '2026-12-23'
  it('doesn’t take a file named for a day long past', async () => {
    const { datedLongAgo } = await import('./schedulePages')
    expect(datedLongAgo('/wp-content/uploads/2022/08/Shul-Weekly-Bulletin-8-12-22.pdf', today)).toBe(true)
    expect(datedLongAgo('/files/bulletin_2022-08-12.pdf', today)).toBe(true)
    // This month's, a file with no date, and a page are left alone.
    expect(datedLongAgo('/files/Bulletin-12-18-26.pdf', today)).toBe(false)
    expect(datedLongAgo('/wp-content/uploads/2022/10/Zmanim.pdf', today)).toBe(false)
    expect(datedLongAgo('/events/8-12-22', today)).toBe(false)
  })

  it('puts the link that says it is the latest above the rest, and leaves the old file out', () => {
    const html = `<a href="/bulletin">Weekly Bulletin</a>
      <a href="/api/public/bulletins/latest/pdf"><img src="cover.png" alt="Bulletin Parshas Vayigash, bulletin cover"></a>
      <a href="/wp-content/uploads/2022/08/Shul-Weekly-Bulletin-8-12-22.pdf">Weekly Bulletin</a>
      <a href="/archive/bulletins/old">Bulletin archive</a>`
    const got = scheduleLinks(html, 'https://shul.example/latest-bulletin', today)
    expect(got.map((l) => l.url)).not.toContain('https://shul.example/wp-content/uploads/2022/08/Shul-Weekly-Bulletin-8-12-22.pdf')
    expect(got[0].url).toBe('https://shul.example/api/public/bulletins/latest/pdf')
  })
})
