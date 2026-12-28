import type { CalendarDay } from '@/lib/jewishDays'
// ── Zmanim & Shabbos ──────────────────────────────────────────────────────────

/** A single labeled time, e.g. { label: 'Sunrise', time: '5:32 AM' }. */
export type ZmanEntry = {
  label: string
  time: string
  /** Raw Hebcal instant backing `time`, when available — lets callers do
   *  offset math (davening times anchored to sunset/candle-lighting/havdalah)
   *  instead of re-deriving it from the already-formatted display string. */
  iso?: string
}

/**
 * Normalized zmanim payload for the Zmanim & Shabbos card.
 *
 * Structured so future sections can be added without changing the existing
 * shape — `parsha`, `holidays`, and `fastDay` are optional slots that the UI
 * can render once `lib/zmanim.ts` starts populating them.
 */
export type ZmanimData = {
  /** Today's Hebrew date, e.g. "21 Sivan 5786". */
  hebrewDate: string
  /** Day of week in the hospital's timezone (0 = Sunday … 6 = Saturday). */
  dayOfWeek: number
  isFriday: boolean
  isShabbos: boolean
  /** Sunrise, Latest Shema, Latest Shacharis, Sunset, Nightfall (extendable). */
  dailyZmanim: ZmanEntry[]
  shabbos: {
    /** label = weekday (e.g. "Friday"), time = candle lighting time. */
    candleLighting: ZmanEntry | null
    /** label = weekday (e.g. "Saturday"), time = havdalah time. */
    havdalah: ZmanEntry | null
  }
  // ── Optional slots ──
  /** The week's parsha, e.g. "Parashat Shelach" — populated by lib/zmanim.ts
   *  from Hebcal's `parashat` item; absent on weeks it doesn't return one. */
  parsha?: string
  /** Jewish-calendar events for today, parsha excluded — e.g.
   *  ["Rosh Chodesh Elul"]. Populated from the same Hebcal converter call
   *  that supplies `hebrewDate`. */
  holidays?: string[]
  /** Whether today is Rosh Chodesh. Derived from `holidays` in lib/zmanim so
   *  callers never have to string-match Hebcal's naming — see the note there
   *  about Erev Rosh Chodesh. */
  isRoshChodesh?: boolean
  /** Whether today itself is a full Yom Tov day (Rosh Hashana, Yom Kippur,
   *  the first/last days of Sukkot and Pesach, Shmini Atzeret, Simchat
   *  Torah, Shavuot) — Erev Yom Tov and Chol HaMoed are deliberately
   *  excluded, since a shul's "Yom Tov" minyan tag means the day work is
   *  forbidden, not the lead-up or the intermediate days. Derived from
   *  `holidays` in lib/zmanim, same as `isRoshChodesh`. */
  isYomTov?: boolean
  /** Each day from today through `daysThrough` that's part of a festival
   *  (Yom Tov, Chol HaMoed, Erev), in order. A day in that range with no
   *  entry is an ordinary day; past `daysThrough`, nothing is known. Absent
   *  in an older cached payload, which callers read as "not known". */
  days?: CalendarDay[]
  /** The last date `days` speaks for, YYYY-MM-DD. */
  daysThrough?: string
  /** Each date from today through `daysThrough` that is Rosh Chodesh, so a
   *  shul's Rosh Chodesh minyan can be tomorrow's "Next", not only today's.
   *  Absent in an older cached payload: not known, and nothing ahead is
   *  read as Rosh Chodesh. */
  roshChodeshDays?: string[]
  /** The minor fast days in what the calendar was asked for (fastDayDates),
   *  for a shul's fast-day minyan. Unset on an older cached answer. */
  fastDays?: string[]
  /** Each of those fasts' names by date ("Tzom Gedaliah"). */
  fastDayNames?: Record<string, string>
  /** The next Yom Tov period landing within the lookahead window (see
   *  lib/zmanim.ts's own `lookaheadDays` doc for how far ahead that is) —
   *  `null` when there isn't one, which is the common case most weeks. */
  holidayPeriod?: {
    /** e.g. "Rosh Hashana" — normalized from Hebcal's own title, which
     *  carries a year or day-number suffix ("Rosh Hashana 5787",
     *  "Sukkot II") that isn't meaningful to a visitor glancing at this
     *  card. See lib/zmanim.ts's own normalizer for exactly what it strips. */
    name: string
    /** The first candle lighting only — see `candleLightings` for every
     *  one a multi-day Yom Tov has. */
    begins: ZmanEntry
    /** Every candle-lighting instant in the period, in order — one entry
     *  for a single-day Yom Tov (Yom Kippur), two for the ordinary 2-day
     *  case (Rosh Hashana; Sukkot/Pesach/Shavuot's opening and closing;
     *  each lit from an existing flame the second night, at its own later
     *  time). `begins` above is always `candleLightings[0]`. */
    candleLightings: ZmanEntry[]
    ends: ZmanEntry
  } | null
  /** The next minor/major fast day (Tzom Gedaliah, Asara B'Tevet, Ta'anit
   *  Esther, Shiva Asar B'Tammuz, Tisha B'Av — Ta'anit Bechorot too, when a
   *  firstborn visitor would want it) landing within the same lookahead
   *  window as `holidayPeriod`, or `null` when there isn't one. Separate
   *  from `holidayPeriod`: Yom Kippur is a fast too, but it already has its
   *  own candle-lighting/havdalah pair and shows up there, not here — see
   *  lib/zmanim.ts's `findFastPeriod` for why Hebcal never double-reports
   *  it. `ends` is nullable because Hebcal doesn't publish one for Ta'anit
   *  Bechorot (traditionally ended early by a siyum, not a zman). */
  fastPeriod?: {
    /** e.g. "Tzom Gedaliah" — from Hebcal's own "Fast ends" item, which
     *  (unlike "Fast begins") is never prefixed "Erev ". */
    name: string
    begins: ZmanEntry
    ends: ZmanEntry | null
  } | null
}

