'use client'

import { replaceAddress } from '@/lib/replaceAddress'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { PHOTO_FIELD_KEY, hasBikurCholim, holdsListings, type CategoryConfig } from '@/lib/categories'
import { useLoadOnMount } from '@/lib/useLoadOnMount'
import { ADMIN_AREA_TAPPED } from '@/lib/adminNav'
import { adminBase } from '@/lib/adminNav'
import { useCommunitySlug } from '@/lib/communityContext'
import { stepCount, withoutSteps } from '@/lib/stepAddress'
import { filterPlaces, isPlaceShow, nameKey, placeCounts, placeLine, placeShows, sharedNames, streetOf, type AdminPlace, type DatedPage, type PlaceShow } from '@/lib/adminPlaces'
import { hostFieldsOf, whenFieldOf } from '@/lib/whenField'
import { dayInTimezone } from '@/lib/isoDay'
import { useCommunityTimezone } from '@/lib/communityContext'
import { placeWatches } from '@/lib/watchList'
import AddPlace from './AddPlace'
import AddWhat, { AddPlaces } from './AddWhat'
import { AdminEmpty, AdminMenu, SearchBox } from './AdminUI'
import { AddButton, AdminList, ListRow } from './AdminList'
import CategoryIcon from '@/components/CategoryIcon'
import { getCategoryColor } from '@/lib/categoryColor'
import { photoOnCard } from '@/lib/cardLines'
import { initialsOf } from '@/lib/listingRow'
import PlaceListing from './PlaceListing'
import { coverageOf, useWatchJobsAndReload } from './useWatchJobs'
import { moveBackTo, moveTo } from './useScreenHistory'
import { useAdminApi } from './useAdminApi'
import { knownPlaceAmong } from '@/lib/placeIdentity'
import { REFUAH_NAME, REFUAH_SITE } from '@/lib/refuahWatch'
import { saysCertifier } from '@/lib/placeListWatch'
import { listKey, ListsScreen, OneListHead, type ReadList } from './PlacesLists'
import type { EventsSourceLine } from '@/app/api/admin/watches/events/route'

// Places (page E, boards 4 to 6, approved Jan 2): every listing in one
// list, as the site draws its own, each with its picture, name and
// category. Find one by name, narrow by what's on the site and its
// category, open it to edit it on the spot (no suggest-then-approve),
// archive it, or bring an archived one back.
//
// Settings' Lists (/lists) is drawn here too, as a list opened is its
// places in these same rows.
//
// "Not checked" was a third filter until Jan 2: left off until the owner
// decides whose job a fact that nothing online gives is.

/** How many rows show before "Show all". */
const SHOWN = 50

type Data = { places: AdminPlace[]; categories: CategoryConfig[] }

/** The pill an address asks for: `?show=archived` (the old Archived tab
 *  lands there). */
function showFromAddress(): PlaceShow {
  const show = new URLSearchParams(window.location.search).get('show')
  return isPlaceShow(show) ? show : 'site'
}

/** The category an address narrows to: `?category=` (a category page's
 *  "N places" lands there). */
function categoryFromAddress(): string {
  return new URLSearchParams(window.location.search).get('category') ?? ''
}

/** What the filters have picked. */
type Choice = { show: PlaceShow; category: string }

/** The place open (`?place=`) or the category being added to (`?add=`):
 *  each a screen of its own, with its own address and entry, so Back,
 *  Forward and a reload land on it. */
function openFromAddress(): { place: string | null; add: string | null; byHand: boolean; picked: boolean; lists: string | null } {
  const params = new URLSearchParams(window.location.search)
  return { place: params.get('place'), add: params.get('add'), byHand: params.get('how') === 'hand', picked: params.get('from') === 'pick', lists: params.get('lists') ?? (atLists() ? '' : null) }
}

/** Settings' Lists, rather than Places. */
const atLists = () => window.location.pathname.endsWith('/lists')

const fromSetup = () => new URLSearchParams(window.location.search).has('setup')

/** This address with `place` or `add` (or neither: the list), the list's
 *  own choices kept and the steps of whatever was open dropped. `add: ''`
 *  is Add's box, and with `byHand` filling it in yourself; `picked`, a
 *  category chosen by hand, so those two screens' entries are under this
 *  one. */
