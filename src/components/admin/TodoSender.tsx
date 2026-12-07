'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { TodoThing } from '@/lib/todoPlaces'
import { shortDay } from '@/lib/todo'
import { updateTodo } from '@/lib/useTodo'
import type { SenderPlace } from '@/lib/newsletterSenders'
import { useAdminApi } from './useAdminApi'
import PlaceFrame, { PlaceButtons, PlaceCard, type PlaceButton, type PlacePosition } from './PlaceFrame'

// A new newsletter on To do (boards N1–N3, N2b, Dec 7): its latest email,
// the place it's from (guessed from the address when a place's website is
// at its domain, else picked), and "Watch it for <place>", which reads
// that email at once. The picker's last choice is "No place, events only".
// "Ignore this sender" can be undone until the card is left.

/** The picker's choice for a newsletter that belongs to no place. */
export const EVENTS_ONLY = 'events'
const SHOWN = 8

export default function TodoSender({
  thing,
  position,
  switches,
  token,
}: {
  thing: Extract<TodoThing, { kind: 'sender' }>
  position: PlacePosition
  switches: ReactNode
  token: string
}) {
  const api = useAdminApi(token)
  const { sender, places } = thing
  const { email } = sender
  const [choice, setChoice] = useState<string | null>(sender.guess?.id ?? null)
  const [picking, setPicking] = useState(!sender.guess)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState<string | false>(false)
  const [error, setError] = useState<string | null>(null)
  const [ignored, setIgnored] = useState(false)
  const [opened, setOpened] = useState<{ text: string } | 'loading' | 'none' | null>(null)

  // Off To do once it's answered; an ignored one once it's left (its Undo
  // stays until then).
  const gone = () => offTodo(sender.watchId)
  const ignoredRef = useRef(false)
  useEffect(() => () => void (ignoredRef.current && offTodo(sender.watchId)), [sender.watchId])

  const place: SenderPlace | null = choice && choice !== EVENTS_ONLY ? (places.find((p) => p.id === choice) ?? (sender.guess?.id === choice ? sender.guess : null)) : null

  async function act(body: Record<string, unknown>, saying: string, failure: string): Promise<boolean> {
    setBusy(saying)
    setError(null)
    try {
      await api.post('/api/admin/watches', { id: sender.watchId, ...body }, failure)
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : failure)
      return false
    } finally {
      setBusy(false)
    }
  }
  async function watch() {
    const ok =
      choice === EVENTS_ONLY
        ? await act({ action: 'events-only' }, 'Reading it…', 'Could not watch it.')
        : await act({ action: 'link', resourceId: choice, read: true }, 'Reading it…', 'Could not watch it.')
    if (ok) gone()
  }
  async function ignore() {
    if (await act({ action: 'ignore' }, 'Ignoring…', 'Could not ignore it.')) setIgnored((ignoredRef.current = true))
  }
  async function undo() {
    if (await act({ action: 'unignore' }, 'Undoing…', 'Could not undo that.')) setIgnored((ignoredRef.current = false))
  }
  async function open() {
    if (opened && opened !== 'loading') return setOpened(null)
    setOpened('loading')
    try {
      const res = await api.get<{ email: { text: string } | null }>(`/api/admin/watches/newsletters/email?watch=${sender.watchId}`, 'Could not open the email.')
      setOpened(res.email ? { text: res.email.text } : 'none')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open the email.')
      setOpened(null)
    }
  }

  const q = query.trim().toLowerCase()
  const found = places.filter((p) => !q || p.name.toLowerCase().includes(q)).slice(0, SHOWN)
  const buttons: PlaceButton[] = ignored
    ? [
        { label: 'Undo', busy, onClick: () => void undo() },
        { label: 'Done', disabled: !!busy, onClick: gone },
      ]
    : [
        {
          label: choice === EVENTS_ONLY ? 'Watch it for events' : place ? `Watch it for ${place.name}` : 'Watch it',
          busy: busy === 'Reading it…' && busy,
          disabled: !choice || !!busy,
          onClick: () => void watch(),
        },
        { label: 'Ignore this sender', busy: busy === 'Ignoring…' && busy, disabled: !!busy, onClick: () => void ignore() },
      ]

  return (
    <PlaceFrame name="A new newsletter" subline={[sender.label, sender.address].filter((x, i, a) => a.indexOf(x) === i).join(' · ')} position={position} switches={switches} error={error} foot={<PlaceButtons buttons={buttons} />}>
      {ignored && (
        <PlaceCard>
          <p className="m-0 text-[0.9375rem] text-slate-900">
            <span className="font-semibold">{sender.label}</span> ignored
          </p>
        </PlaceCard>
      )}
      <PlaceCard title="Its latest email">
        <p className="m-0 break-words text-[1.0625rem] font-bold text-slate-900">{email.subject || '(No subject)'}</p>
        <p className="m-0 text-[0.875rem] text-slate-500">
          {shortDay(email.at)} ·{' '}
          <button type="button" onClick={() => void open()} className="cursor-pointer font-semibold text-primary">
            {opened && opened !== 'loading' ? 'Close the email' : opened === 'loading' ? 'Opening…' : 'Open the email'}
          </button>
        </p>
        {opened === 'none' && <p className="m-0 text-[0.9375rem] text-slate-600">It can’t be opened any more.</p>}
        {opened && typeof opened === 'object' && (
          <div data-testid="sender-email" className="max-h-96 overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3 text-[0.875rem] text-slate-800">
            {opened.text}
          </div>
        )}
      </PlaceCard>
      {!ignored &&
        (!picking && sender.guess ? (
          <PlaceCard title="From">
            <p className="m-0 text-[1.0625rem] font-bold text-slate-900">{sender.guess.name}</p>
            <p className="m-0 text-[0.875rem] text-slate-500">
              same address as its website ·{' '}
              <button type="button" onClick={() => setPicking(true)} className="cursor-pointer font-semibold text-primary">
                Change
              </button>
            </p>
          </PlaceCard>
        ) : (
          <PlaceCard title={<label htmlFor={`find-${sender.watchId}`}>Which place sends it?</label>}>
            <input
              id={`find-${sender.watchId}`}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search places"
              className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-base"
            />
            <div role="radiogroup" aria-label="Which place sends it?">
              {found.map((p) => (
                <Choice key={p.id} checked={choice === p.id} onPick={() => setChoice(p.id)} name={p.name} rest={p.category} />
              ))}
              <Choice checked={choice === EVENTS_ONLY} onPick={() => setChoice(EVENTS_ONLY)} name="No place, events only" />
            </div>
          </PlaceCard>
        ))}
      {email.count > 1 && (
        <p className="m-0 text-[0.875rem] text-slate-500">
          {email.count} emails since {shortDay(email.since)}
        </p>
      )}
    </PlaceFrame>
  )
}

function offTodo(watchId: string) {
  updateTodo((d) => ({ ...d, senders: d.senders?.filter((x) => x.watchId !== watchId) }))
}

function Choice({ checked, onPick, name, rest }: { checked: boolean; onPick: () => void; name: string; rest?: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 border-b border-slate-200 py-2.5 text-[0.96875rem] last:border-b-0">
      <input type="radio" name="sender-place" checked={checked} onChange={onPick} className="size-[18px] m-0" />
      <span>
        <b className="font-bold">{name}</b>
        {rest && <span className="text-slate-500"> · {rest}</span>}
      </span>
    </label>
  )
}
