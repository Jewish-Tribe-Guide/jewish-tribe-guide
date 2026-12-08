import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// useLoadOnMount loads again whenever the function it's given changes. An
// arrow written in the call (`useLoadOnMount(() => void load())`) is a new
// function every render, and each load sets state, so the screen loads for
// as long as it's open: the Events watch's page asked for its sources about
// once a second from Dec 6 to Dec 7 (425 requests in 0.2s under jsdom).
// Hand it a useCallback, or a function made by one.

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return files(path)
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : []
  })
}

describe('useLoadOnMount is given a function that stays the same', () => {
  it('no caller writes the function in the call', () => {
    const offenders = files('src').flatMap((file) =>
      [...readFileSync(file, 'utf-8').matchAll(/useLoadOnMount\(\s*(async\s*)?(\(|function\b)/g)].map((m) => `${file}: ${m[0]}`),
    )
    expect(offenders).toEqual([])
  })
})
