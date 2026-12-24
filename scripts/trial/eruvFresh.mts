// The eruv status reader on eruvs it has never read (Dec 23; the user:
// "Yes, eruv"). Each page is read as the live watch reads one
// (readEruvPage: a plain request, a status sentence found by code, no
// AI), and what a person would look for on the page is printed beside
// it: every sentence that names the eruv with up, down or a word like it.
//
//   npx tsx scripts/trial/eruvFresh.mts <url> [<url> …]
//
// Public pages only. No AI, no Google, no database.
import { pageText } from '../../src/lib/eruv'
import { readEruvPage } from '../../src/lib/eruvReader'

const urls = process.argv.slice(2)
for (const url of urls) {
  const got = await readEruvPage(url, new Date())
  console.log(`\n${url}\n  reader: ${got.ok ? `${got.status} | “${got.words}” | posted ${got.postedOn ?? '—'}` : got.error}`)
  try {
    const text = pageText(await (await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; PhillyJewishGuide/1.0; eruv status)' }, signal: AbortSignal.timeout(15_000) })).text())
    const near = [...text.matchAll(/[^.!?]{0,90}\b(?:up|down|operational|kosher|intact|not\s+in\s+effect|in\s+effect|valid|invalid|pasul|good)\b[^.!?]{0,60}/gi)].map((m) => m[0].trim()).filter((s) => /eruv/i.test(s)).slice(0, 4)
    console.log(`  page (${text.length} letters): ${near.length ? near.map((s) => `“${s}”`).join('\n        ') : 'no sentence with the eruv and a status word'}`)
  } catch (e) { console.log(`  page: ${String(e).slice(0, 80)}`) }
}
process.exit(0)
