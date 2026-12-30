'use client'

import { useUnsentInSheet } from '@/components/sheetUnsent'
import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { DirectoryResource } from '@/types'
import { addableCategories, isCategorySyncEligible, type CategoryConfig, type CategoryField } from '@/lib/categories'
import { changeableFields, changeLines, DAYS } from '@/lib/fieldChanges'
import { dayLabel, fmt12, isStructuredHours, type DayKey, type StructuredHours } from '@/lib/hours'
import { fmt } from '@/lib/submissionDiff'
import { useCategories } from '@/lib/useCategories'
import { CategoryGlyph } from '@/lib/categoryIcons'
import { getCategoryColor } from '@/lib/categoryColor'
import { categoryCircleStyle } from '@/lib/categoryCircle'
import { useCommunitySlug, useCommunityTimezone } from '@/lib/communityContext'
import { comingUp, whenFieldOf } from '@/lib/whenField'
import { dayInTimezone } from '@/lib/isoDay'
import { withCommunity } from '@/lib/useCommunityData'
import { useMeasuredIsMobile } from '@/lib/useIsMobile'
import { routes } from '@/lib/routes'
import { regularMinyanim } from '@/lib/schedules'
import type { TimesUpdate } from '@/lib/scheduleUpdate'
import type { PlaceRead, ReadItem } from '@/lib/messageReader'
import TurnstileWidget from '@/components/TurnstileWidget'
import { TELL_US_EXAMPLES } from '@/lib/tellUs'
import { postName, recordUpdates } from '@/lib/yourUpdates'
import { sentFromLines } from '@/lib/sentRows'
import ActionDialog from '@/components/resources/ActionDialog'
import Sheet from '@/components/SheetWhenOpened'
import UpdateTimesBox from '@/components/resources/UpdateTimesBox'
import { DetailFieldInput } from '@/components/resources/DetailFieldInput'
import { FieldsBox } from '@/components/resources/FieldsBox'
import ListingEditor, { type EditorStep, type StepAsk } from '@/components/resources/ListingEditor'
import { useStepsInAddress } from '@/components/admin/useStepsInAddress'
import { moveBackTo } from '@/components/admin/useScreenHistory'
import { stepCount, withoutSteps } from '@/lib/stepAddress'
import { useRouter } from 'next/navigation'
import { useListingDraft } from '@/components/resources/useListingDraft'
import type { SendVia } from '@/components/resources/useListingSubmit'
import FindPlace from '@/components/FindPlace'
import TellUsItems, { changingItems, type CurrentItems } from '@/components/TellUsItems'
import type { PlaceSelectResult } from '@/components/intake/AddressInput'
import { useTurnstileActive } from '@/components/resources/useListingSubmit'
import { CameraIcon, ChevronRightIcon, CloseIcon, PinIcon } from '@/components/icons'
import { track } from '@vercel/analytics'
import { countAddOpened, countAddSent, countAddWay, type AddWay } from '@/lib/addCounting'
import { askMessage } from '@/lib/shareAnswer'
import { useShareLink } from '@/lib/useShareLink'
import { PREVIEW_READ_ERROR, PREVIEW_SEND_ERROR, useFetchOrPreview } from '@/lib/previewSend'
import { CHOSEN } from '@/lib/chosen'

// "Saw something? Tell us" (agreed Oct 5, canvas TellSheet, TellAsk,
// TellResult, TellSent; changes agreed on v83/v84). One box: type it, paste
// a post, or add a photo, the way people already tell each other in the
// WhatsApp groups. The reader (/api/message/read) works out what it changes
// and the person sees the end result, store by store, before sending
// (feedback-show-end-result). Every change goes to an admin
// (/api/message/send), labelled as read by AI with what it came from.
//
//   - No "AI or by hand" first screen: the box is the default. Filling in
//     the form yourself stays one small link away ("Add a place"); from a
//     listing, "Edit the details myself" is a full button.
//   - No word "AI" on the first screen; the result says it read it.
//   - A shul's times open the shul card's own "Update their times" result,
//     already filled in, with its own Send.
//
// Oct 10 (canvas page "AI box"): named for what it does ("Update Spruce
// Market", "Add or update a place", "Add their menu"); the box says what to
// do, no line above it; two paths, the box (a photo from its own bar) and
// do it yourself, both at the foot; the result's "Read by AI" is a tag on
// the card. When it can't use something, one line why, one button that
// works instead, and do it yourself (whyOf); each such time is logged
// (`tell_us_cant_use`) so we can see what isn't working.

type Brief = { id: string; name: string; address: string; category: string; categoryLabel: string }
type Lines = { lines: string[]; held: string[]; current?: CurrentItems; dishes?: boolean }
type Choice = { label: string; listingId: string; listing: Brief } & Lines

/** Where a Food place's dishes were read: its menu's page, or photos of it
 *  (url null). */
type MenuRead = { url: string | null; dishes: { name: string; quote: string; checked: boolean }[] }
type ItemsProposal = { kind: 'items'; listingId: string | null; listing: Brief | null; asWritten: string; chain: boolean; ask: { question: string; choices: Choice[] } | null; items: ReadItem[]; menu?: MenuRead } & Lines
/** A menu that couldn't be read, and why (the read route's MenuWhy). */
type MenuFailed = { kind: 'menu'; listing: Brief | null; asWritten: string; why: string; note?: string | null }
type PlaceProposal = {
  kind: 'new_place'
  category: string | null
  categoryLabel: string | null
  place: PlaceRead
  items: ReadItem[]
  maybe: (Brief & Lines)[]
  /** What was read, as the add form's starting values. */
  seed: Partial<DirectoryResource> | null
}
type FieldsReading = {
  values: Record<string, unknown>
  before: Record<string, unknown>
  lines: string[]
  held: string[]
  notes: string[]
  askWhen: { key: string; question: string; oneDay: string } | null
}
type FieldsChoice = { label: string; listingId: string; listing: Brief } & FieldsReading
type FieldsProposal = { kind: 'fields'; listingId: string | null; listing: Brief | null; asWritten: string; ask: { question: string; choices: FieldsChoice[] } | null } & FieldsReading
type TimesProposal = { kind: 'times'; listing: Brief; item: DirectoryResource; minyanimKey: string | null; update: TimesUpdate | null }
type OtherProposal = { kind: 'ask_others' | 'not_update'; question?: string; note?: string | null; listing?: Brief | null }
type Proposal = ItemsProposal | FieldsProposal | PlaceProposal | TimesProposal | MenuFailed | OtherProposal
type Reading = { proposals: Proposal[]; photoUrls: string[] }

const MAX_PHOTOS = 3
// Photos, and a PDF (Oct 6): a shul's schedule often comes as a PDF flyer.
const PHOTO_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf']

/** A fields card's reading for the place it's about, or the branch picked. */
function fieldsReadingOf(p: FieldsProposal, picked: string | null): (FieldsReading & { listing: Brief }) | null {
  if (p.listing) return { ...p, listing: p.listing }
  const c = p.ask?.choices.find((x) => x.listingId === picked)
  return c ? { ...c, listing: c.listing } : null
}
const inputClass = 'w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-500 focus:outline-none'

export default function TellUsSheet({
  isOpen,
  onClose,
  about,
  category,
  placeholder,
  onEditYourself,
  yourselfLabel,
  heading,
  kind,
  add = false,
  query,
}: {
  isOpen: boolean
  onClose: () => void
  /** The listing it was opened from, if any. */
  about?: { id: string; name: string }
  /** The category page it was opened from, if any: what a place found with
   *  "Find the place" is added as, without asking. */
  category?: CategoryConfig
  /** What to do in the box, for a menu or a shul's times
   *  (tellUsPlaceholder); otherwise an example, changing every few
   *  seconds. */
  placeholder?: string
  /** From a listing: "Edit it yourself", the listing's own editor. */
  onEditYourself?: () => void
  /** What that's called, when it isn't "Edit it yourself": "Add one dish
   *  yourself" from the menu box. */
  yourselfLabel?: string
  /** Its first step's title, when it was opened for one thing: a shul's
   *  "Update their times" opens "Update Mekor Habracha’s times" (Oct 6). */
  heading?: string
  /** Opened for one thing: a shul's times, or "Add their menu". */
  kind?: TellKind
  /** Add (tracker 115, boards S1, S2): opens on "Add a place", the kinds,
   *  or on a category page on its "Add to <plural>", or the page's own
   *  form when its places aren't on Google (an Events page, an eruv). */
  add?: boolean
  /** What was searched for, the name to start with (boards R1, R2). */
  query?: string
}) {
  // Null until the screen is measured: drawn before that, a phone got the
  // computer's dialog for a frame, then its own sheet in its place, and
  // the focus went back to neither when it closed (Nov 27, once Find the
  // place's field took the focus as it opened).
  const isMobile = useMeasuredIsMobile()
  // Each step names itself: "Find the place", "Add to Food".
  const [stepTitle, setStepTitle] = useState<string | null>(null)
  // Back is the header's chevron, before the title, on every step that has
  // somewhere to go back to (asked for Oct 5: it was text at the bottom,
  // under a long form, and the listing's own edit already had the chevron).
  // The step says where it goes; the header only shows it.
  const [hasBack, setHasBack] = useState(false)
  const back = useRef<() => void>(() => {})
  // Each open starts at the first step, with its own title and no Back. Reset
  // on opening, not on closing: the box stays on the page while it slides
  // away (its caller keeps it mounted), and should leave as it was.
  const [opens, setOpens] = useState(0)
  const [wasOpen, setWasOpen] = useState(false)
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen)
    if (isOpen) {
      setOpens((n) => n + 1)
      setStepTitle(null)
      setHasBack(false)
    }
  }
  // Closed, by its X or by tapping outside it: its steps leave the address,
  // back over their entries, so Back from the page doesn't reopen nothing.
  const router = useRouter()
  useEffect(() => {
    if (isOpen) return
    const steps = () => stepCount(window.location.search, ['box'])
    if (steps() > 0) void moveBackTo(router, steps, () => withoutSteps(window.location.pathname, window.location.search, ['box']))
  }, [isOpen, router])
  // Named for what it does (Oct 10): "Tell us about…" read like feedback.
  const title =
    stepTitle ??
    heading ??
    (about && kind === 'menu' ? 'Add their menu' : about && kind === 'times' ? `Update ${about.name}` : WRITE_TITLE)
  const onBack = hasBack ? () => back.current() : undefined
  // The plain first screen says what it's for, under a large title.
  const lead = title === WRITE_TITLE && !hasBack ? WRITE_LEAD : undefined
  const body = (
    <TellUsBody
      key={opens}
      open={isOpen}
      about={about}
      pageCategory={category}
      placeholder={placeholder}
      onEditYourself={onEditYourself}
      yourselfLabel={yourselfLabel}
      kind={kind}
      add={add}
      query={query}
      onClose={onClose}
      onTitle={setStepTitle}
      onBack={(go) => {
        back.current = go ?? (() => {})
        setHasBack(!!go)
      }}
    />
  )
  if (isMobile === null) return null
  return isMobile ? (
    <Sheet isOpen={isOpen} onClose={onClose} title={title} lead={lead} onBack={onBack} size="content">
      {body}
    </Sheet>
  ) : (
    <ActionDialog isOpen={isOpen} onClose={onClose} title={title} lead={lead} onBack={onBack}>
      {body}
    </ActionDialog>
  )
}

