'use client'

// The computer home's middle (board K3, Dec 24): a mixture of what's
// happening now, one thing a post. An event this week, a place that's
// open, a minyan still to come today, a place new to the guide; several
// of each, mixed (rules in homeFeed.ts). Each post says why it is here
// where a social post says who posted it: "Tonight", "Open now", "Mincha
// at 4:45 PM", "New". Words and the place's small picture, no large
// pictures (the user: "the small logo only"). The rail's Right now
// counts; a post is the thing itself.
//
// It replaced a place of the day (board T5, Dec 16; the user, Dec 24:
// "corny and clearly not based on anything"). Only what the site holds.
import Link from 'next/link'
import type { DirectoryResource } from '@/types'
import type { CategoryConfig } from '@/lib/categories'
import { routes } from '@/lib/routes'
import { listingSlug } from '@/lib/listingSlug'
import { listingRowFacts, initialsOf } from '@/lib/listingRow'
import { homePostWords } from '@/lib/homePostWords'
import { milesText, type LatLng } from '@/lib/geo'
import { addDays, dayInTimezone } from '@/lib/isoDay'
import { dayAndMinutesInTimezone } from '@/lib/hours'
import { getCategoryColor } from '@/lib/categoryColor'
import { whenTimeText, readHost, hostFieldsOf } from '@/lib/whenField'
import { feedMore, feedPosts, type FeedPost } from '@/lib/homeFeed'
import { minyanimLeftRows } from '@/lib/searchScreen'
import { rightNowChosen } from '@/lib/phoneHome'
import { TEFILLAH_LABELS } from '@/lib/davening'
import type { MinyanSchedule } from '@/lib/useMinyanSchedule'
import { TONE, milesFrom, photoOf } from '@/components/home/PinnedPlaces'
import CategoryIcon from '@/components/CategoryIcon'
import { CalendarIcon } from '@/components/icons'

const POST = 'flex gap-3 border-t border-slate-200 px-5 py-4 hover:bg-slate-50'
const WEEKDAY = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' })

