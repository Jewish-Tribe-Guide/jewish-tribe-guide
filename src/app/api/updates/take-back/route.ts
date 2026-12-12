import { after } from 'next/server'
import { reportServerError } from '@/lib/serverError'
import { enforceRateLimit } from '@/lib/rateLimit'
import { communitySlugFromRequest, resolveCommunity } from '@/lib/communityStore'
import { UUID } from '@/lib/itemMarkRoutes'
import { getSentMessages, putBackPost, takeBackPost } from '@/lib/sentMessageStore'
import { unwithdrawSubmissions, withdrawSubmissions } from '@/lib/submissionStore'
import { sendTakenBackNotification } from '@/lib/email'
import { getAdminClient } from '@/lib/supabase/admin'
import { UNDO_TOAST_MS } from '@/lib/undoToastTime'

// POST /api/updates/take-back
//   { submission: id }               a suggestion sent on its own
//   { message: id, part?: id }       a post, or one part of it
//   ...and undo: true                put it back as it was
// Take back (Dec 12, board take-back): the sender withdraws what still
// waits for an admin, from Your updates on You. No account, as
// /api/updates: whoever holds the ids this phone kept can take it back.
// A part is taken back by its post's id, which only the sender holds.
//
// { ok: true } when it was taken back (or put back); otherwise
// { ok: false, decided: true }: an admin got there first, and the phone
// asks /api/updates where it stands.
//
// The admins who were emailed about it hear it was taken back, once the
// Undo has had its time (TAKEN_BACK_GRACE_MS) and only if it's still taken
// back. A post still being read was never emailed, so it isn't now.

/** Longer than the Undo shows, so an undone take back sends nothing. */
const TAKEN_BACK_GRACE_MS = UNDO_TOAST_MS + 3000

type Body = { submission?: unknown; message?: unknown; part?: unknown; undo?: unknown }
const id = (x: unknown) => (typeof x === 'string' && UUID.test(x) ? x : null)
const decided = () => Response.json({ ok: false, decided: true }, { status: 409 })

export async function POST(request: Request) {
  const limited = await enforceRateLimit(request, 'take-back', { limit: 20, windowSec: 60 })
  if (limited) return limited
  const body = (await request.json().catch(() => null)) as Body | null
  const submission = id(body?.submission)
  const message = id(body?.message)
  const part = id(body?.part)
  if (!body || (!submission && !message) || (submission && message) || (body.part !== undefined && !part)) {
    return Response.json({ ok: false, error: 'Invalid request.' }, { status: 400 })
  }
  const undo = body.undo === true
  try {
    const community = (await resolveCommunity(communitySlugFromRequest(request))).slug

    // Which suggestions, and whether the post itself.
    let ids: string[] = []
    let post = false
    // Emailed already: what the read left reached To do, by email.
    let emailed = false
    if (submission) ids = [submission]
    else {
      const [m] = await getSentMessages(community, [message!])
      if (!m) return decided()
      if (part) {
        if (!m.submissionIds.includes(part)) return Response.json({ ok: false, error: 'Invalid request.' }, { status: 400 })
        ids = [part]
      } else {
        // Whole: one shown as one update, so of at most one suggestion.
        // A post read into several is taken back part by part.
        if (m.submissionIds.length > 1) return Response.json({ ok: false, error: 'Invalid request.' }, { status: 400 })
        ids = m.submissionIds
        post = m.status === 'reading' || m.status === 'left' || m.status === 'taken_back'
        emailed = m.status === 'left'
      }
    }

    if (undo) {
      const back = await unwithdrawSubmissions(community, ids)
      const postBack = post ? await putBackPost(community, message!) : null
      if (back.length === 0 && !postBack) return decided()
      return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
    }

    const taken = post ? await takeBackPost(community, message!) : null
    const withdrawn = await withdrawSubmissions(community, ids)
    if (withdrawn.length === 0 && !taken) return decided()
    after(() => tellAdmins(community, withdrawn, taken ? { id: taken.id, emailed, text: taken.text } : null))
    return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    reportServerError('[updates/take-back] POST failed:', err)
    return Response.json({ ok: false, error: 'Couldn’t take it back. Try again.' }, { status: 502 })
  }
}

/** After the Undo's time: a short email for each one still taken back. */
async function tellAdmins(community: string, ids: string[], post: { id: string; emailed: boolean; text: string } | null): Promise<void> {
  await new Promise((r) => setTimeout(r, TAKEN_BACK_GRACE_MS))
  try {
    const supabase = getAdminClient()
    if (ids.length) {
      const { data } = await supabase.from('submission').select('id, case_number, payload, status').eq('community_id', community).in('id', ids).eq('status', 'withdrawn')
      for (const s of (data ?? []) as { id: string; case_number?: number | null; payload: { name?: string; label?: string } | null }[]) {
        await sendTakenBackNotification(community, { id: s.id, caseNumber: s.case_number, name: s.payload?.name || s.payload?.label || 'a listing' })
      }
    }
    if (post?.emailed) {
      const { data } = await supabase.from('sent_message').select('id').eq('id', post.id).eq('status', 'taken_back').maybeSingle()
      const words = post.text.trim()
      if (data) await sendTakenBackNotification(community, { id: post.id, name: words ? `“${words.length > 40 ? `${words.slice(0, 40)}…` : words}”` : 'a photo', post: true })
    }
  } catch (err) {
    reportServerError('[updates/take-back] the admins could not be told:', err)
  }
}
