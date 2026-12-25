'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import SearchBox from '@/components/home/SearchBox'
import SearchLines from '@/components/home/SearchLines'
import SwipeRow, { SwipeRowGroup } from '@/components/SwipeRow'
import SaveButton from '@/components/SaveButton'
import { BookmarkIcon } from '@/components/icons'
import { PlaceIcon, WithMinyans, davensHere, placeStatus, milesFrom, placeHref, placeName, shulPage, shulsFirst, usePinnedPlaces, type PinnedPlace } from '@/components/home/PinnedPlaces'
import { useNextMinyan } from '@/components/resources/nextMinyans'
import { useActiveCommunity, useCommunityTimezone } from '@/lib/communityContext'
import { useLocation } from '@/lib/locationContext'
import { useIsMobile } from '@/lib/useIsMobile'
import { usePinned } from '@/lib/pinnedContext'
import { useSavedSearches } from '@/lib/savedSearchesContext'
import type { SavedSearch } from '@/lib/savedSearches'
import { useChangeLog } from '@/lib/changesContext'
import { whatChanged } from '@/lib/whatChanged'
import { changedSince, loadSeenAt, storeSeenAt } from '@/lib/youChanges'
import { useHomeSearch } from '@/lib/useHomeSearch'
import { nearShulLines } from '@/lib/youAddPicks'
import { landSub, savedLand, type SearchLine } from '@/lib/searchLands'
import { getCategoryColor } from '@/lib/categoryColor'
import { useCategories } from '@/lib/useCategories'
import { milesText, type LatLng } from '@/lib/geo'
import { TAB_BAR_CLEARANCE } from '@/lib/tabBarClearance'
import PhotoHeader from '@/components/PhotoHeader'
import MobileSheet from '@/components/resources/MobileSheet'
import ActionDialog from '@/components/resources/ActionDialog'
import { useSetTabHeader } from '@/lib/headerVisibility'
import { routes } from '@/lib/routes'
import { useTabLabel } from '@/lib/useTabLabel'
import SearchAnnouncer from '@/components/SearchAnnouncer'
import { openSiteAdd } from '@/lib/addHere'
import { useYourUpdates } from '@/lib/useYourUpdates'
import { useNow } from '@/lib/useNow'
import { markSeenLive, partlyLive, postName, removeUpdate, restoreUpdate, type PartStatus, type UpdateStatus, type YourUpdate } from '@/lib/yourUpdates'
import { useSheetForInAddress } from '@/components/resources/useSheetInAddress'
import { useUndoToast } from '@/components/UndoToast'
import { takeBack, type TakeBackTarget } from '@/lib/takeBack'

// ── You (Oct 14, canvas page "you") ──────────────────────────────────────────
// Saved places and saved searches, each with one live fact: a place's is its
// category row's own (open until, the next minyan, how far); a search's is
// what its home line would say now ("10 with Challah"), asked again the same
// way (useHomeSearch); a saved eruv's, whether it's up this week and when
// the guide checked. A blue dot and two words on a place that changed since
// You was last opened here. Swipe a row to remove it on a phone; on desktop,
// which has no swipe (Oct 15, as a listing row has none), click its
// bookmark. Either way with Undo; nothing reorders. Saved on this phone, no
// account.
//
// Adding from You (Dec 11, boards you-add-3 and you-add-6; until then a
// search box under the title, Nov 16): a phone has "+ Add a place" across
// the top, or a + above "Nothing saved yet"; a computer, an add card after
// what's saved, or the first of the empty outlines. Each opens "Add to You",
// a sheet on a phone and a window on a computer, holding the home's own
// search: its lines, each with a bigger round bookmark, so a place or a
// search is saved without leaving You. A line still opens what it names.

