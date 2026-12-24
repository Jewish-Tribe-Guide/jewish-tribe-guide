import { getAdminClient } from './supabase/admin'
import { schemaMissing } from './supabase/schemaMissing'

// A post or photo sent with the "+ Add" box (sent_message, migration 118).
// Send keeps it here and answers at once; messageFiling.ts reads it in the
// background and files what it reads as ordinary suggestions. What it
// can't file stays here for an admin, as the original (Nov 27,
// docs/add-rethink.md, boards S1b–S3b).

/** 'taken_back': its sender took it back whole (migration 138). */
export type SentMessageStatus = 'reading' | 'filed' | 'left' | 'done' | 'taken_back'

/** Where it came from: the "+ Add" box, or forwarded to the WhatsApp
 *  number (migration 132, docs/forwarding-number.md). */
export type SentMessageSource = 'box' | 'whatsapp'

export type SentMessage = {
  id: string
  community: string
  /** The listing the box was opened from, if any. */
  listingId: string | null
  text: string
  photoUrls: string[]
  email: string | null
  status: SentMessageStatus
  submissionIds: string[]
  left: string[]
  attempts: number
  createdAt: string
  readAt: string | null
  source: SentMessageSource
  /** The WhatsApp number it was forwarded from; admins only, for Block. */
  sender: string | null
}

type Row = {
  id: string
  community_id: string
  listing_id: string | null
  text: string
  photo_urls: string[] | null
  email: string | null
  status: SentMessageStatus
  submission_ids: string[] | null
  left_for_admin: string[] | null
  attempts: number
  created_at: string
  read_at: string | null
  source?: SentMessageSource | null
  sender?: string | null
}

export function fromRow(r: Row): SentMessage {
  return {
    id: r.id,
    community: r.community_id,
    listingId: r.listing_id ?? null,
    text: r.text ?? '',
    photoUrls: r.photo_urls ?? [],
    email: r.email,
    status: r.status,
    submissionIds: r.submission_ids ?? [],
    left: r.left_for_admin ?? [],
    attempts: r.attempts ?? 0,
    createdAt: r.created_at,
    readAt: r.read_at,
    source: r.source ?? 'box',
    sender: r.sender ?? null,
  }
}

const TABLE = 'sent_message'

/** Keeps what was sent, to be read. */
export async function createSentMessage(community: string, m: { text: string; photoUrls: string[]; email: string | null; listingId?: string | null }): Promise<SentMessage> {
  const { data, error } = await getAdminClient()
    .from(TABLE)
    .insert({ community_id: community, listing_id: m.listingId ?? null, text: m.text, photo_urls: m.photoUrls, email: m.email })
    .select('*')
    .single()
  if (error) {
    schemaMissing(TABLE, error.message)
    throw new Error(`Failed to keep the message: ${error.message}`)
  }
  return fromRow(data as Row)
}

/** Keeps a message forwarded to the WhatsApp number. Null when Meta's id
 *  for it was kept already: Meta sends a message again when we answer
 *  slowly, and the second copy files nothing. */
export async function keepForwarded(community: string, m: { text: string; photoUrls: string[]; sender: string; externalId: string }): Promise<SentMessage | null> {
  const { data, error } = await getAdminClient()
    .from(TABLE)
    .insert({ community_id: community, text: m.text, photo_urls: m.photoUrls, source: 'whatsapp', sender: m.sender, external_id: m.externalId })
    .select('*')
    .single()
  if (error) {
    if (error.code === '23505') return null
    schemaMissing(TABLE, error.message)
    throw new Error(`Failed to keep the message: ${error.message}`)
  }
  return fromRow(data as Row)
}

/** Whether Meta's id for a message was kept already, so a repeat isn't
 *  fetched again before it's refused. */
export async function wasKept(externalId: string): Promise<boolean> {
  const { data, error } = await getAdminClient().from(TABLE).select('id').eq('external_id', externalId).limit(1)
  if (error) throw new Error(`Failed to look for the message: ${error.message}`)
  return (data ?? []).length > 0
}

const BLOCKED = 'blocked_sender'

export async function isBlocked(community: string, sender: string): Promise<boolean> {
  const { data, error } = await getAdminClient().from(BLOCKED).select('sender').eq('community_id', community).eq('sender', sender).limit(1)
  if (error) throw new Error(`Failed to check the sender: ${error.message}`)
  return (data ?? []).length > 0
}

/** An admin's Block on a forwarded post: what that number sends isn't
 *  kept any more. */
export async function blockSender(community: string, sender: string): Promise<void> {
  const { error } = await getAdminClient().from(BLOCKED).upsert({ community_id: community, sender }, { onConflict: 'community_id,sender', ignoreDuplicates: true })
  if (error) throw new Error(`Failed to block the sender: ${error.message}`)
}

/** Takes one read of it: only while it's still waiting to be read, and
 *  only if no other read took it since `attempts` was seen, so the read
 *  after Send and a later retry never both file it. */
