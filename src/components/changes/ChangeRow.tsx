'use client'

import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import type { CategoryConfig } from '@/lib/categories'
import { shortParts, type ChangePart } from '@/lib/changeParts'
import type { Change } from '@/lib/whatChanged'
import { changeSentence, chatLead, fitParts } from '@/lib/whatChanged'
import ChatRow from './ChatRow'
import { getCategoryColor } from '@/lib/categoryColor'
import { listingSlug } from '@/lib/listingSlug'
import { routes } from '@/lib/routes'
import { ChevronRightIcon } from '@/components/icons'
import CategoryIcon from '@/components/CategoryIcon'

/** One thing that changed: "Hours" in grey, "Sunday 11 AM – 10 PM" in ink;
 *  a quiet one ("New photo") all grey. */
function Part({ part }: { part: ChangePart }) {
  if (part.quiet) return <span className="text-slate-500">{part.value}</span>
  return (
    <>
      {part.label && <span className="text-slate-500">{part.label} </span>}
      <span className="font-semibold text-ink">{part.value}</span>
    </>
  )
}

/** What it changed. In full, one a line (the page, the admin); or, on
 *  Today's row, what fits in about two lines and "and 2 more", which opens
 *  the rest in place (agreed Oct 2). */
function Parts({ parts, fit }: { parts: ChangePart[]; fit: boolean }) {
  const [open, setOpen] = useState(false)
  if (parts.length === 0) return null
  if (!fit || open) {
    return (
      <span data-testid="change-parts" className="mt-0.5 block text-[0.875rem] leading-snug">
        {parts.map((p, i) => (
          <span key={i} className="block">
            <Part part={p} />
          </span>
        ))}
      </span>
    )
  }
  const { shown, more } = fitParts(parts)
  return (
    <span data-testid="change-parts" className={`mt-0.5 block text-[0.875rem] leading-snug ${more ? '' : 'line-clamp-2'}`}>
      {shown.map((p, i) => (
        <span key={i}>
          {i > 0 && <span className="text-slate-400"> · </span>}
          <Part part={p} />
        </span>
      ))}
      {more > 0 && (
        <>
          <span className="text-slate-400"> · </span>
          {/* Above the row's link, which covers the rest of the row. */}
          <button type="button" onClick={() => setOpen(true)} aria-expanded={false} className="relative z-[1] font-bold text-primary hover:underline">
            and {more} more
          </button>
        </>
      )}
    </span>
  )
}

/** An Activity row's grey line: its lead ("New", "Pretzel Buns added") and what
 *  it changed, what fits in two lines and "and 2 more", which opens the
 *  rest in place. Values in ink, as WhatsApp's preview keeps names. */
function ChatLine({ change, parts }: { change: Change; parts: ChangePart[] }) {
  const [open, setOpen] = useState(false)
  const { lead, alone } = chatLead(change)
  if (parts.length === 0) return <>{alone}</>
  const { shown, more } = open ? { shown: parts, more: 0 } : fitParts(parts)
  return (
    <span className={more ? '' : open ? '' : 'line-clamp-2'}>
      {lead && <span>{lead}: </span>}
      {shown.map((p, i) => (
        <span key={i}>
          {i > 0 && <span> · </span>}
          {p.quiet ? p.value : (
            <>
              {p.label && <>{p.label} </>}
              <span className="text-ink">{p.value}</span>
            </>
          )}
        </span>
      ))}
      {more > 0 && (
        <>
          <span> · </span>
          <button type="button" onClick={() => setOpen(true)} aria-expanded={false} className="relative z-[1] font-semibold text-primary hover:underline">
            and {more} more
          </button>
        </>
      )}
    </span>
  )
}

/** One change: the category's icon, the line with the place's name in bold,
 *  under it the category and when, then what it changed. Opens the listing,
 *  except a place taken out of the guide, which has no page any more. `end`
 *  replaces the chevron (the admin's Hide). `fit`: Today's row, two lines of
 *  what changed at most. */
