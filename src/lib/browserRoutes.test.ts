import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BROWSER_ROUTES } from './browserRoutes'

// Next's own matcher, called as its build calls it (collect-build-traces.js).
const picomatch = createRequire(import.meta.url)('next/dist/compiled/picomatch') as (glob: string, options: { dot: boolean; contains: boolean }) => (path: string) => boolean

const SRC = join(process.cwd(), 'src')
const DRAWS = join(SRC, 'lib/renderPage.ts')

function fileOf(from: string, asked: string): string | null {
  const base = asked.startsWith('@/') ? join(SRC, asked.slice(2)) : asked.startsWith('.') ? resolve(dirname(from), asked) : null
  if (!base) return null
  return [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts')].find((f) => existsSync(f) && statSync(f).isFile()) ?? null
}

const known = new Map<string, string[]>()
/** What a file imports that runs: a type is gone by then. */
function imports(file: string): string[] {
  const had = known.get(file)
  if (had) return had
  const text = readFileSync(file, 'utf8')
  const asked = [...text.matchAll(/(?:^|\n)\s*(?:import|export)\s+(?!type\b)[^'";]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1] ?? m[2])
  const files = asked.map((a) => fileOf(file, a)).filter((f): f is string => !!f)
  known.set(file, files)
  return files
}

function draws(route: string): boolean {
  const seen = new Set([route])
  const queue = [route]
  for (let file = queue.pop(); file; file = queue.pop()) {
    if (file === DRAWS) return true
    for (const next of imports(file)) {
      if (seen.has(next)) continue
      seen.add(next)
      queue.push(next)
    }
  }
  return false
}

function routes(dir = join(SRC, 'app/api')): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? routes(join(dir, e.name)) : e.name === 'route.ts' ? [join(dir, e.name)] : []))
}

const address = (file: string) => `/${relative(join(SRC, 'app'), dirname(file)).split(sep).join('/')}`

describe('the routes the browser is packed with', () => {
  const drawing = routes().filter(draws).map(address)
  const packed = (route: string) => BROWSER_ROUTES.some((glob) => picomatch(glob, { dot: true, contains: true })(route))

  it('finds the routes that draw a page', () => {
    expect(drawing).toContain('/api/admin/drafts')
    expect(drawing).toContain('/api/cron/watches')
    expect(drawing).not.toContain('/api/votes')
  })

  it('every route that may draw a page has the browser', () => {
    expect(drawing.filter((route) => !packed(route))).toEqual([])
  })

  it('each pattern is for a route that draws one', () => {
    expect(BROWSER_ROUTES.filter((glob) => !drawing.some(picomatch(glob, { dot: true, contains: true })))).toEqual([])
  })

  it('is what next.config.ts packs it with', () => {
    expect(readFileSync(join(process.cwd(), 'next.config.ts'), 'utf8')).toMatch(/BROWSER_ROUTES\.map\(\(route\) => \[\s*route,\s*\['\.\/node_modules\/@sparticuz\/chromium\/\*\*'/)
  })
})
