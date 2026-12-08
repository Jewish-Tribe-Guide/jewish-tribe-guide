// ─────────────────────────────────────────────────────────────────────────────
// Category types.
//
// Category DEFINITIONS now live in the `category` table (data-driven), so new
// categories can be created on approval without a code change. This file only
// holds the shared types. Server code reads categories via `categoryStore.ts`;
// client code fetches them from `GET /api/categories`.
// ─────────────────────────────────────────────────────────────────────────────

import type { AskWord } from './askWords'
import type { PlaceType } from './placesAre'

export type FieldType = 'text' | 'tel' | 'textarea' | 'number' | 'boolean' | 'select' | 'tags' | 'url' | 'hours' | 'minyanim' | 'image' | 'contacts' | 'eruvStatus' | 'mapLine' | 'when' | 'host'

/** The detail keys stored beside a field and edited with it: a tags
 *  field's items that are only sometimes there ("m_sometimes"), a minyanim
 *  field's special schedules ("minyanim_schedules", see schedules.ts).
 *  Carried wherever the field is: an edit, the no-op check, a strip. */
export function companionKeys(field: Pick<CategoryField, 'key' | 'type'>): string[] {
  if (field.type === 'tags') return [`${field.key}_sometimes`]
  if (field.type === 'minyanim') return [`${field.key}_schedules`]
  return []
}

/** Types the directory can actually build a filter control for (see
 *  GenericDirectory) — so the editor only offers "filter by this" where it works. */
export const TYPE_IS_FILTERABLE = (type: FieldType): boolean =>
  type === 'boolean' || type === 'select' || type === 'hours'

/** Normalizes a `type: 'select'` field's stored value to an array of chosen
 *  option values, regardless of shape — a field with `multiSelect: true` (e.g.
 *  "Type": Restaurant/Catering) can hold more than one value on one listing,
 *  stored as `string[]`. A single-value select (the default) still stores a
 *  plain string — treated as a one-element array so both shapes read
 *  identically everywhere a select field's value is used (card badges,
 *  directory filters). */
export function selectValues(value: unknown): string[] {
  if (Array.isArray(value)) return value as string[]
  if (value === undefined || value === null || value === '') return []
  return [String(value)]
}

/** The choices someone adding a place picks from. With a typed-in Other,
 *  a choice called "Other", or "Other Kosher", would be a second one
 *  (Denomination had the first, Kosher Certification the second; the user,
 *  Nov 7 and 9). A place that picked it keeps it, as a typed-in value. */
export function pickableOptions(field: Pick<CategoryField, 'options' | 'allowOther'>): NonNullable<CategoryField['options']> {
  const options = field.options ?? []
  return field.allowOther ? options.filter((o) => !/^other\b/i.test(o.label.trim())) : options
}

/** A minyan's parts a page can turn off: sign-up minyanim, a link to join
 *  from home, and summer or winter only. */
export type MinyanPart = 'signUp' | 'joinLink' | 'season'
export const MINYAN_PARTS: { part: MinyanPart; label: string; hint: string }[] = [
  { part: 'signUp', label: 'Sign-up minyanim', hint: 'One that runs when enough people sign up' },
  { part: 'joinLink', label: 'Join from home', hint: 'A Zoom or livestream link' },
  { part: 'season', label: 'Summer or winter only', hint: 'One held only part of the year' },
]

