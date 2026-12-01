// One run of an eruv's website watch: read the page, set its hotline and
// email-alerts link beside the eruv's (eruvWebsite.ts has the rules), and
// file what differs as a suggestion on the eruv's listing, a box of its
// own as a website's phone and email are (listingPageRun.ts, the section
// `contact`). To do opens it on the shared place screen, like any watch's
// (tracker 110, Nov 30). Changes no eruv: an admin uses or keeps it.
// Server-only.
//
// Run daily by /api/cron/watches, which first gives each eruv's website its
// watch (syncEruvWebsiteWatches), and on demand from the Eruv status page.

import { jobsOff } from '@/lib/jobOff'
import { pageSourceOff } from '@/lib/fieldSources'
import { createHash } from 'node:crypto'
import { getAdminClient } from '@/lib/supabase/admin'
import { replacePendingSuggestion, submitListingUpdate } from '@/lib/submissionStore'
import { listCategoriesUncached } from '@/lib/categoryStore'
import { getResourceRowById, normalizeRow } from '@/lib/resourceStore'
import { fieldsEdit } from '@/lib/fieldChanges'
import { CONTACT_SECTION } from '@/lib/contactRead'
import type { ResourceSubmission } from '@/types'
import { listEruvimForAdmin, type AdminEruv } from '@/lib/eruvStore'
import { noteValidated } from '@/lib/validatedDuring'
import { addWatch, listWatches, removeWatch } from '@/lib/watchStore'
import { MIN_PAGE_WORDS, WATCH_FETCH_HEADERS, pageWords } from '@/lib/websiteWatch'
import { publicFetch } from '@/lib/menuReader'
import { ERUV_SUGGESTION_FIELDS } from '@/lib/eruvSuggestion'
import type { CheckFound, WatchCheck, WatchOutcome } from '@/lib/watches'
import {
  ERUV_READ_FIELDS,
  ERUV_WEBSITE_CREATOR,
  ERUV_WEBSITE_WATCH_NAME,
  detailsKey,
  eruvWebsiteLabel,
  fromFieldKeys,
  toFieldKeys,
  eruvWebsiteUrl,
  eruvWebsiteWatchChanges,
  readEruvDetails,
  type EruvReading,
} from '@/lib/eruvWebsite'
import { readAll } from '@/lib/readAll'

/** Gives each eruv's website its watch, and takes away the ones no eruv
 *  has any more, in every community (`only`: in that one). */
export async function syncEruvWebsiteWatches(only?: string): Promise<{ community: string; added: number; removed: number }[]> {
  const { data, error } = await getAdminClient().from('community').select('slug')
  if (error) throw new Error(`Couldn’t list the communities: ${error.message}`)
  const out = []
  for (const { slug } of (data ?? []) as { slug: string }[]) {
    if (only && slug !== only) continue
    const [{ eruvim, available }, { watches, available: watching }] = await Promise.all([listEruvimForAdmin(slug), listWatches(slug)])
    if (!available || !watching) continue
    // Eruvs turned off (jobOff.ts): no eruv website watch is added or taken away.
    if (jobsOff(watches).includes('eruvs')) continue
    const { add, remove } = eruvWebsiteWatchChanges(eruvim, watches)
    let added = 0
    for (const w of add) {
      if (await addWatch(slug, { kind: 'website', url: w.url, resourceId: null, label: w.label, createdBy: ERUV_WEBSITE_CREATOR })) added++
    }
    for (const id of remove) await removeWatch(slug, id)
    if (add.length || remove.length) out.push({ community: slug, added, removed: remove.length })
  }
  return out
}

const LABEL = Object.fromEntries(ERUV_SUGGESTION_FIELDS.map((f) => [f.key, f.label])) as Record<string, string>

type Filed = { id: string; status: string; target_id: string | null; payload: { details?: Record<string, unknown> } | null }

/** The eruvim whose website this is: usually one. */
export const eruvimOf = (eruvim: readonly AdminEruv[], url: string) => eruvim.filter((e) => eruvWebsiteUrl(e.website) === url)

