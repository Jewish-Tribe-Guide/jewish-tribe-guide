// "Your updates" on You (Nov 27, board S4c, docs/add-rethink.md): what this
// phone sent, kept by id so You can ask whether each is live yet. No
// account: the ids /api/submissions, /api/message/send and
// /api/message/queue already answer with, in this browser's storage. Only
// this phone and browser see them (Safari forgets a site's storage after
// about a week unused unless it's installed), which is why the thank-you
// still offers an email.
//
// A post sent with the box (`message`) is one id that the read later turns
// into suggestions (sent_message.submission_ids); everything else is a
// suggestion's own id (`submission`).

export type UpdateKind = 'message' | 'submission'

export type YourUpdate = {
  kind: UpdateKind
  id: string
  /** The place, or the first words of a post. */
  name: string
  /** What it was: "New place", "Changes", "Post". */
  what: string
  /** When it was sent, ms. */
  at: number
  /** What was sent, kept as it was sent (take 2, Dec 11): a line for each
   *  value given, or a post's own words. Older updates have none. */
  sent?: SentUpdate
  /** When You first showed it live, ms: a week after, it leaves the list. */
  seenLiveAt?: number
}

/** One value sent: "Hours" · "Friday 7 AM – 6 PM". The label may be empty
 *  ("+ Challah"). */
export type SentRow = { label: string; value: string }
export type SentUpdate = { rows?: SentRow[]; text?: string }

const KEY = (community: string) => `jpc:your-updates:${community}`
/** Kept this long, and this many: an old update is news to no one. */
export const KEEP_MS = 90 * 24 * 60 * 60 * 1000
export const KEEP_MAX = 30

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** A live update leaves the list this long after You first showed it. */
export const LIVE_KEEP_MS = 7 * 24 * 60 * 60 * 1000

/** Sent when one is added, so You's list and dot see it at once. */
export const UPDATES_EVENT = 'jpc:your-updates'

const isRow = (r: unknown): r is SentRow => !!r && typeof (r as SentRow).label === 'string' && typeof (r as SentRow).value === 'string'

/** What was sent, if it reads right; a stored one that doesn't is dropped,
 *  not the update. */
function readSent(v: unknown): SentUpdate | undefined {
  if (!v || typeof v !== 'object') return undefined
  const { rows, text } = v as SentUpdate
  const out: SentUpdate = {}
  if (Array.isArray(rows)) out.rows = rows.filter(isRow).map((r) => ({ label: r.label, value: r.value }))
  if (typeof text === 'string') out.text = text
  return out.rows?.length || out.text ? out : undefined
}

function readAll(community: string): YourUpdate[] {
  const raw = JSON.parse(localStorage.getItem(KEY(community)) ?? '[]') as unknown
  if (!Array.isArray(raw)) return []
  return raw
    .filter((u): u is YourUpdate => !!u && (u.kind === 'message' || u.kind === 'submission') && typeof u.id === 'string' && UUID.test(u.id) && typeof u.name === 'string' && typeof u.what === 'string' && typeof u.at === 'number')
    .map((u) => {
      const sent = readSent(u.sent)
      return { kind: u.kind, id: u.id, name: u.name, what: u.what, at: u.at, ...(sent ? { sent } : {}), ...(typeof u.seenLiveAt === 'number' ? { seenLiveAt: u.seenLiveAt } : {}) }
    })
}

/** This phone's updates still on the list: 90 days from sending, and a
 *  live one a week from when You first showed it live. */
export function loadUpdates(community: string, now = Date.now()): YourUpdate[] {
  try {
    return readAll(community).filter((u) => now - u.at < KEEP_MS && !(u.seenLiveAt !== undefined && now - u.seenLiveAt >= LIVE_KEEP_MS))
  } catch {
    return []
  }
}

function write(community: string, updates: YourUpdate[]) {
  localStorage.setItem(KEY(community), JSON.stringify(updates.slice(0, KEEP_MAX)))
  window.dispatchEvent(new Event(UPDATES_EVENT))
}

/** Takes one off the list on this phone only (take 2: the admin isn't
 *  told). Returns it, for Undo. */