export type CategoryField = {
  /** Key inside the listing's `details` JSONB object. */
  key: string
  label: string
  type: FieldType
  required?: boolean
  placeholder?: string
  help?: string
  /** Options for `type: 'select'`. `own`: added by this community to a
   *  ready-made field ("Your own choices"), so it's this page's to remove
   *  and isn't offered to other communities with the field. */
  options?: { value: string; label: string; own?: boolean }[]
  /** Made on this page with Make your own (board 12), so its name, note and
   *  choices are this page's to set. A field without it came ready-made:
   *  its name and what it does are the same everywhere (the user, Nov 7). */
  madeHere?: boolean
  /** Davening times: the parts of a minyan this page doesn't ask about
   *  (the user, Nov 9: a community may not need them). Absent: all. */
  minyanOff?: MinyanPart[]
  /** For `type: 'tags'`: which tag vocabulary group to draw from / add to. The
   *  field's value is an array of tag labels stored on the listing's `details`. */
  tagGroup?: string
  /** For `type: 'tags'`: restrict this field to the fixed list in `options`
   *  below — nobody filling out a listing can add a new tag on the fly, only
   *  pick from what the admin set. Typing still filters/searches that list.
   *  Defaults to the open, customizable vocabulary every tags field has had
   *  until now (anyone can add a new tag, which then joins the shared
   *  vocabulary for that `tagGroup`). */
  fixedVocabulary?: boolean
  /** Only show this field (in the form and on cards) when another detail field
   *  has the given value, e.g. show "Kosher items" only when isKosher is true. */
  showIf?: { field: string; equals: string | number | boolean }
  /** For `type: 'url'`: the button text shown on the card (e.g. "Join group"). */
  linkLabel?: string
  /** For `type: 'url'`: on an opened listing, a line in the contact box
   *  instead of a round button (a hospital's page on Refuah, Oct 6), so the
   *  buttons stay every listing's Directions, Call, Website, Share. */
  linkInDetails?: boolean
  /** For `type: 'url'`: on an opened listing that has it, a box of its own
   *  first, under the buttons: `title`, the text of the field `text`, and
   *  the link as a wide button; in place of Directions, for a place that
   *  comes to you (a delivery's WhatsApp group, board B, Oct 27). */
  leadBox?: { title: string; text?: string }
  /** For a row field: render just the value, without the "Label:" prefix. */
  hideLabel?: boolean
  // ── Presentation hints (used by the generic card renderer) ──
  /** How to show this field on a card. Defaults: boolean→badge, others→row. */
  renderAs?: 'badge' | 'row' | 'hidden'
  /** Show a filter control for this field in the category list. */
  filterable?: boolean
  /** For a list of items (`type: 'tags'`): whether it's the page's "Has"
   *  filter. On unless an admin turned it off (the user, Nov 11: "I don't
   *  want any hidden rules"). Apart from `filterable`, which saving forced
   *  off for every list before Nov 11, so it can't say this. */
  itemFilter?: boolean
  /** Label for the filter toggle/chip (e.g. "Kosher"). Defaults to `label`. */
  filterLabel?: string
  /** For `type: 'select'`: whether a single listing can hold more than one
   *  chosen value (e.g. a place that's both "Restaurant" and "Catering").
   *  Defaults to single-value. Independent of the directory's filter for this
   *  field, which always lets a visitor pick multiple values regardless of
   *  this setting (see GenericDirectory's filterableSelects rendering). */
  multiSelect?: boolean
  /** For `type: 'select'`: adds an "Other…" choice that reveals a free-text
   *  box instead of just literally storing the word "Other" — the typed
   *  value is saved as this field's value directly, same as if it had been
   *  one of the listed options all along. Works for both a single-value
   *  select (SelectOtherField, the dropdown swaps to a text box) and a
   *  `multiSelect` one (MultiSelectField, an "+ Other…" pill adds one more
   *  custom pill per typed value — more than one is fine). A listing whose
   *  saved value(s) don't match any option in the current list (the admin
   *  renamed/removed one, or this is how it got set) reopens with those
   *  already showing, pre-filled, rather than silently dropped. */
  allowOther?: boolean
  /** Show this field in the collapsed card, without expanding — always
   *  visible instead of one tap away. For `type: 'url'`: a link button next
   *  to the distance/chevron (e.g. "Join group" on WhatsApp listings). For
   *  `type: 'text'`/`'textarea'`: a single truncated line under the address
   *  (e.g. "Sit-down glatt kosher steakhouse, under IKC supervision") — see
   *  headerTextFields in GenericListingCard.tsx. */
  showInHeader?: boolean
  /** On the card a place is listed on, before it's opened (cardLines.ts):
   *  a yes/no or choice field on its second line; the photo, `false`, gone
   *  for the place's initials. Unset follows the rule from before: a badge
   *  with a filter is on it. */
  onCard?: boolean
  /** For `type: 'text'` with `showInHeader`: caps the submission form's input
   *  at this many characters (a plain `<input maxLength>`, so a newline can't
   *  sneak in the way it could through a `textarea`) — guaranteeing the value
   *  actually fits the collapsed card's one line, rather than relying on CSS
   *  truncation. Since nothing is ever cut off, the field is also left out of
   *  the expanded panel entirely (see PlaceDetailBody's rowFields) — there's
   *  no fuller version to reveal by expanding. Unset (the default) keeps
   *  today's behavior: an unbounded value truncates with an ellipsis in the
   *  header, and the full text still shows once expanded. */
  headerMaxLength?: number
  /** For `type: 'tags'`: show a "N {countLabel}" badge on the collapsed card
   *  (e.g. "12 kosher items") instead of leaving this field's tags invisible
   *  until expanded — a tags field otherwise never appears in the collapsed
   *  header at all. Off by default: most tags fields (a niche secondary list)
   *  are exactly the kind of detail that should stay one tap away, not crowd
   *  every card; this is for the rarer case where the tag count itself is the
   *  category's main selling point (grocery's kosher items) and a shopper
   *  needs to sense there's something worth expanding for. */
  showCountInHeader?: boolean
  /** For `type: 'tags'` with `showCountInHeader`: the singular noun for the
   *  count badge (e.g. "kosher item" → "1 kosher item" / "12 kosher items").
   *  Falls back to this field's own `label`, lowercased, when unset. */
  countLabel?: string
  /** For `type: 'tags'` with `showCountInHeader`: the key of another badge
   *  field on this category whose own badge should be hidden from the header
   *  once there's a count to show instead — e.g. a "Kosher Items" store-type
   *  badge next to a "12 kosher items" count says the same thing twice.
   *  Deliberately separate from `showIf`, which gates real form/card
   *  visibility for a different reason (an unrelated field's value deciding
   *  whether this one applies at all) — this is presentation-only, doesn't
   *  require the two fields to have any real relationship in the data, and
   *  doesn't affect anything but which badge shows in this one row. */
  countReplacesKey?: string
  /** Renders in the submission form alongside Address/Name/Phone, above the
   *  divider that starts the category-specific fields — for a field Google
   *  can autofill the same way it does those three (Hours, Website, a
   *  googleDescription-keyed field), so everything the address-pick fills in
   *  lives together instead of getting split by a rule that has nothing to
   *  do with where the data came from. Purely a form-layout concern — has no
   *  bearing on `showInHeader`/card placement, or on the field's position in
   *  the expanded panel. The sectioned form that laid this out (ListingForm)
   *  is gone, and the listing editor places its rows by editorRows.ts, so
   *  today this only marks the category's own Website field (the admin's
   *  Website checkbox sets it, and nothing else edits it; menuWebsite and
   *  /api/admin/main-dishes' websiteOf read it). */
  coreSection?: boolean
  /** For a badge field: when `flagField` is truthy on the listing, render this
   *  badge in amber (caution) and surface `noteField`'s free text as the
   *  explanation — on hover (desktop) and in the expanded card (mobile). Used
   *  for food establishments that carry a hechsher but aren't entirely kosher
   *  (the note says what isn't). The note is authored per listing, not generic. */
  caveat?: {
    flagField: string
    noteField: string
    /** Which of a few kinds isn't covered: a select whose options read
     *  "Drinks" / "Food", so a row says "Some drinks not certified" rather
     *  than "Not everything here is kosher", which visitors read as "not
     *  kosher" (the user, Dec 7). A person picks it, it's not guessed from
     *  the note. Optional: a caveat from before it has none. */
    kindField?: string
    /** The listing's box for it, when the admin renamed it ("What isn’t
     *  kosher" otherwise). */
    title?: string
  }
  /** Ties this field to one of the category's own filterable boolean fields
   *  (its `key`), e.g. a "Women's Hours" field tagged with the "Women's
   *  Tevillah" boolean's key. Groups audience-specific fields (a mikvah's
   *  separate men's/women's/keilim hours, phone, notes, …) into their own
   *  section in the intake form, and gates each field to listings that have
   *  checked the matching boolean (see `fieldIsVisible`). Cards always show
   *  every field the listing has, regardless of which filters are active. */
  audienceKey?: string
  /** Shown instead of `label` when this field renders inside its audienceKey
   *  section in the intake form — e.g. "Phone" instead of "Women's Phone",
   *  since the section heading (the audience field's filterLabel/label,
   *  "Women's") already says who it's for. Card display and everywhere else
   *  still use the full `label`, since a card doesn't group by section and
   *  "Phone" alone would be ambiguous next to a Men's Phone on the same
   *  listing. Ignored on fields without an audienceKey. */
  shortLabel?: string
  /** Assigns this field to one of the category's named form sections (see
   *  CategoryConfig.formSections) — an independently-collapsible group shown
   *  in the intake/edit form after Basics, e.g. "Kosher details". A field
   *  with no formSection (and no audienceKey — those keep their own
   *  section grouping, see audienceKey above) falls into a single generic
   *  "More details" catch-all group instead, so every category gets the same
   *  decluttered shape even before an admin has defined any real sections.
   *  Ignored on a coreSection field, which always renders in Basics. Only
   *  that sectioned form (ListingForm, since deleted) read this; the listing
   *  editor groups its rows by editorRows.ts and doesn't. */
  formSection?: string
  /** For `type: 'boolean'`: shows the SUBMISSION FORM's switch/state as the
   *  logical opposite of what's actually stored — for a field whose stored
   *  "true" is naturally a negative (e.g. `kosherPartial: true` means "not
   *  everything here is kosher"), where the form itself should still ask the
   *  positive, friendlier version of the question ("Everything here is
   *  kosher?") and default to "Yes" for a listing nobody has answered this
   *  for yet, rather than opening on a negatively-phrased "No". Purely a
   *  form-display concern: the field's own `label` carries the positive
   *  phrasing, the stored value and its key are untouched, and every other
   *  reader of this field (caveat badges, showIf, filters) keeps reading the
   *  real stored boolean exactly as before — nothing downstream needs to
   *  know this field is asked "backwards" in the form. */
  invertDisplay?: boolean
  /** For `type: 'contacts'`: each entry also says where it's from ("From
   *  Monsey"), for a hospital's rides, which families arrange from home. */
  entryFrom?: boolean
  /** What the information is, when the site acts on it (tracker 111), so a
   *  page that has the field gets the behaviour, whatever it's called.
   *  - `hechsher` (a Choice field): who supervises a place, which the kosher
   *    watch checks. Comes with the ready-made Kosher Certification.
   *  - `bikurCholim` (a Contacts field): one of a hospital's bikur cholim
   *    sections (liaisons, a pantry, rides), which a bikur cholim agency like
   *    Refuah fills. A page with one is a hospital page. */
  holds?: 'hechsher' | 'bikurCholim'
  /** Shown on a listing only from Rosh Hashanah to the end of Sukkos (a
   *  hospital's sukkah), worked out from the Hebrew date (sukkosWindow.ts). Still
   *  edited, searched and shown to a moderator all year. */
  shownAround?: 'sukkos'
}