// ── Supabase resource directory (submission + moderation pipeline) ─────────────

export type ResourceStatus = 'pending' | 'approved' | 'rejected' | 'archived'

/** A row from the `resource` table, exactly as Supabase returns it (snake_case). */
export type ResourceRow = {
  id: string
  community_id: string
  category: string
  name: string
  /** Generic grouping key (defaults to 'community'); the directory anchors on the
   *  visitor's address, so this is no longer a real distance anchor. */
  anchor_id: string
  distance: number | null
  address: string | null
  phone: string | null
  details: Record<string, unknown>
  status: ResourceStatus
  submitted_by: { name?: string; email?: string } | null
  created_at: string
  reviewed_at: string | null
  /** When an admin switched it off the site (migration 137); null or
   *  missing is on. Still 'approved': hiddenPlaces.ts. */
  hidden_at?: string | null
}

/**
 * A resource normalized for the display components: shared fields at the top
 * level and the category-specific `details` flattened onto it.
 */
/** An outside source's name and the date it gave a listing. */
/** `facts`: the fields in the box this source read (design step 3, Dec
 *  28). A box can hold a phone a website gave and an address it never
 *  mentions; without this its date spoke for both. None on a date from
 *  before then, which speaks for the whole box as it did. */
export type ConfirmedFrom = { from: string; at: string; facts?: string[] }

/** That a person dated a listing, and the date: a visitor's "Yes"
 *  ('visitor'), an edit an admin approved ('edit'), or an admin's approval
 *  of what a source or a watch brought ('admin', design step 3, Dec 28:
 *  until then that date was nobody's). No screen says which. */
export type ConfirmedBy = { by: 'visitor' | 'edit' | 'admin'; at: string }

