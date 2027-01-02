'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import type { ResourceSubmission } from '@/types'
import type { CategoryConfig } from '@/lib/categories'
import { adminBase } from '@/lib/adminNav'
import { useCommunitySlug } from '@/lib/communityContext'
import { placePath } from '@/lib/placeLink'
import { shortDay } from '@/lib/todo'
import type { TodoFilter, TodoPlace, TodoThing } from '@/lib/todoPlaces'
import { firstThing, shownThing } from '@/lib/todoPlaces'
import { updateTodo } from '@/lib/useTodo'
import { AdminBack, AdminBox } from './AdminUI'
import { useAdminApi } from './useAdminApi'
import { SubmissionCard } from './SubmissionCard'
import { SubmissionReview } from './SubmissionReview'
import ThingSwitches from './ThingSwitches'
import TodoBroken from './TodoBroken'
import TodoChange from './TodoChange'
import TodoNewPlace from './TodoNewPlace'
import TodoReading from './TodoReading'
import TodoNewsletter from './TodoNewsletter'
import TodoSender from './TodoSender'
import PlaceFrame, { CloseButton, PlaceButtons, PlaceCard, type PlaceButton, type PlacePosition } from './PlaceFrame'
import type { Jobs } from './useWatchJobs'
import type { EnrichedSubmission } from '@/types'
import { eventOf, eventSubline } from '@/lib/eventsTodo'
import { readHost, whenFieldOf, hostFieldsOf, whenText } from '@/lib/whenField'

// A place opened from To do (the "one tap per place" boards, approved
// Nov 2): everything waiting there behind switches at the top, opened on
// the first of the kind the filter picked, changes before broken checks.
// Answering one ticks it and opens the next; once none is left the place
// is done and To do moves on (ModerationQueue). A change opens as itself
// in the listing's own editor (TodoChange); a job's reading or a broken check opens the place's own
// screen, where it's decided; feedback is Done, or a reply first.

type Moderate = (id: string, status: 'approved' | 'rejected', reason?: string, payload?: ResourceSubmission, part?: string) => Promise<'partial' | 'whole' | 'failed'>

const button = 'inline-flex items-center justify-center min-h-11 px-5 rounded-lg border text-[0.9375rem] font-semibold cursor-pointer disabled:opacity-60'