export { addableCategories }

// The form's title, by the category's plural name (Oct 5): "Add a Food"
// read badly, and "Add to Food", "Add to Synagogues", "Add to WhatsApp
// Groups" read well for every category, a place or not.
const addTitle = (c: CategoryConfig) => `Add to ${c.pluralLabel || c.label}`
// What a new listing on this page might already be: the page's listings,
// and on a page of dated things only those still to come, so last year's
// "Chanukah party" isn't taken for this year's (Dec 5).
export function lookalikesFor(category: CategoryConfig, listings: DirectoryResource[], today: string | null): DirectoryResource[] {
  const mine = listings.filter((l) => l.category === category.id)
  const whenKey = whenFieldOf(category)
  if (!whenKey || !today) return mine
  return mine.filter((l) => comingUp((l as Record<string, unknown>)[whenKey], today))
}
// A page whose places aren't on Google (no addresses: WhatsApp groups, an
// eruv's area; or dated: an event) is added on its own form, with no
// search for the name: the rule the page's own Add and the admin's use
// (the user, Dec 7: WhatsApp Groups' Add asked for a name or address).
const straightToForm = (c: CategoryConfig | null | undefined) => !!c && !isCategorySyncEligible(c)

/** A read that is one place's fields and nothing else opens that place's
 *  Edit listing with them filled in (Nov 27, board P6b): its rows marked
 *  Changed, a wrong one fixed by tapping it. Anything the editor can't hold
 *  (a note for the admin, "from now on or just once?", a choice of branch)
 *  keeps the result's card. */
export function readForEditor(proposals: readonly Proposal[]): { listingId: string; values: Record<string, unknown> } | null {
  if (proposals.length !== 1) return null
  const p = proposals[0]
  if (p.kind !== 'fields' || !p.listing || p.askWhen || p.notes.length > 0 || Object.keys(p.values).length === 0) return null
  return { listingId: p.listing.id, values: p.values }
}

type Step = 'write' | 'result' | 'sent' | 'find' | 'kind' | 'add' | 'edit'
const STEPS: readonly Step[] = ['write', 'result', 'sent', 'find', 'kind', 'add', 'edit']
export type TellKind = 'times' | 'menu'

/** Why the box can't use a reading, as a code for the log; null when it can. */
export function whyCode(p: Proposal): string | null {
  if (p.kind === 'menu') return `menu_${p.why}`
  if (p.kind === 'times' && !p.update) return 'times_unread'
  if (p.kind === 'items' && !p.listing && !p.ask) return p.chain ? 'chain' : 'no_place'
  if (p.kind === 'ask_others') return 'guess'
  if (p.kind === 'not_update') return 'question'
  return null
}

const NOTHING_READ = {
  head: 'We couldn’t find a change to the guide in this.',
  line: 'Say what changed and where, or add a photo.',
  act: { label: 'Change what you sent', does: 'write' as const },
}

type WhyAct = { label: string; does: 'photo' | 'write' | 'retry' | 'share' }
/** Why the box can't use a reading, in a line and a sentence, and the one
 *  thing that works instead (Oct 10, canvas page "AI box"). */
export function whyOf(p: Proposal): { head: string; line: string; act: WhyAct } | null {
  if (!whyCode(p)) return null
  if (p.kind === 'menu') {
    const by: Record<string, [string, string, WhyAct]> = {
      which_place: ['We couldn’t tell which place this menu is for.', 'Say the place’s name with the menu.', { label: 'Say which place', does: 'write' }],
      one_menu: ['One menu at a time works best.', 'Send this one on its own.', { label: 'Change what you sent', does: 'write' }],
      ordering_app: ['Delivery apps don’t let us read their menus.', 'A screenshot of the menu works. Take one in the app, then add it here.', { label: 'Add a screenshot', does: 'photo' }],
      wont_open: ['Their menu page didn’t open for us.', 'A photo or screenshot of the menu works.', { label: 'Add a photo of the menu', does: 'photo' }],
      no_dishes: ['We found no main dishes there.', 'A photo of the menu usually works.', { label: 'Add a photo of the menu', does: 'photo' }],
      no_source: ['There’s no menu here to read.', 'Paste their menu or a link to it, or add a photo.', { label: 'Change what you sent', does: 'write' }],
      down: ['We couldn’t read the menu right now.', 'What you sent is kept. Try again in a minute.', { label: 'Try again', does: 'retry' }],
    }
    const [head, line, act] = by[p.why] ?? by.down
    return { head, line, act }
  }
  if (p.kind === 'times') return { head: 'We couldn’t find davening times in this.', line: 'A photo of the schedule usually works.', act: { label: 'Add a photo of the schedule', does: 'photo' } }
  if (p.kind === 'items') {
    const name = p.asWritten || 'that store'
    return p.chain
      ? { head: `This is about every ${name}, not one store.`, line: 'Say which one you saw it at.', act: { label: 'Say which store', does: 'write' } }
      : { head: `We couldn’t find “${name}” in the guide.`, line: 'Say which place it is, with its name as the guide has it.', act: { label: 'Say which place', does: 'write' } }
  }
  if (p.kind === 'ask_others') {
    return {
      head: p.listing ? `It sounds like news, not something you saw at ${p.listing.name}.` : 'It sounds like news or a guess, not something seen at a place.',
      line: 'If you saw it yourself, say where, and we’ll add it.',
      act: { label: 'Say where you saw it', does: 'write' },
    }
  }
  return {
    head: 'This reads like a question, not a change to the guide.',
    line: 'Neighbours answer questions in the WhatsApp groups, usually within the hour.',
    act: { label: 'Ask in a WhatsApp group', does: 'share' },
  }
}

