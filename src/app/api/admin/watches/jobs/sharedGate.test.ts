import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Dec 2, the speed email: the combined jobs read took 1.7s. Its thirteen
// routes each ran the admin gate inside a shared scope that began after its
// own gate had answered, so every one checked the sign-in again. The scope
// has to start before the gate, once, with no second scope inside it (a
// nested one starts empty and shares nothing with the gate).
const source = readFileSync(new URL('./route.ts', import.meta.url), 'utf8')

describe('the combined jobs read', () => {
  it('runs its own admin gate inside the one shared scope', () => {
    expect(source).toMatch(/export const GET = \(request: Request\) => shareReads\(\(\) => read\(request\)\)/)
    expect(source.match(/shareReads\(/g)).toHaveLength(1)
  })
})