function listHref(open: { place?: string; add?: string; byHand?: boolean; picked?: boolean; lists?: string } = {}): string {
  const url = new URL(withoutSteps(window.location.pathname, window.location.search), window.location.origin)
  url.searchParams.delete('place')
  url.searchParams.delete('add')
  url.searchParams.delete('from')
  url.searchParams.delete('how')
  url.searchParams.delete('lists')
  // One list (`/lists?lists=<its name>`) is a screen of its own; a place
  // opened from it keeps the list under it.
  if (open.lists) url.searchParams.set('lists', open.lists)
  if (open.place) url.searchParams.set('place', open.place)
  if (open.add !== undefined) url.searchParams.set('add', open.add)
  if (open.add === '' && open.byHand) url.searchParams.set('how', 'hand')
  if (open.add && open.picked) url.searchParams.set('from', 'pick')
  return url.pathname + url.search
}

/** Writes one of the list's choices into the address, so a reload or Back
 *  keeps it; `fallback` is the value that leaves it out. */
function setAddressParam(name: string, value: string, fallback: string) {
  const url = new URL(window.location.href)
  if (value === fallback) url.searchParams.delete(name)
  else url.searchParams.set(name, value)
  replaceAddress(url)
}

export default function PlacesList({ token }: { token: string }) {
  const api = useAdminApi(token)
  const community = useCommunitySlug()
  const router = useRouter()
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  // The places first: the jobs only colour the rows and fill the coverage.
  const { jobs, reload } = useWatchJobsAndReload(token, { ready: data !== null || error !== null })
  const [now] = useState(() => Date.now())
  const timezone = useCommunityTimezone()
  const coverage = useMemo(() => coverageOf(jobs), [jobs])
  const [show, setShow] = useState<PlaceShow>('site')
  const [category, setCategory] = useState('')
  const [query, setQuery] = useState('')
  // Lists ('') or one list (its name); null for neither.
  const [lists, setLists] = useState<string | null>(null)
  // The calendars read for events: lists too (PlacesLists).
  const [calendars, setCalendars] = useState<EventsSourceLine[]>([])
  const loadCalendars = useCallback(async () => {
    const got = await api.get<{ sources?: EventsSourceLine[] }>('/api/admin/watches/events').catch(() => null)
    if (got?.sources) setCalendars(got.sources.filter((c) => c.active))
  }, [api])
  const [all, setAll] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  // Adding: Add's screens (''), then the editor for a category.
  const [adding, setAdding] = useState<string | null>(null)
  // Filling it in yourself: which category it's for.
  const [byHand, setByHand] = useState(false)
  // Its category chosen by hand, whose two entries are under it.
  // State, not read from the address at render: the router writes the
  // address only once its move lands, after the screen has drawn.
  const [addPicked, setAddPicked] = useState(false)
  // Opened from set-up's Add places (`?setup=1`), whose Back returns there.
  const [inSetup, setInSetup] = useState(false)

  const load = useCallback(async () => {
    try {
      const next = await api.get<Data>('/api/admin/listings', 'Could not load the places.')
      // The pill and category the address names (the old Archived tab lands
      // on ?show=archived, a category page's count on ?category=); pick()
      // and the category menu keep the two in step after that.
      setShow(showFromAddress())
      setCategory(categoryFromAddress())
      const open = openFromAddress()
      setLists(open.lists)
      setOpenId(open.place)
      setAdding(open.add)
      setByHand(open.byHand)
      setAddPicked(open.picked)
      setInSetup(fromSetup())
      setData(next)
      void loadCalendars()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the places.')
    }
  }, [api, loadCalendars])
  useLoadOnMount(load)

  function pick(next: PlaceShow) {
    setShow(next)
    setAll(false)
    setAddressParam('show', next, 'site')
  }

  // A place or Add is an entry in the history, with its own address, so
  // swiping back from one lands on this list, not on the page before it
  // (the user, Oct 31), and Forward and a reload land on it again (Nov 9).
  useEffect(() => {
    const onPop = () => {
      const open = openFromAddress()
      setOpenId(open.place)
      setAdding(open.add)
      setByHand(open.byHand)
      setAddPicked(open.picked)
      setLists(open.lists)
    }
    const onTapped = () => {
      setOpenId(null)
      setAdding(null)
      setByHand(false)
      setLists(null)
    }
    window.addEventListener('popstate', onPop)
    window.addEventListener(ADMIN_AREA_TAPPED, onTapped)
    return () => {
      window.removeEventListener('popstate', onPop)
      window.removeEventListener(ADMIN_AREA_TAPPED, onTapped)
    }
  }, [])

  // Through Next's router, one move at a time (useScreenHistory.ts).
  function openPlace(id: string) {
    setOpenId(id)
    void moveTo(router, 'push', () => listHref({ place: id, ...(lists !== null ? { lists } : {}) }))
    window.scrollTo?.(0, 0)
  }

  /** One list, by its name: an entry of its own. */
  function openList(name: string) {
    setLists(name)
    setAll(false)
    void moveTo(router, 'push', () => listHref({ lists: name }))
    window.scrollTo?.(0, 0)
  }

  /** From one list back to Lists. */
  function closeList() {
    void moveBackTo(router, 1, () => listHref())
    setLists('')
    setAll(false)
    window.scrollTo?.(0, 0)
  }

  /** From Add's box to filling it in yourself, over the box's entry. */
  function fillIn() {
    setByHand(true)
    void moveTo(router, 'push', () => listHref({ add: '', byHand: true }))
    window.scrollTo?.(0, 0)
  }

  /** From there back to the box. */
  function backToBox() {
    void moveBackTo(router, 1, () => listHref({ add: '' }))
    setByHand(false)
    window.scrollTo?.(0, 0)
  }

  /** `picked`: chosen by hand, whose entries stay under it. */
  function startAdding(id: string, picked = false) {
    setAdding(id)
    setByHand(false)
    setAddPicked(picked)
    void moveTo(router, 'push', () => listHref({ add: id, picked }))
    window.scrollTo?.(0, 0)
  }

  /** From finding a place back to by hand's pages, over the entry. */
  function backToPicking() {
    void moveBackTo(
      router,
      () => 1 + stepCount(window.location.search),
      () => listHref({ add: '', byHand: true }),
    )
    setAdding('')
    setByHand(true)
    window.scrollTo?.(0, 0)
  }

  function close() {
    // Over any screens the place still has open (a save from an open row).
    void moveBackTo(
      router,
      () => {
        const open = openFromAddress()
        if (!open.place && open.add === null) return 0
        // Under a place picked by hand: Add's box and by hand's categories.
        return 1 + stepCount(window.location.search) + (open.add && open.picked ? 2 : 0) + (open.add === '' && open.byHand ? 1 : 0)
      },
      () => (fromSetup() ? `${adminBase(community)}/setup/places` : listHref(lists !== null ? { lists } : {})),
    )
    setOpenId(null)
    setAdding(null)
    setByHand(false)
    window.scrollTo?.(0, 0)
  }

  function changed() {
    close()
    void load()
  }

  if (error) return <p className="bg-red-50 border border-red-200 rounded-md p-3 text-sm text-red-700">{error}</p>
  if (!data) return <p className="text-sm text-muted">Loading…</p>

  const categoriesById = new Map(data.categories.map((c) => [c.id, c]))
  const listingCategories = data.categories.filter(holdsListings)
  // Each listing opens alike, whatever its page has (tracker 110).
  const places = data.places

  if (adding) {
    const addTo = categoriesById.get(adding)!
    return <AddPlace category={addTo} listings={places.filter((p) => p.category === adding && p.status === 'approved').map((p) => p.listing)} token={token} onClose={changed} onBack={addPicked ? backToPicking : changed} />
  }
  if (adding === '' && byHand) {
    const counts = new Map<string, number>()
    for (const p of places) if (p.status === 'approved') counts.set(p.category, (counts.get(p.category) ?? 0) + 1)
    return <AddWhat categories={listingCategories} counts={counts} onPick={(id) => startAdding(id, true)} onBack={backToBox} />
  }
  if (adding === '') return <AddPlaces categories={listingCategories} token={token} onFillIn={fillIn} onBack={close} from={inSetup ? 'Set up' : lists !== null ? 'Lists' : undefined} />

  const opened = openId ? places.find((p) => p.id === openId) : undefined
  if (opened) return <PlaceListing key={opened.id} place={opened} category={categoriesById.get(opened.category)} token={token} jobs={jobs} reload={reload} now={now} onClose={close} onSaved={changed} />

  const choice: Choice = { show, category }
  /** The category picked, when it's a page of dated things (board N7). */
  const datedOf = (id: string): DatedPage | null => {
    const page = id ? categoriesById.get(id) : undefined
    const whenKey = page ? whenFieldOf(page) : null
    return page && whenKey ? { whenKey, hostKeys: hostFieldsOf(page), today: dayInTimezone(timezone, now) } : null
  }
  const dated = datedOf(category)
  /** The places a choice leaves. */
  const placesFor = (c: Choice) => filterPlaces(places, { show: c.show, category: c.category || undefined, query, dated: datedOf(c.category) })
  const counts = placeCounts(places, category || undefined, dated)
  // Category: only what the search and On the site leave something in,
  // with how many (the user, Nov 4), and the one picked even once it's
  // emptied.
  const besideCategory = filterPlaces(places, { show, query, dated: null })
  const inCategory = (id: string) => besideCategory.filter((p) => p.category === id).length
  // The lists being read (the nightly job's own, nightKinds' tracked), and
  // how many of the guide's places are on each.
  const watchSources = (id: string) => {
    const c = coverage?.get(id)
    return c ? placeWatches(c).sources : []
  }
  // On a list of places: those named on it, as it was last read.
  const onList = (name: string, rows?: ReadList['named']) => {
    if (rows) return places.filter((p) => p.status === 'approved' && knownPlaceAmong(p.listing, rows))
    const named = places.filter((p) => p.status === 'approved' && watchSources(p.id).some((k) => k.startsWith('list:') && listKey(k.slice(5)) === listKey(name)))
    // One with no reader of its own (placeListWatch.ts): the places that
    // say its certifier.
    return named.length ? named : places.filter((p) => p.status === 'approved' && saysCertifier(p.listing as unknown as Record<string, unknown>, categoriesById.get(p.category), name))
  }
  const readLists: ReadList[] = (jobs.runs?.kinds.find((k) => k.id === 'kosher')?.tracked ?? []).flatMap((t) => {
    if (!t.watch?.active) return []
    const { named } = t.watch
    const its = onList(t.name, named)
    // The page most of its places are on: a list is of one kind of place.
    const pages = new Map<string, number>()
    for (const p of its) pages.set(p.category, (pages.get(p.category) ?? 0) + 1)
    const page = [...pages].sort((a, b) => b[1] - a[1])[0]?.[0]
    return [{ id: t.watch.id, name: t.name, url: t.watch.url, status: t.status, bad: t.bad, places: its.length, ...(page ? { page: pages.size > 1 && named ? 'Several categories' : categoriesById.get(page)?.pluralLabel } : {}), ...(named ? { named } : {}), noPage: t.watch.noPage, tooFar: t.watch.tooFar, notFound: t.watch.notFound, notToGo: t.watch.notToGo, notLooked: t.watch.notLooked, lapsed: t.watch.lapsed, together: t.watch.together, lost: t.watch.lost }]
  })
  // Refuah: on a page with a bikur cholim field, its hospitals matched to
  // one of Refuah's. Not said where that job is off: it isn't read then.
  const helpPage = jobs.hospitals && jobs.runs && !jobs.runs.off?.includes('hospitals') ? data.categories.find((c) => c.active !== false && hasBikurCholim(c)) : undefined
  if (helpPage) {
    const ours = jobs.hospitals!.filter((h) => h.watch?.active).map((h) => h.id)
    readLists.push({ id: 'refuah', name: REFUAH_NAME, url: REFUAH_SITE, status: '', bad: false, places: ours.length, page: helpPage.pluralLabel, ours })
  }
  const eventsPage = data.categories.some((c) => whenFieldOf(c))
  for (const c of eventsPage ? calendars : []) readLists.push({ id: c.id, name: c.label, url: c.url, status: c.lastError ?? '', bad: !!c.lastError, places: 0, events: true })
  readLists.sort((a, b) => a.name.localeCompare(b.name))
  const reloadLists = async () => {
    await Promise.all([reload(), loadCalendars()])
  }
  const oneList = lists ? readLists.find((l) => l.name === lists) : undefined
  const openAdd = () => {
    setAdding('')
    void moveTo(router, 'push', () => listHref({ add: '', ...(lists ? { lists } : {}) }))
    window.scrollTo?.(0, 0)
  }
  if (lists !== null && !oneList) return <ListsScreen lists={readLists} onOpen={openList} onAdd={openAdd} settings={`${adminBase(community)}/settings`} />

  const rows = oneList?.events ? [] : oneList ? (oneList.ours ? places.filter((p) => p.status === 'approved' && oneList.ours!.includes(p.id)) : onList(oneList.name, oneList.named)).sort((a, b) => a.name.localeCompare(b.name)) : placesFor(choice)
  function chooseCategory(v: string) {
    setAll(false)
    setCategory(v)
    // Past is only a page of dated things' (board N7).
    if (show === 'past' && !datedOf(v)) pick('site')
    setAddressParam('category', v, '')
  }
  // Every place, not just the ones showing: a name another place has
  // says its street even when the other is filtered out.
  const shared = sharedNames(places)
  // Its category, and what else there is to say of it: its street where
  // another place has its name, its day on a page of dated things.
  const lineOf = (p: AdminPlace) => {
    const own = placeLine(p, shared.has(nameKey(p.name)), dated)
    const warn = p.status === 'approved' && !p.hasAddress
    const cat = categoriesById.get(p.category)?.label
    return (
      <>
        {cat}
        {cat && own ? ' · ' : ''}
        {own && <span className={warn ? 'text-amber-800' : ''}>{own}</span>}
      </>
    )
  }
  const pictureOf = (p: AdminPlace) => {
    const c = categoriesById.get(p.category)
    const photo = c && photoOnCard(c.detailFields) ? p.listing[PHOTO_FIELD_KEY] : undefined
    return <CategoryIcon icon={c?.icon ?? ''} categoryId={p.category} iconImageUrl={typeof photo === 'string' ? photo : undefined} initials={initialsOf(p.name)} shape="square" color={getCategoryColor(data.categories, p.category)} className="h-13 w-13 text-xl" sizePx={52} />
  }
  const labelOf = (p: AdminPlace) => {
    const street = shared.has(nameKey(p.name)) && p.hasAddress ? streetOf(p.listing.address) : ''
    return street ? `Open ${p.name}, ${street}` : `Open ${p.name}`
  }
  const shown = all ? rows : rows.slice(0, SHOWN)
  return (
    <div className="flex flex-col gap-4">
      {oneList && (
        <OneListHead
          list={oneList}
          api={api}
          onBack={(changed) => {
            closeList()
            if (changed) void reloadLists()
          }}
        />
      )}
      {!oneList && (
      <>
        <SearchBox
          value={query}
          onChange={(v) => {
            setQuery(v)
            setAll(false)
          }}
          label="Find a place by name"
        />
        <div className="flex items-center gap-2" data-testid="places-filters">
          <AdminMenu name="On the site" value={show} options={placeShows(dated).map((s) => ({ value: s.show, label: s.label, count: counts[s.show] }))} onChange={pick} />
          <AdminMenu
            name="Category"
            value={category}
            options={[{ value: '', label: 'All categories' }, ...listingCategories.filter((c) => c.id === category || inCategory(c.id) > 0).map((c) => ({ value: c.id, label: c.pluralLabel, count: inCategory(c.id) }))]}
            onChange={chooseCategory}
          />
          <span className="flex-1" />
          <AddButton label="Add a place" onClick={openAdd} />
        </div>
      </>
      )}

      {oneList?.events ? null : rows.length === 0 ? (
        <AdminEmpty>{oneList ? 'None of the guide’s places is on it.' : query || category ? 'No places match.' : show === 'site' ? 'No places yet.' : 'None.'}</AdminEmpty>
      ) : (
        <>
          <AdminList label="Places">
            {shown.map((p) => (
              <ListRow key={p.id} onClick={() => openPlace(p.id)} label={labelOf(p)} name={p.name} line={lineOf(p)} picture lead={pictureOf(p)} aside={p.hidden ? 'Hidden' : undefined} />
            ))}
          </AdminList>
          {rows.length > SHOWN && (
            <button type="button" aria-expanded={all} onClick={() => setAll((a) => !a)} className="min-h-11 cursor-pointer self-start text-[0.9375rem] font-semibold text-primary">
              {all ? 'Show fewer' : `Show all ${rows.length}`}
            </button>
          )}
        </>
      )}
    </div>
  )
}
