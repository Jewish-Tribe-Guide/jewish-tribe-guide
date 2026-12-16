'use client'

import { useContext, type ReactNode } from 'react'
import type { DirectoryResource, ZmanimData } from '@/types'
import { statusPages, type CategoryField } from '@/lib/categories'
import { useCategories } from '@/lib/useCategories'
import { useActiveCommunity } from '@/lib/communityContext'
import { clockTime } from '@/lib/upcomingDavening'
import { walkDistanceText, walkMinutes } from '@/lib/walkList'
import { haversineMiles, type LatLng } from '@/lib/geo'
import Link from 'next/link'
import { listingSlug } from '@/lib/listingSlug'
import { useEruvStatuses } from '@/lib/useEruvStatuses'
import { eruvView } from '@/lib/eruv'
import { TONE_WORDS } from '@/lib/eruvTone'
import { routes } from '@/lib/routes'
import { useNow } from '@/lib/useNow'
import { CheckIcon, PhoneIcon } from '@/components/icons'
import { Card } from './listingParts'
import { fieldText } from './FieldsBox'
import { NextMinyans, NextMinyansContext } from './nextMinyans'
import { usePlaces } from './WalkList'

// ── Cards an admin adds to a category's opened listings (listingParts.ts) ──

const NOT_YET = 'Not in the guide yet.'

// ── The named main thing: "Who to call first" ───────────────────────────────

/** One form section, as the listing's main thing. Its first line of text
 *  leads ("Bikur Cholim of Philadelphia"); longer text follows as it was
 *  written; a phone is a Call button named after that first line. A section
 *  nobody has filled in yet says so, rather than leaving a gap where the
 *  page's first answer should be. */
export function SectionCard({
  item,
  title,
  fields: all,
  footer,
  onAnswer,
  onEdit,
}: {
  item: DirectoryResource
  title: string
  fields: readonly CategoryField[]
  footer?: ReactNode
  /** The box's Edit. A dated footer (FreshnessFooter) carries its own,
   *  so this shows only where that footer doesn't. */
  onEdit?: () => void
  /** A card led by a yes/no nobody has answered: its Yes or No, which opens
   *  the card's edit with that answer in (Oct 10). */
  onAnswer?: (preset: Record<string, unknown>) => void
}) {
  // A card that leads with a yes/no is about it (a hotel's "Shabbat
  // friendly"): always shown (the user, Oct 10; it used to be a yes's
  // only). A yes says it with a tick, a no says so, and one nobody has
  // answered asks, Yes or No.
  const gate = all[0]?.type === 'boolean' ? all[0] : null
  const fields = gate ? all.slice(1) : all
  if (gate && item[gate.key] !== true && item[gate.key] !== false) {
    const label = gate.filterLabel ?? gate.label
    return (
      <Card title={title} testId="listing-section" onEdit={onEdit}>
        <p className="text-[0.9375rem] text-slate-700">Not known yet. Is it {label}?</p>
        {onAnswer && (
          <div className="mt-2.5 flex gap-2 pb-1">
            {[true, false].map((v) => (
              <button
                key={String(v)}
                type="button"
                onClick={() => onAnswer({ [gate.key]: v })}
                className="h-11 flex-1 cursor-pointer rounded-full border border-slate-300 bg-white text-[0.9375rem] font-bold text-slate-900 transition-colors hover:bg-slate-50"
              >
                {v ? 'Yes' : 'No'}
              </button>
            ))}
          </div>
        )}
      </Card>
    )
  }
  const filled = [...(gate ? [gate] : []), ...fields.filter((f) => fieldText(f, item[f.key]))]
  const lead = filled.find((f) => f.type === 'text')
  const leadText = lead ? fieldText(lead, item[lead.key]) : ''
  const parts: ReactNode[] = []
  for (const f of filled) {
    const text = fieldText(f, item[f.key])
    if (f === lead) {
      parts.push(
        <p key={f.key} className="text-[1rem] font-bold text-slate-900">
          {text}
        </p>,
      )
    } else if (f.type === 'tel') {
      parts.push(
        <a
          key={f.key}
          href={`tel:${String(item[f.key]).replace(/\D/g, '')}`}
          className="mt-2.5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary text-[0.96875rem] font-bold text-white hover:bg-primary-dark"
        >
          <PhoneIcon className="h-5 w-5" />
          Call {leadText || text}
        </a>,
      )
    } else if (f.type === 'url') {
      parts.push(
        <a key={f.key} href={text} target="_blank" rel="noopener noreferrer" className="mt-1.5 block text-[0.9375rem] font-semibold text-primary hover:underline">
          {f.linkLabel ?? f.label}
        </a>,
      )
    } else if (f.type === 'boolean' && item[f.key] === false) {
      // A no, said as one: "Not Shabbat friendly".
      parts.push(
        <p key={f.key} className="mt-1 text-[0.9375rem] font-semibold text-slate-700">
          Not {f.filterLabel ?? f.label}
        </p>,
      )
    } else if (f.type === 'boolean') {
      // Said once, ticked ("✓ Shabbat friendly"), not "Shabbat friendly:
      // Shabbat friendly".
      parts.push(
        <p key={f.key} className="mt-1 flex items-center gap-2 text-[0.9375rem] font-semibold text-slate-900">
          <CheckIcon className="h-4 w-4 shrink-0 text-emerald-700" />
          {text}
        </p>,
      )
    } else if (f.type === 'textarea') {
      parts.push(
        <p key={f.key} dir="auto" className="mt-1 whitespace-pre-line text-[0.9375rem] leading-snug text-slate-700">
          {text}
        </p>,
      )
    } else {
      parts.push(
        <p key={f.key} className="mt-1 text-[0.9375rem] leading-snug text-slate-700">
          {!f.hideLabel && <span className="text-muted">{f.label}: </span>}
          {text}
        </p>,
      )
    }
  }
  // Nothing to confirm on a card nobody has filled in.
  const dated = parts.length > 0 && !!footer
  return (
    <Card title={title} testId="listing-section" footer={dated ? footer : undefined} onEdit={dated ? undefined : onEdit}>
      {parts.length > 0 ? parts : <p className="text-[0.9375rem] text-slate-600">{NOT_YET}</p>}
    </Card>
  )
}