export default function YouScreen() {
  const { community } = useActiveCommunity()
  const timezone = useCommunityTimezone()
  const { coords } = useLocation()
  const from = coords ?? community.mapCenter
  const home = useHomeSearch(coords)
  const pinnedPlaces = usePinnedPlaces()
  const places = useMemo(() => (pinnedPlaces ? shulsFirst(pinnedPlaces) : null), [pinnedPlaces])
  const saved = useSavedSearches()
  const { toggle: togglePlace } = usePinned()
  const changeLog = useChangeLog()
  // A phone's header says which tab this is (the user, Nov 16).
  useSetTabHeader(useTabLabel('you', 'You'))

  // When You was last opened here, read once as the page opens; then now is
  // written as the new last look, so the dots are this visit's only.
  // Undefined until then (the server's render has no device).
  const [since, setSince] = useState<number | null | undefined>(undefined)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a one-off read of the device's storage after mount, as usePersistedState does
    setSince(loadSeenAt())
    storeSeenAt(Date.now())
  }, [])
  const changes = useMemo(() => (changeLog ? whatChanged(changeLog, timezone) : null), [changeLog, timezone])
  const dots = changedSince(changes, new Set((places ?? []).map((p) => p.id)), since ?? null)

  const searches = [...(saved?.searches ?? [])].reverse()
  const now = home.schedule?.now ?? null

  // A saved search's fact and address, as its home line says them now. A
  // kind of place's says which ("Grocery · 10 with Challah"): the same words
  // can be saved in two.
  const searchRow = (s: SavedSearch): { sub: string; href: string } => {
    if (!home.schedule || !home.listings || !home.categories) return { sub: '', href: s.href }
    const category = home.categories.find((c) => c.id === s.categoryId)
    const where = (sub: string) => (s.kind === 'category' && category ? `${category.pluralLabel} · ${sub}` : sub)
    if (s.kind === 'category' && s.filtered && category) {
      return { sub: where(landSub(savedLand(home.listings, home.categories, category, s.href, { ...home.options, slug: community.slug }))), href: s.href }
    }
    const { result, answer } = home.ask(s.words)
    const key = s.kind === 'category' ? `category:${s.categoryId}` : s.kind
    const line = home.linesFor(s.words, result, answer).find((l) => l.key === key)
    if (line) return { sub: where(line.sub), href: line.href ?? s.href }
    return { sub: s.kind === 'category' ? where('none right now') : '', href: s.href }
  }

  // What this phone sent, and where each stands (board S4c): shown once
  // something has been sent.
  const yours = useYourUpdates(community.slug)
  const updates = yours?.updates ?? []
  // Take 2 (Dec 11): a live one leaves a week after You first shows it.
  const liveIds = updates.filter((u) => yours?.statuses[u.id]?.state === 'live').map((u) => u.id).join(',')
  useEffect(() => {
    if (liveIds) markSeenLive(community.slug, liveIds.split(','))
  }, [community.slug, liveIds])
  // Tapping one opens "What you sent", a screen of its own (?sheet=update/<id>).
  const { which: openId, setWhich: setOpenId } = useSheetForInAddress('update')
  const opened = openId ? (updates.find((u) => u.id === openId) ?? null) : null
  // Remove, on Live and Not used only: off this phone's list, with Undo.
  // The admin isn't told.
  const toast = useUndoToast()
  const removeOne = (u: YourUpdate) => {
    const gone = removeUpdate(community.slug, u.id)
    if (gone) toast.show('Removed from You', () => restoreUpdate(community.slug, gone), false)
  }
  // Take back (Dec 12, board take-back), on what still waits: at once,
  // with Undo, as Remove. If an admin decided it first, it says so and
  // the part shows how.
  const [takingBack, setTakingBack] = useState(false)
  const takeBackOne = async (target: TakeBackTarget) => {
    if (takingBack) return
    setTakingBack(true)
    const result = await takeBack(community.slug, target)
    setTakingBack(false)
    if (result === 'ok') toast.show('Taken back', () => void takeBack(community.slug, target, true), null, true)
    else toast.show(result === 'decided' ? 'Already looked at' : 'Couldn’t take it back. Try again.', null, null, true)
  }
  const empty = places !== null && places.length === 0 && searches.length === 0 && updates.length === 0
  // Nothing saved: "Pick your shul" (job 20), a light start with nothing
  // to fill in; saving is how you pick. The page of shuls, by field type.
  const shuls = empty && home.categories && home.listings ? shulPage(home.categories, home.listings) : null
  const shulsHref = shuls ? routes.slug(community.slug, shuls.id) : null

  // "Add to You": the home's lines for what's typed (useHomeSearch). Enter
  // goes where the first line does. Opened empty each time.
  const router = useRouter()
  const [adding, setAdding] = useState(false)
  const [query, setQuery] = useState('')
  // What was saved as it opened: a place saved from the sheet keeps its
  // row, its bookmark filled (board Y3).
  const [savedAtOpen, setSavedAtOpen] = useState<ReadonlySet<string>>(new Set())
  const startAdding = () => {
    setQuery('')
    setSavedAtOpen(new Set((pinnedPlaces ?? []).map((p) => p.id)))
    setAdding(true)
  }
  const q = query.trim()
  const asked = q && home.listings && home.schedule ? home.ask(q) : null
  const lines = asked ? home.linesFor(q, asked.result, asked.answer) : []
  // Before anything is typed (board Y1): the nearest shuls not saved yet.
  const shulsPage = useMemo(() => (home.categories && home.listings ? shulPage(home.categories, home.listings) : null), [home.categories, home.listings])
  const picks = useMemo(
    () => (adding && !q && shulsPage && home.listings ? nearShulLines(shulsPage, home.listings, { from, slug: community.slug, saved: savedAtOpen, davens: (l) => davensHere(shulsPage, l) }) : []),
    [adding, q, shulsPage, home.listings, from, community.slug, savedAtOpen],
  )
  const goTo = (line: SearchLine) => {
    setAdding(false)
    if (line.href) router.push(line.href)
    else if (line.kind === 'add') openSiteAdd()
  }
  const hasSaves = !!places && (places.length > 0 || searches.length > 0)

  // On the photo (board W11): what's kept here, "5 places · 1 search".
  const counted = (n: number, one: string, many: string) => (n > 0 ? [`${n} ${n === 1 ? one : many}`] : [])
  const eyebrow = places === null ? null : [...counted(places.length, 'place', 'places'), ...counted(searches.length, 'search', 'searches')].join(' · ') || null

  return (
    <main
      data-testid="you-page"
      className={`mx-auto w-full max-w-6xl flex-1 px-4 ${TAB_BAR_CLEARANCE} pt-5 sm:px-6 desktop:pb-12 desktop:pt-8 animate-[fadeIn_180ms_ease-out]`}
    >
      {/* Board W11 (the user, Nov 15): a computer's top is the category
          pages' photo with the title on it; a phone keeps its own title. */}
      <PhotoHeader eyebrow={eyebrow} title="You">
        {/* A phone's title is the header's (useSetTabHeader); this h1 is
            for a screen reader. A computer's is the photo's. */}
        <h1 className="sr-only desktop:hidden">You</h1>

        {/* A phone with something here (board you-add-6, b): across the
            top, like Google Maps' "+ New list". 44px tall, the least the
            site makes anything to tap. */}
        {places !== null && !empty && (
          <button type="button" data-testid="you-add" onClick={startAdding} className={`${ADD_TINT} flex h-11 w-full items-center justify-center gap-2 rounded-full text-[0.9375rem] font-bold desktop:hidden`}>
            <Plus className="h-[18px] w-[18px]" />
            Add a place
          </button>
        )}

        {empty ? (
          <div data-testid="you-empty">
            {/* A phone (board you-add-6, a): the + is the one round thing,
                and it can be pressed; the bookmark sits in the sentence as
                a glyph, not a button (you-add-2: a tinted bookmark circle
                looked like the save button and did nothing). */}
            <div className="mt-16 flex flex-col items-center text-center desktop:hidden">
              <button type="button" data-testid="you-add" onClick={startAdding} aria-label="Add a place" className={`${ADD_TINT} flex h-14 w-14 items-center justify-center rounded-full`}>
                <Plus className="h-6 w-6" />
              </button>
              {shulsHref ? (
                <Link href={shulsHref} data-testid="you-pick-shul" className="mt-4 text-[1.1875rem] font-extrabold text-primary">
                  Pick your shul
                </Link>
              ) : (
                <p className="mt-4 text-[1.1875rem] font-extrabold text-ink">Nothing saved yet</p>
              )}
              <p className="mt-1 text-[0.9375rem] text-slate-500">
                Tap <BookmarkIcon className="inline h-4 w-4 align-[-3px]" />
                <span className="sr-only">the bookmark</span> on any place.
              </p>
            </div>
            {/* A computer (board you-add-3, a): where the cards will go,
                drawn as dashed outlines, the first of them the add card. */}
            {/* Two across since Dec 24: the page is the home's middle column
                now, with the rail beside it, and three were squeezed. */}
            <div data-testid="you-empty-cards" className="hidden grid-cols-2 gap-5 desktop:grid">
              {shulsHref ? (
                <AddCard onClick={() => router.push(shulsHref)} title="Pick your shul" sub="or tap the bookmark on any place" />
              ) : (
                <AddCard onClick={startAdding} title="Find a place to save" sub="or tap the bookmark on any place" />
              )}
              <div aria-hidden="true" className={EMPTY_CARD} />
            </div>
          </div>
        ) : (
          places !== null && (
            <>
              <SwipeRowGroup>
                <div className="mt-6 desktop:mt-0">
                  {places.length > 0 && (
                    <Section title="Places" testId="you-places">
                      <WithMinyans places={places}>
                        {places.map((p) => (
                          <PlaceRow
                            key={p.id}
                            place={p}
                            communitySlug={community.slug}
                            from={from}
                            now={now}
                            changed={dots.get(p.id) ?? null}
                            onRemove={() => togglePlace({ id: p.id, categoryId: p.category.id })}
                          />
                        ))}
                      </WithMinyans>
                      <AddCard onClick={startAdding} title="Add a place" />
                    </Section>
                  )}
                  {searches.length > 0 && saved && (
                    <Section title="Searches" testId="you-searches" className={places.length > 0 ? 'mt-6 desktop:mt-9' : ''}>
                      {searches.map((s) => (
                        <SearchRow key={s.key} search={s} {...searchRow(s)} onRemove={() => saved.toggle(s)} />
                      ))}
                      {places.length === 0 && <AddCard onClick={startAdding} title="Add a place" />}
                    </Section>
                  )}
                  {/* Only updates sent: a computer's add card still has a
                      row of its own. */}
                  {!hasSaves && (
                    <Section title="Places" testId="you-places" className="hidden desktop:block">
                      <AddCard onClick={startAdding} title="Add a place" />
                    </Section>
                  )}
                  {updates.length > 0 && (
                    <Section title="Your updates" testId="you-updates" className={hasSaves ? 'mt-6 desktop:mt-9' : 'desktop:mt-9'}>
                      {updates.map((u) => (
                        <UpdateRow
                          key={u.id}
                          update={u}
                          status={yours?.statuses[u.id] ?? null}
                          since={since ?? null}
                          timezone={timezone}
                          onOpen={() => setOpenId(u.id)}
                          onRemove={() => removeOne(u)}
                        />
                      ))}
                    </Section>
                  )}
                </div>
              </SwipeRowGroup>
              <p className="mt-3 text-[0.8125rem] text-slate-500 desktop:mt-9">
                <span className="desktop:hidden">Saved on this phone</span>
                <span className="hidden desktop:inline">Saved in this browser</span>
              </p>
            </>
          )
        )}
      </PhotoHeader>
      <UpdateSheet
        update={opened}
        status={opened ? (yours?.statuses[opened.id] ?? null) : null}
        timezone={timezone}
        onClose={() => setOpenId(null)}
        onRemove={(u) => {
          setOpenId(null)
          removeOne(u)
        }}
        onTakeBack={takeBackOne}
        takingBack={takingBack}
      />
      <AddToYou
        isOpen={adding}
        onClose={() => setAdding(false)}
        query={query}
        onQueryChange={setQuery}
        onSubmit={() => lines[0] && goTo(lines[0])}
        body={
          <>
            {picks.length > 0 && (
              <section data-testid="you-picks" className="mt-4">
                <h3 className="m-0 px-0 text-[0.8125rem] font-bold text-slate-500">{coords ? 'Shuls near you' : 'Shuls nearby'}</h3>
                <SearchLines lines={picks} categories={home.categories} onPick={goTo} roundSave flat label={coords ? 'Shuls near you' : 'Shuls nearby'} className="mt-1" />
              </section>
            )}
            {lines.length > 0 && <SearchLines lines={lines} categories={home.categories} onPick={goTo} roundSave flat className="mt-2" />}
            {asked && lines.length === 0 && (
              <p data-testid="you-search-nothing" className="mt-2 px-1 text-[0.875rem] text-slate-500">
                Nothing in the guide for “{q}”
              </p>
            )}
            <SearchAnnouncer query={q} count={asked ? lines.length : null} />
          </>
        }
      />
    </main>
  )
}

