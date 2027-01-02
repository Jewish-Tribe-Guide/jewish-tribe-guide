'use client'

import { useEffect, useSyncExternalStore } from 'react'
import type { EnrichedSubmission } from '@/types'
import { parseOkJson } from './fetchJson'
import { adminApi, onAdminWrite, type AdminApi } from './adminApi'
import { unmatchedPlaces, type TodoResponse, type TodoUnmatched } from './todo'
import { todoPlaceCount } from './todoPlaces'
import { setupLeft, type SetupState } from './setup'
import type { NewsletterOffer } from './newsletterOffer'
import type { SenderCard, SenderPlace } from './newsletterSenders'
import { loadDishes, loadJobs, MENU_READING_POLL_MS, type Jobs } from '@/components/admin/useWatchJobs'
import { menusReading, READING_GIVES_UP_MS } from './watchJobs'
import { notBeingRead, waitingNotQueued, type TodoNotRead, type TodoWaiting } from '@/components/admin/todoWaiting'

// What To do holds, loaded once and shared: the To do page shows it and
// the nav counts it, from the same copy, so a decision taken on the page
// changes the count at once. The page loads it afresh when it opens; the
// nav only loads it when nothing has yet.

export type TodoData = {
  submissions: EnrichedSubmission[]
  responses: TodoResponse[]
  /** Places waiting to be found on Google, or said not to be on it. */
  unmatched: TodoUnmatched[]
  /** What a job read that waits on a decision but isn't in the queue: a
   *  closure, a check against Google, a menu. Loaded after the rest. */
  waiting?: TodoWaiting[]
  /** A source that has stopped being read. Loaded with `waiting`. */
  notRead?: TodoNotRead[]
  /** Every job's reading, for a place's screen: its sources and their
   *  fixes. Loaded with `waiting`. */
  jobs?: Jobs
  /** New newsletters waiting to be said whose they are (boards N1–N3),
   *  and the places a card's picker offers. */
  senders?: SenderCard[]
  senderPlaces?: SenderPlace[]
  /** Places with a newsletter to sign up for, and the address to do it with. */
  offers?: NewsletterOffer[]
  signUpWith?: string | null
  /** What the setup checklist ticks off; null if it couldn't be read, so
   *  no checklist shows rather than a wrong one. */
  setup: SetupState | null
}

type State = { key: string; data: TodoData | null; error: string | null }

let state: State = { key: '', data: null, error: null }
let inFlight: { key: string; promise: Promise<void> } | null = null
const listeners = new Set<() => void>()

