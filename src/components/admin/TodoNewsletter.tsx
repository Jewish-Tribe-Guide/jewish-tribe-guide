'use client'

import { useState, type ReactNode } from 'react'
import type { CategoryConfig } from '@/lib/categories'
import { listingSlug } from '@/lib/listingSlug'
import { routes } from '@/lib/routes'
import { useCommunitySlug } from '@/lib/communityContext'
import type { TodoThing } from '@/lib/todoPlaces'
import { updateTodo } from '@/lib/useTodo'
import { useAdminApi } from './useAdminApi'
import PlaceFrame, { PlaceButtons, placeSubline, type PlacePosition } from './PlaceFrame'

// A newsletter found on a place's website (page E, board 3): the community's
// address to copy, and their form to sign up with it. Signing up is the
// admin's. "I signed up" is only so it isn't asked again: its first email
// says whose it is by itself. "Not this one" stops it being looked for.

const PILL = 'inline-flex min-h-11 w-fit cursor-pointer items-center rounded-full border border-slate-300 bg-white px-5 text-[0.9375rem] font-semibold text-slate-900 no-underline hover:bg-slate-50'

export default function TodoNewsletter({
  thing,
  category,
  position,
  switches,
  token,
}: {
  thing: Extract<TodoThing, { kind: 'newsletter' }>
  category: CategoryConfig | undefined
  position: PlacePosition
  switches: ReactNode
  token: string
}) {
  const api = useAdminApi(token)
  const community = useCommunitySlug()
  const { offer, email } = thing
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState<'use' | 'not' | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function answer(action: 'use' | 'not') {
    setBusy(action)
    setError(null)
    try {
      await api.post('/api/admin/watches/look-again', { action, kind: 'newsletter', id: offer.id }, 'Could not save that.')
      updateTodo((d) => ({ ...d, offers: d.offers?.filter((o) => o.id !== offer.id) }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save that.')
      setBusy(null)
    }
  }

  return (
    <PlaceFrame
      name={offer.name}
      subline={placeSubline(category?.label, category ? routes.listing(community, category.id, listingSlug(offer)) : null)}
      position={position}
      switches={switches}
      error={error}
      foot={
        <PlaceButtons
          buttons={[
            { label: 'I signed up', busy: busy === 'use' && 'Saving…', disabled: !!busy, onClick: () => void answer('use') },
            { label: 'Not this one', busy: busy === 'not' && 'Saving…', disabled: !!busy, onClick: () => void answer('not') },
          ]}
        />
      }
    >
      <p className="m-0 text-base text-slate-700">It has a newsletter, and we have no weekly times for it.</p>
      <ol className="m-0 flex list-none flex-col gap-6 p-0 pt-2">
        <Step n={1} title="Copy this email">
          <span className="text-base text-slate-900 [overflow-wrap:anywhere]">{email}</span>
          <button type="button" className={PILL} onClick={() => void navigator.clipboard?.writeText(email).then(() => setCopied(true), () => {})}>
            {copied ? 'Copied' : 'Copy'}
          </button>
        </Step>
        <Step n={2} title="Sign up with it">
          <a href={offer.form} target="_blank" rel="noopener noreferrer" className={PILL}>
            Open their sign-up form
          </a>
        </Step>
      </ol>
    </PlaceFrame>
  )
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3.5">
      <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[0.8125rem] font-bold text-white">
        {n}
      </span>
      <div className="flex min-w-0 flex-col gap-2">
        <h2 className="m-0 text-[1.0625rem] leading-6 font-semibold text-slate-900">{title}</h2>
        {children}
      </div>
    </li>
  )
}