export type DirectoryResource = {
  id: string
  category: string
  name: string
  /** Generic grouping key (defaults to 'community'). */
  anchorId: string
  distance: number
  /** Dormant drive/walk-minute display fields — no longer populated now that the
   *  directory anchors on the visitor's address (kept so the synagogue/davening
   *  card renderers, which reference them, keep compiling and simply show
   *  nothing). Straight-line miles (below) is the live proximity signal. */
  driveMinutes?: number
  walkMinutes?: number
  address: string
  phone?: string
  /** Upvote count (for upvote-enabled categories). */
  upvotes?: number
  /** When the place went on the site (the row's created_at): a "New"
   *  label for its first month (newPlace.ts, job 15). */
  addedAt?: string
  /** Straight-line miles from the visitor's typed address (address-anchor mode).
   *  Computed client-side from `details.geo` — see ResourceLoader. */
  milesFromAddress?: number
  /** Straight-line miles from the community's centre (its map centre), for
   *  a visitor who hasn't set a location — so a list still says how far out
   *  each place is. Display only: sorting by distance still needs a real
   *  location (see withMilesFromCenter). */
  milesFromCenter?: number
  /** Coordinates carried over from `details.geo` (spread onto the row). */
  geo?: { lat: number; lng: number } | null
  // ── Google Places sync (carried over from `details`, set by the sync job) ──
  /** Stable Google place id; its presence marks a listing as auto-syncing. */
  placeId?: string
  /** Google place id confirmed (by name+address match), for a listing whose
   *  own `placeId` match wasn't confident enough to trust for auto-sync but is
   *  still good enough to disambiguate a map destination.
   *  Unlike `placeId`, this NEVER makes a listing sync-eligible — it exists only
   *  to disambiguate the "Directions" destination, so a listing whose name
   *  Google can't reliably resolve on its own doesn't send someone to a
   *  same-named place across town. Set by scripts/backfill-verified-directions.mjs. */
  verifiedPlaceId?: string
  /** ISO timestamp of the last successful Google Places sync. */
  googleSyncedAt?: string
  /** ISO timestamp of the last time a user confirmed the community-curated info is still accurate. */
  confirmedAt?: string
  /** Where `confirmedAt` came from, when an admin approved a change an
   *  outside source made ("Keystone-K", "Refuah", "Google"): `at` is the
   *  confirmedAt it dated, so once a person confirms again (a new date) the
   *  line says "Confirmed" again. Set only by approval (submissionStore). */
  confirmedFrom?: ConfirmedFrom
  /** Who `confirmedAt` came from, when a person gave it: "Confirmed by
   *  community" (a visitor's tap, confirm_resource, migration 083, or an
   *  approved edit).
   *  `at` is the confirmedAt it dated, as with confirmedFrom, so a later
   *  admin stamp says "Confirmed" again. */
  confirmedBy?: ConfirmedBy
  /** Each box's own date (confirm_section): a visitor's tap, or a check
   *  that read the box and found it right (sourceConfirm.ts). */
  sectionConfirmed?: Record<string, string>
  /** Which check gave a box its date, by name: "Keystone-K", Refuah, a
   *  shul's own website. `at` is the date it gave, so once a visitor taps
   *  Yes (a new date) the line says "Confirmed by community" again. */
  sectionFrom?: Record<string, ConfirmedFrom>
  /** 'OPERATIONAL'' | 'CLOSED_TEMPORARILY' | 'CLOSED_PERMANENTLY' from Google. */
  businessStatus?: 'OPERATIONAL' | 'CLOSED_TEMPORARILY' | 'CLOSED_PERMANENTLY'
  /** An admin's correction, which wins over `businessStatus` everywhere the
   *  app decides whether a place is trading — see effectiveBusinessStatus.
   *  Google's own answer keeps updating underneath it, so the console can show
   *  the disagreement and clearing this returns the listing to reality. */
  businessStatusOverride?: 'OPERATIONAL' | 'CLOSED_TEMPORARILY' | 'CLOSED_PERMANENTLY'
  /** What `businessStatus` was before the sync last changed it, and when. */
  businessStatusBefore?: string
  businessStatusChangedAt?: string
  /** When an admin said Keep closed to Google's closure: it stops waiting
   *  on the Watches tab until Google changes its answer again. */
  businessStatusKeptAt?: string
  /** Short editorial description from Google Places (fetched on first sync). */
  googleDescription?: string
  /** Which fields ('name'|'hours'|'phone'|'address') the sync is allowed to
   *  keep refreshing — see src/lib/googlePlaces.ts. Not every listed field
   *  here still refreshes going forward (e.g. 'address' is a one-time
   *  autofill, never revisited after). */
  googleFields?: string[]
  [detailKey: string]: unknown
}

/** The listing fields a create/edit submission proposes (stored in payload). */
export type ResourceSubmission = {
  category: string
  name: string
  anchorId: string
  distance: number | null
  address: string
  phone: string
  details: Record<string, unknown>
  submittedBy?: { name?: string; email?: string }
  /** Coordinates captured client-side from the address autocomplete, if any.
   *  When present, the server skips geocoding and uses these directly. */
  geo?: { lat: number; lng: number } | null
  /** An edit's: the fields it changes, worked out when it was filed, so
   *  approving it changes only those (editedFields.ts). Set by the server. */
  editedFields?: string[]
}

// ── Moderation queue (the `submission` table) ──────────────────────────────────

export type SubmissionOperation = 'create' | 'update' | 'delete'
export type SubmissionTargetType = 'listing' | 'tag' | 'category'
/** 'withdrawn': its sender took it back (migration 138). */
export type SubmissionStatus = 'pending' | 'approved' | 'rejected' | 'withdrawn'