export async function claimRead(id: string, attempts: number): Promise<SentMessage | null> {
  const { data, error } = await getAdminClient()
    .from(TABLE)
    .update({ attempts: attempts + 1 })
    .eq('id', id)
    .eq('status', 'reading')
    .eq('attempts', attempts)
    .select('*')
    .maybeSingle()
  if (error) throw new Error(`Failed to take the message: ${error.message}`)
  return data ? fromRow(data as Row) : null
}

/** What the read filed and what it left for an admin. False when the post
 *  stopped waiting to be read meanwhile: its sender took it back (Dec 12),
 *  and what the read filed is theirs to withdraw. */
export async function finishRead(id: string, filed: string[], left: string[]): Promise<boolean> {
  const { data, error } = await getAdminClient()
    .from(TABLE)
    .update({ status: left.length ? 'left' : 'filed', submission_ids: filed, left_for_admin: left, read_at: new Date().toISOString() })
    .eq('id', id)
    .eq('status', 'reading')
    .select('id')
  if (error) throw new Error(`Failed to save what was read: ${error.message}`)
  return ((data as unknown[] | null) ?? []).length > 0
}

/** Take back a whole post (Dec 12, board take-back): only while it waits
 *  to be read, or what a read left waits for an admin. The post as it was,
 *  or null when it had moved on (read and filed, or dealt with). */
export async function takeBackPost(community: string, id: string): Promise<SentMessage | null> {
  const { data, error } = await getAdminClient().from(TABLE).update({ status: 'taken_back' }).eq('community_id', community).eq('id', id).in('status', ['reading', 'left']).select('*')
  if (error) throw new Error(`Failed to take it back: ${error.message}`)
  const row = (data as Row[] | null)?.[0]
  return row ? fromRow(row) : null
}

/** Undo: back to what it was, left for an admin or waiting to be read. */
export async function putBackPost(community: string, id: string): Promise<SentMessage | null> {
  const { data: found, error: readErr } = await getAdminClient().from(TABLE).select('*').eq('community_id', community).eq('id', id).eq('status', 'taken_back').maybeSingle()
  if (readErr) throw new Error(`Failed to put it back: ${readErr.message}`)
  if (!found) return null
  const back = (found as Row).left_for_admin?.length ? 'left' : 'reading'
  const { data, error } = await getAdminClient().from(TABLE).update({ status: back }).eq('id', id).eq('status', 'taken_back').select('*')
  if (error) throw new Error(`Failed to put it back: ${error.message}`)
  const row = (data as Row[] | null)?.[0]
  return row ? fromRow(row) : null
}

export async function getSentMessages(community: string, ids: string[]): Promise<SentMessage[]> {
  if (ids.length === 0) return []
  const { data, error } = await getAdminClient().from(TABLE).select('*').eq('community_id', community).in('id', ids)
  if (error) {
    if (schemaMissing(TABLE, error.message)) return []
    throw new Error(`Failed to load the messages: ${error.message}`)
  }
  return (data as Row[]).map(fromRow)
}

/** For the admin: what a read left for them, oldest first. */
export async function listLeftForAdmin(community: string): Promise<SentMessage[]> {
  const { data, error } = await getAdminClient().from(TABLE).select('*').eq('community_id', community).eq('status', 'left').order('created_at', { ascending: true }).limit(100)
  if (error) {
    if (schemaMissing(TABLE, error.message)) return []
    throw new Error(`Failed to load the messages: ${error.message}`)
  }
  return (data as Row[]).map(fromRow)
}

/** Messages a read hasn't finished: the read after Send died, or the AI was
 *  down. Older than `olderThanMs`, so one being read right now is left be. */
export async function listUnread(community: string, olderThanMs: number, maxAttempts: number): Promise<SentMessage[]> {
  const before = new Date(Date.now() - olderThanMs).toISOString()
  const { data, error } = await getAdminClient()
    .from(TABLE)
    .select('*')
    .eq('community_id', community)
    .eq('status', 'reading')
    .lt('attempts', maxAttempts)
    .lt('created_at', before)
    .order('created_at', { ascending: true })
    .limit(5)
  if (error) {
    if (schemaMissing(TABLE, error.message)) return []
    throw new Error(`Failed to load the messages: ${error.message}`)
  }
  return (data as Row[]).map(fromRow)
}

/** An admin dealt with what was left: the post, or null when it wasn't
 *  waiting (already done, or another community's). */
export async function markDone(community: string, id: string): Promise<SentMessage | null> {
  const { data, error } = await getAdminClient().from(TABLE).update({ status: 'done' }).eq('community_id', community).eq('id', id).eq('status', 'left').select('*')
  if (error) throw new Error(`Failed to mark it done: ${error.message}`)
  const row = (data as Row[] | null)?.[0]
  return row ? fromRow(row) : null
}
