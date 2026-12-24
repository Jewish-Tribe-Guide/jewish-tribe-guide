// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import CommunityWatching from './CommunityWatching'

// A community's watches on the site owner's console (Dec 24): folded, a
// switch each, read only when opened.

type Call = { url: string; method: string; body: unknown }
let calls: Call[] = []
let list = [{ id: 'google', name: 'Basic information', on: true }, { id: 'links', name: 'Broken links', on: true }]
beforeEach(() => {
  calls = []
  list = [{ id: 'google', name: 'Basic information', on: true }, { id: 'links', name: 'Broken links', on: true }]
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const body = init?.body ? (JSON.parse(String(init.body)) as { id: string; on: boolean }) : undefined
      calls.push({ url: String(url), method: init?.method ?? 'GET', body })
      if (body) list = list.map((w) => (w.id === body.id ? { ...w, on: body.on } : w))
      return new Response(JSON.stringify({ ok: true, watching: list }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('a community’s watches, for the site owner', () => {
  it('stays folded and asks nothing until opened', () => {
    render(<CommunityWatching token="t" slug="ues" name="Upper East Side" />)
    expect(screen.getByRole('button', { name: 'Watches' })).toHaveAttribute('aria-expanded', 'false')
    expect(calls).toEqual([])
    expect(screen.queryByRole('switch')).toBeNull()
  })

  it('opened: a switch for each, all on; turning one off says so', async () => {
    render(<CommunityWatching token="t" slug="ues" name="Upper East Side" />)
    await userEvent.click(screen.getByRole('button', { name: 'Watches' }))
    const links = await screen.findByRole('switch', { name: 'Broken links on for Upper East Side' })
    expect(links).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('button', { name: /Watches/ })).toHaveTextContent('All on')
    expect(calls[0]).toMatchObject({ url: '/api/admin/communities/ues/watching', method: 'GET' })
    await userEvent.click(links)
    await waitFor(() => expect(links).toHaveAttribute('aria-checked', 'false'))
    expect(calls[1]).toMatchObject({ url: '/api/admin/communities/ues/watching', method: 'POST', body: { id: 'links', on: false } })
    expect(screen.getByRole('button', { name: /Watches/ })).toHaveTextContent('1 off')
  })
})
