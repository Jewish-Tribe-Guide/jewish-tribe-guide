'use client'

import type { CategoryConfig } from '@/lib/categories'
import { draftHeadline, type DraftLook as Look, type DraftSource, type PlaceDraft } from '@/lib/placeDraft'

// A drafted place on To do (boards E1, E2 and E4, Dec 24): whether there's
// anything to look at, said first; what to look at, each with why, a tap
// from its row in the editor; the rest folded under "The other N" (the
// user: "Fold them"). The place itself is the site's own editor, beneath
// (TodoNewPlace). The reading is placeDraftRun.ts.

/** What's still to look at: a blank the admin has since filled is done. */
export function lookNow(draft: PlaceDraft, has: (key: string) => boolean): Look[] {
  return draft.look.filter((l) => l.kind !== 'blank' || !has(l.key))
}

/** The facts that need no look: the ones with a source that aren't being
 *  looked at, and each blank since filled. */
export function fineNow(draft: PlaceDraft, now: readonly Look[]): number {
  const looked = new Set(draft.look.map((l) => l.key))
  return Object.keys(draft.sources).filter((k) => !looked.has(k)).length + (draft.look.length - now.length)
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter((w) => /^[A-Za-z]/.test(w) && !/^(?:the|of|and|congregation)$/i.test(w))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')

/** A field's value as a row says it, or "Blank". */
export function lookValue(look: Look, category: CategoryConfig, values: { address: string; phone: string; details: Record<string, unknown> }, draft: PlaceDraft): string {
  if (look.key === 'kind') return draft.notAShul ? `“${draft.notAShul}”` : ''
  // Google's place for it, when Google gave one and it's in doubt (a list
  // that gave only a name): where it is, never "Not found" (Dec 31).
  if (look.key === 'place') return (draft.sources.address?.from === 'google' && values.address) || 'Not found'
  if (look.key === 'address' || look.key === 'phone') return values[look.key] || 'Blank'
  const v = values.details[look.key]
  if (typeof v !== 'string' || !v.trim()) return 'Blank'
  const field = category.detailFields.find((f) => f.key === look.key)
  return field?.options?.find((o) => o.value === v)?.label ?? v
}

export default function DraftLook({
  draft,
  name,
  category,
  values,
  open,
  onOpenRest,
  onLook,
}: {
  draft: PlaceDraft
  name: string
  category: CategoryConfig
  values: { address: string; phone: string; details: Record<string, unknown> }
  /** Whether "The other N" is unfolded. */
  open: boolean
  onOpenRest: () => void
  /** Opens a row to fix it; null for a row that isn't a field. */
  onLook: (look: Look) => (() => void) | null
}) {
  const has = (key: string) => (key === 'address' || key === 'phone' ? !!values[key].trim() : typeof values.details[key] === 'string' ? !!(values.details[key] as string).trim() : Array.isArray(values.details[key]) ? (values.details[key] as unknown[]).length > 0 : !!values.details[key])
  const now = lookNow(draft, has)
  const fine = fineNow(draft, now)
  const head = draftHeadline(now, fine)
  return (
    <>
      <div data-testid="draft-headline" data-clear={head.clear || undefined} className={`rounded-[14px] border px-4 py-3 ${head.clear ? 'border-green-300 bg-green-50' : 'border-amber-300 bg-amber-50'}`}>
        <p className={`m-0 text-[1.0625rem] font-bold ${head.clear ? 'text-green-900' : 'text-amber-900'}`}>{head.text}</p>
        <p className="m-0 text-[0.84375rem] text-slate-700">{head.sub}</p>
      </div>
      <div className="flex items-center gap-3 px-1">
        {draft.logo ? (
          // eslint-disable-next-line @next/next/no-img-element -- the place's own logo, on its own site, shown for the admin to see what was found
          <img src={draft.logo} alt="" data-testid="draft-logo" className="size-[54px] shrink-0 rounded-xl border border-slate-200 bg-white object-contain p-1" />
        ) : (
          <span aria-hidden="true" className="inline-flex size-[54px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-[1.0625rem] font-bold text-slate-500">
            {initials(name)}
          </span>
        )}
        <div className="min-w-0">
          <p className="m-0 truncate text-[1.0625rem] font-bold text-slate-900">{name}</p>
          <p className="m-0 truncate text-[0.84375rem] text-slate-500">{[category.label, values.address.split(',').slice(1, 2)[0]?.trim()].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      {draft.said && (
        <p data-testid="draft-said" className="m-0 rounded-[14px] border border-slate-200 bg-white px-4 py-3 text-[0.9375rem] text-slate-900">
          <span className="block text-[0.84375rem] text-slate-500">Said when it was added</span>
          {draft.said}
        </p>
      )}
      {now.length > 0 && (
        <section aria-label="Look at these" className="flex flex-col gap-1.5">
          <h2 className="m-0 px-1 text-[0.84375rem] font-medium text-slate-500">Look at these</h2>
          <ul className="m-0 list-none divide-y divide-slate-200 rounded-[14px] border border-slate-200 bg-white p-0">
            {now.map((l) => {
              const go = onLook(l)
              const body = (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[0.84375rem] text-slate-500">{l.label}</span>
                    <span className="block truncate text-[1.0625rem] text-slate-900">{lookValue(l, category, values, draft)}</span>
                    <span className="block text-[0.84375rem] font-semibold text-amber-800">{l.why}</span>
                  </span>
                  {go && <Chevron />}
                </>
              )
              return (
                <li key={`${l.key}:${l.why}`} data-testid="draft-look" data-key={l.key}>
                  {go ? (
                    <button type="button" onClick={go} className="flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left">
                      {body}
                    </button>
                  ) : (
                    <div className="flex items-center gap-3 px-4 py-3">{body}</div>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}
      {draft.look.length > 0 && !open && (
        <button type="button" data-testid="draft-rest" aria-expanded={false} onClick={onOpenRest} className="flex w-full cursor-pointer items-center gap-3 rounded-[14px] border border-slate-200 bg-white px-4 py-3 text-left text-[1.0625rem] font-bold text-slate-900">
          <span className="flex-1">{fine > 0 ? `The other ${fine}` : 'The whole listing'}</span>
          <Chevron />
        </button>
      )}
    </>
  )
}

function Chevron() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className="shrink-0 text-slate-400">
      <path d="M6 3l5 5-5 5" />
    </svg>
  )
}

/** Over an open row: the words its fact was read from, and the page (E4). */
export function DraftSaid({ source }: { source: DraftSource }) {
  if (!source.quote) return null
  return (
    <div data-testid="draft-said" className="rounded-[14px] border border-slate-200 bg-slate-50 px-4 py-3">
      <p className="m-0 text-[0.84375rem] text-slate-500">{source.from === 'list' ? 'Its site says, and its certifier’s list names it' : 'Its page says'}</p>
      <p className="m-0 text-[0.9375rem] text-slate-900">“{source.quote}”</p>
      {source.url && (
        <a href={source.url} target="_blank" rel="noopener noreferrer" className="text-[0.84375rem] font-semibold text-primary underline-offset-2 hover:underline">
          {source.from === 'list' ? 'See the list' : 'See it on the page'}
        </a>
      )}
    </div>
  )
}