export function removeUpdate(community: string, id: string): YourUpdate | null {
  try {
    const all = readAll(community)
    const gone = all.find((u) => u.id === id) ?? null
    if (gone) write(community, all.filter((u) => u.id !== id))
    return gone
  } catch {
    return null
  }
}

/** Undo: puts it back where it was, by when it was sent. */
export function restoreUpdate(community: string, update: YourUpdate): void {
  try {
    const all = readAll(community).filter((u) => u.id !== update.id)
    write(community, [...all, update].sort((a, b) => b.at - a.at))
  } catch {
    // Best-effort, as recording is.
  }
}

/** Notes when You first showed these live, so each leaves a week later.
 *  Writes only when something is new. */
export function markSeenLive(community: string, ids: readonly string[], now = Date.now()): void {
  if (ids.length === 0) return
  try {
    const all = readAll(community)
    let changed = false
    const next = all.map((u) => {
      if (u.seenLiveAt !== undefined || !ids.includes(u.id)) return u
      changed = true
      return { ...u, seenLiveAt: now }
    })
    // Quietly: the list as it shows doesn't change until a week has passed.
    if (changed) localStorage.setItem(KEY(community), JSON.stringify(next.slice(0, KEEP_MAX)))
  } catch {
    // Best-effort.
  }
}

/** Keeps what was just sent, newest first. Ids that aren't real (a
 *  honeypot's "ok", a preview's) are left out. */
export function recordUpdates(community: string, kind: UpdateKind, ids: readonly unknown[], name: string, what: string, now = Date.now(), sent?: SentUpdate): void {
  const kept = sent ? readSent(sent) : undefined
  const fresh: YourUpdate[] = ids
    .filter((id): id is string => typeof id === 'string' && UUID.test(id))
    .map((id) => ({ kind, id, name: name.trim() || 'Your update', what, at: now, ...(kept ? { sent: kept } : {}) }))
  if (fresh.length === 0) return
  try {
    write(community, [...fresh, ...loadUpdates(community, now).filter((u) => !fresh.some((f) => f.id === u.id))])
  } catch {
    // Best-effort: without storage, You just has no list.
  }
}

/** A post's name on the list: its first words. */
export function postName(text: string): string {
  const t = text.trim().replace(/\s+/g, ' ')
  if (!t) return 'Your photo'
  return t.length > 40 ? `${t.slice(0, 39).trimEnd()}…` : t
}

/** One part of a post read into several suggestions (Dec 12): the
 *  listing, what it changed, and where it stands. */
/** `id`: the suggestion it was filed as, so a waiting part can be taken
 *  back (Dec 12, board take-back). */
export type PartStatus = { id?: string; state: 'live' | 'waiting' | 'not_changed' | 'taken_back'; name: string; change?: string; href?: string | null }

/** A post's `parts`, when it was read into more than one. */
export type UpdateStatus = (
  | { state: 'waiting' }
  /** On the site: where, and when an admin approved it. */
  /** `names`: the listings it changed (a post can change several);
   *  `onSite`: what it put there, as What changed saved it. */
  | { state: 'live'; href: string | null; at: string; names?: string[]; onSite?: SentRow[] }
  /** Looked at and left as it was ("Not used"): when, and the listing it
   *  was about while there is one (take 2: "See the listing"). */
  | { state: 'not_changed'; href?: string | null; at?: string | null; names?: string[] }
  /** Its sender took it back while it waited (Dec 12, board take-back). */
  | { state: 'taken_back' }
) & { parts?: PartStatus[] }

/** Some of a post on the site and some not: "Partly live". */
export const partlyLive = (s: UpdateStatus | undefined) => !!s?.parts?.some((p) => p.state === 'live') && !!s?.parts?.some((p) => p.state !== 'live')

/** An update that went live after You was last opened here: the dot.
 *  Unlike a saved place's change, it counts before You was ever opened:
 *  the sender is waiting for exactly this. */
export function hasLiveNews(statuses: Readonly<Record<string, UpdateStatus>>, since: number | null): boolean {
  return Object.values(statuses).some((s) => s.state === 'live' && Date.parse(s.at) > (since ?? 0))
}
