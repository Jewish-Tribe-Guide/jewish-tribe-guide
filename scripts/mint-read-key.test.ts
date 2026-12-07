import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { mintReadKey, withReadKey } from './mint-read-key.mjs'

const SECRET = 'a-test-secret-that-is-long-enough-to-sign-with'
const parts = (key: string) => key.split('.')
const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString())

describe('mintReadKey', () => {
  it('names the read-only role and nothing that can write', () => {
    const [head, body] = parts(mintReadKey(SECRET, 1_000))
    expect(decode(head)).toEqual({ alg: 'HS256', typ: 'JWT' })
    const claims = decode(body)
    expect(claims.role).toBe('site_reader')
    expect(claims.iss).toBe('supabase')
    expect(claims.exp).toBeGreaterThan(claims.iat)
  })

  it('is signed with the secret it was given', () => {
    const [head, body, sig] = parts(mintReadKey(SECRET, 1_000))
    expect(sig).toBe(createHmac('sha256', SECRET).update(`${head}.${body}`).digest('base64url'))
  })

  it('refuses something too short to be a JWT secret', () => {
    expect(() => mintReadKey('short')).toThrow()
    expect(() => mintReadKey('')).toThrow()
  })
})

describe('withReadKey', () => {
  it('replaces an old key and leaves the rest', () => {
    expect(withReadKey('A=1\nPROD_SUPABASE_READ_KEY=old\nB=2\n', 'new')).toBe('A=1\nPROD_SUPABASE_READ_KEY=new\nB=2\n')
  })

  it('adds one at the end, on a line of its own', () => {
    expect(withReadKey('A=1', 'k')).toBe('A=1\nPROD_SUPABASE_READ_KEY=k\n')
    expect(withReadKey('A=1\n', 'k')).toBe('A=1\nPROD_SUPABASE_READ_KEY=k\n')
    expect(withReadKey('', 'k')).toBe('PROD_SUPABASE_READ_KEY=k\n')
  })
})
