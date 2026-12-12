import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Labels on the public site are written as they read, not in small
// letter-spaced capitals (the user, Dec 12: "Labels fix feels like the
// right move for sure", board phone-simpler). A section's name is a
// normal-case heading; a small label in a card is small and grey, not
// shouted. The admin keeps its own look.
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return /admin/.test(name) ? [] : sourceFiles(path)
    return /\.tsx$/.test(name) && !/\.test\.tsx$/.test(name) ? [path] : []
  })
}

describe('public labels', () => {
  it('are never small capitals', () => {
    const caps: string[] = []
    for (const file of [...sourceFiles('src/components'), ...sourceFiles('src/app')]) {
      readFileSync(file, 'utf-8')
        .split('\n')
        .forEach((line, i) => {
          // A comment may name the old look; a class may not.
          if (/^\s*(\/\/|\*|\{\/\*)/.test(line)) return
          if (/(?<![\w-])uppercase(?![\w-])/.test(line)) caps.push(`${file}:${i + 1}`)
        })
    }
    expect(caps).toEqual([])
  })
})
