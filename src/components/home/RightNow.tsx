'use client'

import { useForwardSlide } from '@/lib/navTransitions'
import { listingSlug } from '@/lib/listingSlug'
import Link from 'next/link'
import type { DirectoryResource, ZmanimData } from '@/types'
import { statusPages, type CategoryConfig } from '@/lib/categories'
import type { MinyanSchedule } from '@/lib/useMinyanSchedule'
import type { LatLng } from '@/lib/geo'
import { routes } from '@/lib/routes'
import { shabbosMoment } from '@/lib/todayHome'
import { eruvSummary, eventsRowAnswer, minyanFace, openNowRow, rightNowChosen } from '@/lib/phoneHome'
import { dayInTimezone } from '@/lib/isoDay'
import { minyanimLeft, nextMinyan, nextMinyanHref } from '@/lib/nextMinyan'
import { TEFILLAH_LABELS } from '@/lib/davening'
import { eruvView } from '@/lib/eruv'
import { useNearestEruv } from './YourEruv'
import { HOME_LABEL } from './CategoryTiles'
import { CategoryGlyph } from '@/lib/categoryIcons'
import { getCategoryColor } from '@/lib/categoryColor'
import { useCategoriesIfAny } from '@/lib/contentContext'
import { categoryCircleStyle } from '@/lib/categoryCircle'
import CategoryIcon from '@/components/CategoryIcon'
import { ChevronRightIcon } from '@/components/icons'
import { CandlesCard } from './CandlesCard'
import { usePreviewDay } from '@/lib/contentContext'
import { previewNow } from '@/lib/previewDay'
import { dayAndMinutesInTimezone } from '@/lib/hours'
import ShabbosShopping from './ShabbosShopping'
import FridayEruv from './FridayEruv'
import { useHydrated } from '@/lib/useHydrated'

// ── Right now, on the phone home (the user, Oct 17) ─────────────────────────
// The one part of the home that's different each time it's opened.
//   A weekday: the admin's two choices (board V1, Nov 15): what's open in a
//     category that says its hours, each to its page with Open now on; the
//     next minyan (V2); or the eruv. With no choice made, the first two
//     categories that say their hours (Food and Grocery on Philly's): Philly
//     left minyanim out (the user, Oct 17), another community may not.
//     Overnight, when its first place opens (V3), rather than nothing.
//   Friday or Erev Yom Tov: the candles card, with the eruv's status on it
//     (FridayEruv), and Shabbos shopping (board U3f, Nov 14).
//   Shabbos or Yom Tov: the card alone, with the eruv as of candle lighting.
//     Nothing open, nothing to buy.

type Props = {
  listings: readonly DirectoryResource[] | null
  /** Every category, in the admin's order. */
  categories: readonly CategoryConfig[]
  communitySlug: string
  timezone: string
  /** The clock, null until the page has hydrated. */
  schedule: MinyanSchedule | null
  zmanim: ZmanimData | null
  /** Where distances are measured from (Before candles' stores). */
  from: LatLng
  /** The admin's Before candles items. */
  items: readonly string[]
  onOpenListing: (item: DirectoryResource) => void
  /** The admin's choice of categories (site settings), null for the
   *  ready-made pair. */
  choice?: readonly string[] | null
  /** The zmanim are still on their way: which kind of day it is isn't
   *  known yet, so nothing is guessed (tracker 104). */
  zmanimLoading?: boolean
}

/**
 * Run before the page paints, beside the placeholder (`script` is its
 * sibling): on a Friday before 4pm where the community is, the placeholder
 * takes Friday's height. The page is built ahead of time, so only the
 * browser knows the day; without this, the tiles dropped about 260px once
 * the candles card came. After 4pm it stays a weekday's: candle lighting
 * can be any time from about then, and Shabbos's card is about a weekday's.
 * Erev Yom Tov isn't guessed.
 */
export function placeholderDayScript(timezone: string): string {
  return `(function(s,tz){try{var p=new Intl.DateTimeFormat('en-US',{timeZone:tz,weekday:'short',hour:'numeric',hourCycle:'h23'}).formatToParts(new Date()),d='',h=0;for(var i=0;i<p.length;i++){if(p[i].type==='weekday')d=p[i].value;if(p[i].type==='hour')h=+p[i].value}if(d==='Fri'&&h<16)s.previousElementSibling.setAttribute('data-day','erev')}catch(e){}})(document.currentScript,${JSON.stringify(timezone).replace(/</g, '\\u003c')})`
}

/** Held open until the day is known, so the tiles under it don't jump. Its
 *  script is in the page as built, and in the render that hydrates it; a
 *  placeholder drawn later in the browser has no use for one (React
 *  doesn't run it). */