export default function ChangeRow({
  change,
  categories,
  communitySlug,
  when,
  end,
  fit = false,
  chat = false,
}: {
  change: Change
  categories: readonly CategoryConfig[]
  communitySlug: string
  when: string
  end?: ReactNode
  fit?: boolean
  /** Activity's chat-list row (ChatRow); `when` sits at its right. */
  chat?: boolean
}) {
  const category = categories.find((c) => c.id === change.listing.category)
  const { before, name, after } = changeSentence(change)
  const linked = !end && change.kind !== 'removed'
  const parts = change.kind === 'added' ? change.parts : shortParts(change.parts, category?.detailFields ?? [])
  if (chat) {
    const color = getCategoryColor([...categories], change.listing.category)
    return (
      <ChatRow
        testId="change"
        picture={
          change.listing.photo ? (
            <CategoryIcon icon={category?.icon ?? ''} categoryId={change.listing.category} iconImageUrl={change.listing.photo} wholePicture shape="circle" color={color} className="h-[52px] w-[52px]" sizePx={52} />
          ) : (
            <CategoryIcon icon={category?.icon ?? ''} categoryId={change.listing.category} color={color} className="h-[52px] w-[52px] text-xl" sizePx={52} />
          )
        }
        name={change.listing.name}
        when={when}
        line={<ChatLine change={change} parts={parts} />}
        href={linked ? routes.listing(communitySlug, change.listing.category, listingSlug(change.listing)) : null}
      />
    )
  }
  const sentence = (
    <>
      {before}
      <b className="font-bold text-ink">{name}</b>
      {after}
    </>
  )
  return (
    <li data-testid="change">
      <div className={`relative flex items-start gap-3 border-t border-slate-100 py-2.5 ${linked ? 'hover:bg-slate-50' : ''}`}>
        <span className={`pt-px ${change.hidden ? 'opacity-45' : ''}`}>
          {/* The place's own picture, whole on a white tile (board W9 C,
              the user, Nov 15): each row is about one place, and its logo
              tells it apart where the category's icon repeats. No picture:
              the category's icon, as before. */}
          {change.listing.photo ? (
            <CategoryIcon icon={category?.icon ?? ''} categoryId={change.listing.category} iconImageUrl={change.listing.photo} wholePicture shape="square" color={getCategoryColor([...categories], change.listing.category)} className="h-11 w-11" sizePx={44} />
          ) : (
            <CategoryIcon icon={category?.icon ?? ''} categoryId={change.listing.category} color={getCategoryColor([...categories], change.listing.category)} className="h-9 w-9 text-base" sizePx={36} />
          )}
        </span>
        {/* break-words: a join link or a long minyan line has nowhere to
            wrap, and pushed the Activity page wider than a phone, so it
            slid sideways (the user, Nov 16). */}
        <span className={`min-w-0 flex-1 break-words ${change.hidden ? 'opacity-45' : ''}`}>
          <span className="block text-[0.9375rem] leading-snug text-slate-700">
            {linked ? (
              // The whole row is the link (its ::after covers it), so "and 2
              // more" can be a button of its own above it.
              <Link
                href={routes.listing(communitySlug, change.listing.category, listingSlug(change.listing))}
                prefetch={false}
                className="after:absolute after:inset-0 after:content-['']"
              >
                {sentence}
              </Link>
            ) : (
              sentence
            )}
            {change.hidden && <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-px text-[0.71875rem] font-bold text-slate-500">Hidden</span>}
          </span>
          <span className="mt-0.5 block text-[0.8125rem] text-slate-500">
            {category?.label ?? change.listing.category} · {when}
          </span>
          <Parts parts={parts} fit={fit} />
        </span>
        {linked ? <ChevronRightIcon className="mt-2.5 h-4 w-4 shrink-0 text-slate-400" /> : end && <span className="shrink-0 self-center">{end}</span>}
      </div>
    </li>
  )
}
