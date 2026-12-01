import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { community } from '@/community.config'

// ─────────────────────────────────────────────────────────────────────────────
// Every flag in the config's `features` turns something off (Dec 1).
//
// `eruv` and `zmanim` sat there for months with nothing reading them: the
// Eruv and Zmanim pages became rows an admin turns on and off, and the flags
// stayed, looking like a switch. Someone standing up a community would set
// `eruv: false` and see nothing change.
// ─────────────────────────────────────────────────────────────────────────────

const SRC = join(process.cwd(), 'src')

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name)
    if (e.isDirectory()) return sourceFiles(path)
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [path] : []
  })
}

describe("the config's feature flags", () => {
  const source = sourceFiles(SRC).map((f) => readFileSync(f, 'utf8')).join('\n')

  it.each(Object.keys(community.features))('%s is read somewhere', (flag) => {
    expect(source).toMatch(new RegExp(`\\.features\\.${flag}\\b`))
  })
})