function Placeholder({ timezone, rows }: { timezone: string; rows: number }) {
  const hydrated = useHydrated()
  // A weekday's card is as tall as the rows the admin chose: 52px each,
  // less the list's 4px pull up. Always two until Dec 16, so dev's three
  // (Mincha added) moved the tiles 52px once the answer came.
  const weekday = rows > 0 ? rows * 52 - 4 : 0
  return (
    <div aria-hidden="true" data-testid="right-now-placeholder">
      {/* The label's room too: without it the tiles moved 27px once the
          answer came (CI on PR 472, a weekday). */}
      <p className={HOME_LABEL}>Right now</p>
      <div
        // The script adds data-day before React hydrates it.
        suppressHydrationWarning
        // A weekday's two lines in one card; Friday's candles card with
        // Shabbos shopping under it (measured on a phone, tracker 104;
        // again for board H2b's one card, Dec 12). Two 44px rows since
        // Dec 13 (was 56px each: "even them out"), 52px since later that
        // day, less the list's 4px pull up under its heading. Friday's is
        // 410px since the candles card grew 20px (measured Dec 16 on the
        // seed; layout-shift.spec had failed on it since Dec 14).
        style={{ '--right-now-h': `${weekday}px` } as React.CSSProperties}
        className="h-[var(--right-now-h)] animate-pulse rounded-2xl bg-slate-100 data-[day=erev]:h-[410px]"
      />
      {!hydrated && <script dangerouslySetInnerHTML={{ __html: placeholderDayScript(timezone) }} />}
    </div>
  )
}

