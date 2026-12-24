// Takes each page's picture again for a trial already laid out, with
// shoot.ts: the whole page, boxes opened, overlays hidden, PDFs saved.
// Clears "Can't see the page" on every page it gets a picture of, so the
// judging page offers it again; every other mark stays.
//
//   npx tsx scripts/trial/reshoot.mts <trial-name>

import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { shoot } from './shoot'

const name = process.argv[2]
if (!name) throw new Error('usage: reshoot.mts <trial-name>')
const root = path.join('trials', name)
const itemsDir = path.join(root, 'items')
const marksFile = path.join(root, 'marks.json')
const marks: Record<string, { unseen?: boolean }> = existsSync(marksFile) ? JSON.parse(readFileSync(marksFile, 'utf8')) : {}

const browser = await chromium.launch({ headless: true })
try {
  for (const id of readdirSync(itemsDir).sort()) {
    const dir = path.join(itemsDir, id)
    const { url } = JSON.parse(readFileSync(path.join(dir, 'meta.json'), 'utf8')) as { url: string }
    for (const old of ['shot.jpg', 'page.pdf']) rmSync(path.join(dir, old), { force: true })
    const got = await shoot(browser, url, dir)
    if (got && marks[id]?.unseen) marks[id].unseen = false
    console.log(`${id}: ${got ?? 'nothing'}`)
  }
} finally {
  await browser.close()
}
writeFileSync(marksFile, JSON.stringify(marks, null, 1))
