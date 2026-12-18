import { describe, expect, it } from 'vitest'
import { pageKey, samePage, scheduleLinks } from './schedulePages'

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
    expect(scheduleLinks(html, home).map((l) => l.url)).toEqual([
      'https://www.shul.example/calendar/',
      'https://www.shul.example/event/morning-minyan/2026-12-21/',
      'https://www.shul.example/high-holidays',
    ])
  })

  it('skips an address that is half a script', () => {
    expect(scheduleLinks(`<a href="' + esc(link) + '">Add this to your calendar</a>`, home)).toEqual([])
  })

  it('gives a page linked twice once, at its best', () => {
    const html = '<a href="/worship">Learn more</a><a href="/worship/">Worship</a>'
    expect(scheduleLinks(html, home)).toEqual([{ url: 'https://www.shul.example/worship/', text: 'worship', score: 4 }])
  })
})

describe('pageKey', () => {
  it('is one page however it’s written', () => {
    expect(samePage('http://www.bzbi.org/worship/', 'https://bzbi.org/worship')).toBe(true)
    expect(pageKey('https://leyvhair.org/index.cfm?pageId=500')).toBe('leyvhair.org/index.cfm?pageId=500')
    expect(samePage('https://shul.example/a', 'https://shul.example/b')).toBe(false)
  })
})
