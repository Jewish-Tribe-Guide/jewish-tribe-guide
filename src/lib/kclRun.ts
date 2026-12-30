// KCL's list of names, found on its home page and read from the PDF by the
// parser written for it (kclWatch.ts). Until Dec 30 this file was also the
// list's nightly run; the one list reader does that now (placeListRun.ts).
// What is left is the read the admin's Kosher certification page still
// makes (/api/admin/watches/kosher), to go when that page reads from the
// one reader's record.

import { extractText, getDocumentProxy } from 'unpdf'
import { WATCH_FETCH_HEADERS } from '@/lib/websiteWatch'
import { kclListLink, parseKclList, type KclEntry } from '@/lib/kclWatch'

/** Fewer names than this means the PDF changed shape, not that KCL dropped
 *  most of its places. The December 2025 list had 205. */
const MIN_ENTRIES = 100

async function get(url: string): Promise<Response | { error: string }> {
  try {
    const res = await fetch(url, { headers: WATCH_FETCH_HEADERS, cache: 'no-store', signal: AbortSignal.timeout(20_000) })
    return res.ok ? res : { error: `${url} answered ${res.status}` }
  } catch (err) {
    return { error: `Couldn’t reach ${url} (${err instanceof Error ? err.message : String(err)})` }
  }
}

/** KCL's list, read now from the PDF its home page links: its edition and
 *  its names, or why it couldn't be. */
export async function readKclList(homeUrl: string): Promise<{ updated: string | null; entries: KclEntry[] } | { error: string }> {
  const home = await get(homeUrl)
  if ('error' in home) return { error: `KCL’s home page: ${home.error}` }
  const pdfUrl = kclListLink(await home.text(), homeUrl)
  if (!pdfUrl) return { error: 'KCL’s home page no longer links its list of establishments. Nothing read.' }
  const pdf = await get(pdfUrl)
  if ('error' in pdf) return { error: `KCL’s list: ${pdf.error}` }
  let text: string
  try {
    ;({ text } = await extractText(await getDocumentProxy(new Uint8Array(await pdf.arrayBuffer())), { mergePages: true }))
  } catch (err) {
    return { error: `Couldn’t read KCL’s list as a PDF (${err instanceof Error ? err.message : String(err)})` }
  }
  const list = parseKclList(text)
  if (list.entries.length < MIN_ENTRIES) return { error: `Read only ${list.entries.length} names from KCL’s list; it may have changed shape.` }
  return list
}