/** A named, admin-defined group of optional form fields — see
 *  CategoryField.formSection. Rendered as its own collapsible section in the
 *  intake/edit form, in the order this array lists them; a section starts
 *  open if any of its fields already has a value (edit only — create never
 *  has one yet), collapsed otherwise, same as an audience section. */
export type CategoryFormSection = {
  key: string
  label: string
  /** Shown next to the label so someone can tell what's inside without
   *  opening it, e.g. "certification, dairy/meat" under "Kosher details". */
  description?: string
}

/** Per-category UI affordances, layered UNDER the site-wide `ui.*` master
 *  switches in community.config. Effective visibility = global flag AND the
 *  matching capability here (see the `ui.*` consumers). Upvotes are tracked
 *  separately via `upvotesEnabled` (its own DB column), not in this object. */
export type CategoryCapabilities = {
  /** "Add {category}" buttons on this category's directory. */
  add: boolean
  /** Per-listing "Edit" button. */
  edit: boolean
  /** Requesting a listing's removal — offered at the foot of the edit form. */
  report: boolean
  /** The search bar on this category's directory. */
  directorySearch: boolean
  /** The "🗺️ Map" button on this category's directory (still subject to the
   *  site-wide `ui.map.enabled` switch and never shown for community-wide
   *  categories, which aren't tied to a physical location). */
  map: boolean
}

