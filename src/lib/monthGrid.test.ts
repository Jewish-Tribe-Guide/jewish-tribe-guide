import { describe, expect, it } from 'vitest'
import { dayName, nextMonthLink, withinItsDays } from '@/lib/monthGrid'

const box = (date: string, words = 'Shacharit 7:00am') => `<td><a href="/cal?date=${date}">${date.slice(-2)}</a><p>${words} ${date}</p></td>`
const days = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `2026-12-${String(from + i).padStart(2, '0')}`)

describe('withinItsDays', () => {
  it('keeps the heading and the boxes from the first day to the last', () => {
    const html = `<h2>December</h2><a href="/cal?date=2026-11-01">Prev</a>${days(1, 31).map((d) => box(d)).join('')}`
    const cut = withinItsDays(html, '2026-12-13', '2026-12-26')
    expect(cut).toContain('<h2>December</h2>')
    expect(cut).toContain('2026-12-13')
    expect(cut).toContain('Shacharit 7:00am 2026-12-26')
    expect(cut).not.toContain('2026-12-12')
    expect(cut).not.toContain('2026-12-27')
  })

  it('finds a box by data-date too', () => {
    const html = days(1, 31).map((d) => `<div data-date="${d}">Mincha ${d}</div>`).join('')
    expect(withinItsDays(html, '2026-12-20', '2026-12-26')).not.toContain('Mincha 2026-12-19')
  })

  it('leaves a page whose dated boxes are a small part of it', () => {
    const html = `<p>${'Weekday Shacharit 6:30am, Mincha 4:15pm. '.repeat(200)}</p>${days(1, 31).map((d) => `<a href="/cal?date=${d}">${d.slice(-2)}</a>`).join('')}`
    expect(withinItsDays(html, '2026-12-13', '2026-12-26')).toBe(html)
  })

  it('leaves a page with fewer than three weeks of days', () => {
    const html = days(1, 14).map((d) => box(d)).join('')
    expect(withinItsDays(html, '2026-12-08', '2026-12-10')).toBe(html)
  })

  it("writes each box's own date out, so a row is never taken for another week", () => {
    // ShulCloud's box heading: the day of the month beside the Hebrew date.
    const shul = (d: string) => `<td><a href="/cal.php?view=day&cal_date=${d}"><span class="day">${Number(d.slice(-2))}</span><span>Tevet 10</span></a><ul><li>7:00am Shacharit</li></ul></td>`
    const cut = withinItsDays(days(1, 31).map(shul).join(''), '2026-12-13', '2026-12-26')
    expect(cut).toContain('<p>Sunday, December 20, 2026:</p><a href="/cal.php?view=day&cal_date=2026-12-20">')
    expect(cut.match(/<p>[A-Z]/g)).toHaveLength(14)
  })

  it("doesn't count a drop-down's choices as the page's words", () => {
    const choices = `<select>${'<option>beginning of _ months from now</option>'.repeat(60)}</select>`
    const html = choices + choices + days(1, 31).map((d) => box(d)).join('')
    expect(withinItsDays(html, '2026-12-13', '2026-12-26')).not.toContain('Shacharit 7:00am 2026-12-12')
  })

  it('cuts a month of times beside a long menu', () => {
    const menu = `<ul>${'<li>About Us</li><li>Weekly Bulletin</li><li>Sponsor A Kiddush</li>'.repeat(40)}</ul>`
    const html = menu + days(1, 31).map((d) => box(d)).join('') + '<p>Call 860-233-3084</p>'
    expect(withinItsDays(html, '2026-12-13', '2026-12-26')).not.toContain('Shacharit 7:00am 2026-12-12')
  })

  it('names a day as a person writes it', () => {
    expect(dayName('2027-01-03')).toBe('Sunday, January 3, 2027')
  })
})

describe('nextMonthLink', () => {
  // ShulCloud's calendars, Dec 19.
  it('finds the page’s own "Next Month" link, and no other', () => {
    const html = '<a href="https://other.example/cal?m=1">Next Month</a><a href="/calendar?date_start=specific+date&amp;date_start_date=2027-01-01" class="next_link">Next Month</a><a href="/news">Next</a>'
    expect(nextMonthLink(html, 'https://www.yinr.org/cal.php')).toBe('https://www.yinr.org/calendar?date_start=specific+date&date_start_date=2027-01-01')
    expect(nextMonthLink('<a href="/calendar?m=2">Next Week</a>', 'https://www.yinr.org/cal.php')).toBeNull()
  })
})
