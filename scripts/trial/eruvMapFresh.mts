// Drawing the eruv in cities never read (Dec 23; the user: "let's go
// back to drawing the eruv"). Each eruv's site is searched for its map
// as Add a place searches it (findOnWebsite: a Google My Maps link or a
// KML or GeoJSON file, on the home page or its pages about the map), and
// the map is read as the map watch reads it (seeMap). Where none is
// found, what the site's map pages do hold is printed: frames, pictures,
// PDFs, other map tools.
//
//   npx tsx scripts/trial/eruvMapFresh.mts <url> [<url> …]
//
// Public pages only. No AI, no Google key, no database.
import { findOnWebsite, seeMap } from '../../src/lib/eruvSiteRead'
import { hoursLinks } from '../../src/lib/hoursPages'

const UA = { 'user-agent': 'Mozilla/5.0 (compatible; PhillyJewishGuide/1.0; eruv map)' }
const MAP_WORDS = [[/\b(maps?|boundar(y|ies)|borders?)\b/, 1]] as const
const get = async (u: string) => (await fetch(u, { headers: UA, redirect: 'follow', signal: AbortSignal.timeout(20_000) })).text()

for (const site of process.argv.slice(2)) {
  console.log(`\n## ${site}`)
  const found = await findOnWebsite(site).catch((e) => ({ error: String(e) }))
  if ('error' in found) { console.log(`  site: ${found.error}`); continue }
  if (found.map) {
    const seen = await seeMap(found.map)
    console.log(`  map found: ${found.map.slice(0, 110)}`)
    console.log('error' in seen ? `  couldn’t draw: ${seen.error}` : `  drawn: ${seen.file.lines.length} line(s), ${seen.file.lines.reduce((n, l) => n + l.points.length, 0)} points, ${seen.file.marks?.length ?? 0} marks: ${seen.file.lines.map((l) => l.name).slice(0, 6).join(' | ').slice(0, 160)}`)
    continue
  }
  console.log('  no map link found')
  try {
    const home = await get(site)
    const pages = [site, ...hoursLinks(home, site, MAP_WORDS).map((l) => l.url).slice(0, 3)]
    for (const p of pages) {
      const html = p === site ? home : await get(p).catch(() => '')
      const holds = [
        ...[...html.matchAll(/<iframe[^>]+src=["']([^"']+)/gi)].map((m) => `frame ${m[1].replace(/&amp;/g, '&').slice(0, 120)}`),
        ...[...html.matchAll(/href=["']([^"']+\.(?:pdf|kmz|gpx)(?:\?[^"']*)?)["']/gi)].map((m) => `file ${m[1].slice(0, 100)}`),
        ...[...html.matchAll(/(?:google\.com\/maps[^"'\s<>]{0,100}|goo\.gl\/maps[^"'\s<>]*|maps\.app\.goo\.gl[^"'\s<>]*|arcgis[^"'\s<>]{0,60}|mapbox|leaflet|openstreetmap[^"'\s<>]{0,40}|umap[^"'\s<>]{0,40}|scribblemaps[^"'\s<>]{0,40}|zeemaps[^"'\s<>]{0,40})/gi)].map((m) => `tool ${m[0].slice(0, 120)}`),
      ]
      console.log(`    ${p.slice(0, 90)}: ${[...new Set(holds)].slice(0, 5).join(' ; ') || 'nothing that looks like a map'}`)
    }
  } catch (e) { console.log(`    ${String(e).slice(0, 80)}`) }
}
process.exit(0)