/** Every capability defaults ON — an unset category behaves exactly as before
 *  this feature existed (the global `ui.*` flags alone decide). */
export const CATEGORY_CAPABILITY_DEFAULTS: CategoryCapabilities = {
  add: true,
  edit: true,
  report: true,
  directorySearch: true,
  map: true,
}

/** Fills in defaults for any missing capability key. Use this everywhere a
 *  capability is read, so partial/absent stored objects (and the fallback
 *  categories) always resolve to a complete, valid shape.
 *
 *  Pass the category's `hasAddress` too when it's known: `map` forces to
 *  false when it's exactly `false`, regardless of what's stored. The admin
 *  editor hides the Map checkbox once "Has address" is off (there's nothing
 *  to plot without one), but that's only a display filter — it never
 *  clears the stored value, so a category toggled that way keeps a stale
 *  `map: true` sitting underneath, invisible in the form. Real case: a
 *  "Cemetery" category with addresses turned off still had `map: true`
 *  stored, so it showed up as a filter chip on the map with nothing behind
 *  it. Enforcing the derivation here, the single place every consumer
 *  already resolves capabilities through, fixes it everywhere at once
 *  without a data migration — and stays fixed even if raw JSON like that
 *  gets written again some other way. */
export function resolveCapabilities(
  raw?: Partial<CategoryCapabilities> | null,
  hasAddress?: boolean,
): CategoryCapabilities {
  const resolved = { ...CATEGORY_CAPABILITY_DEFAULTS, ...(raw ?? {}) }
  if (hasAddress === false) resolved.map = false
  return resolved
}