export default function TodoPlaceScreen({
  place,
  filters,
  position,
  categoriesById,
  token,
  busyId,
  error,
  moderate,
  onUpdated,
  onEditing,
  jobs,
  reload,
}: {
  place: TodoPlace
  /** The list's filter, which picks the thing it opens on. */
  filters: TodoFilter[]
  position: PlacePosition
  categoriesById: Map<string, CategoryConfig>
  token: string
  busyId: string | null
  error: string | null
  moderate: Moderate
  onUpdated: (id: string, partial?: boolean) => void
  /** A change's Edit opened or closed, so leaving can ask first. */
  onEditing: (thingId: string, editing: boolean) => void
  /** The jobs' readings, for a broken check's source and answers; null
   *  until they've answered. */
  jobs: Jobs | null
  /** To do and the jobs read again, after a broken check's answer. */
  reload: () => Promise<void>
}) {
  const community = useCommunitySlug()
  // As first opened: answered ones stay, ticked.
  const [order] = useState(() => place.things.map((t) => ({ id: t.id, label: t.label })))
  const [on, setOn] = useState(() => firstThing(place, filters).id)
  const [editing, setEditing] = useState<string[]>([])
  const present = new Map(place.things.map((t) => [t.id, t]))
  const all = [...order, ...place.things.filter((t) => !order.some((o) => o.id === t.id))]
  const current = shownThing(order, place.things, on) ?? place.things[0]
  const switches = <ThingSwitches things={all.map((t) => ({ id: t.id, label: t.label, done: !present.has(t.id) }))} on={current.id} onPick={setOn} />

  // One handler per thing, kept, since a change reports through an effect
  // (`onEditing` is the parent's, and keeps too).
  const [handlers] = useState(() => new Map<string, (e: boolean) => void>())
  const editingChanged = (id: string) => {
    let h = handlers.get(id)
    if (!h) {
      h = (e: boolean) => {
        setEditing((list) => (e ? (list.includes(id) ? list : [...list, id]) : list.includes(id) ? list.filter((x) => x !== id) : list))
        onEditing(id, e)
      }
      handlers.set(id, h)
    }
    return h
  }

  const body = (t: TodoThing): ReactNode => {
    const shell = (children: ReactNode) => (
      <div className="flex flex-col gap-4">
        <Header place={place} position={position} />
        {switches}
        {children}
      </div>
    )
    if (t.kind === 'submission') {
      const s = t.submission
      const categoryId = (s.payload as Partial<ResourceSubmission>).category ?? s.current?.category
      const category = categoryId ? categoriesById.get(categoryId) : undefined
      const reviewable = s.target_type === 'listing' && s.operation !== 'delete'
      if (s.operation === 'delete' && s.current && eventOf(s)) {
        return <TodoEventGone key={t.id} submission={s} category={category} name={place.name} position={position} switches={switches} busy={busyId === s.id} error={error} moderate={moderate} />
      }
      if (reviewable && s.operation === 'update' && category && s.current) {
        return (
          <TodoChange
            key={`${t.id}-${t.part ?? ''}`}
            submission={s}
            category={category}
            part={t.part}
            name={place.name}
            position={position}
            switches={switches}
            busy={busyId === s.id}
            error={error}
            token={token}
            onModerate={(id, status, part, reason) => void moderate(id, status, reason, undefined, part)}
            onUpdated={onUpdated}
            onEditing={editingChanged(t.id)}
          />
        )
      }
      if (reviewable && s.operation === 'create' && category) {
        return (
          <TodoNewPlace
            key={t.id}
            submission={s}
            category={category}
            name={place.name}
            position={position}
            switches={switches}
            busy={busyId === s.id}
            error={error}
            token={token}
            onModerate={(id, status, reason) => void moderate(id, status, reason)}
            onUpdated={onUpdated}
            onEditing={editingChanged(t.id)}
          />
        )
      }
      return shell(
        reviewable ? (
          <SubmissionReview submission={s} category={category} busy={busyId === s.id} error={error} onModerate={moderate} />
        ) : (
          <>
            <SubmissionCard submission={s} busy={busyId === s.id} onModerate={moderate} categoriesById={categoriesById} />
            {error && <p className="bg-red-50 border border-red-200 rounded-md p-3 text-sm text-red-700">{error}</p>}
          </>
        ),
      )
    }
    if (t.kind === 'newsletter') return <TodoNewsletter key={t.id} thing={t} category={place.category ? categoriesById.get(place.category) : undefined} position={position} switches={switches} token={token} />
    if (t.kind === 'sender') return <TodoSender key={t.id} thing={t} position={position} switches={switches} token={token} />
    if (t.kind === 'feedback') return <Feedback key={t.id} thing={t} name={place.name} position={position} switches={switches} token={token} />
    // A broken check, fixed right here (R3Site, R2Menu, R2Google).
    if (t.kind === 'broken' && jobs && place.placeId) {
      return <TodoBroken key={t.id} placeId={place.placeId} name={place.name} label={t.label} jobs={jobs} token={token} community={community} position={position} switches={switches} reload={reload} />
    }
    // A job's reading, decided right here too.
    if (t.kind === 'waiting' && jobs && place.placeId) {
      return <TodoReading key={t.id} placeId={place.placeId} name={place.name} jobs={jobs} token={token} community={community} position={position} switches={switches} reload={reload} />
    }
    // Until the jobs have answered: the place's own screen.
    return shell(
      <AdminBox>
        <div className="flex flex-col items-start gap-3 p-4">
          <p className="m-0 text-[0.9375rem] font-semibold text-slate-900">{t.label}</p>
          <Link href={`${adminBase(community)}/watches/${placePath(place.placeId ?? place.key, 'todo')}`} className={`${button} border-primary bg-primary text-white`}>
            Open {place.name}
          </Link>
        </div>
      </AdminBox>,
    )
  }

  // An edit left open on another thing stays as it was, out of sight.
  return (
    <div className="flex flex-col gap-4" data-testid="todo-place">
      {place.things
        .filter((t) => t.id === current.id || editing.includes(t.id))
        .map((t) => (
          <div key={t.id} hidden={t.id !== current.id}>
            {body(t)}
          </div>
        ))}
    </div>
  )
}

/** A listed event that left its calendar (V6): when, where and who hosts
 *  it, as listed; "Take it off" or "Keep it". */
