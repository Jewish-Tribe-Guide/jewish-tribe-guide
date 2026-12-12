'use client'

import { withCommunity } from './useCommunityData'
import { refreshYourUpdates } from './useYourUpdates'

// Take back (Dec 12, board take-back): the phone that sent something
// withdraws it while it waits, by the ids it kept. Undo puts it back.

/** A suggestion sent on its own, or a post (whole, or one part of it). */
export type TakeBackTarget = { submission: string } | { message: string; part?: string }

/** 'decided': an admin got there first; the status asked again says how. */
export type TakeBackResult = 'ok' | 'decided' | 'failed'

export async function takeBack(community: string, target: TakeBackTarget, undo = false): Promise<TakeBackResult> {
  const result = await fetch(withCommunity('/api/updates/take-back', community), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...target, ...(undo ? { undo: true } : {}) }),
  })
    .then(async (r): Promise<TakeBackResult> => {
      const b = (await r.json().catch(() => null)) as { ok?: boolean; decided?: boolean } | null
      return b?.ok ? 'ok' : b?.decided ? 'decided' : 'failed'
    })
    .catch((): TakeBackResult => 'failed')
  if (result !== 'failed') refreshYourUpdates()
  return result
}