/** Every category row is a page of places ('listing') but Candle Lighting
 *  ('zmanim'), a fixed screen at most one per community. What an Eruv page
 *  does that others don't comes from its fields (a Status, a Map), never its
 *  kind (tracker 110, Nov 30). The Map is the site's own screen, with no row;
 *  its zoom is a site setting. A category's `kind` is immutable once created,
 *  like its `id`. */
export type CategoryKind = 'listing' | 'zmanim'

export type CategoryConfig = {
  /** Slug stored in `resource.category`, e.g. 'grocery'. */
  id: string
  label: string
  pluralLabel: string
  icon: string
  description: string
  /** Category-specific fields, stored in each listing's `details`. */
  detailFields: CategoryField[]
  /** Defaults to 'listing' for every real directory category. */
  kind: CategoryKind
  sortOrder?: number
  /** Whether listings in this category have an address (default true when
   *  unset). Off for things like WhatsApp groups that aren't a physical place
   *  — the listing form hides the address field, distance/sorting-by-location
   *  is skipped, and the "Map" capability has no effect (nothing to plot). */
  hasAddress?: boolean
  /** Whether listings in this category have a phone number (default true when
   *  unset) — the listing form hides the phone field when off. */
  hasPhone?: boolean
  /** Whether listings in this category can be upvoted. */
  upvotesEnabled?: boolean
  /** Per-category UI affordances (resolved with defaults). Server code always
   *  sets this via `resolveCapabilities`; client consumers should still guard
   *  with `resolveCapabilities` in case of cached/fallback data. */
  capabilities?: CategoryCapabilities
  /** An external link shown as its own button in the directory header, next to
   *  Map/Add — e.g. "Other Mikvahs" pointing at a broader directory the site
   *  doesn't curate itself. Not tied to any listing. */
  externalLink?: { label: string; url: string } | null
  /** A pasted photo URL. The home's tile shows it first, whole
   *  (`tileImageFor`); the banner falls back to it (`bandImageFor`). */
  cardImageUrl?: string | null
  /** A second photo, specifically for the desktop directory header's wide,
   *  short banner (CategoryBandFrame) — as distinct from `cardImageUrl`,
   *  the home-screen card's roughly-4:3 tile. The two need different crops
   *  of what's often the same photo (a 4:3-tight crop usually cuts off too
   *  much of a wide banner, and vice versa), so this has its own upload +
   *  crop step in the category editor rather than reusing `cardImageUrl`.
   *  Admin-uploaded (see /api/admin/categories/band), unlike `cardImageUrl`
   *  which is a pasted URL with no crop. Null/unset falls back to
   *  `cardImageUrl` for the banner too — see `bandImageFor` below. */
  cardBandImageUrl?: string | null
  /** The colour of this category's map pin and listing avatar (a hex string).
   *  Null/unset falls back to a colour derived from the category's position in
   *  the list — see getCategoryColor. That fallback used to be the only
   *  mechanism, which meant renaming or hiding ANY category silently
   *  reassigned the colours of others; storing it makes the colour a property
   *  of the category, as it always should have been. */
  pinColor?: string | null
  /** Whether this category (and everything in it) shows anywhere on the
   *  public site — the directory grid, the map, search, sitemap, direct
   *  links. Defaults true; an admin can turn a category off without
   *  deleting it, keeping its listings and configuration intact for when
   *  it's turned back on. */
  active?: boolean
  /** Named, collapsible groups for this category's optional fields — see
   *  CategoryField.formSection and CategoryFormSection. Unset/empty means
   *  no real sections have been defined yet: every non-core, non-audience
   *  field falls into one generic "More details" group in the form instead
   *  of being flatly listed. */
  formSections?: CategoryFormSection[]
  /** How the category page splits its list into groups (open now / not,
   *  within 2 mi / further, a yes/no, or one closed group per pick-list
   *  value). Unset means one list. Stored as it came from the database and
   *  read through parseGroupBy, so an unknown shape means no groups rather
   *  than an error — see listGroups.ts. */
  groupBy?: unknown
  /** The one question the category page asks in its list: a place's
   *  missing yes/no or pick-list value, or whether a place nobody has
   *  confirmed is still right. Unset means none. Read through
   *  parseQuestionCard, like groupBy — see questionCards.ts. */
  questionCard?: unknown
  /** Other categories' places within a walk, listed on each of this
   *  category's listings (a hotel's shuls; a hospital's food, shuls and
   *  hotels). Unset means none. Read through parseWalkLists — see
   *  walkList.ts. */
  walkList?: unknown
  /** What an admin adds to each opened listing: a named main thing,
   *  boxes, a Shabbos card. Unset means none.
   *  Read through parseListingParts — see listingParts.ts. */
  listingParts?: unknown
  /** Words an admin has taught the search to read as this category or one
   *  of its filters ("ikc" is Kosher Cert: IKC). Not stored on the
   *  category: listCategories adds them from question_word, so every
   *  search box has them. See askWords.ts. */
  askWords?: AskWord[]
  /** What most of its places are, by Google's types for them (synagogue,
   *  food, …): search and "+ Add" follow this. Not stored: listCategories
   *  works it out from the places — see placesAre.ts. */
  placesAre?: PlaceType[]
}

