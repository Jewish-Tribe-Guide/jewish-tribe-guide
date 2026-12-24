import { describe, expect, it, vi } from 'vitest'
import { findPages, load } from './pageFinder'
import { MIKVAH_LINK_WORDS } from './schedulePages'

const links = (n: number) => Array.from({ length: n }, (_, i) => `<a href="/p${i}">Page ${i}</a>`).join('')

describe('load', () => {
  it('takes a plain fetch of a page with its links on it, and draws none', async () => {
    const render = vi.fn()
    expect(await load('https://a.example/', render, async (url) => ({ url, html: links(8) }))).toEqual({ url: 'https://a.example/', html: links(8), drawn: false })
    expect(render).not.toHaveBeenCalled()
  })

  // Dec 21: 9 of 11 mikvahs' sites turn a plain request away (406, 403).
  it('draws a page in a browser when the fetch is turned away, or brings hardly any links', async () => {
    const render = vi.fn(async (url: string) => ({ url, body: links(9) }))
    expect(await load('https://a.example/', render, async () => null)).toEqual({ url: 'https://a.example/', html: links(9), drawn: true })
    // Drawn where the fetch landed: a moved site's old address can refuse it.
    await load('http://old.example/', render, async () => ({ url: 'https://new.example/', html: links(2) }))
    expect(render).toHaveBeenLastCalledWith('https://new.example/')
  })

  it('keeps what the fetch brought when the browser can’t draw it, and nothing when neither opens', async () => {
    expect(await load('https://a.example/', async () => null, async (url) => ({ url, html: links(2) }))).toEqual({ url: 'https://a.example/', html: links(2), drawn: false })
    expect(await load('https://a.example/', null, async () => null)).toBeNull()
  })
})

describe('findPages', () => {
  const site: Record<string, string> = {
    'https://mikvah.example/': '<a href="/hours">Hours</a><a href="/about">About</a><a href="/donate">Donate</a>',
    'https://mikvah.example/hours': '<a href="/hours/">Hours</a><a href="/appointments">Appointments</a>',
  }
  const fetchOne = async (url: string) => (site[url] ? { url, html: site[url] } : null)

  it('ranks its home page, its links and the links a step further on, each page once', async () => {
    const got = await findPages('https://mikvah.example/', null, MIKVAH_LINK_WORDS, fetchOne)
    expect(got.home).toBe('https://mikvah.example/')
    expect(got.candidates.map((c) => c.url)).toEqual(['https://mikvah.example/', 'https://mikvah.example/hours', 'https://mikvah.example/appointments'])
    expect(got.candidates[2].text).toBe('Hours › Appointments')
  })

  it('finds nothing on a website that doesn’t open', async () => {
    expect(await findPages('https://gone.example/', null, MIKVAH_LINK_WORDS, fetchOne)).toEqual({ home: null, drawn: false, candidates: [] })
  })
})