/** Adding is the second way to save (the bookmark on a place is the
 *  first), so a quiet fill, not a main action's solid blue (you-add-3).
 *  Grey with ink, as the Filters and Map pills are (the user, Dec 12:
 *  "Grey icons, keep Send"). */
const ADD_TINT = 'cursor-pointer bg-slate-100 text-ink hover:bg-slate-200 active:bg-slate-200'
const EMPTY_CARD = 'flex h-24 items-center gap-4 rounded-2xl border-2 border-dashed border-slate-300 px-5'

function Plus({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" className={className}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

/** A computer's add card (board you-add-3): a dashed outline the size of
 *  a saved card, with the tinted + and blue words saying "press". A phone
 *  adds from the button under the title instead. */
function AddCard({ onClick, title, sub }: { onClick: () => void; title: string; sub?: string }) {
  return (
    <button
      type="button"
      data-testid="you-add-card"
      onClick={onClick}
      className="group/add hidden min-h-24 cursor-pointer items-center gap-4 rounded-2xl border-2 border-dashed border-slate-300 px-5 text-left hover:border-primary/40 hover:bg-white desktop:flex"
    >
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary group-hover/add:bg-primary/15">
        <Plus className="h-5 w-5" />
      </span>
      <span>
        <span className="block text-[1.0625rem] font-extrabold text-primary">{title}</span>
        {sub && <span className="block text-[0.875rem] text-slate-500">{sub}</span>}
      </span>
    </button>
  )
}

/** "Add to You" (boards you-add and you-add-2): the home's search, in a
 *  sheet on a phone and a window on a computer. Done, a tap outside or
 *  Escape closes it. */
function AddToYou({ isOpen, onClose, query, onQueryChange, onSubmit, body }: { isOpen: boolean; onClose: () => void; query: string; onQueryChange: (q: string) => void; onSubmit: () => void; body: React.ReactNode }) {
  const isMobile = useIsMobile()
  const done = (
    <button type="button" onClick={onClose} className="-my-2 -mr-2 cursor-pointer rounded-full px-3 py-2 text-[0.9375rem] font-bold text-ink hover:bg-slate-100">
      Done
    </button>
  )
  const inside = (
    <div data-testid="you-search">
      {/* A phone opens on things to pick, so the keyboard waits for a tap
          in the box (board Y1); a computer's window starts in it. */}
      <SearchBox look="box" autoFocus={!isMobile} label="Find a place to save" placeholder="Search places" query={query} onQueryChange={onQueryChange} onSubmit={onSubmit} />
      {body}
    </div>
  )
  return isMobile ? (
    <MobileSheet isOpen={isOpen} onClose={onClose} title="Add to You" action={done} draggable fit tall>
      {inside}
    </MobileSheet>
  ) : (
    <ActionDialog isOpen={isOpen} onClose={onClose} title="Add to You" action={done}>
      {inside}
    </ActionDialog>
  )
}

/** A phone: one white box, a row each. A computer (board W11): a card
 *  each, three across. */
const ROW = 'group border-t border-slate-100 first:border-t-0 desktop:overflow-hidden desktop:rounded-2xl desktop:border desktop:border-slate-200 desktop:bg-white desktop:first:border-t desktop:hover:shadow-md'
const ROW_LINK = 'flex min-w-0 flex-1 items-center gap-3 px-3.5 py-3 desktop:px-5 desktop:py-5'

function Section({ title, testId, className = '', children }: { title: string; testId: string; className?: string; children: React.ReactNode }) {
  return (
    <section data-testid={testId} className={className}>
      <h2 className="mb-2 text-[1.0625rem] font-bold tracking-tight text-ink desktop:mb-3">{title}</h2>
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white desktop:grid desktop:grid-cols-2 desktop:gap-4 desktop:overflow-visible desktop:rounded-none desktop:border-0 desktop:bg-transparent">{children}</div>
    </section>
  )
}

/** Desktop's way to remove a row, since a mouse can't swipe: the same
 *  bookmark a listing and a search box have (SaveButton), filled, always
 *  there at the end — not one that appears on hover, which flashed past
 *  every row the mouse crossed (Oct 15). A click takes it off, with Undo.
 *  No chevron: the row reads as a link. */
function RowBookmark({ name, onRemove }: { name: string; onRemove: () => void }) {
  return (
    <span data-testid="you-row-bookmark" className="mr-3 hidden shrink-0 desktop:flex">
      <SaveButton saved onToggle={onRemove} name={name} />
    </span>
  )
}

function PlaceRow({
  place,
  communitySlug,
  from,
  now,
  changed,
  onRemove,
}: {
  place: PinnedPlace
  communitySlug: string
  from: LatLng
  now: number | null
  /** "New hours", when it changed since the last look. */
  changed: string | null
  onRemove: () => void
}) {
  const { category } = place
  const name = placeName(place)
  const categories = useCategories()
  const shul = useNextMinyan(place.id)
  const isMobile = useIsMobile()
  // The category row's own facts, the first that says what it's doing now
  // (open until, the next minyan) first: one line. An eruv's: whether it's
  // up, and who says so.
  const status = placeStatus(place, now, shul)
  const miles = category.hasAddress === false ? null : milesFrom(from, place.item)
  return (
    <div className={ROW}>
      <SwipeRow
        rowId={`place:${place.id}`}
        // A phone's swipe only: desktop removes with the bookmark.
        enabled={isMobile}
        actions={[{ id: 'remove', label: 'Remove', ariaLabel: `Remove ${name}`, active: false, onSelect: onRemove }]}
        className="bg-white"
        contentClassName="relative flex items-center bg-white touch-pan-y desktop:group-hover:bg-slate-50"
      >
        <Link href={placeHref(communitySlug, place)} prefetch={false} className={ROW_LINK}>
          <PlaceIcon place={place} color={getCategoryColor(categories, category.id)} className="h-11 w-11 text-lg desktop:h-14 desktop:w-14" sizePx={56} />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="truncate text-[0.96875rem] font-bold text-ink">{name}</span>
              {changed && <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-primary" data-testid="you-changed-dot" />}
            </span>
            <span className="mt-0.5 block truncate text-[0.84375rem] text-slate-600">
              {[
                ...(changed ? [<span key="changed" className="font-semibold text-primary">{changed}</span>] : []),
                ...status.map((f, i) => (
                  <span key={`s${i}`} className={f.className} data-tone={i === 0 ? f.tone : undefined}>
                    {f.text}
                  </span>
                )),
                ...(miles != null ? [<span key="miles">{milesText(miles)}</span>] : []),
              ].flatMap((node, i) => (i === 0 ? [node] : [<span key={`dot${i}`}> · </span>, node]))}
            </span>
          </span>
        </Link>
        <RowBookmark name={name} onRemove={onRemove} />
      </SwipeRow>
    </div>
  )
}

function SearchRow({ search, sub, href, onRemove }: { search: SavedSearch; sub: string; href: string; onRemove: () => void }) {
  const name = `“${search.words}”`
  const isMobile = useIsMobile()
  return (
    <div className={ROW}>
      <SwipeRow
        rowId={`search:${search.key}`}
        enabled={isMobile}
        actions={[{ id: 'remove', label: 'Remove', ariaLabel: `Remove ${name}`, active: false, onSelect: onRemove }]}
        className="bg-white"
        contentClassName="relative flex items-center bg-white touch-pan-y desktop:group-hover:bg-slate-50"
      >
        <Link href={href} prefetch={false} className={ROW_LINK}>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary desktop:h-14 desktop:w-14">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="h-5 w-5">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[0.96875rem] font-bold text-ink">{name}</span>
            {sub && <span className="mt-0.5 block truncate text-[0.84375rem] text-slate-500">{sub}</span>}
          </span>
        </Link>
        <RowBookmark name={name} onRemove={onRemove} />
      </SwipeRow>
    </div>
  )
}

const UPDATE_WORDS: Record<UpdateStatus['state'], { text: string; className: string }> = {
  live: { text: 'Live', className: 'text-emerald-700' },
  waiting: { text: 'Waiting', className: 'text-amber-700' },
  // Take 2 (Dec 11): "Not changed" read as "not changed yet".
  not_changed: { text: 'Not used', className: 'text-slate-500' },
  // Dec 12, board take-back.
  taken_back: { text: 'Taken back', className: 'text-slate-500' },
}

/** A post some of which went on the site and some not (Dec 12). */
const PARTLY = { text: 'Partly live', className: 'text-amber-700' }
const wordsFor = (status: UpdateStatus | null) => (!status ? null : partlyLive(status) ? PARTLY : UPDATE_WORDS[status.state])

/** Live, Not used and Taken back can be taken off the list; Waiting
 *  can't (take 2). A post with a part still waiting stays until every
 *  part is decided (Dec 12, board take-back). */
const removable = (status: UpdateStatus | null) => !!status && status.state !== 'waiting' && !status.parts?.some((p) => p.state === 'waiting')

/** The listings a decided one was about. */
const decidedNames = (status: UpdateStatus | null) => (status?.state === 'live' || status?.state === 'not_changed' ? (status.names ?? []) : [])

/** What a row is called (take 2): a post once read is named after the
 *  listing it changed ("Shalom Bakery and 1 more", "Post · Dec 10"); one
 *  still waiting is "Your post", its first words under it. A post sent from
 *  a listing kept that listing's name when it was sent. */
export function updateTitle(update: YourUpdate, status: UpdateStatus | null, day: string): { title: string; sub: string; post: boolean } {
  if (update.kind !== 'message') return { title: update.name, sub: `${update.what} · ${day}`, post: false }
  const names = decidedNames(status)
  if (names.length > 0) return { title: names.length > 1 ? `${names[0]} and ${names.length - 1} more` : names[0], sub: `${update.what} · ${day}`, post: true }
  const text = update.sent?.text
  // Its first words, unless it was sent from a listing and kept that name.
  if (text && !postName(text).startsWith(update.name.replace(/…$/, ''))) return { title: update.name, sub: `${update.what} · ${day}`, post: true }
  if (update.what === 'Photo' && !text) return { title: 'Your photo', sub: day, post: true }
  // Short enough that the date still shows on a phone.
  const words = (text ?? update.name).replace(/…$/, '').trim()
  const quote = words.length > 26 ? `${words.slice(0, 26).replace(/[\s,.;:]+\S*$/, '').trimEnd()}…` : words
  return { title: 'Your post', sub: `“${quote}” · ${day}`, post: true }
}

const dayIn = (timezone: string, at: number | string) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: timezone }).format(new Date(at))

/** One update this phone sent (board S4c, take 2): what it's about, what
 *  it was and when, and where it stands. Tapping it opens what was sent.
 *  A blue dot when it went live since You was last opened here. Live and
 *  Not used ones come off with a swipe on a phone, or the × in the
 *  corner on a computer (always showing, not on hover). */
function UpdateRow({ update, status, since, timezone, onOpen, onRemove }: { update: YourUpdate; status: UpdateStatus | null; since: number | null; timezone: string; onOpen: () => void; onRemove: () => void }) {
  const isMobile = useIsMobile()
  const words = wordsFor(status)
  const isNew = status?.state === 'live' && Date.parse(status.at) > (since ?? 0)
  const { title, sub } = updateTitle(update, status, dayIn(timezone, update.at))
  const canRemove = removable(status)
  return (
    <div className={`${ROW} relative`} data-testid="you-update">
      <SwipeRow
        rowId={`update:${update.id}`}
        enabled={isMobile && canRemove}
        actions={[{ id: 'remove', label: 'Remove', ariaLabel: `Remove ${title}`, active: false, onSelect: onRemove }]}
        className="bg-white"
        contentClassName="relative flex items-center bg-white touch-pan-y desktop:group-hover:bg-slate-50"
      >
        <button type="button" onClick={onOpen} data-testid="you-update-open" className={`${ROW_LINK} cursor-pointer text-left`}>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="truncate text-[0.96875rem] font-bold text-ink">{title}</span>
              {isNew && <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-primary" data-testid="you-update-dot" />}
            </span>
            <span className="mt-0.5 block truncate text-[0.84375rem] text-slate-600">{sub}</span>
          </span>
          {words && (
            <span className={`shrink-0 text-[0.84375rem] font-bold ${words.className}`} data-testid="you-update-state">
              {words.text}
            </span>
          )}
        </button>
      </SwipeRow>
      {canRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${title} from this list`}
          data-testid="you-update-remove"
          className="absolute right-1.5 top-1.5 hidden h-7 w-7 cursor-pointer items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 desktop:flex"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="h-3.5 w-3.5">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      )}
    </div>
  )
}

const SHEET_HEAD = 'mb-2 text-[1.0625rem] font-bold tracking-tight text-ink'

/** Label-and-value rows in a box, the new values lightly marked. */
function SentRows({ rows, testId }: { rows: { label: string; value: string }[]; testId: string }) {
  return (
    <div data-testid={testId} className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white px-4">
      {rows.map((r, i) => (
        <div key={i} className="py-3">
          {r.label && <div className="text-[0.8125rem] font-semibold text-slate-500">{r.label}</div>}
          <div className="mt-1 text-[1rem] text-ink">
            <span className="rounded-md bg-primary/10 px-1.5 py-0.5 [box-decoration-break:clone]">{r.value}</span>
          </div>
        </div>
      ))}
    </div>
  )
}

/** "What we read from it" (Dec 12, board take-back): a post read into
 *  several suggestions, one line each: the listing, what it changed, and
 *  where that part stands. A Live or Not used part opens its listing. */
function PostParts({ parts, onTakeBack, busy }: { parts: PartStatus[]; onTakeBack: (part: string) => void; busy: boolean }) {
  return (
    <section className="mt-5">
      <h3 className={SHEET_HEAD}>What we read from it</h3>
      <ul data-testid="you-update-parts" className="overflow-hidden divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white px-4">
        {parts.map((p, i) => {
          const words = UPDATE_WORDS[p.state]
          const body = (
            <>
              <span className="min-w-0 flex-1">
                <span className="block text-[0.96875rem] font-bold text-ink">{p.name}</span>
                {p.change && <span className="mt-0.5 block text-[0.9375rem] text-slate-600">{p.change}</span>}
                {p.state === 'waiting' && p.id && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onTakeBack(p.id!)}
                    data-testid="you-update-part-take-back"
                    className="mt-2 flex h-8 cursor-pointer items-center rounded-full border border-slate-300 px-3.5 text-[0.875rem] font-semibold text-ink hover:bg-slate-50 disabled:cursor-default disabled:opacity-60"
                  >
                    Take back
                  </button>
                )}
              </span>
              <span className={`flex shrink-0 items-center gap-1 text-[0.84375rem] font-bold ${words.className}`} data-testid="you-update-part-state">
                {words.text}
                {p.href && (
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 text-slate-400">
                    <path d="m9 6 6 6-6 6" />
                  </svg>
                )}
              </span>
            </>
          )
          return (
            <li key={i} data-testid="you-update-part">
              {p.href && p.state !== 'waiting' ? (
                <Link href={p.href} prefetch={false} className="-mx-4 flex items-start gap-3 px-4 py-3 hover:bg-slate-50">
                  {body}
                </Link>
              ) : (
                <div className="flex items-start gap-3 py-3">{body}</div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** "What you sent" (take 2, Dec 11): what it was and where it stands,
 *  what was sent as it was kept on this phone, and for a post what went
 *  on the site. "See the listing" while there is one; Remove on Live and
 *  Not used. A sheet on a phone, a window on a computer. */
function UpdateSheet({
  update,
  status,
  timezone,
  onClose,
  onRemove,
  onTakeBack,
  takingBack,
}: {
  update: YourUpdate | null
  status: UpdateStatus | null
  timezone: string
  onClose: () => void
  onRemove: (u: YourUpdate) => void
  onTakeBack: (target: TakeBackTarget) => void
  takingBack: boolean
}) {
  const isMobile = useIsMobile()
  const now = useNow()
  // Kept while closing, so the sheet doesn't empty as it slides away.
  const [shown, setShown] = useState<{ update: YourUpdate; status: UpdateStatus | null } | null>(null)
  if (update && (shown?.update !== update || shown.status !== status)) setShown({ update, status })
  const u = update ?? shown?.update ?? null
  const st = update ? status : (shown?.status ?? null)
  if (!u) return null
  const sentDay = dayIn(timezone, u.at)
  const { title, post } = updateTitle(u, st, sentDay)
  const today = now === null ? null : dayIn(timezone, now)
  const words = wordsFor(st)
  const parts = post && st?.parts && st.parts.length > 1 ? st.parts : null
  const when = st?.state === 'live' && st.at && !partlyLive(st) ? ` ${dayIn(timezone, st.at) === today ? 'today' : dayIn(timezone, st.at)}` : ''
  const href = (st?.state === 'live' || st?.state === 'not_changed') && !parts ? (st.href ?? null) : null
  const names = decidedNames(st)
  // A suggestion, or a post shown as one: by its own id.
  const whole: TakeBackTarget = u.kind === 'message' ? { message: u.id } : { submission: u.id }
  const onSite = post && st?.state === 'live' && !parts ? (st.onSite ?? []) : []
  const lead = (
    <span data-testid="you-update-lead">
      {post ? 'Your post' : u.what}, sent {sentDay}
      {words && (
        <>
          {' · '}
          <span className={`font-bold ${words.className}`}>
            {words.text}
            {when}
          </span>
        </>
      )}
    </span>
  )
  const inside = (
    <div data-testid="you-update-sheet" className="pb-2">
      {(u.sent?.text || u.sent?.rows?.length) && (
        <section className="mt-1">
          <h3 className={SHEET_HEAD}>What you sent</h3>
          {u.sent?.text && <p className="whitespace-pre-line text-[1rem] leading-relaxed text-ink">{u.sent.text}</p>}
          {u.sent?.rows?.length ? <SentRows rows={u.sent.rows} testId="you-update-sent" /> : null}
        </section>
      )}
      {onSite.length > 0 && (
        <section className="mt-5">
          <h3 className={SHEET_HEAD}>On the site</h3>
          <SentRows rows={onSite.map((r) => (names.length === 1 && r.label ? { ...r, label: `${names[0]} · ${r.label}` } : r))} testId="you-update-onsite" />
        </section>
      )}
      {parts && <PostParts parts={parts} busy={takingBack} onTakeBack={(part) => onTakeBack({ message: u.id, part })} />}
      {st?.state === 'not_changed' && !parts && (
        <p className="mt-5 text-[0.9375rem] text-slate-600">A person looked at this{st.at ? ` on ${dayIn(timezone, st.at)}` : ''} and left the listing as it was.</p>
      )}
      {st?.state === 'waiting' && !parts && <p className="mt-5 text-[0.9375rem] text-slate-600">A person checks it before it shows.</p>}
      {st?.state === 'taken_back' && !parts && <p className="mt-5 text-[0.9375rem] text-slate-600">You took this back. Nobody will look at it.</p>}
      {st?.state === 'waiting' && !parts && (
        <button
          type="button"
          disabled={takingBack}
          onClick={() => onTakeBack(whole)}
          data-testid="you-update-take-back"
          className="mt-6 flex h-11 w-full cursor-pointer items-center justify-center rounded-full text-[0.9375rem] font-bold text-red-700 hover:bg-red-50 disabled:cursor-default disabled:opacity-60"
        >
          Take back
        </button>
      )}
      {href && (
        <Link href={href} prefetch={false} data-testid="you-update-see" className="mt-6 flex h-12 w-full items-center justify-center rounded-full bg-primary text-[1rem] font-bold text-white hover:bg-primary/90">
          {post && names.length === 1 ? `See ${names[0]}` : 'See the listing'}
        </Link>
      )}
      {removable(st) && (
        <button type="button" onClick={() => onRemove(u)} data-testid="you-update-sheet-remove" className={`${href ? 'mt-2' : 'mt-6'} flex h-11 w-full cursor-pointer items-center justify-center rounded-full text-[0.9375rem] font-bold text-red-700 hover:bg-red-50`}>
          Remove from this list
        </button>
      )}
    </div>
  )
  return isMobile ? (
    <MobileSheet isOpen={!!update} onClose={onClose} title={title} lead={lead} fit draggable>
      {inside}
    </MobileSheet>
  ) : (
    <ActionDialog isOpen={!!update} onClose={onClose} title={title} lead={lead}>
      {inside}
    </ActionDialog>
  )
}