export default function RightNow(props: Props) {
  const { listings, categories, communitySlug, timezone, schedule, zmanim } = props
  // In the admin's preview, the day asked for (previewDay.ts); null elsewhere.
  const previewDay = usePreviewDay()
  // Held open until the clock and the kind of day are known, so the tiles
  // under it don't jump once they arrive.
  if (!schedule || !listings || props.zmanimLoading) {
    // Ready-made is two; a choice counts the categories still there.
    const rows = props.choice ? props.choice.filter((id) => categories.some((c) => c.id === id)).length : 2
    return <Placeholder timezone={timezone} rows={rows} />
  }
  const now = previewNow(previewDay, zmanim, schedule.now, timezone)
  const nowMinutes = now === schedule.now ? schedule.nowMinutes : dayAndMinutesInTimezone(now, timezone).minutes
  const moment = shabbosMoment(zmanim, now, timezone)
  const zmanimHref = categories.some((x) => x.kind === 'zmanim') ? routes.slug(communitySlug, 'zmanim') : null
  // The first page with a Status field, in the admin's order (tracker 110).
  const eruvPage = statusPages(categories)[0]
  const eruvHref = eruvPage ? routes.slug(communitySlug, eruvPage.id) : null
  const shulsHref = schedule.linkCategoryId ? `${routes.slug(communitySlug, schedule.linkCategoryId)}?davening=1` : null

  let body: React.ReactNode
  if (moment.kind === 'weekday') {
    // The admin's choice (board V1, Nov 15), or Food and Grocery's kind of
    // ready-made pair when there's none.
    const picks = rightNowChosen(categories, listings, props.choice ?? null)
    const at = new Date(now)
    const rows = picks.flatMap((pick) => {
      const { category } = pick
      const key = category.id
      if (pick.answer === 'eruv') return [<EruvRow key={key} category={category} communitySlug={communitySlug} now={now} />]
      // What's on this week, from the page's own When field (the user,
      // Dec 24). It stays with nothing on, saying when the next one is.
      if (pick.answer === 'events') {
        return [<PhotoRow key={key} category={category} href={routes.slug(communitySlug, category.id)} name={category.pluralLabel} answer={eventsRowAnswer(category, listings, dayInTimezone(timezone, now))} />]
      }
      if (pick.answer === 'minyan') {
        // Board V2: the next minyan anywhere, to all davening times on its
        // day. Since Dec 13 (board right-now-minyan-count-dec13; the user:
        // "these are the remaining open minyanim") the line counts what's
        // left of the next tefillah today, green like "open now", and names
        // no shul. With nothing left today, tomorrow's count of its first
        // tefillah, grey (the user: "Show tomorrow's count").
        const next = nextMinyan(schedule)
        const left = next ? minyanimLeft(schedule, next.isTomorrow) : null
        const more = left && (next?.isTomorrow ? `${left.count} tomorrow` : `${left.count} more ${left.tefillah === 'maariv' ? 'tonight' : 'today'}`)
        const label = left ? TEFILLAH_LABELS[left.tefillah] : next?.label
        // The next minyan's shul's own picture, the rest as "+N" behind it
        // (board right-now-photos-dec14, C; the user, Dec 14: "Yes, next
        // minyan's shul"). Tomorrow's first stood alone, as a closed row's,
        // until Dec 24: "11 tomorrow" beside one picture read as one shul
        // (the user: "should we do the +10 that we do for the other
        // things"), so tomorrow's has its "+N" too.
        const face = next ? minyanFace(next.shulIds, listings, props.from) : null
        return [
          <PhotoRow
            key={key}
            category={category}
            href={nextMinyanHref(communitySlug, category.id, next, schedule, timezone)}
            name={label ?? category.pluralLabel}
            answer={more ?? 'Every shul in the guide'}
            tone={more && !next?.isTomorrow ? 'good' : undefined}
            face={face ?? undefined}
            more={face && left ? left.count - 1 : 0}
          />,
        ]
      }
      const row = openNowRow(category, listings, at, props.from)
      if (!row) return []
      return [
        <PhotoRow
          key={key}
          category={category}
          // Overnight (board V3), the category itself: Open now would be an empty list.
          href={row.opens ? routes.slug(communitySlug, category.id) : `${routes.slug(communitySlug, category.id)}?openNow=1`}
          name={category.pluralLabel}
          answer={row.opens ? `opens ${row.opens.at}` : `${row.open} open now`}
          tone={row.opens ? undefined : 'good'}
          face={row.face}
          more={row.open - 1}
        />,
      ]
    })
    if (rows.length === 0) return null
    // Board Q1 (Nov 14): each row its category's picture, full width, the
    // words in white over a dark fade, so the top of the phone home carries
    // the same colour as the tiles under it.
    // The user, Dec 13 ("Let's do no boxes"): on a phone, lines on the page.
    // 4px up on a phone: a 52px row puts its circle 8px down, so the gap
    // under the heading matches Explore by Category's 12px ("even them
    // out"; phone-home.spec.ts measures both).
    body = <ul className="-mt-1">{rows}</ul>
  } else {
    // Friday (board U3f, Nov 14): the candles card, and Shabbos shopping
    // under it.
    body = (
      <div className="space-y-3">
        <CandlesCard
          moment={moment}
          now={now}
          nowMinutes={nowMinutes}
          links={[
            ['Minyanim', shulsHref],
            ['Zmanim', zmanimHref],
          ]}
        >
          {eruvHref && <FridayEruv communitySlug={communitySlug} href={eruvHref} now={now} />}
        </CandlesCard>
        {moment.kind === 'erev' && (
          <ShabbosShopping listings={listings} categories={categories} items={props.items} now={now} from={props.from} communitySlug={communitySlug} />
        )}
      </div>
    )
  }

  // Labelled on the computer too since board D4 (Dec 16). No day after
  // it (the user, Dec 13): the greeting above says the day, and between
  // midnight and 5am the two named different ones.
  return (
    <section data-testid="right-now" data-moment={moment.kind} aria-labelledby="right-now-title">
      <h2 id="right-now-title" className={`${HOME_LABEL} desktop:text-xl`}>
        Right now
      </h2>
      {body}
    </section>
  )
}

/** On a phone (board H2b, Dec 12), a line: the category's line icon, its
 *  name, the answer beside it (green when something is open). Since Dec 13
 *  (the user: "Let's do no boxes, no chevron"; board home-aligned-dec13)
 *  with no card round the lines, no divider, no chevron and no tint behind
 *  the icon, which starts where the first category's does. It was one
 *  card of lines with chevrons (H2b), a card a row (the user, Dec 12: "keep
 *  the style card but remove the background"), and before that the
 *  category's picture under a dark fade (board Q1).
 *  The computer has the same lines, a size up with a chevron (board D4,
 *  Dec 16); its white cards (board W8) went with board D. */
type RowTone = 'good' | 'bad'
function PhotoRow({ category, href, name, answer, tone, face, more = 0 }: { category: CategoryConfig; href: string; name: string; answer: string; tone?: RowTone; face?: Face; more?: number }) {
  const answerColour = tone === 'good' ? 'text-emerald-700' : tone === 'bad' ? 'text-red-700' : 'text-muted'
  return <NowRow category={category} href={href} name={name} answer={answer} answerColour={answerColour} face={face} more={more} />
}

type Face = { name: string; photo: string }

/** A phone's row: the icon on its category's circle, as the tiles under it
 *  (board home-colour-dec13b, C, Dec 13), the name and the answer. */
