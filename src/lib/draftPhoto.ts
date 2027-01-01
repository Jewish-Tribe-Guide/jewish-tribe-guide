import sharp from 'sharp'
import { PHOTO_FIELD_KEY } from './categories'
import { listCategoriesUncached } from './categoryStore'
import { publicFetch } from './menuReader'
import type { DraftSubmission } from './placeDraftRun'
import { reportServerError } from './serverError'
import { getAdminClient } from './supabase/admin'
import { WATCH_FETCH_HEADERS } from './websiteWatch'

// A drafted place's logo, put on it as its photo (the owner, Dec 31: "it
// could find some pictures but didn't really add it as the photo"). Copied
// into the site's own storage as the place is filed, so the admin sees in
// the listing exactly what would be on the site, to change or take off, and
// nothing is shown from someone else's server. Server-only.

const BUCKET = 'site-assets'
const SIDE = 400
const MAX_BYTES = 5 * 1024 * 1024
const WAIT_MS = 6_000

/** A logo as a listing's photo is shown: whole, in a square, on white (the
 *  photo is a circle, which would cut a wide one's ends off). Null for one
 *  too small to show, and one that can't be seen on white. */
export async function asPhoto(bytes: Uint8Array): Promise<Buffer | null> {
  const { width = 0, height = 0, format } = await sharp(bytes).metadata()
  if (format !== 'svg' && (Math.max(width, height) < 64 || Math.min(width, height) < 20)) return null
  const ratio = Math.max(width, height) / Math.max(1, Math.min(width, height))
  // A square one fills the circle; anything else sits inside it, corners and all.
  const inner = ratio < 1.15 ? SIDE : Math.round((SIDE * 0.96) / Math.hypot(1, 1 / ratio))
  const logo = await sharp(bytes, format === 'svg' ? { density: 200 } : {}).resize(inner, inner, { fit: 'inside' }).flatten({ background: '#ffffff' }).png().toBuffer()
  const { channels } = await sharp(logo).stats()
  if (channels.every((c) => c.stdev < 6)) return null
  return sharp({ create: { width: SIDE, height: SIDE, channels: 3, background: '#ffffff' } }).composite([{ input: logo, gravity: 'centre' }]).png().toBuffer()
}

/** The draft with its logo as its photo, where its category has one. Never
 *  the reason a place isn't filed: without the picture, it has none. */
export async function withPhoto<T extends DraftSubmission>(community: string, draft: T): Promise<T> {
  const logo = draft.draft?.logo
  if (!logo || draft.details[PHOTO_FIELD_KEY]) return draft
  try {
    const category = (await listCategoriesUncached(community)).find((c) => c.id === draft.category)
    if (!category?.detailFields.some((f) => f.key === PHOTO_FIELD_KEY && f.type === 'image')) return draft
    const res = await publicFetch(logo, { headers: { ...WATCH_FETCH_HEADERS, accept: 'image/*' }, signal: AbortSignal.timeout(WAIT_MS) })
    if (!res.ok || Number(res.headers.get('content-length') ?? 0) > MAX_BYTES) return draft
    const bytes = new Uint8Array(await res.arrayBuffer())
    if (bytes.byteLength > MAX_BYTES) return draft
    // What isn't a picture (a sign-in page) throws, as nothing to use.
    const photo = await asPhoto(bytes).catch(() => null)
    if (!photo) return draft
    const store = getAdminClient().storage
    await store.createBucket(BUCKET, { public: true })
    const path = `listing-photo/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`
    const { error } = await store.from(BUCKET).upload(path, photo, { contentType: 'image/png', upsert: false })
    if (error) throw error
    return { ...draft, details: { ...draft.details, [PHOTO_FIELD_KEY]: store.from(BUCKET).getPublicUrl(path).data.publicUrl } }
  } catch (err) {
    // A site that doesn't answer is its own business; our storage isn't.
    if (!(err instanceof Error && /fetch failed|aborted|timeout|redirects|public web/i.test(`${err.name} ${err.message}`))) reportServerError('[draft-photo] couldn’t keep a logo:', err)
    return draft
  }
}