function set(next: State) {
  state = next
  for (const l of listeners) l()
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

async function get<T>(api: AdminApi, path: string, failure: string): Promise<T> {
  const res = await api.fetch(path)
  if (res.status === 401) throw new Unauthorized()
  return parseOkJson<T>(res, failure)
}

class Unauthorized extends Error {}

async function load(key: string, token: string, community: string, email: string | undefined) {
  const api = adminApi(token, community)
  const [subs, responses, setup, google, newsletters] = await Promise.allSettled([
    get<{ submissions: EnrichedSubmission[] }>(api, '/api/admin/submissions', 'Failed to load.'),
    get<{ responses: TodoResponse[] }>(api, '/api/admin/responses?new=1', 'Failed to load the responses.'),
    get<{ setup: SetupState }>(api, '/api/admin/setup', 'Failed to load the setup.'),
    get<{ places: Parameters<typeof unmatchedPlaces>[0] }>(api, '/api/admin/watches/google', 'Failed to load Google’s places.'),
    get<{ senders?: SenderCard[]; places?: SenderPlace[]; offers?: NewsletterOffer[]; signUpWith?: string | null }>(api, '/api/admin/watches/newsletters', 'Failed to load the newsletters.'),
  ])
  if (state.key !== key) return
  if (subs.status === 'rejected') {
    const error =
      subs.reason instanceof Unauthorized
        ? `Signed in as ${email}, but this account is not an authorized admin.`
        : subs.reason instanceof Error
          ? subs.reason.message
          : 'Something went wrong.'
    set({ key, data: { submissions: [], responses: [], unmatched: [], setup: null }, error })
    return
  }
  set({
    key,
    error: null,
    data: {
      submissions: subs.value.submissions,
      responses: (responses.status === 'fulfilled' && responses.value.responses) || [],
      unmatched: google.status === 'fulfilled' && google.value.places ? unmatchedPlaces(google.value.places) : [],
      setup: setup.status === 'fulfilled' ? setup.value.setup : null,
      senders: newsletters.status === 'fulfilled' ? (newsletters.value.senders ?? []) : state.data?.senders,
      senderPlaces: newsletters.status === 'fulfilled' ? (newsletters.value.places ?? []) : state.data?.senderPlaces,
      offers: newsletters.status === 'fulfilled' ? (newsletters.value.offers ?? []) : state.data?.offers,
      signUpWith: newsletters.status === 'fulfilled' ? newsletters.value.signUpWith : state.data?.signUpWith,
      // Kept until the jobs answer again, so the count doesn't dip meanwhile.
      waiting: state.data?.waiting,
      notRead: state.data?.notRead,
      jobs: state.data?.jobs,
    },
  })
  jobsLoad = loadWaiting(key, api)
}

let waitingLoads = 0
let jobsLoad: Promise<void> = Promise.resolve()

/** Every job's reading, after the rest so To do doesn't wait on them; what
 *  couldn't load just isn't counted. Only the latest load's answer is kept. */
async function loadWaiting(key: string, api: AdminApi) {
  const load = ++waitingLoads
  const jobs: Jobs = {}
  await loadJobs(api, (k, v) => void (jobs[k] = v), (k) => void (jobs[k] = null))
  if (state.key === key && load === waitingLoads) {
    withJobs(jobs)
    pollMenus(key, api, load)
  }
}

function withJobs(jobs: Jobs) {
  updateTodo((d) => ({ ...d, waiting: waitingNotQueued(jobs, Date.now()), notRead: notBeingRead(jobs, Date.now()), jobs }))
}

/** A menu being read (given just now, read after the reply): the food
 *  places asked for again until it's in, so its reading turns up on To do
 *  without a reload. Stops when another load starts. */
function pollMenus(key: string, api: AdminApi, load: number, tries = 0) {
  // A read that never finishes says so once it's older than any read can
  // run (menuReadingStore); asking stops then too, not before (Nov 4).
  if (!menusReading(state.data?.jobs?.dishes) || tries * MENU_READING_POLL_MS > READING_GIVES_UP_MS) return
  setTimeout(async () => {
    if (state.key !== key || load !== waitingLoads) return
    const dishes = await loadDishes(api)
    if (state.key !== key || load !== waitingLoads || !state.data?.jobs) return
    if (dishes) withJobs({ ...state.data.jobs, dishes })
    pollMenus(key, api, load, tries + 1)
  }, MENU_READING_POLL_MS)
}

/** Loads To do (again, with `fresh`), sharing a load already under way. */
export function loadTodo(token: string, community: string, email?: string, fresh = false): Promise<void> {
  const key = `${community}|${token}`
  if (inFlight?.key === key) return inFlight.promise
  if (!fresh && state.key === key && state.data) return Promise.resolve()
  if (state.key !== key) set({ key, data: null, error: null })
  const promise = load(key, token, community, email).finally(() => {
    if (inFlight?.promise === promise) inFlight = null
  })
  inFlight = { key, promise }
  return promise
}

/** Loads To do again, the jobs' readings too, after a fix on a place's
 *  screen: what it fixed is gone once this resolves, what it didn't is
 *  still there, dated afresh. */
export async function reloadTodo(token: string, community: string, email?: string) {
  await loadTodo(token, community, email, true)
  await jobsLoad
}

// A save elsewhere in the admin can tick off a setup step (a logo on Home
// page, a second admin on Team, a category's first place), and the nav's
// count takes those in; it used to change only once To do was opened again
// (Nov 22). Only the setup is read again, one small request, once the
// saves have stopped for a moment.
export const SETUP_RECHECK_MS = 800
let setupRecheck: ReturnType<typeof setTimeout> | null = null

onAdminWrite((community, token) => {
  if (!state.data || !state.key.startsWith(`${community}|`)) return
  if (setupRecheck) clearTimeout(setupRecheck)
  setupRecheck = setTimeout(() => {
    setupRecheck = null
    void rereadSetup(token)
  }, SETUP_RECHECK_MS)
})

/** Reads only the setup again, for the community To do has loaded. */
export async function rereadSetup(token = state.key.slice(state.key.indexOf('|') + 1)) {
  const key = state.key
  if (!state.data) return
  try {
    const { setup } = await get<{ setup: SetupState }>(adminApi(token, key.slice(0, key.indexOf('|'))), '/api/admin/setup', 'Failed to load the setup.')
    if (state.key === key) updateTodo((d) => ({ ...d, setup }))
  } catch {
    // It stays as it was; To do reads it again when it opens.
  }
}

/** Changes the loaded copy after a decision, so the page and the count
 *  follow it without loading again. */
export function updateTodo(change: (d: TodoData) => TodoData) {
  if (state.data) set({ ...state, data: change(state.data) })
}

export function useTodo(token: string, community: string, email?: string, fresh = false) {
  const key = `${community}|${token}`
  useEffect(() => {
    void loadTodo(token, community, email, fresh)
  }, [token, community, email, fresh])
  const s = useSyncExternalStore(subscribe, () => state, () => state)
  return s.key === key ? s : { key, data: null, error: null }
}

/** The one number in the nav: the places To do lists, setup steps left
 *  included, or null until loaded. */
export function useTodoCount(token: string, community: string): number | null {
  const { data } = useTodo(token, community)
  return data ? todoPlaceCount(data) + setupLeft(data.setup) : null
}

/** For tests: forget what was loaded. */
export function resetTodo() {
  state = { key: '', data: null, error: null }
  inFlight = null
  if (setupRecheck) clearTimeout(setupRecheck)
  setupRecheck = null
}
