import { listEruvMapSources, saveLineMissing, saveLineRead } from './eruvStore'
import { newlyMissing, readEruvMap } from './eruvLines'
import { sendEruvLineAlert } from './email'
import { listCategoriesUncached } from './categoryStore'
import { pageSourceOff } from './fieldSources'
import { jobsOff } from './jobOff'
import { listWatches } from './watchStore'

// The daily cron's eruv part (cron/watches): each eruv's map read, a fresh
// copy kept, and the admins told, once, of a part they left out that the
// map no longer has (eruvLines.ts). One eruv failing never stops the rest.
// Not read while its community has the Eruv watch off on Watches, or its
// page has Its map off on the Map field (Dec 1: both did nothing before).

export type LineRun = { id: string; result: 'read' | 'missing' | 'failed'; error?: string; missing?: string[] }

/** `only`: that community's eruvim alone. */
export async function runEruvLines(now = new Date(), only?: string): Promise<LineRun[]> {
  const sources = await switchedOn((await listEruvMapSources()).filter((s) => !only || s.communityId === only))
  const runs: LineRun[] = []
  const tell = new Map<string, { name: string; missing: string[] }[]>()
  for (const source of sources) {
    try {
      const read = await readEruvMap(source, now)
      await saveLineRead(source.communityId, source.id, read.save)
      if (!read.missing) {
        runs.push({ id: source.id, result: 'failed', error: read.save.ok ? undefined : read.save.error })
        continue
      }
      const fresh = newlyMissing(read.missing, source.lineMissing)
      if (read.missing.join('|') !== source.lineMissing.join('|')) await saveLineMissing(source.communityId, source.id, read.missing)
      if (fresh.length) tell.set(source.communityId, [...(tell.get(source.communityId) ?? []), { name: source.name, missing: fresh }])
      runs.push(read.missing.length ? { id: source.id, result: 'missing', missing: read.missing } : { id: source.id, result: 'read' })
    } catch (err) {
      runs.push({ id: source.id, result: 'failed', error: err instanceof Error ? err.message : String(err) })
    }
  }
  for (const [community, eruvim] of tell) await sendEruvLineAlert(community, eruvim).catch((err) => console.error('[eruv lines] alert failed:', err))
  return runs
}

async function switchedOn(sources: Awaited<ReturnType<typeof listEruvMapSources>>) {
  const on = new Map<string, (category: string) => boolean>()
  for (const community of new Set(sources.map((s) => s.communityId))) {
    const [{ watches }, pages] = await Promise.all([listWatches(community), listCategoriesUncached(community)])
    const watchOff = jobsOff(watches).includes('eruvs')
    const off = new Set(pages.filter((c) => pageSourceOff(c, 'map')).map((c) => c.id))
    on.set(community, (category) => !watchOff && !off.has(category))
  }
  return sources.filter((s) => on.get(s.communityId)!(s.category))
}
