'use client'

import { isEruv } from '@/lib/eruv'
import { replaceAddress } from '@/lib/replaceAddress'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { holdsListings, type CategoryConfig } from '@/lib/categories'
import { useLoadOnMount } from '@/lib/useLoadOnMount'
import { ADMIN_AREA_TAPPED } from '@/lib/adminNav'
import { adminBase } from '@/lib/adminNav'
import { useCommunitySlug } from '@/lib/communityContext'
import { stepCount, withoutSteps } from '@/lib/stepAddress'
import { filterPlaces, isPlaceShow, nameKey, placeCounts, placeLine, placeShows, sharedNames, streetOf, type AdminPlace, type DatedPage, type PlaceShow } from '@/lib/adminPlaces'
import { hostFieldsOf, whenFieldOf } from '@/lib/whenField'
import { dayInTimezone } from '@/lib/isoDay'
import { useCommunityTimezone } from '@/lib/communityContext'
import { notCheckedLine } from '@/lib/fieldCoverage'
import { fitsPlaceWatch, placeWatches, type PlaceWatched, type WatchSourceKey } from '@/lib/watchList'
import { websiteWatchOf } from '@/lib/eruvJob'
import AddPlace from './AddPlace'
import AddWhat, { AddByGuide, AddChoice, type AddHow } from './AddWhat'
import { ADMIN_CARD, ADMIN_SEARCH, AdminEmpty, AdminMenu, AdminRow } from './AdminUI'
import { headingButton } from '@/components/resources/SortMenu'
import PlaceListing from './PlaceListing'
import { PlusIcon } from '@/components/icons'
import { useMeasuredIsMobile } from '@/lib/useIsMobile'
import { coverageOf, useWatchJobsAndReload } from './useWatchJobs'
import { moveBackTo, moveTo } from './useScreenHistory'
import { useAdminApi } from './useAdminApi'
import { FiltersButton, PlacesFiltersSheet, type PlacesMenu } from './PlacesFilters'
import { saysCertifier } from '@/lib/placeListWatch'
import { listKey, ListsRow, ListsScreen, OneListHead, type ReadList } from './PlacesLists'
import type { EventsSourceLine } from '@/app/api/admin/watches/events/route'

// Places (the admin redesign's step 3, board 5): every listing in one list.
// Find one by name, narrow by what's on the site, its category and "Not
// checked" (on a phone, in a Filters sheet), open it to edit it on the spot
// (no suggest-then-approve), archive it, or bring an archived one back.
//
// Until Dec 24 it had two more menus, Watch and Source (boards L0 to L6;
// the user: "do we want watches and source anymore? does an admin think
// like that"). What an admin asks about upkeep is one thing, whether
// anything isn't checked, so that is the one filter left; and the lists
// added to the site are a row at the top (PlacesLists), each with its
// places.


/** How many rows show before "Show all". */
/** Too narrow for the four menus and Add on one row, which then share it
 *  as Filters and Add (board l06): the sidebar and the menus need about
 *  1024px. A phone's short side counts, as desktop: does. */
const NARROW = '(max-width: 1023px), (max-height: 639px)'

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

/** Whether the address asks for the places nothing checks: `?watch=nothing`
 *  (the name it had as the Watch menu's choice, so old links land). */
function uncheckedFromAddress(): boolean {
  return new URLSearchParams(window.location.search).get('watch') === 'nothing'
}

/** What the filters have picked. `watch`: 'nothing' for Not checked. */
type Choice = { show: PlaceShow; category: string; watch: 'any' | 'nothing' }
const ANY: Choice = { show: 'site', category: '', watch: 'any' }

/** The place open (`?place=`) or the category being added to (`?add=`):
 *  each a screen of its own, with its own address and entry, so Back,
 *  Forward and a reload land on it. */
function openFromAddress(): { place: string | null; add: string | null; how: AddHow | null; picked: boolean; lists: string | null } {
  const params = new URLSearchParams(window.location.search)
  const how = params.get('how')
  return { place: params.get('place'), add: params.get('add'), how: how === 'guide' || how === 'hand' ? how : null, picked: params.get('from') === 'pick', lists: params.get('lists') }
}

const fromSetup = () => new URLSearchParams(window.location.search).has('setup')

/** This address with `place` or `add` (or neither: the list), the list's
 *  own choices kept and the steps of whatever was open dropped. `add: ''`
 *  is Add's choice of two ways, and with `how` the way chosen (the
 *  guide's form, or by hand's pages); `picked`, a category chosen by
 *  hand, so those two screens' entries are under this one. */