export const DEFAULT_CATEGORY_ICON = '📋'

/** The fixed `details` key for a listing's own uploaded photo — added/removed
 *  as a single managed field (type 'image') by the category editor's "Photo"
 *  checkbox, the same way Hours/Website are managed there. When set, it wins
 *  over the category's shared `iconImageUrl` wherever this one listing's
 *  avatar/pin renders (see CategoryIcon's call sites). */
export const PHOTO_FIELD_KEY = 'photo'

/** Turns a human field label into a safe `details` key, e.g. "Grades served" →
 *  "grades_served". Used by the admin field editor to auto-fill the key. */
export function slugifyFieldKey(label: string): string {
  return label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

/** Whether listings in this category are eligible for Google Places auto-sync
 *  (commercial places with real hours: grocery, restaurant, hotel, dentist, …).
 *  Pure rule, no id list to keep in sync by hand: a category with no address
 *  (WhatsApp groups, Networking, …) is structurally never eligible — there's
 *  no physical place for Google to match against. Previously this was a
 *  hardcoded `SYNC_EXCLUDED_CATEGORY_IDS` set (whatsapp, bikur-cholim) that
 *  had to be updated by hand for every new address-less category — it
 *  missed 'young-professional' (Networking) entirely, which is what surfaced
 *  this. `hasAddress` already answers the question directly; nothing else
 *  is needed. A page of dated things (one with a When field: Events) isn't
 *  either: an event happens at a place, it isn't one, so Google never finds
 *  it and every event came up "Google not found" (Dec 6). */
export function isCategorySyncEligible(category: { hasAddress?: boolean; detailFields?: readonly { type: string }[] }): boolean {
  return category.hasAddress !== false && !category.detailFields?.some((f) => f.type === 'when')
}

/** A category's one picture (the user, Nov 11: "the picture can just be
 *  the banner"): the admin's banner photo if one's set, else the photo an
 *  older setup pasted, else null for its colour. It is the category page's photo, a
 *  phone's picture under the header and the home's wide rows; the home's
 *  4:3 tiles use tileImageFor.
 *  The icon spot draws the site's line glyph; there's no picture for it. */
export function bandImageFor(category: { cardBandImageUrl?: string | null; cardImageUrl?: string | null }): string | null {
  return category.cardBandImageUrl?.trim() || category.cardImageUrl?.trim() || null
}

/** A category's picture for a roughly 4:3 tile (the home's Explore by
 *  Category): the whole photo an older setup pasted when there is one,
 *  else the banner. The banner is a wide crop, often of that same photo,
 *  and a tile cut from a 5:1 strip shows a sliver of it (Dec 8:
 *  Networking's tile was one person's face). */
export function tileImageFor(category: { cardBandImageUrl?: string | null; cardImageUrl?: string | null }): string | null {
  return category.cardImageUrl?.trim() || category.cardBandImageUrl?.trim() || null
}

// Evaluates a field's `showIf` against the current detail values.
export function fieldIsVisible(field: CategoryField, details: Record<string, unknown>): boolean {
  // An audience-scoped field (see CategoryField.audienceKey) is a hard gate,
  // same as showIf: it isn't shown — or submittable — on a listing that
  // hasn't checked the matching boolean, full stop. No way to peek at it
  // manually; the form only ever offers what applies to this listing.
  if (field.audienceKey && !details[field.audienceKey]) return false
  if (!field.showIf) return true
  const triggerValue = details[field.showIf.field]
  // The trigger field can itself be a multiSelect select (stored as string[],
  // e.g. a listing tagged both "Restaurant" and "Out of Town Deliveries") —
  // match if the target value is one of the chosen ones, not just an exact
  // (impossible) equality against the whole array.
  if (Array.isArray(triggerValue)) return triggerValue.includes(field.showIf.equals)
  return triggerValue === field.showIf.equals
}

/** What + Add can add: every category of places that takes additions, and
 *  the Eruv page when it does (Nov 9, the user: "why didn't you just make
 *  an add an eruv as an option within the regular add button just like the
 *  other categories"). Since Nov 30 (tracker 110) with a listing's form too. */
export function addableCategories(categories: readonly CategoryConfig[] | null | undefined): CategoryConfig[] {
  return (categories ?? []).filter((c) => holdsListings(c) && c.active !== false && resolveCapabilities(c.capabilities).add)
}

/** Whether a page is a list of places, drawn by the shared category screen
 *  (GenericDirectory): every page but Candle Lighting. */
export function holdsListings(c: Pick<CategoryConfig, 'kind'>): boolean {
  return c.kind === 'listing'
}

/** Whether a field holds a place's hechsher. Philly's Kosher
 *  Certification predates `holds`, so until migration 127 has run
 *  everywhere it is known by its key too. */
export function isHechsherField(f: Pick<CategoryField, 'key' | 'type' | 'holds'>): boolean {
  return f.type === 'select' && (f.holds === 'hechsher' || f.key === 'kosherCert')
}

/** A page's Hechsher field: the kosher watch checks the places of any page
 *  with one, by the field, never by the page's kind or name (tracker 111). */
export function hechsherFieldOf(c: Pick<CategoryConfig, 'detailFields'>): CategoryField | null {
  return (c.detailFields ?? []).find(isHechsherField) ?? null
}

/** Philly's hospital sections, set up on Refuah's (Oct 6), before `holds`:
 *  known by their keys until migration 128 has run everywhere. */
const BIKUR_CHOLIM_KEYS = new Set(['liaisons', 'pantry', 'food_packages', 'accommodations', 'transportation', 'miscellaneous'])

/** Whether a field holds one of a hospital's bikur cholim sections. */
export function isBikurCholimField(f: Pick<CategoryField, 'key' | 'type' | 'holds'>): boolean {
  return f.type === 'contacts' && (f.holds === 'bikurCholim' || (f.holds === undefined && BIKUR_CHOLIM_KEYS.has(f.key)))
}

/** A page's bikur cholim sections: a page with any is a hospital page, which
 *  Refuah fills and a form's "which hospital" lists, by the fields, never by
 *  the page's kind or name (tracker 111). */
export function bikurCholimFieldsOf(c: Pick<CategoryConfig, 'detailFields'>): CategoryField[] {
  return (c.detailFields ?? []).filter(isBikurCholimField)
}

/** The one bikur cholim field (Dec 1, board K3): its sections are Refuah's
 *  kinds of help, carried on each entry, so a kind Refuah adds is a section
 *  with nothing to set up. Migration 131 folds the six fields of Oct 6 into
 *  it; it's what Add a field offers ready-made. */
export const BIKUR_CHOLIM_FIELD: CategoryField = { key: 'bikur_cholim', label: 'Bikur cholim help', type: 'contacts', holds: 'bikurCholim', entryFrom: true }

/** Whether a field is the one bikur cholim field, sectioned by kind, rather
 *  than one of the six it replaces (known by their keys). */
export function isSectionedBikurCholim(f: Pick<CategoryField, 'key' | 'type' | 'holds'>): boolean {
  return isBikurCholimField(f) && !BIKUR_CHOLIM_KEYS.has(f.key)
}

/** A page's sectioned bikur cholim field, if it has one. */
export function sectionedBikurCholimOf(c: Pick<CategoryConfig, 'detailFields'>): CategoryField | null {
  return (c.detailFields ?? []).find(isSectionedBikurCholim) ?? null
}

/** Whether a page is a hospital page: it has a bikur cholim section. */
export function hasBikurCholim(c: Pick<CategoryConfig, 'detailFields'>): boolean {
  return bikurCholimFieldsOf(c).length > 0
}

/** A page's Status field (an eruv's up or down), which its rows answer with. */
export function statusFieldOf(c: Pick<CategoryConfig, 'detailFields'>): CategoryField | null {
  return (c.detailFields ?? []).find((f) => f.type === 'eruvStatus') ?? null
}

/** The pages whose listings answer with a Status (an eruv's up or down),
 *  in the admin's order: what the home's Shabbos line, Right now and an
 *  "is the eruv up" search answer from. Found by the field, never by a
 *  page's name or kind (tracker 110, Nov 30): a page made from scratch
 *  with a Status field is one, as Philly's Eruv is. */
export function statusPages<C extends Pick<CategoryConfig, 'kind' | 'detailFields' | 'active'>>(categories: readonly C[] | null | undefined): C[] {
  return (categories ?? []).filter((c) => holdsListings(c) && c.active !== false && !!statusFieldOf(c))
}

/** A page's Map field (an area drawn as a line): its map draws each
 *  listing's area, and on a phone comes above the list (board P3). */
export function mapFieldOf(c: Pick<CategoryConfig, 'detailFields'>): CategoryField | null {
  return (c.detailFields ?? []).find((f) => f.type === 'mapLine') ?? null
}

/** A page of areas: a Map field, and listings with no address (the Eruv
 *  page). Its map is the lines alone, above the list on a phone, and its
 *  Add skips Find the place. A page of places given a Map field keeps its
 *  pins and its Map button, and draws the lines of the listings that have
 *  one with them (board F8, Nov 30). */
export function areasPageOf(c: Pick<CategoryConfig, 'detailFields' | 'hasAddress'>): boolean {
  return !!mapFieldOf(c) && c.hasAddress === false
}
