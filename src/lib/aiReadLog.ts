import { AsyncLocalStorage } from 'node:async_hooks'
import { getAdminClient } from './supabase/admin'
import { schemaMissing } from './supabase/schemaMissing'

// What each nightly AI read used (ai_read, migration 121; Nov 29). The
// nightly jobs cap their AI reads and leave pages unread for want of them,
// and nobody knew what a read costs (the user: "I'd rather that be an
// informed decision with numbers instead of a guess"). recordJobRun runs
// each job inside `aiReadsDuring`; the readers that call the model
// (menuReader.ts, scheduleReader.ts) note each call's tokens with
// `noteAiRead`, and the run saves them in one insert when it ends. Outside
// a run (the "+ Add" box, Read now), noting does nothing: the box keeps
// its own (message_read_time). Server-only.

export type AiReader = 'menu' | 'schedule'

/** The model's usage, as OpenAI's chat completions report it. */
export type ModelUsage = { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } }

export type AiRead = {
  reader: AiReader
  url: string | null
  model: string
  ms: number
  ok: boolean
  usage: ModelUsage | undefined
}

const during = new AsyncLocalStorage<AiRead[]>()
const reading = new AsyncLocalStorage<string>()

/** Runs `run`, collecting every AI read made inside it, and gives each to
 *  `save` when it ends, whether it finished or threw. */
export async function aiReadsDuring<T>(run: () => Promise<T>, save: (reads: AiRead[]) => Promise<void>): Promise<T> {
  const reads: AiRead[] = []
  try {
    return await during.run(reads, run)
  } finally {
    if (reads.length) await save(reads).catch((err) => console.error('[ai-read] not kept:', err))
  }
}

/** Runs `run` as the read of `url`: a reader that doesn't know the page
 *  it was given (scheduleReader.ts reads words) notes this one. The
 *  watches run reads each watch inside it. */
export function aiReadsFor<T>(url: string, run: () => Promise<T>): Promise<T> {
  return reading.run(url, run)
}

/** Called by a reader after each model call, answered or not. */
export function noteAiRead(read: Omit<AiRead, 'url'> & { url?: string | null }): void {
  during.getStore()?.push({ ...read, url: read.url ?? reading.getStore() ?? null })
}

/** The rows as stored. */
export function aiReadRows(reads: readonly AiRead[], run: { id: string | null; job: string; community?: string }) {
  const n = (v: number | undefined) => (v == null ? null : Math.max(0, Math.round(v)))
  return reads.map((r) => ({
    run_id: run.id,
    job: run.job,
    community_id: run.community ?? null,
    url: r.url,
    reader: r.reader,
    model: r.model,
    ms: n(r.ms) ?? 0,
    ok: r.ok,
    input_tokens: n(r.usage?.prompt_tokens),
    cached_tokens: n(r.usage?.prompt_tokens_details?.cached_tokens),
    output_tokens: n(r.usage?.completion_tokens),
  }))
}

export async function saveAiReads(reads: readonly AiRead[], run: { id: string | null; job: string; community?: string }): Promise<void> {
  const { error } = await getAdminClient().from('ai_read').insert(aiReadRows(reads, run))
  if (error && !schemaMissing('ai_read', error.message)) console.error('[ai-read] not kept:', error.message)
}