function listHref(open: { place?: string; add?: string; how?: AddHow; picked?: boolean; lists?: string } = {}): string {
  const url = new URL(withoutSteps(window.location.pathname, window.location.search), window.location.origin)
  url.searchParams.delete('place')
  url.searchParams.delete('add')
  url.searchParams.delete('from')
  url.searchParams.delete('how')
  url.searchParams.delete('lists')
  // Lists (`?lists=`) and one list (`?lists=<its name>`) are screens of
  // their own; a place opened from a list keeps the list under it.
  if (open.lists !== undefined) url.searchParams.set('lists', open.lists)
  if (open.place) url.searchParams.set('place', open.place)
  if (open.add !== undefined) url.searchParams.set('add', open.add)
  if (open.add === '' && open.how) url.searchParams.set('how', open.how)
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
  // Add: at the end of the filters' row, after the four menus while
  // there's room, else after Filters (board l06). Nothing till the window's
  // measured, so a phone never paints the computer's.
  const narrow = useMeasuredIsMobile(NARROW)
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
  const [watch, setWatch] = useState<Choice['watch']>('any')
  // Lists ('') or one list (its name); null for neither.
  const [lists, setLists] = useState<string | null>(null)
  // The calendars read for events: lists too (PlacesLists).
  const [calendars, setCalendars] = useState<EventsSourceLine[]>([])
  const loadCalendars = useCallback(async () => {
    const got = await api.get<{ sources?: EventsSourceLine[] }>('/api/admin/watches/events').catch(() => null)
    if (got?.sources) setCalendars(got.sources.filter((c) => c.active))
  }, [api])
  const [sheet, setSheet] = useState(false)
  const [all, setAll] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  // Adding: Add's screens (''), then the editor for a category.
  const [adding, setAdding] = useState<string | null>(null)
  // Which way, once chosen: the guide's form, or by hand's pages.
  const [addHow, setAddHow] = useState<AddHow | null>(null)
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
      setWatch(uncheckedFromAddress() ? 'nothing' : 'any')
      const open = openFromAddress()
      setLists(open.lists)
      setOpenId(open.place)
      setAdding(open.add)
      setAddHow(open.how)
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
      setAddHow(open.how)
      setAddPicked(open.picked)
      setLists(open.lists)
    }
    const onTapped = () => {
      setOpenId(null)
      setAdding(null)
      setAddHow(null)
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

  /** Lists (''), or one list by its name: each an entry of its own. */
  function openLists(name: string) {
    setLists(name)
    setAll(false)
    void moveTo(router, 'push', () => listHref({ lists: name }))
    window.scrollTo?.(0, 0)
  }

  /** From one list back to Lists, or from Lists back to Places. */
  function closeLists() {
    const to = lists ? '' : null
    void moveBackTo(router, 1, () => listHref(to === null ? {} : { lists: to }))
    setLists(to)
    setAll(false)
    window.scrollTo?.(0, 0)
  }

  /** One of Add's two ways, over the choice's entry. */
  function pickHow(how: AddHow) {
    setAddHow(how)
    void moveTo(router, 'push', () => listHref({ add: '', how }))
    window.scrollTo?.(0, 0)
  }

  /** From a way back to the choice. */
  function backToChoice() {
    void moveBackTo(router, 1, () => listHref({ add: '' }))
    setAddHow(null)
    window.scrollTo?.(0, 0)
  }

  /** `picked`: chosen by hand, whose entries stay under it. */
  function startAdding(id: string, picked = false) {
    setAdding(id)
    setAddHow(null)
    setAddPicked(picked)
    void moveTo(router, 'push', () => listHref({ add: id, picked }))
    window.scrollTo?.(0, 0)
  }

  /** From finding a place back to by hand's pages, over the entry. */
  function backToPicking() {
    void moveBackTo(
      router,
      () => 1 + stepCount(window.location.search),
      () => listHref({ add: '', how: 'hand' }),
    )
    setAdding('')
    setAddHow('hand')
    window.scrollTo?.(0, 0)
  }

  function close() {
    // Over any screens the place still has open (a save from an open row).
    void moveBackTo(
      router,
      () => {
        const open = openFromAddress()
        if (!open.place && open.add === null) return 0
        // Under a place picked by hand: the choice and by hand's pages.
        return 1 + stepCount(window.location.search) + (open.add && open.picked ? 2 : 0) + (open.add === '' && open.how ? 1 : 0)
      },
      () => (fromSetup() ? `${adminBase(community)}/setup/places` : listHref(lists !== null ? { lists } : {})),
    )
    setOpenId(null)
    setAdding(null)
    setAddHow(null)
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
  // Each listing opens alike, whatever its page has (tracker 110). The
  // ones with a Status or Map filled in are the Eruvs job's too.
  const places = data.places
  const eruvs = jobs.eruvim?.eruvim ?? []

  if (adding) {
    const addTo = categoriesById.get(adding)!
    return <AddPlace category={addTo} listings={places.filter((p) => p.category === adding && p.status === 'approved').map((p) => p.listing)} token={token} onClose={changed} onBack={addPicked ? backToPicking : changed} />
  }
  if (adding === '' && addHow === 'guide') return <AddByGuide categories={listingCategories} onBack={backToChoice} token={token} />
  if (adding === '' && addHow === 'hand') {
    const counts = new Map<string, number>()
    for (const p of places) if (p.status === 'approved') counts.set(p.category, (counts.get(p.category) ?? 0) + 1)
    return <AddWhat categories={listingCategories} counts={counts} onPick={(id) => startAdding(id, true)} onBack={backToChoice} />
  }
  if (adding === '') return <AddChoice onPick={pickHow} onBack={close} from={inSetup ? 'Add places' : undefined} />

  const opened = openId ? places.find((p) => p.id === openId) : undefined
  if (opened) return <PlaceListing key={opened.id} place={opened} category={categoriesById.get(opened.category)} token={token} jobs={jobs} reload={reload} now={now} onClose={close} onSaved={changed} />

  // What checks each place, by the Watches jobs (watchList.ts). An eruv
  // is Eruv status and map's while its status page or map is read or its
  // status is emailed (Source: Email finds it beside the shuls whose emails
  // are read). Not checked is its coverage's, as every place's is.
  const off = jobs.runs?.off ?? []
  const eruvWatched = (id: string): PlaceWatched | undefined => {
    const e = eruvs.find((x) => isEruv(x, id))
    const c = coverage?.get(id)
    if (!e || !c) return undefined
    const on = !off.includes('eruvs')
    const sources: WatchSourceKey[] = []
    if (on && (e.statusUrl || websiteWatchOf(e, jobs.eruvim?.watches ?? [])?.active)) sources.push('website')
    if (on && e.statusEmail) sources.push('email')
    const read = c.fields.some((f) => f.by.includes('eruv') || f.by.includes('website'))
    return { jobs: read ? ['eruvs'] : [], sources: read ? sources : [], unchecked: c.notWatched.length > 0 }
  }
  const watchedOf = (p: AdminPlace): PlaceWatched | undefined => {
    // An eruv's is the Eruvs job's, by its status and map.
    const eruv = eruvWatched(p.id)
    if (eruv) return eruv
    const c = coverage?.get(p.id)
    if (!c) return undefined
    return { ...placeWatches(c), unchecked: c.notWatched.length > 0 }
  }
  const choice: Choice = { show, category, watch }
  /** The category picked, when it's a page of dated things (board N7). */
  const datedOf = (id: string): DatedPage | null => {
    const page = id ? categoriesById.get(id) : undefined
    const whenKey = page ? whenFieldOf(page) : null
    return page && whenKey ? { whenKey, hostKeys: hostFieldsOf(page), today: dayInTimezone(timezone, now) } : null
  }
  const dated = datedOf(category)
  /** The places a choice leaves, `leave` a menu not counted: each menu
   *  counts what the others and the search leave it. */
  const placesFor = (c: Choice, leave?: 'category' | 'watch') =>
    filterPlaces(places, { show: c.show, category: leave === 'category' ? undefined : c.category || undefined, query, dated: leave === 'category' ? null : datedOf(c.category) }).filter((p) =>
      fitsPlaceWatch(watchedOf(p), leave === 'watch' ? 'any' : c.watch, 'any'),
    )
  const menusFor = (c: Choice): (PlacesMenu & { line?: Record<string, string> })[] => {
    const counts = placeCounts(places, c.category || undefined, datedOf(c.category))
    // Category: only what the other filters and the search leave
    // something in, with how many (the user, Nov 4), and the one picked
    // even once it's emptied. Not checked: how many nothing checks.
    const besideCategory = placesFor(c, 'category')
    const inCategory = (id: string) => besideCategory.filter((p) => p.category === id).length
    const unchecked = placesFor(c, 'watch').filter((p) => fitsPlaceWatch(watchedOf(p), 'nothing', 'any')).length
    return [
      { key: 'show', name: 'On the site', value: c.show, options: placeShows(datedOf(c.category)).map((s) => ({ value: s.show, label: s.label, count: counts[s.show] })) },
      {
        key: 'category',
        name: 'Category',
        value: c.category,
        options: [{ value: '', label: 'All categories' }, ...listingCategories.filter((x) => x.id === c.category || inCategory(x.id) > 0).map((x) => ({ value: x.id, label: x.pluralLabel, count: inCategory(x.id) }))],
      },
      // A menu in the phone's sheet; a pill of its own on a computer.
      { key: 'watch', name: 'Checked', value: c.watch, options: [{ value: 'any', label: 'All places' }, { value: 'nothing', label: 'Not checked', count: unchecked }] },
    ]
  }
  const rowsFor = (c: Choice) => {
    const out = placesFor(c)
    // Nothing: its main thing first, then by name as they already are.
    if (c.watch === 'nothing') out.sort((a, b) => Number(!!coverage?.get(b.id)?.mainMissing) - Number(!!coverage?.get(a.id)?.mainMissing))
    return out
  }
  // The lists being read (the nightly job's own, nightKinds' tracked), and
  // how many of the guide's places are on each.
  const onList = (name: string) => {
    const named = places.filter((p) => p.status === 'approved' && watchedOf(p)?.sources.some((k) => k.startsWith('list:') && listKey(k.slice(5)) === listKey(name)))
    // One with no reader of its own (placeListWatch.ts): the places that
    // say its certifier.
    return named.length ? named : places.filter((p) => p.status === 'approved' && saysCertifier(p.listing as unknown as Record<string, unknown>, categoriesById.get(p.category), name))
  }
  const readLists: ReadList[] = (jobs.runs?.kinds.find((k) => k.id === 'kosher')?.tracked ?? []).flatMap((t) => {
    if (!t.watch?.active) return []
    const its = onList(t.name)
    // The page most of its places are on: a list is of one kind of place.
    const pages = new Map<string, number>()
    for (const p of its) pages.set(p.category, (pages.get(p.category) ?? 0) + 1)
    const page = [...pages].sort((a, b) => b[1] - a[1])[0]?.[0]
    return [{ id: t.watch.id, name: t.name, url: t.watch.url, status: t.status, bad: t.bad, places: its.length, ...(page ? { page: categoriesById.get(page)?.pluralLabel } : {}), notFound: t.watch.notFound, notToGo: t.watch.notToGo, notLooked: t.watch.notLooked, lapsed: t.watch.lapsed, together: t.watch.together, lost: t.watch.lost }]
  })
  const eventsPage = data.categories.some((c) => whenFieldOf(c))
  for (const c of eventsPage ? calendars : []) readLists.push({ id: c.id, name: c.label, url: c.url, status: c.lastError ?? '', bad: !!c.lastError, places: 0, events: true })
  readLists.sort((a, b) => a.name.localeCompare(b.name))
  const reloadLists = async () => {
    await Promise.all([reload(), loadCalendars()])
  }
  const oneList = lists ? readLists.find((l) => l.name === lists) : undefined
  if (lists === '' || (lists && !oneList)) return <ListsScreen lists={readLists} onOpen={openLists} onBack={closeLists} />

  const rows = oneList?.events ? [] : oneList ? onList(oneList.name).sort((a, b) => a.name.localeCompare(b.name)) : rowsFor(choice)
  const menus = menusFor(choice)
  const narrowing = (Object.keys(ANY) as (keyof Choice)[]).filter((k) => choice[k] !== ANY[k]).length
  /** Sets one menu's choice, and the address with it. */
  function choose(key: string, v: string) {
    setAll(false)
    if (key === 'show') return pick(v as PlaceShow)
    if (key === 'category') {
      setCategory(v)
      // Past is only a page of dated things' (board N7).
      if (show === 'past' && !datedOf(v)) pick('site')
    }
    if (key === 'watch') setWatch(v === 'nothing' ? 'nothing' : 'any')
    setAddressParam(key, v, key === 'category' ? '' : 'any')
  }
  // Every place, not just the ones showing: a name another place has
  // says its street even when the other is filtered out.
  const shared = sharedNames(places)
  const lineOf = (p: AdminPlace) => {
    const c = coverage?.get(p.id)
    if (watch === 'nothing' && c) return <span className="text-amber-800">{notCheckedLine(c)}</span>
    const own = placeLine(p, shared.has(nameKey(p.name)), dated)
    const warn = p.status === 'approved' && !p.hasAddress
    // Which watch checks it isn't said on its row since Dec 24.
    return own ? <span className={warn ? 'text-amber-800' : ''}>{own}</span> : undefined
  }
  // A hidden place's pill takes the category's spot at the right, and the
  // category goes under the name (board S4).
  const hiddenLine = (p: AdminPlace) => {
    const line = lineOf(p)
    const cat = categoriesById.get(p.category)?.label
    return cat && line ? <>{cat} · {line}</> : (cat ?? line)
  }
  const labelOf = (p: AdminPlace) => {
    const street = shared.has(nameKey(p.name)) && p.hasAddress ? streetOf(p.listing.address) : ''
    return street ? `Open ${p.name}, ${street}` : `Open ${p.name}`
  }
  const shown = all ? rows : rows.slice(0, SHOWN)
  const add = () => {
    // A category picked above is the one it's added to.
    if (category && listingCategories.some((c) => c.id === category)) startAdding(category)
    else {
      setAdding('')
      void moveTo(router, 'push', () => listHref({ add: '' }))
      window.scrollTo?.(0, 0)
    }
  }
  return (
    <div className="flex flex-col gap-4">
      {oneList && (
        <OneListHead
          list={oneList}
          api={api}
          onBack={(changed) => {
            closeLists()
            if (changed) void reloadLists()
          }}
        />
      )}
      {!oneList && (
      <>
      <label className={ADMIN_SEARCH}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className="shrink-0 text-primary">
          <circle cx="7" cy="7" r="4.5" />
          <path d="M10.5 10.5L14 14" />
        </svg>
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setAll(false)
          }}
          placeholder="Find a place by name"
          aria-label="Find a place by name"
          className="min-w-0 flex-1 border-0 bg-transparent outline-none"
        />
      </label>

      <div className="flex gap-2" data-testid="places-filters">
        {narrow === true ? (
          <FiltersButton narrowing={narrowing} onClick={() => setSheet(true)} />
        ) : (
          <>
            {menus
              .filter((m) => m.key !== 'watch')
              .map((m) => (
                <AdminMenu key={m.key} name={m.name} value={m.value} options={m.options} onChange={(v) => choose(m.key, v)} />
              ))}
            <button type="button" aria-pressed={watch === 'nothing'} disabled={!coverage} onClick={() => choose('watch', watch === 'nothing' ? 'any' : 'nothing')} className={`${headingButton(watch === 'nothing')} disabled:opacity-50`}>
              Not checked
            </button>
          </>
        )}
        {adding === null && narrow !== undefined && (
          <button
            type="button"
            onClick={add}
            aria-label="Add a place"
            className={`${headingButton(true)} ml-auto !pl-2.5 hover:bg-primary-dark active:scale-95`}
          >
            <PlusIcon className="h-4 w-4 shrink-0" />
            Add
          </button>
        )}
      </div>
      {sheet && (
        <PlacesFiltersSheet
          start={choice}
          menus={(c) => menusFor(c as Choice)}
          count={(c) => rowsFor(c as Choice).length}
          onClose={() => setSheet(false)}
          onShow={(c) => {
            for (const key of Object.keys(ANY) as (keyof Choice)[]) if (c[key] !== choice[key]) choose(key, c[key])
            setSheet(false)
          }}
        />
      )}
      {readLists.length > 0 && show === 'site' && !query && !category && watch === 'any' && <ListsRow lists={readLists} onOpen={() => openLists('')} />}
      </>
      )}

      {!oneList?.events && (
        <p className="-mb-2 m-0 text-sm font-semibold text-slate-600">
          {rows.length} {rows.length === 1 ? 'place' : 'places'}
        </p>
      )}

      {oneList?.events ? null : rows.length === 0 ? (
        <AdminEmpty>{oneList ? 'None of the guide’s places is on it.' : query || category || watch !== 'any' ? 'No places match.' : show === 'site' ? 'No places yet.' : 'Nothing to do.'}</AdminEmpty>
      ) : (
        <section aria-label="Places" className={ADMIN_CARD}>
          {shown.map((p) => (
            <AdminRow
              key={p.id}
              onClick={() => openPlace(p.id)}
              label={labelOf(p)}
              name={p.name}
              line={p.hidden ? hiddenLine(p) : lineOf(p)}
              aside={p.hidden ? <HiddenPill /> : categoriesById.get(p.category)?.label}
            />
          ))}
          <div className="flex items-center gap-3 px-4 py-3 text-[0.84375rem] text-slate-600">
            <span className="flex-1">
              {shown.length} of {rows.length}
            </span>
            {rows.length > SHOWN && (
              <button type="button" aria-expanded={all} onClick={() => setAll((a) => !a)} className="min-h-11 font-semibold text-primary cursor-pointer">
                {all ? 'Show fewer' : 'Show all'}
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  )
}

function HiddenPill() {
  return <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">Hidden</span>
}