// ── This Shabbos ────────────────────────────────────────────────────────────

/** "6:13 PM tonight" on a day with candles; otherwise Friday's. */
function candleText(zmanim: ZmanimData | null, candlesAt: number | null): string | null {
  if (candlesAt !== null) return `${clockTime(candlesAt)} tonight`
  const next = zmanim?.shabbos.candleLighting
  return next ? `${next.label} ${next.time}` : null
}

/** A ticked field's line. A pick-list value that is the name of a listing
 *  with a Status (on any page with a Status field) shows that listing's
 *  status, as its own page does, and opens it there (Oct 15). Matched by the
 *  name alone, never by the word "eruv" in it (Nov 30): an eruv called
 *  "Merion Boundary" is one too. The statuses are only asked for where a
 *  community has such a page. */
function ShabbosField({ field, item }: { field: CategoryField; item: DirectoryResource }) {
  const text = fieldText(field, item[field.key])
  const { community } = useActiveCommunity()
  const clock = useNow()
  const hasStatuses = statusPages(useCategories()).length > 0
  const named = field.type === 'select' && !!text && hasStatuses
  const statuses = useEruvStatuses(community.slug, named)
  const live = statuses?.available && clock !== null ? statuses.eruvim.find((e) => e.name.toLowerCase() === text.toLowerCase()) : undefined
  const view = live && statuses?.available && clock !== null ? eruvView(live, new Date(clock), statuses.timezone, statuses.candles) : null
  return (
    <Line label={field.label}>
      {text ? (
        <>
          <span dir="auto" className={field.type === 'select' || field.type === 'boolean' ? 'font-semibold text-slate-900' : 'whitespace-pre-line'}>{text}</span>
          {view && live && (
            <>
              {' · '}
              <Link
                href={routes.listing(community.slug, live.category, listingSlug(live))}
                prefetch={false}
                className={`font-bold hover:underline ${TONE_WORDS[view.tone]}`}
                data-testid="shabbos-eruv-status"
              >
                {view.label}
              </Link>
              {view.checked && <span className="block text-[0.8125rem] text-muted">{view.checked}</span>}
            </>
          )}
        </>
      ) : (
        <span className="text-slate-600">{NOT_YET}</span>
      )}
    </Line>
  )
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="border-t border-slate-200 py-2 first:border-t-0">
      <p className="text-[0.8125rem] font-semibold text-slate-500">{label}</p>
      <p className="mt-0.5 text-[0.9375rem] leading-snug text-slate-700">{children}</p>
    </div>
  )
}

