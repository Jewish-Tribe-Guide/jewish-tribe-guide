import { after } from 'next/server'
import { reportServerError } from '@/lib/serverError'
import { adminRead, adminWrite, unchanged } from '@/lib/adminRoute'
import { keepSourcesRead, syncApprovedListing } from '@/lib/afterApproval'
import { listCategoriesUncached } from '@/lib/categoryStore'
import { startFinding } from '@/lib/cityFinderStart'
import { finderRows, foundRow, isFoundForSetup, setupMarkOf } from '@/lib/citySetup'
import { readCitySetup } from '@/lib/citySetupStore'
import { dropCertifier } from '@/lib/placeListAdd'
import { listResourcesForAdmin } from '@/lib/resourceStore'
import { approveSubmission, listPendingSubmissions, withdrawSubmissions } from '@/lib/submissionStore'
import { runWalkRoutesAfterChange } from '@/lib/walkRouteJob'
import { listWatches, removeWatch } from '@/lib/watchStore'

// /api/admin/setup/found — Add places (boards W3 and W5): what the finder
// found for a new community (cityFinder.ts), waiting to be added.
//
// GET: a row for each place and each category's count. A finder cut off
// partway is taken up again. GET ?id=: one of them whole, to open it.
// POST { add: ids }: the ticked ones, on the guide.
// POST { notOurs: list }: not our certifier. Its places are taken back
// (not refused: the same restaurant on another certifier's list is still
// offered), its list is read no more, and it is no longer a choice.

export const maxDuration = 300

const ADD_AT_ONCE = 3

export const GET = adminRead(async (request: Request, { community }) => {
  try {
    const url = new URL(request.url)
    const id = url.searchParams.get('id')
    const waiting = (await listPendingSubmissions(community.slug)).filter(isFoundForSetup)
    if (id) {
      const submission = waiting.find((s) => s.id === id)
      const category = submission && (await listCategoriesUncached(community.slug)).find((c) => c.id === (submission.payload as { category?: string }).category)
      return submission && category ? Response.json({ ok: true, submission, category }) : Response.json({ ok: false, errors: ['That place is no longer waiting.'] }, { status: 404 })
    }
    const [categories, city] = await Promise.all([listCategoriesUncached(community.slug), readCitySetup(community.slug)])
    const byId = new Map(categories.filter((c) => c.active !== false).map((c) => [c.id, c]))
    const rows = waiting
      .flatMap((s) => {
        const category = byId.get((s.payload as { category?: string }).category ?? '')
        const row = category && foundRow(s, category)
        return row ? [row] : []
      })
      .sort((a, b) => a.name.localeCompare(b.name))
    const finding = !!city?.finding && !city.finishedAt
    if (finding && (!city!.busyUntil || Date.parse(city!.busyUntil) < Date.now())) after(() => startFinding(url.origin, community.slug))
    return Response.json({ ok: true, rows, groups: finderRows(rows, categories, city?.finding ?? null, !!city?.finishedAt), finding, looked: !!city?.finding && !finding, city: community.region })
  } catch (err) {
    reportServerError('[admin/setup/found] GET failed:', err)
    return Response.json({ ok: false, errors: ['Could not load what was found.'] }, { status: 502 })
  }
})

export const POST = adminWrite(async (request: Request, { community, admin }) => {
  const body = (await request.json().catch(() => null)) as { add?: unknown; notOurs?: unknown } | null
  const slug = community.slug
  try {
    if (typeof body?.notOurs === 'string' && body.notOurs) {
      const list = body.notOurs
      const mine = (await listPendingSubmissions(slug)).filter((s) => setupMarkOf(s.payload)?.list === list)
      const who = mine.map((s) => setupMarkOf(s.payload)?.from).find(Boolean)
      const { watches } = await listWatches(slug)
      for (const w of watches.filter((x) => x.url === list && x.resourceId === null)) await removeWatch(slug, w.id)
      const taken = await withdrawSubmissions(slug, mine.map((s) => s.id))
      if (who) {
        const rows = await listResourcesForAdmin(slug)
        await dropCertifier(slug, who, (category, field, value) =>
          rows.some((r) => {
            const v = r.category === category ? (r.details as Record<string, unknown>)?.[field] : null
            return v === value || (Array.isArray(v) && v.includes(value))
          }),
        )
      }
      return Response.json({ ok: true, taken: taken.length })
    }

    const ids = Array.isArray(body?.add) ? body.add.filter((x): x is string => typeof x === 'string').slice(0, 200) : []
    if (!ids.length) return Response.json({ ok: false, errors: ['Tick at least one place.'] }, { status: 400 })
    // Only what was found while setting up: a change waiting in To do is
    // decided there.
    const queue = (await listPendingSubmissions(slug)).filter((s) => isFoundForSetup(s) && ids.includes(s.id))
    const added: Awaited<ReturnType<typeof approveSubmission>>[] = []
    const failed: string[] = []
    await Promise.all(
      Array.from({ length: ADD_AT_ONCE }, async () => {
        for (let s = queue.shift(); s; s = queue.shift()) {
          try {
            added.push(await approveSubmission(s.id, slug, admin.email))
          } catch (err) {
            reportServerError('[admin/setup/found] a place couldn’t be added:', err)
            failed.push((s.payload as { name?: string }).name ?? '')
          }
        }
      }),
    )
    // As one approved in To do has (afterApproval.ts); no email for each, of
    // forty the admin has just added themselves.
    after(async () => {
      for (const s of added) {
        await keepSourcesRead(slug, s, true)
        if (s.target_id) await syncApprovedListing(slug, s.target_id)
      }
      await runWalkRoutesAfterChange(slug)
    })
    const res = Response.json({ ok: true, added: added.map((s) => s.id), failed })
    return added.length ? res : unchanged(res)
  } catch (err) {
    reportServerError('[admin/setup/found] POST failed:', err)
    return Response.json({ ok: false, errors: ['Could not add them.'] }, { status: 502 })
  }
})
