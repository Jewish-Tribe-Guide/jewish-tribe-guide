import { getAdminClient } from './supabase/admin'
import { imageTypeOf } from './imageBytes'

// A photo or PDF sent with a post, kept so the read has it and the admin
// sees it beside the change: the "+ Add" box's and a WhatsApp forward's.

export const MESSAGE_FILE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf'])
export const MESSAGE_FILE_MAX_BYTES = 5 * 1024 * 1024
const BUCKET = 'site-assets'

/** What a sent file is, read from its first bytes rather than the type the
 *  sender put on it: a page of HTML labelled image/png would otherwise be
 *  kept, and served, from the site's own storage (the security review,
 *  Dec 7; imageBytes.ts did the same for listing photos on Nov 18). */
export function messageFileTypeOf(bytes: ArrayBuffer | Uint8Array): string | null {
  const head = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 16))
  if (head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46 && head[4] === 0x2d) return 'application/pdf' // %PDF-
  return imageTypeOf(head)
}

/** Keeps it in site-assets/message-source/, stored as what its bytes say it
 *  is, and returns its address; null when they say it's none of
 *  MESSAGE_FILE_TYPES, and nothing is kept. */
export async function keepMessageFile(bytes: ArrayBuffer): Promise<string | null> {
  const mime = messageFileTypeOf(bytes)
  if (!mime) return null
  const path = `message-source/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${mime.split('/')[1]}`
  const storage = getAdminClient().storage.from(BUCKET)
  const { error } = await storage.upload(path, bytes, { contentType: mime, upsert: false })
  if (error) throw new Error(`could not keep the photo: ${error.message}`)
  return storage.getPublicUrl(path).data.publicUrl
}
