import { schemaMissing } from './supabase/schemaMissing'

// ── A hidden place (Dec 8, the Hide a listing canvas, S1–S4) ──
// An admin switches a place off the site without archiving it: its row
// stays 'approved' with `hidden_at` set, so its watches keep reading it
// and an admin edits it as before, while every public read leaves it out.
// listApprovedResources does that unless asked `withHidden`; the few
// public reads beside it use the two below. hiddenPlaces.test.ts lists
// them all.

/** Whether a row is switched off the site. */
export const isHidden = (row: { hidden_at?: string | null }): boolean => !!row.hidden_at

/** A read asked once leaving hidden places out (`onSite` true), and once
 *  more without the filter when the column isn't there yet (before
 *  migration 137): then nothing is hidden, and the page still works. */
export async function readOnSite<R extends { error: { message: string } | null }>(read: (onSite: boolean) => PromiseLike<R>): Promise<R> {
  const first = await read(true)
  return first.error && schemaMissing('hidden_at', first.error.message) ? read(false) : first
}

/** A place hidden this soon after it was added was never really on the
 *  site: the admin added it and switched it off straight away. Switching it
 *  on is then its arrival, and What changed says "new place" from that
 *  moment rather than from when it was typed in (the canvas's How it works:
 *  "unless it was never on the site: then switching on is a new place"). */
export const NEVER_ON_THE_SITE_MS = 10 * 60 * 1000

/** The earliest add that a hide at `hiddenAt` means was never on the site. */
export const addedSince = (hiddenAt: string): string => new Date(Date.parse(hiddenAt) - NEVER_ON_THE_SITE_MS).toISOString()