function TodoEventGone({
  submission: s,
  category,
  name,
  position,
  switches,
  busy,
  error,
  moderate,
}: {
  submission: EnrichedSubmission
  category: CategoryConfig | undefined
  name: string
  position: PlacePosition
  switches: ReactNode
  busy: boolean
  error: string | null
  moderate: Moderate
}) {
  const community = useCommunitySlug()
  const details = (s.current?.details ?? {}) as Record<string, unknown>
  const whenKey = category ? whenFieldOf(category) : null
  const host = category ? hostFieldsOf(category).map((k) => readHost(details[k])).find(Boolean) : null
  const where = s.current?.address
  const buttons: PlaceButton[] = [
    { label: 'Take it off', busy: busy && 'Saving…', disabled: busy, onClick: () => void moderate(s.id, 'approved') },
    { label: 'Keep it', disabled: busy, onClick: () => void moderate(s.id, 'rejected', 'Still on the guide') },
  ]
  return (
    <PlaceFrame name={name} subline={eventSubline(s, category)} position={position} switches={switches} error={error} foot={<PlaceButtons buttons={buttons} />}>
      {whenKey && details[whenKey] != null && (
        <PlaceCard title="When">
          <p className="m-0 text-[0.9375rem] text-slate-900">{whenText(details[whenKey])}</p>
        </PlaceCard>
      )}
      {where && (
        <PlaceCard title="Where">
          <p className="m-0 text-[0.9375rem] text-slate-900">{where}</p>
        </PlaceCard>
      )}
      {host && (
        <PlaceCard title="Hosted by">
          <Link href={`${adminBase(community)}/watches/${placePath(host.id, 'todo')}`} className="text-[0.9375rem] font-semibold text-primary">
            {host.name}
          </Link>
        </PlaceCard>
      )}
    </PlaceFrame>
  )
}

function Header({ place, position }: { place: TodoPlace; position: PlacePosition }) {
  return (
    <AdminBack
      back={{ label: 'To do', onClick: position.back }}
      title={place.name}
      right={
        <span className="flex items-center gap-3 md:-mt-3">
          <span className="text-[0.84375rem] text-slate-600 whitespace-nowrap">
            {position.at + 1} of {position.total}
          </span>
          {position.next && (
            <button type="button" onClick={position.next} className="max-md:hidden min-h-11 text-sm font-semibold text-primary cursor-pointer">
              Next ›
            </button>
          )}
          <span className="max-md:hidden">
            <CloseButton onClick={position.back} />
          </span>
        </span>
      }
    />
  )
}

const sentAt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

/** Feedback, all it says, and who and when under it (L5Feedback). Done
 *  whether it was fixed or was only kind words; Reply first when they
 *  left an email. */
function Feedback({
  thing,
  name,
  position,
  switches,
  token,
}: {
  thing: Extract<TodoThing, { kind: 'feedback' }>
  name: string
  position: PlacePosition
  switches: ReactNode
  token: string
}) {
  const api = useAdminApi(token)
  const r = thing.response
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function done() {
    setBusy(true)
    setError(null)
    try {
      // Sent with Tell us (tracker 115): a kept message, done as a post is.
      if (r.sent) await api.send('POST', '/api/admin/sent-posts', { id: r.id }, 'Could not mark it done.')
      else await api.send('PATCH', `/api/admin/responses/${r.id}`, { status: 'handled' }, 'Could not mark it done.')
      updateTodo((d) => ({ ...d, responses: d.responses.filter((x) => x.id !== r.id) }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not mark it done.')
      setBusy(false)
    }
  }
  const [first, ...more] = r.text?.length ? r.text : r.line ? [r.line] : []
  const buttons: PlaceButton[] = [
    { label: 'Done', busy: busy && 'Marking it done…', onClick: () => void done() },
    ...(r.email ? [{ label: 'Reply', href: `mailto:${r.email}?subject=${encodeURIComponent(r.sent ? 'Re: your message' : `Re: your ${r.title.toLowerCase()}`)}` }] : []),
  ]
  return (
    <PlaceFrame name={name} subline={shortDay(r.createdAt)} position={position} switches={switches} error={error} foot={<PlaceButtons buttons={buttons} />}>
      <PlaceCard>
        {first && <p className="m-0 whitespace-pre-wrap break-words text-[1.0625rem] font-bold text-slate-900">“{first}”</p>}
        {more.map((p, i) => (
          <p key={i} className="m-0 whitespace-pre-wrap break-words text-[0.9375rem] text-slate-900">
            {p}
          </p>
        ))}
        {r.photoUrls?.map((url, i) => (
          <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="block text-[0.9375rem] font-semibold text-primary">
            {r.photoUrls!.length > 1 ? `Photo ${i + 1}` : 'The photo'}
          </a>
        ))}
        <p className="m-0 text-[0.84375rem] text-slate-500">{[r.name ?? (r.sent ? 'From a visitor' : 'No name given'), r.email, sentAt.format(new Date(r.createdAt))].filter(Boolean).join(' · ')}</p>
      </PlaceCard>
    </PlaceFrame>
  )
}