export async function runEruvWebsiteWatch(community: string, url: string, fetcher: typeof fetch = publicFetch): Promise<WatchOutcome> {
  const [{ eruvim: all }, pages] = await Promise.all([listEruvimForAdmin(community), listCategoriesUncached(community)])
  // An eruv whose page switched its status page off (board J1).
  const off = new Set(pages.filter((c) => pageSourceOff(c, 'eruvs')).map((c) => c.id))
  const eruvim = eruvimOf(all, url).filter((e) => !off.has(e.category))
  if (!eruvim.length && eruvimOf(all, url).length) return { ok: false, error: 'Switched off on its eruvs’ page' }
  if (!eruvim.length) return { ok: false, error: 'No eruv in the guide has this website any more' }

  let res: Response
  try {
    res = await fetcher(url, { headers: WATCH_FETCH_HEADERS, cache: 'no-store', signal: AbortSignal.timeout(20_000) })
  } catch (err) {
    return { ok: false, error: `Couldn’t reach the page (${err instanceof Error ? err.message : String(err)})` }
  }
  if (!res.ok) return { ok: false, error: `The page answered ${res.status}` }
  const html = await res.text()
  const text = pageWords(html)
  if (text.split(' ').length < MIN_PAGE_WORDS) return { ok: false, error: 'The page came back nearly empty (blocked, or built in the browser)' }
  const pageHash = createHash('sha256').update(text).digest('hex')

  const readings = eruvim.map((e) => ({ eruv: e, reading: readEruvDetails(e, { text, html, url: res.url || url }) }))
  const differing = readings.filter((r) => Object.keys(r.reading.changes).length)
  // What the page shows as we have it was validated tonight (Activity),
  // though an eruv keeps no date for it.
  for (const { eruv, reading } of readings) noteValidated(eruv.id, reading.same)

  // Everything this watch has filed on these eruvim's listings, whatever
  // became of it.
  let filedEarlier: Filed[] = []
  if (differing.length) {
    const { data, error } = await readAll((from, to) => getAdminClient()
      .from('submission')
      .select('id, status, target_id, payload')
      .eq('community_id', community)
      .eq('target_type', 'listing')
      .in('target_id', differing.map((r) => r.eruv.id))
      .eq('submitted_by->>name', ERUV_WEBSITE_WATCH_NAME).order('id').range(from, to))
    if (error) return { ok: false, error: `Couldn’t read earlier suggestions: ${error.message}` }
    filedEarlier = (data ?? []) as Filed[]
  }
  const categories = pages

  const outcomes: ('filed' | 'waiting' | 'before')[] = []
  const filed: { name: string; what: string }[] = []
  const lines = (r: EruvReading['changes'], e: AdminEruv) => Object.entries(r).map(([k, v]) => `${e.name}: ${LABEL[k]} ${e[k as 'hotline'] ?? 'none'} → ${v}`)
  for (const { eruv, reading } of differing) {
    // Its page's own fields for the phone and the alerts link, whatever
    // they're keyed (tracker 110: no fixed eruv keys).
    const fields = categories.find((c) => c.id === eruv.category)?.detailFields ?? []
    const key = detailsKey(eruv.id, { ...pick(eruv), ...reading.changes })
    const mine = filedEarlier.filter((s) => s.target_id === eruv.id)
    const keyOf = (s: Filed) => detailsKey(eruv.id, pick(fromFieldKeys(fields, s.payload?.details ?? {})))
    if (mine.some((s) => s.status === 'pending' && keyOf(s) === key)) {
      outcomes.push('waiting')
      continue
    }
    // Decided before: kept or used, it isn't filed again.
    if (mine.some((s) => keyOf(s) === key)) {
      outcomes.push('before')
      continue
    }
    const row = await getResourceRowById(eruv.id, community)
    const listing = row ? normalizeRow(row) : null
    const category = listing ? categories.find((c) => c.id === listing.category) : undefined
    if (!listing || !category) return { ok: false, error: `${eruv.name} has no listing to suggest a change to` }
    const sent = toFieldKeys(category.detailFields, reading.changes)
    const keys = Object.keys(sent)
    // Its page has no field for what changed: nothing to suggest it in.
    if (!keys.length) continue
    const { submission } = fieldsEdit(category, listing, sent)
    // Its first line names the page, for To do's "From lowermerioneruv.org"
    // (watchFindings.ts pageOf).
    const note = `From its website: ${url}`
    const payload = {
      ...submission,
      source: { readBy: 'automatic', from: eruvWebsiteLabel(eruv.name), named: eruv.name, note, section: { section: CONTACT_SECTION, keys } },
    } as ResourceSubmission
    // A newer reading takes the place of one still waiting.
    const waiting = mine.find((s) => s.status === 'pending')
    if (!(waiting && (await replacePendingSuggestion(community, waiting.id, payload, note)))) {
      await submitListingUpdate(community, eruv.id, payload, note, { name: ERUV_WEBSITE_WATCH_NAME })
    }
    outcomes.push('filed')
    filed.push({ name: eruv.name, what: Object.keys(reading.changes).map((k) => LABEL[k]).join(', ') })
  }

  const queue: WatchCheck['queue'] = !differing.length ? null : outcomes.includes('filed') ? 'filed' : outcomes.includes('waiting') ? 'waiting' : 'before'
  const read = readings.flatMap(({ eruv, reading }) => reading.same.map((k) => `${LABEL[k]}: ${eruv[k]}`))
  const check: CheckFound = {
    what: 'details',
    from: 'page',
    result: differing.length ? 'differs' : readings.some((r) => r.reading.same.length) ? 'agrees' : 'nothing',
    read,
    differences: differing.flatMap((r) => lines(r.reading.changes, r.eruv)),
    queue,
  }
  return { ok: true, filed: filed.length, pageHash, check }
}

const pick = (v: Partial<Record<(typeof ERUV_READ_FIELDS)[number], string | null>>) => Object.fromEntries(ERUV_READ_FIELDS.map((k) => [k, v[k] ?? null]))
