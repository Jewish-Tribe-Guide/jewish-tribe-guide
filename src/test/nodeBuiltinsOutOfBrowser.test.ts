import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, normalize, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

// Dec 2, Sentry's CSP report "Blocked unsafe eval()" on /philly/admin: the
// Add screen imported one helper from listingPageWatch.ts, which also
// imported node:crypto, so the browser got Next's crypto/util polyfills,
// and one of them probes generators with `Function(...)`. Nothing broke,
// but the page carried ~100 KB of polyfill and the report-only policy
// can't be enforced while it's there. This follows every value import
// from browser code and fails on any that reaches a Node built-in.

const root = join(process.cwd(), 'src')

const BUILTINS = new Set(['assert', 'buffer', 'child_process', 'crypto', 'dns', 'events', 'fs', 'http', 'https', 'net', 'os', 'path', 'querystring', 'stream', 'string_decoder', 'tls', 'url', 'util', 'vm', 'zlib'])

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return files(path)
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : []
  })
}

/** Every module a source brings in with it: `import type` and
 *  `export type` bring nothing. */
export function valueImports(source: string): string[] {
  const found: string[] = []
  for (const m of source.matchAll(/(?:^|\n)\s*(?:import|export)\s+(type\s)?[^'";]*?from\s+['"]([^'"]+)['"]|(?:^|\n)\s*import\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)) {
    if (m[1]) continue
    found.push((m[2] ?? m[3] ?? m[4])!)
  }
  return found
}

export function isBuiltin(spec: string): boolean {
  return spec.startsWith('node:') || BUILTINS.has(spec)
}

function resolve(from: string, spec: string): string | null {
  const base = spec.startsWith('@/') ? join(root, spec.slice(2)) : spec.startsWith('.') ? join(dirname(from), spec) : null
  if (!base) return null
  for (const ext of ['', '.ts', '.tsx', '/index.ts', '/index.tsx']) {
    const p = normalize(base + ext)
    if (existsSync(p) && statSync(p).isFile()) return p
  }
  return null
}

describe('Node built-ins stay out of the browser', () => {
  it('no browser code reaches a Node built-in through its imports', () => {
    const sources = new Map(files(root).map((p) => [p, readFileSync(p, 'utf8')]))
    const browser = [...sources].filter(([p, s]) => /^\s*['"]use client['"]/m.test(s) || relative(root, p) === 'instrumentation-client.ts').map(([p]) => p)
    const trail = new Map<string, string[]>(browser.map((p) => [p, [p]]))
    const queue = [...browser]
    const offenders: string[] = []
    while (queue.length) {
      const file = queue.shift()!
      const source = sources.get(file) ?? readFileSync(file, 'utf8')
      // A server action is called over the network, never bundled.
      if (/^\s*['"]use server['"]/m.test(source)) continue
      for (const spec of valueImports(source)) {
        if (isBuiltin(spec)) {
          offenders.push(`${[...trail.get(file)!, spec].map((p) => (p.startsWith(root) ? relative(root, p) : p)).join(' → ')}`)
          continue
        }
        const next = resolve(file, spec)
        if (next && !trail.has(next)) {
          trail.set(next, [...trail.get(file)!, next])
          queue.push(next)
        }
      }
    }
    expect(offenders).toEqual([])
  })

  it('still sees the imports it guards against', () => {
    expect(valueImports("import { createHash } from 'node:crypto'").filter(isBuiltin)).toEqual(['node:crypto'])
    expect(valueImports("import { inspect } from 'util'").filter(isBuiltin)).toEqual(['util'])
    expect(valueImports("import type { Hash } from 'node:crypto'").filter(isBuiltin)).toEqual([])
    expect(valueImports("import {\n  a,\n  type B,\n} from './x'")).toEqual(['./x'])
  })
})
