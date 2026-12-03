import { getAdminClient } from './supabase/admin'

// A photo or PDF sent with a post, kept so the read has it and the admin
// sees it beside the change: the "+ Add" box's and a WhatsApp forward's.

export const MESSAGE_FILE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf'])
export const MESSAGE_FILE_MAX_BYTES = 5 * 1024 * 1024
const BUCKET = 'site-assets'

/** Keeps it in site-assets/message-source/ and returns its address. */
export async function keepMessageFile(bytes: ArrayBuffer, mime: string): Promise<string> {
  const path = `message-source/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${mime.split('/')[1]}`
  const storage = getAdminClient().storage.from(BUCKET)
  const { error } = await storage.upload(path, bytes, { contentType: mime, upsert: false })
  if (error) throw new Error(`could not keep the photo: ${error.message}`)
  return storage.getPublicUrl(path).data.publicUrl
}
