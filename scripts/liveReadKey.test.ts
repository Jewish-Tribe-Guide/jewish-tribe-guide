import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { readKeyFetch } from './liveReadKey.mjs'

const sent = () => {
  const base = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response('[]'))
  const headersOf = () => new Headers(base.mock.calls[0][1]?.headers)
  return { base, headersOf }
}

describe('readKeyFetch', () => {
  it('sends the read key as the bearer token, beside the anon key', async () => {
    const { base, headersOf } = sent()
    const f = readKeyFetch(base, () => ({ readKey: 'READ', anonKey: 'ANON' }))
    await f('https://live.supabase.co/rest/v1/community', { headers: { apikey: 'READ', Authorization: 'Bearer READ' } })
    expect(headersOf().get('apikey')).toBe('ANON')
    expect(headersOf().get('authorization')).toBe('Bearer READ')
  })

  it('leaves every other key alone', async () => {
    const { base } = sent()
    const f = readKeyFetch(base, () => ({ readKey: 'READ', anonKey: 'ANON' }))
    const init = { headers: { apikey: 'SERVICE', Authorization: 'Bearer SERVICE' } }
    await f('https://live.supabase.co/rest/v1/community', init)
    expect(base).toHaveBeenCalledWith('https://live.supabase.co/rest/v1/community', init)
  })

  it('says what is missing rather than sending the read key alone', () => {
    const { base } = sent()
    const f = readKeyFetch(base, () => ({ readKey: 'READ', anonKey: undefined }))
    expect(() => f('https://live.supabase.co/rest/v1/x', { headers: { apikey: 'READ' } })).toThrow(/PROD_SUPABASE_ANON_KEY/)
    expect(base).not.toHaveBeenCalled()
  })
})

describe('scripts that read live', () => {
  it('each sends its read key through readLiveWithReadKey', async () => {
    const { readdirSync, statSync } = await import('node:fs')
    const { join } = await import('node:path')
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((n) => {
        const p = join(dir, n)
        return statSync(p).isDirectory() ? walk(p) : /\.(mjs|mts|ts)$/.test(n) && !n.endsWith('.test.ts') ? [p] : []
      })
    const missing = walk('scripts')
      .filter((p) => !p.endsWith('mint-read-key.mjs') && !p.endsWith('liveReadKey.mjs'))
      .filter((p) => {
        const s = readFileSync(p, 'utf8')
        return s.includes('PROD_SUPABASE_READ_KEY') && !/readLiveWithReadKey\((env)?\)/.test(s)
      })
    expect(missing).toEqual([])
  })
})