/** The nearest place with a minyan coming up, from where the listing is, in
 *  the minyan list's own words ("Mincha & Maariv 7 PM"). From every page
 *  with minyan times (Dec 16): it took the first such page, which in Philly
 *  is Food, and said "No food in the guide has a minyan coming up" while
 *  the shuls had two left that day. */
function NearestMinyan({ places, from }: { places: DirectoryResource[]; from: LatLng }) {
  return (
    <NextMinyans enabled items={places}>
      <NearestMinyanLine places={places} from={from} />
    </NextMinyans>
  )
}

function NearestMinyanLine({ places, from }: { places: DirectoryResource[]; from: LatLng }) {
  const minyans = useContext(NextMinyansContext)
  const nearest = places
    .filter((p) => p.geo && minyans[p.id]?.tone === 'minyan')
    .map((p) => ({ item: p, miles: haversineMiles(from, p.geo!), minutes: walkMinutes(from, p.geo!) }))
    .sort((a, b) => a.miles - b.miles)[0]
  // Nothing said until the times are worked out: "none" might not be true.
  if (Object.keys(minyans).length === 0) return null
  return (
    <Line label="Nearest minyan">
      {nearest ? (
        <>
          <span className="font-semibold text-slate-900">{nearest.item.name}</span>, {walkDistanceText(nearest)} · {minyans[nearest.item.id].text}
        </>
      ) : (
        <span className="text-slate-600">No place in the guide has a minyan coming up.</span>
      )}
    </Line>
  )
}

/** Candle lighting, the nearest minyan, and the fields the admin ticked
 *  (the eruv, kosher food inside, staying over). */
export function ShabbosCard({
  item,
  fields,
  zmanim,
  candlesAt,
  onEdit,
  footer,
}: {
  item: DirectoryResource
  fields: readonly CategoryField[]
  zmanim: ZmanimData | null
  /** Tonight's candle lighting, on a Friday or Erev Yom Tov. */
  candlesAt: number | null
  /** The box's Edit: its fields (the eruv, kosher food inside…). */
  onEdit?: () => void
  /** Its dated line (a FreshnessFooter, carrying its own Edit). */
  footer?: ReactNode
}) {
  const { community } = useActiveCommunity()
  const minyanPages = useCategories()
    .filter((c) => c.kind === 'listing' && c.detailFields.some((f) => f.type === 'minyanim'))
    .map((c) => c.id)
  const places = usePlaces(item.geo ? minyanPages : [])
  // Once every page has answered; a page that failed adds nothing.
  const loaded = minyanPages.map((id) => places[id])
  const minyanPlaces = minyanPages.length > 0 && loaded.every((p) => p != null) ? loaded.flatMap((p) => (Array.isArray(p) ? p : [])) : null
  const candles = candleText(zmanim, candlesAt)
  const yomTov = candlesAt !== null && zmanim !== null && zmanim.dayOfWeek !== 5
  return (
    <Card title={yomTov ? 'Yom Tov tonight' : 'This Shabbos'} testId="listing-shabbos" footer={footer} onEdit={onEdit}>
      <div>
        {candles && (
          <Line label="Candle lighting">
            <span className="font-semibold text-slate-900">{candles}</span>, for {community.region}
          </Line>
        )}
        {fields.map((f) => (
          <ShabbosField key={f.key} field={f} item={item} />
        ))}
        {item.geo && minyanPlaces && <NearestMinyan places={minyanPlaces} from={item.geo} />}
      </div>
    </Card>
  )
}