export function TellUsBody({
  open = true,
  about: aboutProp,
  pageCategory,
  placeholder,
  onEditYourself,
  yourselfLabel,
  kind,
  onClose,
  onTitle,
  onBack,
  backFromStart,
  add = false,
  query,
}: {
  about?: { id: string; name: string }
  pageCategory?: CategoryConfig
  placeholder?: string
  onEditYourself?: () => void
  yourselfLabel?: string
  kind?: TellKind
  onClose: () => void
  onTitle: (title: string | null) => void
  /** Where the header's Back goes from this step, or nothing. */
  onBack: (go: (() => void) | null) => void
  /** Back from the first step, when the box was opened from another one:
   *  "Add a minyan"'s whole-schedule link (Oct 6). */
  backFromStart?: () => void
  /** Whether the box is open: closed, its steps leave the address. */
  open?: boolean
  /** Opens on Add (TellUsSheet's add). */
  add?: boolean
  /** What the name search starts with. */
  query?: string
}) {
  const community = useCommunitySlug()
  const categories = useCategories()
  // The listing it's about (board L2): its chip can be taken off, and then
  // it's about nothing in particular.
  const [about, setAbout] = useState(aboutProp)
  // Every Add opens on the box, with what was typed already in it (Dec
  // 24). Until then an Add (a search that found nothing, a page's own Add)
  // opened on the form to fill in by hand: the kinds of place, or the
  // page's own "Add to Food". A visitor's words now fill the place in
  // themselves (messageDraft.ts), so there is one thing to do (the user:
  // "then it's just one thing for a viewer to see/do").
  const root = 'write' as Step
  const [step, setStepOnly] = useState<Step>(root)
  // Filling it in yourself: the listing found, or the place to add, and
  // where Back goes from there.
  const [listings, setListings] = useState<DirectoryResource[] | null>(null)
  const [editing, setEditing] = useState<DirectoryResource | null>(null)
  const [adding, setAdding] = useState<{ category: CategoryConfig; place?: PlaceSelectResult; address?: string; coords?: { lat: number; lng: number } | null; name?: string } | null>(
    root === 'add' && pageCategory ? { category: pageCategory, name: query || undefined } : null,
  )
  const [findFrom, setFindFrom] = useState<Step>(root)
  const setStep = (next: Step, title: string | null = null) => {
    setStepOnly(next)
    onTitle(title)
  }
  const addable = addableCategories(categories)
  // Counting Add (lib/addCounting.ts): once per open, then each way taken,
  // and the send. Only the Add box (opened on Find the place).
  const way = useRef<AddWay | null>(null)
  const counting = add
  const takeWay = (next: AddWay) => {
    if (!counting || way.current === next) return
    way.current = next
    countAddWay(next)
  }
  const counted = useRef(false)
  const countOpen = useEffectEvent(() => countAddOpened(pageCategory ? 'category' : 'site', !!query))
  useEffect(() => {
    if (!counting || !open || counted.current) return
    counted.current = true
    countOpen()
    // Opened on the form, it's filled in by hand.
    if (root === 'add') {
      way.current = 'by_hand'
      countAddWay('by_hand')
    }
  }, [counting, open, root])
  const sentByWay = () => {
    if (counting && way.current) countAddSent(way.current)
  }
  // `back`: returning to the search from what was found, keeping where the
  // search itself goes back to.
  // What a place found is added as: the page's category, or the one the
  // reader put a new place in.
  const [findCategory, setFindCategory] = useState<CategoryConfig | undefined>(pageCategory)
  const openFind = (back = false, category = findCategory) => {
    if (!back) {
      setFindFrom(step)
      setFindCategory(category)
    }
    setStep('find', category ? addTitle(category) : 'Find the place')
    void loadListings()
  }
  // Add a place (board S1): the kinds, a kind picked goes to its name (S2),
  // or straight to its form when its places aren't on Google.
  const [kindQuery, setKindQuery] = useState('')
  const openKind = () => {
    setKindQuery('')
    setStep('kind', KIND_TITLE)
    void loadListings()
  }
  const pickKind = (c: CategoryConfig) => {
    setFindCategory(c)
    if (straightToForm(c)) {
      setAdding({ category: c, name: query || undefined })
      setStep('add', addTitle(c))
    } else {
      setFindFrom('kind')
      setStep('find', addTitle(c))
    }
    void loadListings()
  }
  // The day the listings were loaded, in the community's own timezone: an
  // event gone by isn't one being added again.
  const timezone = useCommunityTimezone()
  const [today, setToday] = useState<string | null>(null)
  // One fetch however many steps ask before it lands (Add a place, then a
  // kind picked straight away). Held in state, not a ref: the steps that
  // ask are built during render, and the compiler can't see they only run
  // on a tap.
  const [loading] = useState<{ current: Promise<DirectoryResource[]> | null }>(() => ({ current: null }))
  const loadListings = (): Promise<DirectoryResource[]> => {
    if (listings) return Promise.resolve(listings)
    loading.current ??= fetch(withCommunity('/api/resources', community))
      .then((r) => r.json())
      .then((j: { resources?: DirectoryResource[] }) => j.resources ?? [])
      .catch(() => [] as DirectoryResource[])
      .then((all) => {
        setToday(todayIn(timezone))
        setListings(all)
        return all
      })
    return loading.current
  }
  // Find the place marks the guide's own places as soon as it opens.
  const loadOnOpen = useEffectEvent(() => void loadListings())
  useEffect(() => {
    if (root !== 'write') loadOnOpen()
  }, [root])
  // "Change something else about Trader Joe's": the listing's own editor.
  const openEdit = async (id: string) => {
    const l = (await loadListings()).find((x) => x.id === id)
    if (!l) return
    setEditing(l)
    setEditFrom('result')
    setStep('edit', l.name)
  }
  // The kind is picked first (board S1), so a place found always has one;
  // without one (the reader's new place), the kinds come first.
  const startAdding = (start: Omit<NonNullable<typeof adding>, 'category'>, category = findCategory) => {
    if (category) {
      setAdding({ ...start, category })
      setStep('add', addTitle(category))
    } else openKind()
  }
  const fetchOrPreview = useFetchOrPreview()
  const turnstileActive = useTurnstileActive()
  const startText = add && query ? query : ''
  const [text, setText] = useState(startText)
  const [photos, setPhotos] = useState<{ file: File; preview: string }[]>([])
  const [reading, setReading] = useState<Reading | null>(null)
  const [busy, setBusy] = useState<'read' | 'send' | null>(null)
  // In a phone's sheet: it asks before a stray tap closes it over words
  // typed, or a photo added, and not sent yet. Not once they've been read
  // back (those cards have their own Send), and not for the words the
  // box opened with.
  useUnsentInSheet((text.trim() !== startText.trim() || photos.length > 0) && !reading && busy === null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [picked, setPicked] = useState<Record<number, string | null>>({})
  // A new place the reader found, being found on Google and filled in, and
  // the ones already sent that way.
  const [aiPlace, setAiPlace] = useState<{ card: number; query: string; values: Partial<DirectoryResource> } | null>(null)
  // What's it called? keeps what was typed, so Back from the form finds
  // it there again rather than an empty search.
  const [findTyped, setFindTyped] = useState<string | null>(null)
  const [sentCards, setSentCards] = useState<Set<number>>(new Set())
  // A fields card's own fixes, and its answer to "from now on, or just once?"
  const [fixes, setFixes] = useState<Record<number, Record<string, unknown>>>({})
  const [whens, setWhens] = useState<Record<number, 'always' | 'once'>>({})
  // A store card's items as the person left them: removed, changed, added.
  const [itemEdits, setItemEdits] = useState<Record<number, ReadItem[]>>({})
  // Where Back goes from a listing's editor: the result it was opened from,
  // or the search.
  const [editFrom, setEditFrom] = useState<'find' | 'result' | 'read'>('find')
  // What a read put in the listing's editor (board P6b), sent as a message.
  const [editRead, setEditRead] = useState<Record<string, unknown> | null>(null)
  // A row of the editor open (or a minyan, a person in one): its title in
  // the header, and Back closes it (Oct 11).
  const [editorStep, setEditorStep] = useState<EditorStep | null>(null)
  const editorTitle = editorStep?.title ?? null
  // A row, a minyan or a person the address asks the editor to open.
  const [editorAsk, setEditorAsk] = useState<StepAsk | null>(null)
  const askEditor = (path: readonly string[]) => setEditorAsk((a) => ({ path, n: (a?.n ?? 0) + 1 }))

  // Each step is an entry in the browser's history, with its own address
  // (?box=find/add, then the editor's row: ?box=find/add/hours), so the
  // browser's Back goes back a step, as the header's does, instead of
  // closing the box and losing what was typed (the user, Nov 10). The path
  // is where the header's Back goes from each step, read the other way.
  // Opened on Add, its first step is the kinds (or a page's name, or its
  // form), and the box is "Not sure" under it (?box=kind/write); opened as
  // Tell us, "Add a place yourself" is under the box (?box=kind).
  const writePath: string[] = root === 'write' ? [] : ['write']
  const kindPath: string[] = root === 'kind' ? [] : ['kind']
  const resultPath = [...writePath, 'result']
  const findPath = (): string[] =>
    findFrom === 'result' ? [...resultPath, 'find'] : root === 'find' ? [] : findFrom === 'write' ? [...writePath, 'find'] : [...kindPath, 'find']
  const pathOf = (s: Step): string[] | null => {
    if (s === 'write') return writePath
    if (s === 'result') return reading ? resultPath : null
    if (s === 'sent') return ['sent']
    if (s === 'kind') return root === 'kind' ? [] : root === 'write' ? ['kind'] : null
    if (s === 'find') return root === 'add' ? null : findPath()
    if (s === 'add') {
      if (!adding) return null
      if (root === 'add') return []
      return straightToForm(adding.category) ? [...(pageCategory ? writePath : kindPath), 'add'] : [...findPath(), 'add']
    }
    if (!editing) return null
    return editFrom === 'result' ? [...resultPath, 'edit'] : editFrom === 'read' ? [...writePath, 'edit'] : [...findPath(), 'edit']
  }
  const inEditor = step === 'add' || step === 'edit'
  const boxPath = open ? [...(pathOf(step) ?? []), ...(inEditor ? (editorStep?.path ?? []) : [])] : []
  const titleOf = (s: Step): string | null =>
    s === 'write' ? WRITE_TITLE : s === 'find' ? (findCategory ? addTitle(findCategory) : 'Find the place') : s === 'kind' ? KIND_TITLE : s === 'add' && adding ? addTitle(adding.category) : s === 'edit' && editing ? editing.name : null
  useStepsInAddress('box', boxPath, (to) => {
    for (const s of STEPS) {
      const at = pathOf(s)
      if (!at || to.length < at.length || at.some((x, i) => x !== to[i])) continue
      const rest = to.slice(at.length)
      if (rest.length > 0 && s !== 'add' && s !== 'edit') continue
      setStep(s, titleOf(s))
      if (s === 'add' || s === 'edit') askEditor(rest)
      return
    }
  })
  // Only when the editor's own step changes: the steps set their titles.
  const titleFromEditor = useEffectEvent((title: string | null | undefined) => {
    if (step === 'edit' && editing) onTitle(title ?? editing.name)
    else if (step === 'add' && adding) onTitle(title ?? addTitle(adding.category))
  })
  useLayoutEffect(() => titleFromEditor(editorTitle), [editorTitle])
  // One place at a time (agreed Oct 5): which one is showing, among those
  // not sent yet; and what's been sent, for the thank-you and its email.
  const [at, setAt] = useState(0)
  const [sentList, setSentList] = useState<{ name: string; what: string }[]>([])
    // A post sent as it is (board S1b): its id, for the email and You.
  const [sentPost, setSentPost] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const textArea = useRef<HTMLTextAreaElement>(null)
  // The reader didn't answer: say so, keep what was written (Oct 10).
  const [down, setDown] = useState(false)
  // A screenshot pasted, or photos dropped, anywhere in the box (asked for
  // Oct 5: on desktop, a photo could only be added with the button). The
  // count, not a flag: dragging over the textarea inside fires a leave
  // for the box itself.
  const [dragging, setDragging] = useState(0)
  const textId = useId()
  // The example in the empty box changes every few seconds (board P2).
  const [example, setExample] = useState(0)
  const empty = text.length === 0 && step === 'write'
  useEffect(() => {
    if (!empty) return
    const t = setInterval(() => setExample((n) => (n + 1) % TELL_US_EXAMPLES.length), 3500)
    return () => clearInterval(t)
  }, [empty])
  const pending = useRef<(token: string) => void>(() => {})

  // Each preview is freed when its photo is removed, and the rest when the
  // box closes.
  const previews = useRef(new Set<string>())
  useEffect(() => {
    const live = previews.current
    return () => live.forEach((u) => URL.revokeObjectURL(u))
  }, [])

  const start = (kind: 'read' | 'send', run: (token: string) => void) => {
    setBusy(kind)
    setError(null)
    setAttempt((n) => n + 1)
    pending.current = run
    if (!turnstileActive) run('')
  }

  const read = async (token: string) => {
    try {
      const body = new FormData()
      body.set('text', text)
      for (const p of photos) body.append('file', p.file)
      if (about) body.set('listingId', about.id)
      if (kind === 'menu') body.set('mode', 'menu')
      body.set('turnstileToken', token)
      body.set('company', '')
      // The admin console's preview reads nothing: an answer that says so.
      const res = await fetchOrPreview(withCommunity('/api/message/read', community), { method: 'POST', body }, { ok: false, error: PREVIEW_READ_ERROR }).catch(() => null)
      const json = ((await res?.json().catch(() => null)) ?? {}) as { ok?: boolean; error?: string; code?: string } & Partial<Reading>
      // No answer, or the reader failed: its own screen, with Try again.
      if (!res || json.code === 'down') {
        setDown(true)
        track('tell_us_cant_use', { why: 'down' })
        return
      }
      if (!res.ok || !json.ok || !json.proposals) throw new Error(json.error ?? 'failed')
      setDown(false)
      for (const p of json.proposals) {
        const why = whyCode(p)
        if (why) track('tell_us_cant_use', { why })
      }
      if (json.proposals.length === 0) track('tell_us_cant_use', { why: 'nothing' })
      setReading({ proposals: json.proposals, photoUrls: json.photoUrls ?? [] })
      setSentCards(new Set())
      setAt(0)
      setToast(null)
      setPicked({})
      setFixes({})
      setWhens({})
      setItemEdits({})
      const forEditor = readForEditor(json.proposals)
      const listing = forEditor && (await loadListings()).find((l) => l.id === forEditor.listingId)
      if (forEditor && listing) {
        setEditing(listing)
        setEditRead(forEditor.values)
        setEditFrom('read')
        setStep('edit', listing.name)
        return
      }
      setEditRead(null)
      setStep('result')
    } catch (e) {
      setError(e instanceof Error && e.message !== 'failed' ? e.message : 'Couldn’t read it right now. Please try again.')
    } finally {
      setBusy(null)
    }
  }

  // The box opened for any update sends a post as it is, and an admin
  // checks what the AI reads from it afterwards (Nov 27, boards S1b, S2):
  // the sender waits on nothing and checks nothing. A menu's and a
  // shul's times still read while they wait, for them to check.
  const sendsAsIs = !kind
  const sendPost = async (token: string) => {
    try {
      const body = new FormData()
      body.set('text', text)
      for (const p of photos) body.append('file', p.file)
      if (about) body.set('listingId', about.id)
      body.set('turnstileToken', token)
      body.set('company', '')
      // The admin console's preview sends nothing: an answer that says so.
      const res = await fetchOrPreview(withCommunity('/api/message/queue', community), { method: 'POST', body }, { ok: false, error: PREVIEW_SEND_ERROR }).catch(() => null)
      const json = ((await res?.json().catch(() => null)) ?? {}) as { ok?: boolean; error?: string; id?: string | null }
      if (!res?.ok || !json.ok) throw new Error(json.error ?? 'failed')
      if (json.id) {
        setSentPost(json.id)
        recordUpdates(community, 'message', [json.id], about?.name ?? postName(text), text.trim() ? 'Post' : 'Photo', Date.now(), text.trim() ? { text: text.trim() } : undefined)
      }
      track('tell_us_sent_post', { photos: photos.length })
      sentByWay()
      setStep('sent')
    } catch (e) {
      setError(e instanceof Error && e.message !== 'failed' ? e.message : 'That didn’t send. Please try again.')
    } finally {
      setBusy(null)
    }
  }

  // What one card's Send files: its store (the one read, or the branch
  // picked) with what it carries, or its other fields. A new place goes with
  // the add form, and a shul's times with their own box.
  const proposals = reading?.proposals ?? []
  const payloadOf = (i: number): { stores: { listingId: string; items: ReadItem[]; menu?: { url: string | null } }[]; edits: { listingId: string; values: Record<string, unknown>; notes: string[] }[] } | null => {
    const p = proposals[i]
    if (p?.kind === 'items') {
      const id = p.listingId ?? picked[i] ?? null
      const read = p.listingId ? p : p.ask?.choices.find((c) => c.listingId === id)
      const items = itemEdits[i] ?? p.items
      return id && read && changingItems(read.current ?? { always: [], sometimes: [] }, items).length
        ? { stores: [{ listingId: id, items, ...(p.menu ? { menu: { url: p.menu.url } } : {}) }], edits: [] }
        : null
    }
    if (p?.kind === 'new_place' && picked[i] && p.maybe.find((m) => m.id === picked[i])?.lines.length) {
      return { stores: [{ listingId: picked[i]!, items: p.items }], edits: [] }
    }
    if (p?.kind === 'fields') {
      const r = fieldsReadingOf(p, picked[i] ?? null)
      if (!r || (r.askWhen && !whens[i])) return null
      const values = { ...r.values, ...fixes[i] }
      const notes = [...r.notes]
      if (r.askWhen && whens[i] === 'once') {
        delete values[r.askWhen.key]
        notes.push(r.askWhen.oneDay)
      }
      return Object.keys(values).length || notes.length ? { stores: [], edits: [{ listingId: r.listing.id, values, notes }] } : null
    }
    return null
  }
  /** A card's place and what it sent, for the counter and the thank-you. */
  const describe = (i: number): { name: string; what: string } => {
    const p = proposals[i]
    if (p?.kind === 'items') {
      const c = p.ask?.choices.find((x) => x.listingId === picked[i])
      const read = p.listing ? p : c
      const items = changingItems(read?.current ?? { always: [], sometimes: [] }, itemEdits[i] ?? p.items)
      return { name: (p.listing ?? c?.listing)?.name ?? (p.asWritten || 'A store'), what: items.map((x) => (x.availability === 'stopped' ? `− ${x.name}` : `+ ${x.name}`)).join(', ') }
    }
    if (p?.kind === 'fields') {
      const r = fieldsReadingOf(p, picked[i] ?? null)
      return { name: r?.listing.name ?? (p.asWritten || 'A place'), what: r ? [...new Set(r.lines.map((l) => l.split(':')[0].split(',')[0]))].join(', ') || 'A note' : '' }
    }
    if (p?.kind === 'new_place') {
      const same = p.maybe.find((m) => m.id === picked[i])
      return same ? { name: same.name, what: same.lines.join(', ') } : { name: p.place.name, what: 'New place' }
    }
    if (p?.kind === 'times') return { name: p.listing.name, what: 'Davening times' }
    if (p?.kind === 'menu') return { name: p.listing?.name ?? (p.asWritten || 'A place'), what: '' }
    return { name: '', what: '' }
  }
  const PLACES = new Set(['items', 'fields', 'new_place', 'times', 'menu'])
  // One card per place: a store's items and its hours, read as two
  // proposals, are one place to check and one Send (said Oct 5: several
  // changes to one listing stay together).
  const groups: number[][] = []
  const byPlace = new Map<string, number[]>()
  proposals.forEach((p, i) => {
    if (!PLACES.has(p.kind)) return
    const key = (p.kind === 'items' || p.kind === 'fields') && p.listingId ? p.listingId : p.kind === 'menu' && p.listing ? p.listing.id : `#${i}`
    const g = byPlace.get(key)
    if (g) g.push(i)
    else {
      byPlace.set(key, [i])
      groups.push(byPlace.get(key)!)
    }
  })
  const queue = groups.filter((g) => !g.every((i) => sentCards.has(i)))
  // Sending the last one shows the one before it (agreed Oct 5: 3 of 3 sent
  // is 2 of 2, the previous place).
  const pos = Math.min(at, Math.max(0, queue.length - 1))
  const cur = queue[pos]
  /** What a card sends, a line each, for What you sent on You. */
  const sentLinesOf = (i: number): string[] => {
    const p = proposals[i]
    if (p?.kind === 'fields') return fieldsReadingOf(p, picked[i] ?? null)?.lines ?? []
    if (p?.kind === 'new_place') return p.maybe.find((m) => m.id === picked[i])?.lines ?? []
    const what = describe(i).what
    return what ? [what] : []
  }
  const describeAll = (g: number[]) => ({ name: describe(g[0]).name, what: g.map((i) => describe(i).what).filter(Boolean).join(', ') })
  // Waiting on a choice only the person can make: which branch, or "every
  // Wednesday or just this one?". The card's Send waits with it.
  const waiting = (i: number) => {
    const p = proposals[i]
    if ((p.kind === 'items' || p.kind === 'fields') && !p.listingId && p.ask && !picked[i]) return true
    return p.kind === 'fields' && !!fieldsReadingOf(p, picked[i] ?? null)?.askWhen && !whens[i]
  }
  const groupPayload = (g: number[]) => {
    if (g.some(waiting)) return null
    const parts = g.map(payloadOf).filter((x) => x !== null)
    return parts.length ? { stores: parts.flatMap((x) => x.stores), edits: parts.flatMap((x) => x.edits) } : null
  }
  const markSent = (g: number[]) => {
    setSentCards((s) => new Set([...s, ...g]))
    setSentList((l) => [...l, describeAll(g)])
    setToast(`Sent: ${describeAll(g).name}`)
    if (queue.every((q) => q === g)) setStep('sent')
  }

  const viaMessage = (targetId?: string): SendVia => ({ payload, submittedBy, company, turnstileToken }) =>
    fetchOrPreview(withCommunity('/api/message/send', community), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, photoUrls: reading?.photoUrls ?? [], forms: [{ submission: payload, ...(targetId ? { targetId } : {}) }], email: submittedBy?.email ?? '', turnstileToken, company }),
    })

  const send = async (token: string, g: number[]) => {
    try {
      const res = await fetchOrPreview(withCommunity('/api/message/send', community), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, photoUrls: reading?.photoUrls ?? [], ...groupPayload(g), turnstileToken: token, company: '' }),
      })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; ids?: string[] }
      if (!res.ok || !json.ok) throw new Error(json.error ?? 'failed')
      recordUpdates(community, 'submission', json.ids ?? [], describeAll(g).name, 'Changes', Date.now(), sentFromLines(g.flatMap(sentLinesOf)))
      markSent(g)
    } catch (e) {
      setError(e instanceof Error && e.message !== 'failed' ? e.message : 'That didn’t send. Please try again.')
    } finally {
      setBusy(null)
    }
  }

  const addPhotos = (files: FileList | File[] | null) => {
    if (!files) return
    const room = MAX_PHOTOS - photos.length
    const added = [...files].filter((f) => PHOTO_TYPES.includes(f.type)).slice(0, room).map((file) => ({ file, preview: URL.createObjectURL(file) }))
    for (const a of added) previews.current.add(a.preview)
    setPhotos((ps) => [...ps, ...added])
  }

  const canRead = text.trim().length >= 3 || photos.length > 0

  // Back from each step: what was read goes back to what was written, the
  // search to wherever it was opened from, a listing's editor to what was
  // read or to the search, and the form to the search. A layout effect, so
  // the header has the step's own Back before anything can be clicked: a
  // plain effect can run after a quick tap, which then went back from the
  // step before (the test caught it, about one run in three).
  useLayoutEffect(() => {
    const go: Record<Step, (() => void) | null> = {
      write: root === 'write' ? (backFromStart ?? null) : root === 'kind' ? () => openKind() : null,
      sent: null,
      result: () => setStep('write', titleOf('write')),
      kind: root === 'kind' ? (backFromStart ?? null) : () => setStep('write', WRITE_TITLE),
      find: findFrom === 'result' ? () => setStep('result') : root === 'find' ? (backFromStart ?? null) : findFrom === 'kind' ? () => openKind() : () => setStep('write', WRITE_TITLE),
      add: editorStep
        ? editorStep.back
        : root === 'add'
          ? (backFromStart ?? null)
          : adding && straightToForm(adding.category)
            ? pageCategory
              ? () => setStep('write', WRITE_TITLE)
              : () => openKind()
            : () => openFind(true),
      edit: editorStep ? editorStep.back : () => (editFrom === 'result' ? setStep('result') : editFrom === 'read' ? setStep('write', titleOf('write')) : openFind(true)),
    }
    onBack(go[step])
  })

  // Asking the group, for a question the box can't use (as a search that
  // found nothing does, AskTheGroup).
  const { share } = useShareLink(routes.ask(community, text.trim()), text.trim(), () => askMessage(text.trim()))
  const backToWrite = () => {
    setStep('write', titleOf('write'))
    requestAnimationFrame(() => textArea.current?.focus())
  }
  const retry = () => start('read', (token) => void read(token))
  /** What a "can't use it" button does, run when it's tapped. */
  const runAct = (act: WhyAct) => {
    if (act.does === 'photo') fileInput.current?.click()
    else if (act.does === 'write') backToWrite()
    else if (act.does === 'retry') retry()
    else if (act.does === 'share') {
      track('asked_group')
      void share()
    }
  }
  // The other path, under the box: the listing's own editor, or whatever
  // opened the box offers. The listing's own editor only while the box is
  // still about it: with its chip taken off, the box is about nothing in
  // particular, and has no other path. "Add a place yourself" was that
  // path (board P2) until Dec 24: a new place is sent in words, and fills
  // itself in.
  const yourself = onEditYourself && (about || !aboutProp) ? { label: yourselfLabel ?? 'Edit it yourself', run: onEditYourself } : null
  const yourselfLink = yourself ? (
    <button
      type="button"
      onClick={() => yourself.run()}
      className="mx-4 mt-1 flex min-h-11 w-[calc(100%-2rem)] cursor-pointer items-center gap-3 border-t border-slate-100 px-1 py-3.5 text-left text-[1rem] font-bold text-slate-700 hover:text-primary"
      data-testid="tell-us-yourself"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M4 6h10M4 12h16M4 18h7" />
      </svg>
      <span className="flex-1">{yourself.label}</span>
      <ChevronRightIcon className="h-[18px] w-[18px] text-slate-400" />
    </button>
  ) : null
  // What the result shows now: one place's readings, or (with no place)
  // the rest. When none of it can be used, its first fix is the button.
  const shown = cur === undefined ? proposals.map((_, i) => i).filter((i) => !PLACES.has(proposals[i].kind)) : cur
  const whys = shown.map((i) => whyOf(proposals[i]))
  // Nothing read at all: a screen of its own, not a blank one.
  const nothingRead = proposals.length === 0
  const firstWhy = whys.find((w) => w !== null) ?? (nothingRead ? NOTHING_READ : null)
  const allWhy = (shown.length > 0 && whys.every((w) => w !== null)) || nothingRead
  const primary = 'h-12 w-full cursor-pointer rounded-full bg-primary px-4 text-[1rem] font-bold text-white hover:bg-primary-dark disabled:cursor-default disabled:bg-slate-200 disabled:text-slate-500'

  // Sent (board P4): a check, a thank-you, Done; no email asked.
  if (step === 'sent' && sentPost && sentList.length === 0) {
    return (
      <div className="flex min-h-[340px] flex-col p-1" data-testid="tell-us-sent">
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-8 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#166534" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12l5 5 9-10" />
            </svg>
          </span>
          <p className="text-[1.375rem] font-extrabold text-slate-900">Sent. Thank you.</p>
          <p className="text-[1rem] leading-snug text-slate-600">Someone who keeps the guide will check it.</p>
        </div>
        <div className="space-y-2.5">
          <button type="button" onClick={onClose} className={primary}>
            Done
          </button>
          <button
            type="button"
            onClick={() => {
              setText('')
              setPhotos([])
              setSentPost(null)
              setStep('write', WRITE_TITLE)
            }}
            className="h-12 w-full cursor-pointer rounded-full border border-slate-300 bg-white px-4 text-[1rem] font-bold text-ink hover:bg-slate-50"
          >
            Tell us something else
          </button>
        </div>
      </div>
    )
  }

  if (step === 'sent') {
    return (
      <div className="space-y-3 p-1" data-testid="tell-us-sent">
        <p className="text-[1.0625rem] font-extrabold text-slate-900">Thank you</p>
        <p className="text-[0.90625rem] leading-snug text-slate-700">
          {sentList.length === 1 ? 'Your update is with an admin.' : `Your ${sentList.length} updates are with an admin.`} They check each one before it shows in the guide.
        </p>
        <ul className="divide-y divide-slate-100 border-y border-slate-100">
          {sentList.map((x, k) => (
            <li key={k} className="flex justify-between gap-3 py-2 text-[0.875rem]">
              <span className="font-semibold text-slate-900">{x.name}</span>
              <span className="text-right text-slate-500">{x.what}</span>
            </li>
          ))}
        </ul>
        <button type="button" onClick={onClose} className={primary}>
          Done
        </button>
      </div>
    )
  }

  const hasFiles = (e: React.DragEvent) => [...e.dataTransfer.types].includes('Files')
  const writing = step === 'write'
  return (
    <div
      className="relative space-y-3 p-1"
      data-testid="tell-us"
      onPaste={(e) => {
        if (!writing) return
        const files = [...e.clipboardData.files].filter((f) => PHOTO_TYPES.includes(f.type))
        if (files.length === 0) return
        e.preventDefault()
        addPhotos(files)
      }}
      onDragEnter={(e) => writing && hasFiles(e) && setDragging((n) => n + 1)}
      onDragLeave={(e) => writing && hasFiles(e) && setDragging((n) => Math.max(0, n - 1))}
      onDragOver={(e) => writing && hasFiles(e) && e.preventDefault()}
      onDrop={(e) => {
        if (!writing || !hasFiles(e)) return
        e.preventDefault()
        setDragging(0)
        addPhotos(e.dataTransfer.files)
      }}
    >
      {writing && dragging > 0 && (
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center rounded-xl border-[3px] border-dashed border-slate-400 bg-slate-50/90" data-testid="tell-us-drop">
          <p className="text-[1.0625rem] font-extrabold text-ink">{photos.length >= MAX_PHOTOS ? `Up to ${MAX_PHOTOS} photos` : 'Drop to add the photo'}</p>
        </div>
      )}
      {/* The photo picker, kept mounted: a "can't use it" screen's "Add a
          photo" opens it from the result, and the photo goes back to the box. */}
      <input
        ref={fileInput}
        type="file"
        accept={PHOTO_TYPES.join(',')}
        multiple
        className="hidden"
        aria-label="Add a photo"
        onChange={(e) => {
          addPhotos(e.target.files)
          e.target.value = ''
          setDown(false)
          if (step !== 'write') setStep('write', titleOf('write'))
        }}
      />
      {step === 'write' && down && (
        <>
          <WhyBlock head="The reader isn’t answering right now." line="What you wrote is kept. Try again in a minute." />
          <button type="button" disabled={busy === 'read'} onClick={retry} className={primary}>
            {busy === 'read' ? 'Reading…' : 'Try again'}
          </button>
          {yourselfLink}
        </>
      )}
      {step === 'write' && !down && (
        <>
          {/* What it's about, under the title, when that's a place's menu. */}
          {kind === 'menu' && about && <p className="-mt-1 text-[0.875rem] text-muted">{about.name}</p>}
          {/* AI says so before it reads (Nov 27, board R4), where the
              sender checks the read: a menu, a shul's times. A post sent
              as it is has no tag (board S1b): the AI shows only where
              someone checks it, the admin. */}
          {!sendsAsIs && (
            <p className="flex items-center gap-2 text-[0.875rem] text-slate-600" data-testid="read-by-ai">
              <AiTag />
              You check it before it’s sent.
            </p>
          )}
          {/* The box (board P2): its bar holds Photo and Send. */}
          <div className="flex min-h-[200px] flex-col gap-2.5 rounded-[18px] border-2 border-slate-300 bg-white p-4 focus-within:border-slate-500" data-testid="tell-us-box">
            {/* What it's about, from a listing (board L2), with a way to
                take it off. */}
            {sendsAsIs && about && (
              <span className="inline-flex max-w-full items-center gap-1.5 self-start rounded-full bg-slate-100 py-1.5 pr-2 pl-3 text-[0.875rem] font-bold text-ink" data-testid="tell-us-about">
                <PinIcon className="h-[15px] w-[15px]" />
                <span className="truncate">{about.name}</span>
                <button type="button" aria-label="Take it off" onClick={() => setAbout(undefined)} className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-slate-200">
                  <CloseIcon className="h-3.5 w-3.5" />
                </button>
              </span>
            )}
            <label htmlFor={textId} className="sr-only">
              Your message
            </label>
            <textarea
              ref={textArea}
              id={textId}
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={4}
              placeholder={placeholder ?? (about ? 'Closed for good, moved, new hours' : `e.g. ${TELL_US_EXAMPLES[example]}`)}
              className="block w-full flex-1 resize-none border-0 bg-transparent p-0 text-[1.125rem] leading-snug text-ink placeholder:text-slate-500 focus:outline-none"
            />
            {photos.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {photos.map((p, i) => (
                  <div key={p.preview} className="relative">
                    {p.file.type === 'application/pdf' ? (
                      <span title={p.file.name} className="flex h-16 w-16 flex-col items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-[0.75rem] font-bold text-slate-600">
                        PDF
                        <span className="w-14 truncate text-center text-[0.65625rem] font-normal">{p.file.name}</span>
                      </span>
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element -- a local preview of the visitor's own photo
                      <img src={p.preview} alt={`Photo ${i + 1}`} className="h-16 w-16 rounded-md border border-slate-200 object-cover" />
                    )}
                    <button
                      type="button"
                      aria-label={`Remove photo ${i + 1}`}
                      onClick={() => {
                        URL.revokeObjectURL(p.preview)
                        previews.current.delete(p.preview)
                        setPhotos((ps) => ps.filter((x) => x !== p))
                      }}
                      className="absolute -top-2 -right-2 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-slate-800 text-sm text-white"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={photos.length >= MAX_PHOTOS}
                onClick={() => fileInput.current?.click()}
                className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-slate-100 px-3.5 text-[0.9375rem] font-bold text-slate-700 hover:bg-slate-200 disabled:cursor-default disabled:text-slate-400"
              >
                <CameraIcon className="h-[18px] w-[18px]" />
                {kind === 'menu' ? 'Photos or PDF' : 'Photo'}
              </button>
              {photos.length > 0 && <span className="text-[0.78125rem] text-slate-500">{`${photos.length} of ${MAX_PHOTOS}`}</span>}
              {sendsAsIs && (
                <button
                  type="button"
                  disabled={!canRead || busy === 'send'}
                  onClick={() => start('send', (token) => void sendPost(token))}
                  className="ml-auto h-11 cursor-pointer rounded-full bg-primary px-[22px] text-[1rem] font-extrabold text-white hover:bg-primary-dark disabled:cursor-default disabled:bg-slate-200 disabled:text-slate-500"
                >
                  {busy === 'send' ? 'Sending…' : 'Send'}
                </button>
              )}
            </div>
          </div>
          {!sendsAsIs && (
            <div className="pt-2">
              <button type="button" disabled={!canRead || busy === 'read'} onClick={() => start('read', (token) => void read(token))} className={primary}>
                {busy === 'read' ? 'Reading…' : kind === 'menu' ? 'Read the menu' : 'Read the times'}
              </button>
            </div>
          )}
          {yourselfLink}
        </>
      )}

      {step === 'result' && reading && (
        <>
          {toast && <p className="text-center text-[0.84375rem] font-bold text-emerald-700">{toast}</p>}
          {queue.length > 1 && cur !== undefined && (
            <div className="flex items-center gap-2" data-testid="tell-us-count">
              <button type="button" aria-label="Previous place" onClick={() => setAt((pos - 1 + queue.length) % queue.length)} className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50">
                ‹
              </button>
              <p className="flex-1 text-center text-[0.875rem] font-bold text-slate-600">
                {describeAll(cur).name} · <span className="text-slate-900">{pos + 1} of {queue.length}</span>
              </p>
              <button type="button" aria-label="Next place" onClick={() => setAt((pos + 1) % queue.length)} className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50">
                ›
              </button>
            </div>
          )}
          {/* No intro line (Oct 10): the card's "Read by AI" tag says it. */}
          {nothingRead && <WhyBlock head={NOTHING_READ.head} line={NOTHING_READ.line} />}
          {shown.map((i, k, all) => {
            const p = proposals[i]
            const why = whys[k]
            // Can't use it: why, and its one fix. On its own the fix is the
            // button below; beside a change that can be sent, it's here.
            if (why) return <WhyBlock key={i} head={why.head} line={why.line} action={allWhy ? undefined : { label: why.act.label, run: () => runAct(why.act) }} />
            return (
              <ResultCard
                key={i}
                p={p}
                head={k === 0}
                more={k === all.length - 1}
                picked={picked[i] ?? null}
                onPick={(id) => {
                  setPicked((x) => ({ ...x, [i]: id }))
                  setFixes((x) => ({ ...x, [i]: {} }))
                }}
                fixes={fixes[i] ?? {}}
                onFix={(key, v) => setFixes((x) => ({ ...x, [i]: { ...x[i], [key]: v } }))}
                when={whens[i] ?? null}
                onWhen={(w) => setWhens((x) => ({ ...x, [i]: w }))}
                categoryOf={(id) => categories?.find((c) => c.id === id)}
                onFill={() => {
                  if (p.kind !== 'new_place') return
                  setAiPlace({ card: i, query: [p.place.name, p.place.address].filter(Boolean).join(', '), values: p.seed ?? { name: p.place.name } })
                  openFind(false, categories?.find((c) => c.id === p.category))
                }}
                onTimesSent={() => markSent([i])}
                items={itemEdits[i] ?? (p.kind === 'items' ? p.items : [])}
                onItems={(next) => setItemEdits((x) => ({ ...x, [i]: next }))}
                onEditListing={(id) => void openEdit(id)}
                text={text}
                photoUrl={reading.photoUrls[0] ?? null}
              />
            )
          })}
          {allWhy && firstWhy ? (
            <div className="space-y-2 pt-2">
              <button type="button" onClick={() => runAct(firstWhy.act)} className={primary}>
                {firstWhy.act.label}
              </button>
              {queue.length > 1 && (
                <button type="button" onClick={() => setAt((pos + 1) % queue.length)} className="h-11 w-full cursor-pointer rounded-full border border-slate-300 text-[0.9375rem] font-bold text-slate-800 hover:bg-slate-50">
                  Next
                </button>
              )}
              {yourselfLink}
            </div>
          ) : (
            cur !== undefined && (
              <div className="flex gap-2 pt-2">
                {queue.length > 1 && (
                  <button type="button" onClick={() => setAt((pos + 1) % queue.length)} className="h-12 cursor-pointer rounded-full border border-slate-300 px-5 text-[0.9375rem] font-bold text-slate-800 hover:bg-slate-50">
                    Next
                  </button>
                )}
                {cur.some((i) => proposals[i].kind === 'items' || proposals[i].kind === 'fields' || (proposals[i].kind === 'new_place' && picked[i])) && (
                  <button
                    type="button"
                    disabled={busy === 'send' || !groupPayload(cur)}
                    onClick={() => start('send', (token) => void send(token, cur))}
                    className={`${primary} flex-1`}
                  >
                    {busy === 'send' ? 'Sending…' : 'Send to an admin'}
                  </button>
                )}
              </div>
            )
          )}
        </>
      )}

      {step === 'find' && (
        <FindPlace
          key={aiPlace?.card ?? 'own'}
          listings={listings}
          initialQuery={aiPlace?.query ?? findTyped ?? query}
          onTyped={aiPlace ? undefined : setFindTyped}
          label="What’s it called?"
          onListing={(l) => {
            if (!aiPlace) takeWay('place_we_have')
            setEditing(l)
            setEditFrom('find')
            // The editor says "Suggest an edit" itself.
            setStep('edit', l.name)
          }}
          onPlace={(place, address, coords) => {
            if (!aiPlace) takeWay('google')
            startAdding({ place, address, coords })
          }}
          // Next: the form starts with the name typed.
          onBlank={(name) => {
            if (!aiPlace) takeWay('by_hand')
            startAdding({ name })
          }}
        />
      )}
      {/* Add a place (board S1): which kind, by a search or the list, and
          "Not sure", which is the box. */}
      {step === 'kind' && (
        <div data-testid="pick-kind">
          <label className="sr-only" htmlFor={`${textId}-kind`}>
            What kind of place
          </label>
          <input
            id={`${textId}-kind`}
            type="search"
            value={kindQuery}
            onChange={(e) => setKindQuery(e.target.value)}
            placeholder="Bakery, shul, hotel…"
            className={`${inputClass} mb-2 h-12 text-[1rem]`}
          />
          <ul className="sm:grid sm:grid-cols-2 sm:gap-x-4">
            {addable
              .filter((c) => {
                const q = kindQuery.trim().toLowerCase()
                return !q || c.label.toLowerCase().includes(q) || (c.pluralLabel ?? '').toLowerCase().includes(q)
              })
              .map((c) => (
                <li key={c.id}>
                  {/* The category's own circle, as on the home and the
                      Map (the user, Dec 13: "I definitely want to bring
                      back… the icons", board add-icons-dec13); still no
                      chevrons (Dec 10). */}
                  <button type="button" onClick={() => pickKind(c)} className="flex min-h-12 w-full cursor-pointer items-center gap-3 border-t border-slate-100 px-4 py-3 text-left text-[1rem] font-bold text-slate-900 hover:bg-slate-50">
                    <span aria-hidden="true" data-testid="kind-icon" className="category-circle flex h-9 w-9 shrink-0 items-center justify-center rounded-full" style={categoryCircleStyle(getCategoryColor(categories, c.id))}>
                      <CategoryGlyph categoryId={c.id} icon={c.icon} className="h-5 w-5" />
                    </span>
                    {c.label}
                  </button>
                </li>
              ))}
            <li>
              <button
                type="button"
                onClick={() => {
                  takeWay('post')
                  setStep('write', WRITE_TITLE)
                }}
                className="flex min-h-12 w-full cursor-pointer items-center gap-3 border-t border-slate-100 px-4 py-3 text-left hover:bg-slate-50">
                {/* Not a category, so no colour: an outlined circle. */}
                <span aria-hidden="true" data-testid="kind-icon" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-900 ring-[1.5px] ring-slate-300 ring-inset">
                  <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
                    <path d="M4 5h16v11H8l-4 4V5z" />
                  </svg>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[1rem] font-bold text-slate-900">Not sure</span>
                  <span className="block text-[0.8125rem] text-slate-500">Tell us in your own words</span>
                </span>
              </button>
            </li>
          </ul>
        </div>
      )}
      {step === 'add' && adding && (
        <AddByHand
          key={`${adding.category.id}:${adding.place?.placeId ?? ''}`}
          category={adding.category}
          place={adding.place}
          address={adding.address}
          coords={adding.coords}
          values={aiPlace?.values ?? (adding.name ? { name: adding.name } : undefined)}
          existing={lookalikesFor(adding.category, listings ?? [], today)}
          onClose={onClose}
          onStep={setEditorStep}
          reopen={editorAsk}
          // A place the reader found goes in labelled with what it was read
          // from, and the box goes back to the rest of what it read.
          via={aiPlace ? viaMessage() : undefined}
          onSubmitted={sentByWay}
          onSent={
            aiPlace
              ? () => {
                  setAiPlace(null)
                  setStep('result')
                  markSent([aiPlace.card])
                }
              : undefined
          }
        />
      )}
      {step === 'edit' && editing && categories?.find((c) => c.id === editing.category) && (
        <>
          {editFrom === 'read' && editRead && !editorStep && (
            <p className="flex flex-wrap items-center gap-x-2 text-[0.875rem] text-slate-600" data-testid="read-into-editor">
              <AiTag />
              from your post. Tap a row to fix it.
            </p>
          )}
          <ListingEditor
            key={editFrom === 'read' ? 'read' : editing.id}
            item={editing}
            category={categories.find((c) => c.id === editing.category)!}
            onClose={onClose}
            onStep={setEditorStep}
            reopen={editorAsk}
            preset={editFrom === 'read' ? (editRead ?? undefined) : undefined}
            via={editFrom === 'read' && editRead ? viaMessage(editing.id) : undefined}
            onSubmitted={sentByWay}
            onSent={
              editFrom === 'read' && editRead
                ? () => {
                    setSentList((l) => [...l, { name: editing.name, what: 'Changes' }])
                    setStep('sent')
                  }
                : undefined
            }
          />
        </>
      )}

      {error && (
        <p role="alert" className="text-[0.84375rem] text-red-700">
          {error}
        </p>
      )}
      {busy && turnstileActive && <TurnstileWidget key={attempt} onVerify={(token) => pending.current(token)} />}
    </div>
  )
}

/** A list of contacts as the listing will show it (Oct 6: a pasted Refuah
 *  page fills six), its form one tap away: the result to check, not six
 *  forms to read. */
function ContactsPreview({ field, item, children }: { field: CategoryField; item: DirectoryResource; children: ReactNode }) {
  const [fixing, setFixing] = useState(false)
  return (
    <div className="rounded-2xl bg-slate-100 p-2" data-testid="contacts-preview">
      <FieldsBox item={item} title={field.label} fields={[field]} />
      <button type="button" aria-expanded={fixing} onClick={() => setFixing((v) => !v)} className="mt-1 cursor-pointer px-2 py-1.5 text-[0.875rem] font-bold text-ink hover:underline">
        {fixing ? 'Done' : `Change something in ${field.label.toLowerCase()}`}
      </button>
      {fixing && <div className="mt-1 rounded-xl bg-white p-2.5">{children}</div>}
    </div>
  )
}

function ChangeLines({ lines, held }: Lines) {
  return (
    <ul className="mt-1.5 space-y-0.5 text-[0.875rem]">
      {lines.map((l) => (
        <li
          key={l}
          className={l.startsWith('+ ') ? 'font-semibold text-emerald-700' : l.startsWith('− ') ? 'text-red-700 line-through decoration-1' : 'font-semibold text-amber-800'}
        >
          {l.startsWith('− ') ? l.slice(2) : l}
        </li>
      ))}
      {held.map((h) => (
        <li key={h} className="text-[0.78125rem] text-slate-500">
          Not changed: {h}
        </li>
      ))}
    </ul>
  )
}

function ResultCard({
  p,
  head = true,
  more = true,
  picked,
  onPick,
  onFill,
  onTimesSent,
  items,
  onItems,
  onEditListing,
  text,
  photoUrl,
  fixes,
  onFix,
  when,
  onWhen,
  categoryOf,
}: {
  fixes: Record<string, unknown>
  onFix: (key: string, v: unknown) => void
  when: 'always' | 'once' | null
  onWhen: (w: 'always' | 'once') => void
  categoryOf: (id: string) => CategoryConfig | undefined
  p: Proposal
  /** Whether it heads its place's card, and ends it: the second of a
   *  place's two readings (its items, then its hours) shows under the
   *  first, without its name again. */
  head?: boolean
  more?: boolean
  picked: string | null
  onPick: (id: string | null) => void
  /** A new place: find it on Google and fill it in. */
  onFill: () => void
  /** A shul's times, sent with their own box. */
  onTimesSent: () => void
  /** A store card's items as the person has them now. */
  items: ReadItem[]
  onItems: (items: ReadItem[]) => void
  /** "Change something else about …": the listing's own editor. */
  onEditListing: (id: string) => void
  text: string
  photoUrl: string | null
}) {
  const [timesSent, setTimesSent] = useState(false)
  // A place read as two parts is one card: the first open at the bottom,
  // the second joined to it.
  const card = `border-x border-slate-200 bg-white px-3.5 ${head ? 'rounded-t-xl border-t pt-3' : '-mt-3 pt-1'} ${more ? 'rounded-b-xl border-b pb-3' : 'pb-1'}`
  const short = (a: string) => a.split(',')[0]

  if (p.kind === 'items') {
    const chosen = p.listing ?? p.ask?.choices.find((c) => c.listingId === picked)?.listing ?? null
    const read = p.listing ? p : (p.ask?.choices.find((c) => c.listingId === picked) ?? null)
    return (
      <div className={`${card}`} data-testid="tell-us-card">
        {!head ? null : chosen ? (
          <PlaceHead name={chosen.name} sub={`${chosen.categoryLabel} · ${short(chosen.address)}`} />
        ) : (
          <p className="text-[0.9375rem] font-extrabold text-slate-900">{p.asWritten || 'A store'}</p>
        )}
        {p.ask && !p.listing && (
          <div className="mt-2">
            <p className="text-[0.875rem] font-semibold text-slate-800">{p.ask.question}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {p.ask.choices.map((c) => (
                <button
                  key={c.listingId}
                  type="button"
                  aria-pressed={picked === c.listingId}
                  onClick={() => onPick(picked === c.listingId ? null : c.listingId)}
                  className={`cursor-pointer rounded-full border px-3 py-1 text-[0.84375rem] ${picked === c.listingId ? `border-ink ${CHOSEN}` : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}
                >
                  {c.label || short(c.listing.address)}
                </button>
              ))}
            </div>
          </div>
        )}
        {/* The store's items as the listing shows them, with what changes
            marked and "+ Add another item" under it (agreed Oct 5). */}
        {/* A Food place's dishes read off its menu: where, so it can be
            checked (agreed Oct 6). */}
        {p.menu && (
          <p className="mt-1.5 text-[0.8125rem] text-slate-600" data-testid="tell-us-menu">
            Read from{' '}
            {p.menu.url ? (
              <a href={p.menu.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary hover:underline">
                its menu ↗
              </a>
            ) : (
              'the photos of its menu'
            )}
            . Main dishes only, not the whole menu.
          </p>
        )}
        {read && <TellUsItems current={read.current ?? { always: [], sometimes: [] }} items={items} held={read.held} onChange={onItems} dishes={!!read.dishes} fromMenu={!!p.menu} />}
        {chosen && more && <ChangeSomethingElse name={chosen.name} onClick={() => onEditListing(chosen.id)} />}
      </div>
    )
  }

  if (p.kind === 'fields') {
    const r = fieldsReadingOf(p, picked)
    const category = r ? categoryOf(r.listing.category) : undefined
    const fields = category ? changeableFields(category) : []
    const values = r ? { ...r.values, ...fixes } : {}
    const shown = r?.askWhen && when === 'once' ? Object.fromEntries(Object.entries(values).filter(([k]) => k !== r.askWhen!.key)) : values
    // Hours show as the week (WeekChange); everything else a line each.
    const isHours = (k: string) => fields.find((f) => f.key === k)?.type === 'hours'
    const lines = r ? changeLines(fields, r.before as DirectoryResource, Object.fromEntries(Object.entries(shown).filter(([k]) => !isHours(k)))) : []
    const notes = r ? [...r.notes, ...(r.askWhen && when === 'once' ? [r.askWhen.oneDay] : [])] : []
    return (
      <div className={`${card}`} data-testid="tell-us-card">
        {!head ? null : r ? <PlaceHead name={r.listing.name} sub={`${r.listing.categoryLabel} · ${short(r.listing.address)}`} /> : <p className="text-[0.9375rem] font-extrabold text-slate-900">{p.asWritten || 'A place'}</p>}
        {p.ask && !p.listing && (
          <div className="mt-2">
            <p className="text-[0.875rem] font-semibold text-slate-800">{p.ask.question}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {p.ask.choices.map((c) => (
                <button
                  key={c.listingId}
                  type="button"
                  aria-pressed={picked === c.listingId}
                  onClick={() => onPick(picked === c.listingId ? null : c.listingId)}
                  className={`cursor-pointer rounded-full border px-3 py-1 text-[0.84375rem] ${picked === c.listingId ? `border-ink ${CHOSEN}` : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}
                >
                  {c.label || short(c.listing.address)}
                </button>
              ))}
            </div>
          </div>
        )}
        {r?.askWhen && (
          <div className="mt-2 rounded-lg bg-amber-50 px-2.5 py-2">
            <p className="text-[0.875rem] font-semibold text-amber-900">{r.askWhen.question}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {(
                [
                  ['always', 'From now on'],
                  ['once', 'Just this once'],
                ] as const
              ).map(([w, label]) => (
                <button
                  key={w}
                  type="button"
                  aria-pressed={when === w}
                  onClick={() => onWhen(w)}
                  className={`cursor-pointer rounded-full border px-3 py-1 text-[0.84375rem] ${when === w ? `border-ink ${CHOSEN}` : 'border-amber-300 bg-white text-slate-800 hover:bg-amber-100'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
        {r && (lines.length > 0 || r.held.length > 0) && <ChangeLines lines={lines} held={r.held} />}
        {r && (
          <div className="mt-2 space-y-3">
            {Object.keys(shown).map((key) => {
              const f = fields.find((x) => x.key === key)
              if (!f) return null
              const was = fmt(r.before[key], f.field)
              return (
                <div key={key}>
                  {f.field ? (
                    f.type === 'contacts' ? (
                      <ContactsPreview field={f.field} item={{ ...r.before, [key]: shown[key] } as DirectoryResource}>
                        <DetailFieldInput field={f.field} value={shown[key]} onChange={(v) => onFix(key, v)} />
                      </ContactsPreview>
                    ) : f.type === 'hours' ? (
                      <>
                        <WeekChange label={f.label} before={r.before[key]} after={shown[key]} />
                        <HoursFix label={f.label}>
                          <DetailFieldInput field={f.field} value={shown[key]} onChange={(v) => onFix(key, v)} />
                        </HoursFix>
                      </>
                    ) : (
                      <DetailFieldInput field={f.field} value={shown[key]} onChange={(v) => onFix(key, v)} />
                    )
                  ) : (
                    <label className="block text-sm font-medium text-slate-700">
                      {f.label}
                      <input value={String(shown[key] ?? '')} onChange={(e) => onFix(key, e.target.value)} className={`${inputClass} mt-1`} />
                    </label>
                  )}
                  {f.type !== 'hours' && f.type !== 'contacts' && <p className="mt-0.5 text-[0.78125rem] text-slate-500">Was: {was}</p>}
                </div>
              )
            })}
          </div>
        )}
        {notes.length > 0 && (
          <div className="mt-2 text-[0.8125rem] text-slate-600">
            <p className="font-semibold text-slate-700">Goes to the admin as a note:</p>
            {notes.map((n) => (
              <p key={n}>{n}</p>
            ))}
          </div>
        )}
        {r?.askWhen && !when && <p className="mt-2 text-[0.8125rem] text-amber-800">Answer the question above to send it.</p>}
        {r && more && <ChangeSomethingElse name={r.listing.name} onClick={() => onEditListing(r.listing.id)} />}
      </div>
    )
  }

  if (p.kind === 'new_place') {
    const same = picked ? p.maybe.find((m) => m.id === picked) : undefined
    const carries = p.items.filter((i) => !i.doubt && i.availability !== 'stopped' && i.availability !== 'announced')
    return (
      <div className={`${card}`} data-testid="tell-us-card">
        {same ? (
          <>
            <p className="text-[0.9375rem] font-extrabold text-slate-900">
              {same.name} <span className="font-normal text-slate-500">· {short(same.address)}</span>
            </p>
            <ChangeLines lines={same.lines} held={same.held} />
            {same.lines.length === 0 && <p className="mt-1 text-[0.84375rem] text-slate-600">Nothing new here: the guide already has this.</p>}
            <button type="button" onClick={() => onPick(null)} className="mt-2 cursor-pointer text-[0.8125rem] font-semibold text-slate-500 hover:text-slate-800">
              No, it’s a different place
            </button>
          </>
        ) : (
          <>
            <p className="text-[0.8125rem] font-semibold text-emerald-700">New to the guide{p.categoryLabel ? ` · ${p.categoryLabel}` : ''}</p>
            <p className="mt-0.5 text-[0.9375rem] font-extrabold text-slate-900">
              {p.place.name}
              {p.place.address && <span className="font-normal text-slate-500"> · {p.place.address}</span>}
            </p>
            {carries.length > 0 && (
              <ul className="mt-1 text-[0.875rem]">
                {carries.map((i) => (
                  <li key={i.name} className="font-semibold text-emerald-700">
                    + {i.name}
                    {i.availability === 'sometimes' ? ', sometimes' : ''}
                  </li>
                ))}
              </ul>
            )}
            {[p.place.kosherCert && `Kosher symbol: ${p.place.kosherCert}`, p.place.meatDairy, p.place.phone, p.place.website, p.place.notes].filter(Boolean).map((t) => (
              <p key={t as string} className="mt-1 text-[0.8125rem] text-slate-600">
                {t}
              </p>
            ))}
            {p.maybe.length > 0 && (
              <div className="mt-2 rounded-lg bg-amber-50 px-2.5 py-2">
                <p className="text-[0.84375rem] font-semibold text-amber-900">Already in the guide?</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {p.maybe.map((m) => (
                    <button key={m.id} type="button" onClick={() => onPick(m.id)} className="cursor-pointer rounded-full border border-amber-300 bg-white px-3 py-1 text-[0.8125rem] text-slate-800 hover:bg-amber-100">
                      It’s {m.name}, {short(m.address)}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {/* Adding a place is the form of questions, filled in from Google
                and from what was read (agreed Oct 5). */}
            <button
              type="button"
              onClick={onFill}
              className="mt-2.5 w-full cursor-pointer rounded-lg border-[1.5px] border-slate-300 px-4 py-2 text-[0.90625rem] font-bold text-ink hover:bg-slate-50"
            >
              Find it and fill it in
            </button>
          </>
        )}
      </div>
    )
  }

  if (p.kind === 'times') {
    const minyanim = p.minyanimKey ? regularMinyanim(p.item[p.minyanimKey]) : []
    return (
      <div className={card} data-testid="tell-us-card">
        <p className="text-[0.9375rem] font-extrabold text-slate-900">
          {p.listing.name} <span className="font-normal text-slate-500">· davening times</span>
        </p>
        {timesSent ? (
          <p className="mt-1 text-[0.84375rem] font-semibold text-emerald-700">Sent. An admin checks the times before they show.</p>
        ) : (
          p.update && (
          <UpdateTimesBox
            item={p.item}
            minyanim={minyanim}
            read={{ update: p.update, text, photoUrl }}
            onSent={() => {
              setTimesSent(true)
              onTimesSent()
            }}
          />
          )
        )}
      </div>
    )
  }

  // A menu it couldn't read, a guess, a question: TellUsBody's whyOf says
  // why and what works instead (WhyBlock), so nothing comes here.
  return null
}

/** Why the box can't use something, and (beside a change that can be sent)
 *  the one thing that works instead (Oct 10). */
// Add's one way in (Nov 27, board V1b): what the sheet is for, as the
// button that opens it is named. A step inside it (the AI's new place)
// keeps "Find the place".
/** Today in a timezone, read when listings load (an event, never a render). */
const todayIn = (timezone: string) => dayInTimezone(timezone, Date.now())
const KIND_TITLE = 'Add a place'
// Its other way, in your own words (board V2b): one box for words and
// photos, sent as it is.
const WRITE_TITLE = 'Tell us'
/** Under it (the user, Dec 10): what Tell us is for. */
const WRITE_LEAD = 'Add a place, correct or remove one, or send us feedback.'

/** Says AI read it, or will (boards R4, P6b). */
function AiTag() {
  return <span className="inline-flex h-[22px] items-center rounded-full bg-indigo-50 px-2 text-[0.75rem] font-bold text-indigo-800">Read by AI</span>
}

function WhyBlock({ head, line, action }: { head: string; line: string; action?: { label: string; run: () => void } }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-3" data-testid="tell-us-why">
      <p className="text-[1.03125rem] leading-snug font-extrabold text-slate-900">{head}</p>
      <p className="mt-1 text-[0.9375rem] leading-snug text-slate-700">{line}</p>
      {action && (
        <button type="button" onClick={action.run} className="mt-2.5 h-11 w-full cursor-pointer rounded-full border-[1.5px] border-primary text-[0.9375rem] font-bold text-primary hover:bg-primary/5">
          {action.label}
        </button>
      )}
    </div>
  )
}

/** The week's hours, shut until asked for: the lines above already say what
 *  changes, and the whole week's editor is long. */
function HoursFix({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return open ? (
    <>{children}</>
  ) : (
    <button type="button" onClick={() => setOpen(true)} className="cursor-pointer text-[0.84375rem] font-semibold text-ink hover:underline">
      Change the {label.toLowerCase()}
    </button>
  )
}

/** The place a card is about, as its listing heads it, and that this was
 *  read by AI (Oct 10: a tag, where it was a sentence above every card). */
function PlaceHead({ name, sub }: { name: string; sub: string }) {
  return (
    <div>
      <p className="text-[1.125rem] leading-tight font-extrabold text-slate-900">{name}</p>
      <p className="mt-0.5 text-[0.84375rem] text-slate-500">{sub}</p>
      <span className="mt-1.5 inline-flex h-[22px] items-center rounded-full bg-slate-100 px-2 text-[0.75rem] font-bold text-slate-600">Read by AI</span>
    </div>
  )
}

/** The rest of a listing, one tap away: you came to say one thing. */
function ChangeSomethingElse({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="mt-2.5 cursor-pointer text-left text-[0.875rem] font-bold text-ink hover:underline">
      Change something else about {name} ›
    </button>
  )
}

/** A week's hours as the listing shows them, each day that changes marked,
 *  what it was struck through beside it. */
function WeekChange({ label, before, after }: { label: string; before: unknown; after: unknown }) {
  const b = (isStructuredHours(before) ? before : {}) as StructuredHours
  const a = (isStructuredHours(after) ? after : {}) as StructuredHours
  const text = (h: StructuredHours[DayKey] | undefined) => (h === undefined ? 'Not listed' : h === null ? 'Closed' : `${fmt12(h.open)}–${fmt12(h.close)}`)
  return (
    <section className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2" data-testid="tell-us-week">
      <h3 className="text-[0.9375rem] font-extrabold text-slate-900">{label}</h3>
      <ul className="mt-1 text-[0.875rem]">
        {DAYS.map((d) => {
          const changed = d in a && JSON.stringify(d in b ? b[d] : 'unset') !== JSON.stringify(a[d])
          return (
            <li key={d} className={`flex justify-between gap-3 py-1 ${changed ? '-mx-1.5 rounded-md bg-emerald-50 px-1.5 font-semibold text-slate-900' : 'text-slate-600'}`}>
              <span>{dayLabel(d)}</span>
              <span>
                {changed && <span className="mr-1.5 font-normal text-slate-400 line-through">{text(b[d])}</span>}
                {text(d in a ? a[d] : b[d])}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Adding a place by hand: the whole-listing editor, started from the
 *  Google pick, the address typed, or what the reader found (Oct 11; it
 *  was the old sectioned form). */
function AddByHand({
  category,
  place,
  address,
  coords,
  values,
  existing,
  onClose,
  onStep,
  reopen,
  via,
  onSent,
  onSubmitted,
}: {
  category: CategoryConfig
  place?: PlaceSelectResult
  address?: string
  coords?: { lat: number; lng: number } | null
  values?: Partial<DirectoryResource>
  existing: DirectoryResource[]
  onClose: () => void
  onStep: (step: EditorStep | null) => void
  reopen: StepAsk | null
  via?: SendVia
  onSent?: (body: unknown) => void
  onSubmitted?: () => void
}) {
  const [seed] = useState(() => ({ ...values, address: address || values?.address || '', ...(coords ? { geo: coords } : {}) }) as DirectoryResource)
  const draft = useListingDraft(category, seed, place)
  return <ListingEditor category={category} draft={draft} fromGoogle={!!place} existingListings={existing} onClose={onClose} onStep={onStep} reopen={reopen} via={via} onSent={onSent} onSubmitted={onSubmitted} />
}
