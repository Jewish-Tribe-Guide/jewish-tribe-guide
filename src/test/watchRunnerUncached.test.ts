import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'
import { describe, expect, it } from 'vitest'

// The previews' watches run outside Next (scripts/run-test-watches.mts,
// .github/workflows/test-watches.yml), where a 'use cache' read throws
// "cacheTag() is only available with the cacheComponents config". From
// Dec 6 to Dec 7 every website watch and the events watch on dev failed
// that way, because eventsRun and listingPageRun looked their community up
// with resolveCommunity. Code the runner reaches reads communities with
// readCommunity / readCommunities instead.

const ENTRIES = ['src/lib/watchRunner.ts', 'src/lib/menuWatchRun.ts', 'src/lib/watchStore.ts']
const CACHED = /\b(listCommunities|getDefaultCommunity|resolveCommunity)\(/g

function resolve(from: string, spec: string): string | null {
  const base = spec.startsWith('@/') ? join('src', spec.slice(2)) : normalize(join(dirname(from), spec))
  for (const ext of ['.ts', '.tsx', '/index.ts']) if (existsSync(base + ext)) return base + ext
  return null
}

function reached(): string[] {
  const seen = new Set<string>()
  const queue = [...ENTRIES]
  while (queue.length) {
    const file = queue.pop()!
    if (seen.has(file)) continue
    seen.add(file)
    for (const m of readFileSync(file, 'utf-8').matchAll(/(?:from|import\()\s*['"](@\/[^'"]+|\.{1,2}\/[^'"]+)['"]/g)) {
      const next = resolve(file, m[1])
      if (next) queue.push(next)
    }
  }
  return [...seen]
}

describe('the watch runner reads communities without the cache', () => {
  it('reaches the watch kinds it runs', () => {
    expect(reached()).toEqual(expect.arrayContaining(['src/lib/eventsRun.ts', 'src/lib/listingPageRun.ts']))
  })

  it('nothing it reaches calls a cached community read', () => {
    const offenders = reached()
      .filter((f) => !f.endsWith('communityStore.ts'))
      .flatMap((f) => [...readFileSync(f, 'utf-8').matchAll(CACHED)].map((m) => `${f}: ${m[1]}`))
    expect(offenders).toEqual([])
  })
})