function NowRow({ category, href, name, answer, answerColour, face, more = 0 }: { category: CategoryConfig; href: string; name: string; answer: string; answerColour: string; face?: Face; more?: number }) {
  const color = getCategoryColor(useCategoriesIfAny() as Parameters<typeof getCategoryColor>[0], category.id)
  // One level down: the page slides in on a phone (navTransitions.ts).
  const slide = useForwardSlide()
  return (
    // A category page's line under each row (DirectoryList): 1px in its
    // grey, from where the words start, between the rows only (the user,
    // Dec 13: "the landing pages have lines… Home page feeling so bare").
    // The words start past the 36px circle and the 12px gap. The circle
    // starts at the edge, under the heading, as a category page's rows do
    // (the user, Dec 13: "Just move them to 16px"; it had lined up with
    // the first tile's circle).
    // 52px tall, 8px over and under its circle: at 44 the two circles sat
    // 8px apart (the user, Dec 13: "Yes, make them 52px").
    // No lines between the rows: the counts under them carry a line above
    // and below instead (board site-alive-dec14, E4 and F).
    <li className="group/row relative min-w-0">
      <Link href={href} prefetch={false} transitionTypes={slide} data-testid="right-now-row" className="flex min-h-[52px] items-center gap-3 rounded-xl hover:bg-slate-50 desktop:min-h-16 desktop:px-2">
        {/* Board right-now-photos-dec14 C (the user, Dec 14): an open
            place's own picture, and how many more are open as a circle
            behind it, as a social app stacks faces. Every row's words start
            past the widest lead (the picture and its +N), so they line up. */}
        <span aria-hidden="true" className="flex min-w-[68px] shrink-0 items-center">
          {face ? (
            <>
              <span data-testid="right-now-face" title={face.name} className="relative z-10 rounded-full shadow-[0_0_0_1px_var(--color-slate-200),0_0_0_3px_var(--color-surface)]">
                {/* White under a logo in dark mode too: most are drawn for
                    white. A hairline keeps a white logo off a white page,
                    and the page's colour round it cuts it out of the +N. */}
                <CategoryIcon icon={category.icon} categoryId={category.id} iconImageUrl={face.photo} color={color} ring={false} sizePx={36} className="h-9 w-9 !bg-[#fff]" />
              </span>
              {more > 0 && (
                <span data-testid="right-now-more" className="-ml-3 flex h-9 items-center rounded-full bg-slate-100 pl-[14px] pr-1.5 text-[0.78125rem] font-semibold text-slate-700">
                  +{more}
                </span>
              )}
            </>
          ) : (
            <span data-testid="right-now-icon" className="category-circle flex h-9 w-9 shrink-0 items-center justify-center rounded-full" style={categoryCircleStyle(color)}>
              <CategoryGlyph categoryId={category.id} icon={category.icon} className="h-5 w-5" />
            </span>
          )}
        </span>
        <span className="min-w-0 flex-1 truncate">
          <span data-testid="right-now-name" className="text-base font-semibold text-ink desktop:text-lg">{name}</span>
          <span data-testid="right-now-answer" className={`ml-1.5 text-sm font-medium desktop:text-[0.9375rem] ${answerColour}`}>{answer}</span>
        </span>
        <ChevronRightIcon aria-hidden="true" className="mr-1 hidden h-4 w-4 shrink-0 text-slate-400 desktop:block" />
      </Link>
    </li>
  )
}

/** The eruv's row: the nearest (or only) eruv's status, or all of them
 *  counted, as the Friday card's eruv line says it (FridayEruv). */
function EruvRow({ category, communitySlug, now }: { category: CategoryConfig; communitySlug: string; now: number }) {
  const { loaded, nearest } = useNearestEruv(communitySlug)
  const href = routes.slug(communitySlug, category.id)
  const at = new Date(now)
  const one = loaded ? (nearest ?? (loaded.eruvim.length === 1 ? loaded.eruvim[0] : null)) : null
  // The Status field's own wording: it is an eruv's up or down.
  let big = 'Eruv status'
  let to = href
  let tone: RowTone | undefined
  if (loaded && one) {
    const view = eruvView(one, at, loaded.timezone, loaded.candles)
    big = view.label
    tone = view.tone === 'green' ? 'good' : view.tone === 'red' ? 'bad' : undefined
    to = `${href}/${listingSlug(one)}`
  } else if (loaded) {
    const summary = eruvSummary(loaded.eruvim, at, loaded.timezone, loaded.candles)
    const texts = summary?.parts.map((p) => p.text) ?? []
    if (summary?.down) {
      big = summary.down
      tone = 'bad'
    } else if (texts.length > 0) {
      big = texts[0]!
      tone = summary?.parts[0]?.tone === 'green' ? 'good' : undefined
    }
  }
  return <PhotoRow category={category} href={to} name={category.pluralLabel} answer={big} tone={tone} />
}