export default function HomeFeed({
  listings,
  categories,
  communitySlug,
  timezone,
  now,
  from,
  schedule,
  choice = null,
}: {
  listings: DirectoryResource[] | null
  categories: CategoryConfig[]
  communitySlug: string
  timezone: string
  now: number | null
  from: LatLng
  /** The day's minyanim, as Right now has them; null until they're known. */
  schedule?: MinyanSchedule | null
  /** The admin's Right now picks (site settings); null for the ready-made ones. */
  choice?: readonly string[] | null
}) {
  // Nothing until the page knows the time: every post is about now.
  if (!listings || now === null) return null
  const today = dayInTimezone(timezone, now)
  const nowMinutes = dayAndMinutesInTimezone(now, timezone).minutes
  // Every minyan still to come today, so what the feed leaves out can be counted.
  // Open places come from the pages Right now counts as open, and no others.
  const openPages = rightNowChosen(categories, listings, choice).filter((p) => p.answer === 'open').map((p) => p.category.id)
  const asked = { listings, categories, today, now: new Date(now), from, openPages, minyanim: schedule ? (minyanimLeftRows(schedule, 500)?.slots ?? []) : [] }
  const posts = feedPosts(asked)
  if (posts.length === 0) return null
  const more = feedMore(asked)
  const events = categories.find((c) => posts.some((p) => p.kind === 'event' && p.category.id === c.id))
  const minyanPage = schedule?.linkCategoryId
  const leftOut = more.open.length > 0 || (more.minyanim > 0 && !!minyanPage) || !!events
  const pill = 'rounded-full border border-slate-300 px-3.5 py-1.5 text-[0.875rem] font-semibold text-ink hover:bg-slate-50'
  return (
    <div data-testid="home-feed" className="mt-6 -mx-5">
      {posts.map((post) => (
        <Post key={keyOf(post)} post={post} categories={categories} communitySlug={communitySlug} now={now} nowMinutes={nowMinutes} today={today} from={from} />
      ))}
      <div className="flex flex-col items-center gap-3 border-t border-slate-200 px-5 py-5" data-testid="feed-end">
        {/* Only when it's true: with places still open that aren't above,
            the buttons under say so, and "That's it for now" under six of
            53 said the opposite (the user, Dec 24). */}
        {!leftOut && <p className="text-[0.875rem] text-muted">That’s it for now</p>}
        {/* What the feed left out, each a way to all of it: a feed shows
            some of each kind, and says how many more there are. */}
        <div className="flex flex-wrap justify-center gap-2" data-testid="feed-more">
          {/* The three pages with the most left: on dev six pages had
              something open, and six links is a list of its own. */}
          {/* None loads its page until tapped, as Right now's rows don't:
              on screen with the rest of the home, each fetched a whole
              category page on every visit (found Dec 24, when
              intent-prefetch.spec.ts failed at an hour places were open). */}
          {/* The whole count, not what's left after the ones above: "50 more
              open in Food" read as fifty open (the user, Dec 24). */}
          {more.open.slice(0, 3).map(({ category, total }) => (
            <Link key={category.id} href={`${routes.slug(communitySlug, category.id)}?openNow=1`} prefetch={false} className={pill}>
              All {total} open in {category.pluralLabel}
            </Link>
          ))}
          {more.minyanim > 0 && minyanPage && (
            <Link href={`${routes.slug(communitySlug, minyanPage)}?davening=1`} prefetch={false} className={pill}>
              All minyanim today
            </Link>
          )}
          {events && (
            <Link href={routes.slug(communitySlug, events.id)} prefetch={false} className={pill}>
              All {events.pluralLabel.toLowerCase()}
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}

const keyOf = (post: FeedPost) => (post.kind === 'minyan' ? `minyan:${post.slot.shulId ?? post.slot.shulName}:${post.slot.tefillah}:${post.slot.minutes}` : `${post.kind}:${post.item.id}`)

/** "In 35 min", "In 1 hr 50 min". */
function startsIn(minutes: number): string {
  if (minutes <= 0) return 'Now'
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `In ${[h ? `${h} hr` : null, m ? `${m} min` : null].filter(Boolean).join(' ')}`
}

/** Why an event is here: "Tonight", "Today", "Tomorrow", or its day. */
function eventWhy(date: string, start: string | undefined, today: string): string {
  if (date === today) return start && start >= '17:00' ? 'Tonight' : 'Today'
  if (date === addDays(today, 1)) return 'Tomorrow'
  return WEEKDAY.format(new Date(`${date}T12:00:00Z`))
}

function Post({ post, categories, communitySlug, now, nowMinutes, today, from }: { post: FeedPost; categories: CategoryConfig[]; communitySlug: string; now: number; nowMinutes: number; today: string; from: LatLng }) {
  if (post.kind === 'minyan') {
    const { slot, shul, category } = post
    const miles = shul ? milesFrom(from, shul) : null
    const line = [startsIn(slot.minutes - nowMinutes), miles != null ? milesText(miles) : null].filter(Boolean).join(' · ')
    const body = (
      <>
        {shul && category ? <Picture item={shul} category={category} categories={categories} /> : <span aria-hidden="true" className="h-10 w-10 shrink-0 rounded-full bg-slate-100" />}
        <Words title={slot.shulName} why={`${TEFILLAH_LABELS[slot.tefillah]} at ${slot.time}`} line={line} />
      </>
    )
    // A minyan at a place the guide doesn't hold has nowhere to open.
    return shul && category ? (
      <Link href={routes.listing(communitySlug, category.id, listingSlug(shul))} prefetch={false} className={POST} data-testid="feed-post" data-kind="minyan">
        {body}
      </Link>
    ) : (
      <div className={POST} data-testid="feed-post" data-kind="minyan">
        {body}
      </div>
    )
  }
  const { item, category } = post
  const href = routes.listing(communitySlug, category.id, listingSlug(item))
  const miles = category.hasAddress === false ? null : milesFrom(from, item)
  if (post.kind === 'event') {
    // An event's title is its own name; its host is on the line under it
    // (the user, Dec 24).
    const host = hostFieldsOf(category).map((k) => readHost((item as Record<string, unknown>)[k])).find(Boolean)
    const line = [host?.name, whenTimeText(post.when), miles != null ? milesText(miles) : null].filter(Boolean).join(' · ')
    return (
      <Link href={href} prefetch={false} className={POST} data-testid="feed-post" data-kind="event">
        <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-muted">
          <CalendarIcon className="h-5 w-5" />
        </span>
        <Words title={item.name} why={eventWhy(post.when.date, post.when.start, today)} line={line} />
      </Link>
    )
  }
  // A place: open now, or new to the guide. Its status and its page's
  // name, as a row says them.
  const facts = listingRowFacts(item, category, new Date(now), {})
    .filter((f) => !f.ownLine && ['open', 'caution', 'closed', 'opens'].includes(f.tone))
    .slice(0, 1)
  // More than its name (homePostWords): the hechsher and Meat, Dairy or
  // Parve beside the status, then its own words and what you'd find there.
  const words = homePostWords(item, category, new Date(now))
  const parts = [...facts.map((f) => ({ text: f.text, className: TONE[f.tone] })), ...words.badges.map((text) => ({ text, className: 'text-ink' })), { text: category.label, className: '' }, ...(miles != null ? [{ text: milesText(miles), className: '' }] : [])]
  return (
    <Link href={href} prefetch={false} className={POST} data-testid="feed-post" data-kind={post.kind}>
      <Picture item={item} category={category} categories={categories} />
      <Words
        title={item.name}
        why={post.kind === 'open' ? 'Open now' : 'New'}
        under={
          (words.said || words.things || words.caution) && (
            <>
              {words.said && <span className="block text-[0.9375rem] text-ink" data-testid="feed-said">{words.said}</span>}
              {words.things && <span className="block text-[0.875rem] text-muted" data-testid="feed-things">{words.things}</span>}
              {words.caution && <span className="block text-[0.8125rem] font-semibold text-amber-800" data-testid="feed-caution">{words.caution}</span>}
            </>
          )
        }
      >
        {parts.map((f, i) => (
          <span key={i}>
            {i > 0 && ' · '}
            <span className={f.className}>{f.text}</span>
          </span>
        ))}
      </Words>
    </Link>
  )
}

function Picture({ item, category, categories }: { item: DirectoryResource; category: CategoryConfig; categories: CategoryConfig[] }) {
  return <CategoryIcon icon={category.icon} categoryId={category.id} iconImageUrl={photoOf(item)} initials={initialsOf(item.name)} shape="circle" color={getCategoryColor(categories, category.id)} className="h-10 w-10 shrink-0 text-base" sizePx={40} />
}

function Words({ title, why, line, children, under }: { title: string; why: string; line?: string; children?: React.ReactNode; /** Lines under the facts: a place's own words. */ under?: React.ReactNode }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block text-[0.9375rem]">
        <span className="font-bold text-ink" data-testid="feed-title">{title}</span>
        <span className="text-muted" data-testid="feed-why"> · {why}</span>
      </span>
      {(line || children) && <span className="mt-1 block text-[0.875rem] text-muted">{line ?? children}</span>}
      {under && <span className="mt-1.5 flex flex-col gap-0.5">{under}</span>}
    </span>
  )
}