/** A row from the `submission` table — one proposed change awaiting review. */
export type SubmissionRow = {
  id: string
  community_id: string
  operation: SubmissionOperation
  target_type: SubmissionTargetType
  target_id: string | null
  payload: Record<string, unknown>
  note: string | null
  status: SubmissionStatus
  submitted_by: { name?: string; email?: string } | null
  created_at: string
  reviewed_at: string | null
  /** The acting admin's own email, set by approveSubmission/rejectSubmission
   *  — null for anything reviewed before this existed, and for anything
   *  still pending. */
  reviewed_by: string | null
  /** What the admin typed when leaving it out. Optional: migration 089 adds
   *  the column, and nothing before it has one. */
  review_reason?: string | null
  /** A plain, auto-incrementing number — what admin-facing emails lead
   *  with (see email.ts's own doc) so two different emails about the same
   *  submission are trivially recognizable as such. Not a business key:
   *  never used to look a submission up, only to LABEL it for a human. */
  /** Optional because a deployed database may not have the column yet — the
   *  migration that adds it lands after the code that reads it. Declared
   *  non-optional once, which is how "#undefined" reached real moderators:
   *  the Supabase row is cast to this type, so the type was simply asserting
   *  a column that wasn't there, and nothing in TypeScript could object. */
  case_number?: number | null
}

/** A submission plus the current target row (for update/delete diffs in /admin)
 *  and a resolved category label for display. */
export type EnrichedSubmission = SubmissionRow & {
  current?: ResourceRow | null
  categoryLabel?: string
}

/** Payload for a `category` create submission: the proposed category + its first
 *  listing (people usually request a category because they have one place in mind). */
export type CategorySubmissionPayload = {
  label: string
  icon?: string
  description?: string
  upvotesEnabled?: boolean
  firstListing: {
    name: string
    anchorId: string
    distance: number | null
    address: string
    phone: string
    geo?: { lat: number; lng: number } | null
  }
}

// ── Audience + directory anchor ────────────────────────────────────────────────

/** Which side of the site a visitor is on. Chosen at the Landing fork. */
export type Audience = 'patient' | 'community'

/**
 * What the resource directory measures distance against: the visitor's typed
 *  address. Distance is straight-line miles from each listing's `details.geo`.
 *  (`coords` is null until the visitor sets a location.)
 */
export type DirectoryAnchor = {
  coords: { lat: number; lng: number } | null
  label: string
}

/** Directory filters carried onto the map — applied to pins as predicates and
 *  shown as removable chips. Serializable so it survives in history state. */
export type MapFilters = {
  /** Show only listings open right now (by their filterable hours field),
   *  in every category that keeps hours. */
  openNow?: boolean
  /** Open now in these categories only (the map's `open=food,grocery`). */
  openIn?: string[]
  /** Boolean field keys that must be true on the listing (e.g. `isKosher`).
   *  On the map, `category.key` for one category's (see mapFilters.ts). */
  bool?: string[]
  /** Select field key → allowed values; a listing matches if its value is
   *  one. On the map, keyed `category.key` the same way. */
  select?: Record<string, string[]>
}

export type AppMode = 'home' | 'find' | 'map' | 'assist' | 'volunteer' | 'community-home' | 'give' | 'feedback' | 'browse' | 'you' | 'changes'

/** A guided form opened over the current page: 'support'/'volunteer' for the
 *  two built-in wizards, or any other form's id for an admin-created one.
 *  `preselect` pre-checks needs chosen from the card or a search result.
 *
 *  Lived in src/app/page.tsx while that file was the entire site; it moved
 *  here when the site gained real routes and that file became a redirect. */
export type Flow = { kind: string; preselect?: string[] }

/** page.tsx's central navigation function, passed down to every screen that
 *  deep-links. `extra` is merged into the history state so the target screen
 *  can restore a sub-view on mount (findView / findQuery / volunteerPreselect).
 *  The first arg is the legacy audience key — retired now that there's a single
 *  path, but kept (nullable) so search-index destinations keep compiling. */
export type NavigateFn = (
  audience: Audience | null,
  mode: AppMode,
  extra?: Record<string, unknown>,
) => void

// ── Intake form types ─────────────────────────────────────────────────────────
//
// The rigid per-service shapes this section used to define (Ride, MealsData,
// TransportationData, FamilyHousingData, the Volunteer*Details family,
// VolunteerData, VolunteerRemovalData, VisitorsData, IntakeFormData) are gone
// — the wizard's actual per-response data has been a plain
// `Record<string, unknown>` for a while now (see formResponseStore.ts), and
// nothing outside this file still imported any of them. ContactHospitalData
// is the one survivor: it's still a real, separately-validated shape (see
// validation.ts's validateContact) used across the response pipeline.

export type ContactHospitalData = {
  fullName: string
  phone: string
  email: string
  preferredContact: string
  hospitalId: string
  unitFloorRoom: string
}
