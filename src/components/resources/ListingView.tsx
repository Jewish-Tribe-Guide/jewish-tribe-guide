'use client'

import { NewLabel } from '@/components/NewLabel'
import { vcardFileName, vcardHref } from '@/lib/vcard'
import { Fragment, Suspense, useContext, useEffect, useState, type ReactNode } from 'react'
import { useSheetInAddress } from './useSheetInAddress'
import dynamic from 'next/dynamic'
import { track } from '@vercel/analytics'
import type { DirectoryResource } from '@/types'
import { PHOTO_FIELD_KEY, resolveCapabilities, selectValues, type CategoryConfig, type CategoryField } from '@/lib/categories'
import { ui } from '@/lib/uiConfig'
import { formatTodayHours, hasAnyHours, placeClock } from '@/lib/hours'
import { useNow } from '@/lib/useNow'
import { useZmanim } from '@/lib/useZmanim'
import { useActiveCommunity, useCommunityTimezone, useContributions } from '@/lib/communityContext'
import { useOptionalLocation } from '@/lib/locationContext'
import { useShareLink } from '@/lib/useShareLink'
import { directionsUrl, destinationQuery } from '@/lib/googleMapsLinks'
import { formatPhone } from '@/lib/validation'
import { candlesToday, initialsOf, listingRowFacts, listingRowNote, type RowFact } from '@/lib/listingRow'
import {
  audienceGroups,
  audienceStatus,
  compactWeek,
  confirmPlace,
  firstSentence,
  googleKeepsBox,
  boxDate,
  isCertificateLink,
  isWebsite,
  siteName,
  itemsField,
  listingActions,
  listingDistance,
  listingFacts,
  listingKind,
  leadBox,
  caveatTitle,
  mainThing,
  nearbyListings,
  primaryLink,
  listingBoxes,
  type ActionSpec,
  type AudienceGroup,
} from '@/lib/listingView'
import { parseWalkLists } from '@/lib/walkList'
import { arrange, basicsIn, boxesOf, boxOrderOf, fixedPlaceOf, isBasicField, leadOrderOf, mainCardOf, shabbosAfter, shabbosFieldsOf } from '@/lib/listingParts'
import { isMinyanim } from '@/lib/davening'
import { inSeason } from '@/lib/sukkosWindow'
import { clockTime } from '@/lib/upcomingDavening'
import { milesText } from '@/lib/geo'
import type { SearchFound } from '@/lib/askSearch'
import CategoryIcon from '@/components/CategoryIcon'
import { usePinned } from '@/lib/pinnedContext'
import {
  CertificateIcon,
  CheckIcon,
  ChevronRightIcon,
  ClockIcon,
  CrosshairIcon,
  DirectionsIcon,
  ExternalIcon,
  BookmarkIcon,
  GlobeIcon,
  JoinIcon,
  MailIcon,
  PhoneIcon,
  PinIcon,
  PlusIcon,
  ShareIcon,
  CalendarIcon,
  HomeIcon,
} from '@/components/icons'
import Chip from './Chip'
import ListingMapTile from './ListingMapTile'
import Highlight from './Highlight'
import DaveningCard from './DaveningCard'
import type { BoxEdit } from './BoxEditSheet'
import { minyanWriting } from '@/lib/minyanText'
import { TellAboutContext } from './tellAbout'
import { schedulesKey } from '@/lib/schedules'
import WalkLists from './WalkList'
import { SectionCard, ShabbosCard } from './listingCards'
import { BoxField, FieldsBox, fieldText, hasValue } from './FieldsBox'
import { editorRows } from '@/lib/editorRows'
import { useNextMinyan } from './nextMinyans'
import { Card, InBoxProvider, LISTING_GROUP_CLASS, shortDate } from './listingParts'
import FreshnessFooter from './FreshnessFooter'
import QuestionCard from './QuestionCard'
import TurnstileWidget from '@/components/TurnstileWidget'
import { useItemMarks, type ItemMarksApi } from './useItemMarks'
import { dayText, isFoodCategory, itemWording, lastSeenText, seenLabel, type ItemMark, type ItemWording } from '@/lib/itemMarks'
import JoinLinkCheck from './JoinLinkCheck'
import { TappedMinyanBox } from './TappedMinyan'
import { EruvStatusBox, EruvStatusIn } from './EruvStatus'
import { readEruvStatus } from '@/lib/eruvFieldTypes'
import { dialable } from '@/lib/eruv'
import { readHost, readWhen, whenDayText, whenTimeText, type Host } from '@/lib/whenField'
import Link from 'next/link'
import { routes } from '@/lib/routes'
import { dayInTimezone } from '@/lib/isoDay'
import { useEventLinks } from '@/lib/eventLinksContext'

// ── An opened listing: the seven parts (see lib/listingView.ts) ─────────────
// The phone's sheet, the map's panel, the desktop column and a listing's own
// page all show this, so a place reads the same wherever it's opened. What
// wraps it (a sheet, a column with Back, a page with the guide's name) is
// the caller's.

export type Onward = {
  /** The category's listings, this one among them. */
  items: readonly DirectoryResource[]
  /** Where each is, in the row's words ("Rittenhouse"). */
  place: (item: DirectoryResource) => string | null
  onOpen: (item: DirectoryResource) => void
  /** "All 73 Food places": back to the whole list. */
  seeAll?: { label: string; onClick: () => void }
}

type Props = {
  item: DirectoryResource
  category: CategoryConfig
  color: string
  /** Where it is, in the row's words: "Bustleton". */
  place?: string | null
  /** The Recommend button, beside the name (UpvoteButton, `recommend`). */
  upvote?: ReactNode
  /** What the search that opened it matched: named first, marked in the
   *  items. */
  found?: SearchFound | null
  /** The listing's own URL, for Share. */
  path: string
  /** Part 6: the question, the dated line and Suggest an edit. */
  foot: ReactNode
  /** Part 7. Left out where there's no list to go on to (the map's panel,
   *  which has its own nearby list). */
  onward?: Onward
  /** Drawn in a wide column. The top is one size everywhere since Dec 12
   *  (board whatsapp-plain-2), so nothing reads it now. */
  wide?: boolean
  /** Where the places nearby also sit beside the listing (desktop, the map
   *  hidden), the classes that hide them here at that width. */
  onwardClassName?: string
  /** The listing's own page names itself with the page's one h1; inside a
   *  category page (the sheet, the column) the category holds that. */
  titleAs?: 'h1' | 'h2'
  /** A small map at the top of the address box, opening the Map tab on
   *  this place (board B1): a phone's listing, never the map's own sheet. */
  mapTile?: boolean
}

/** The key the contact box is confirmed under (migration 082): not a
 *  field, since the address and phone aren't details. */
const CONTACT_SECTION = 'contact'

const TONE: Record<RowFact['tone'], string> = {
  open: 'text-emerald-700',
  caution: 'text-soon',
  closed: 'text-red-700',
  minyan: 'text-slate-900',
  opens: 'text-slate-700',
  quiet: 'text-muted',
  plain: 'text-slate-700',
}

// The edit sheet and the form fields it carries load when Edit is tapped,
// not with every listing: they were 15 KB on the home screen's first load.
const BoxEditSheet = dynamic(() => import('./BoxEditSheet'), { loading: () => null })

export default function ListingView({ item, category, color, place = null, upvote, found = null, path, foot, onward, onwardClassName = '', titleAs: Title = 'h2', mapTile = false }: Props) {
  const { community } = useActiveCommunity()
  const clock = useNow()
  const now = clock === null ? null : new Date(clock)
  const timezone = useCommunityTimezone()
  const hoursFields = category.detailFields.filter((f) => f.type === 'hours')
  // A field shown only around Sukkos (a hospital's sukkah) is left out the
  // rest of the year, and until the page knows the date.
  const shabbosFields = shabbosFieldsOf(category)?.filter((f) => inSeason(f, now, timezone)) ?? null
  // Tonight's candle lighting, on a Friday or erev Yom Tov: a place that
  // shuts before it says so, and the Shabbos card's first line. The same
  // cached request the list makes.
  const { data: zmanim } = useZmanim(hoursFields.length > 0 || shabbosFields ? community.mapCenter : null)
  const candlesAt = candlesToday(zmanim, now)
  const shul = useNextMinyan(item.id)
  const { isPinned, toggle: toggleSaved } = usePinned()

  const contributions = useContributions()
  const main = mainThing(item, category, contributions.edit)
  // Contact or About, where the admin put a field there by name.
  const fixedPlace = fixedPlaceOf(category)
  // A listing's items and this visitor's answers about them, shared by the
  // items card and the one question below it.
  const itemsF = itemsField(category)
  const itemApi = useItemMarks(item, category, itemsF)
  // Where "Still right?" is asked: beside the one thing that's the
  // community's to keep, not about the whole listing (confirmPlace).
  const confirmAt = confirmPlace(item, category, contributions.edit)
  // Edit under each main box (agreed Oct 10): a sheet with only that box's
  // fields (BoxEditSheet), where the category takes edits.
  const canEdit = contributions.edit && resolveCapabilities(category.capabilities).edit
  // Open in the address (?sheet=edit-box), so the phone's Back closes it and
  // stays on the listing (the user, Dec 14). Which box stays here, so
  // Forward opens the same one again.
  const [boxEdit, setBoxEdit] = useState<BoxEdit | null>(null)
  const { open: boxOpen, setOpen: setBoxOpen } = useSheetInAddress('edit-box')
  const editBox = canEdit
    ? (edit: BoxEdit) => {
        setBoxEdit(edit)
        setBoxOpen(true)
      }
    : undefined
  // Reloaded with the sheet in the address: which box is gone, so out of it.
  useEffect(() => {
    if (boxOpen && !boxEdit) setBoxOpen(false)
  }, [boxOpen, boxEdit, setBoxOpen])
  // The whole-listing editor's rows this listing has (editorRows): a box
  // whose Edit is one of those opens it, narrowed to that box (Oct 15).
  const editorRowsHere = editorRows(category, item as Record<string, unknown>)
  const rowIds = new Set(editorRowsHere.map((r) => r.id))
  const contactTitle = editorRowsHere.find((r) => r.id === 'contact')?.title ?? 'Contact'
  /** Edit for a box made of editor rows, or none when it has none. */
  const editRows = (title: string, ids: readonly string[]) => {
    const rows = ids.filter((id) => rowIds.has(id))
    return editBox && rows.length > 0 ? () => editBox({ title, fields: [], rows }) : undefined
  }
  const tellAbout = useContext(TellAboutContext)
  // A list with nothing on it yet keeps its Add (the user, Oct 15, second
  // pass): a restaurant's "Add their menu" is the "+ Add" box for the menu,
  // a link, a pasted menu or photos, its do-it-yourself the list in the
  // editor; where there's no box (the Map), and for a store's items, "Add
  // the first item" opens that list in the editor. A list with something on
  // it has Edit instead.
  const editItems = itemsF ? editRows(itemsF.label, ['items']) : undefined
  const addItems =
    itemsF && editItems
      ? itemWording(itemsF).noun === 'dish' && tellAbout
        ? { label: 'Add their menu', run: () => tellAbout(item, editItems, { menu: true }) }
        : { label: itemWording(itemsF).addFirst, run: editItems }
      : undefined
  const editElse = tellAbout
    ? () => {
        setBoxOpen(false)
        tellAbout(item)
      }
    : undefined
  const confirmLine = (edit?: BoxEdit) => (
    <FreshnessFooter resourceId={item.id} source={item.confirmedFrom} by={item.confirmedBy} confirmedAt={item.confirmedAt} onEdit={edit && editBox ? () => editBox(edit) : undefined} />
  )
  const [joined, setJoined] = useState(false)
  const photo = typeof item[PHOTO_FIELD_KEY] === 'string' && (item[PHOTO_FIELD_KEY] as string).trim() ? (item[PHOTO_FIELD_KEY] as string) : undefined

  // ── 1 · Who and whether ────────────────────────────────────────────────
  const distance = listingDistance(item)
  const facts = listingFacts(item, category)
  const note = listingRowNote(item, category, now, { shulNote: shul?.note })
  const caveat = note?.kind === 'exception' && note.tone === 'caution' ? note : null
  // Food: what isn't kosher is its own box, first after the buttons (the
  // user's note 9, agreed Oct 10): the one fact that does harm if missed.
  // Said there in full, so not again under the name or in the details. A
  // grocery's items are kosher items in a regular store: it stays as it was.
  const isFood = isFoodCategory(itemsF)
  const caveatFirst = !!caveat && isFood
  // A short description the admin put in the row ("Sit-down glatt kosher
  // steakhouse"): one line, under the header.
  const tagline = category.detailFields.find((f) => f.type === 'text' && f.showInHeader && f.headerMaxLength != null && String(item[f.key] ?? '').trim())
  const status = statusLine(item, category, now, shul)
  // Food's top (Dec 12, board food-top): the grey line is what doesn't
  // change, "Dairy · IKC · Rittenhouse · 0.5 mi"; the next says only
  // whether it's open; then its own words, or, when it has none, what kind
  // of place it is ("Restaurant · Catering").
  // A food place's grey line is its deciding facts (meat, dairy or parve,
  // and the hechsher), every badge but the kind (listingFacts), then where.
  // It took the kind first until Dec 12, which read "Parve" only on the dev
  // database, whose Food fields are in the order before Sep 30's; on the
  // live order it read "Restaurant · IKC" and lost Parve.
  const where = category.hasAddress === false ? null : place
  const kindLine = (isFood ? [...facts, where] : [listingKind(item, category), where]).filter(Boolean).join(' · ')
  const shownFacts = isFood ? (tagline ? [] : [listingKind(item, category)]) : facts
  // The admin's short description, straight under the name: what the place
  // is, then the details, then whether it's open, last over the buttons
  // (board listing-top-dec13, B; the user, Dec 13: "we can do B").
  const taglineText = tagline && (
    <p className="mt-1 text-[0.9375rem] leading-snug text-slate-800" data-testid="listing-tagline">
      {String(item[tagline.key]).trim()}
    </p>
  )
  // A place with no address is what it's for: its description, said in the
  // Join box with Join (Oct 6), not down in About.
  const joinAbout =
    main === 'join' ? category.detailFields.filter((f) => f.type === 'textarea' && !f.audienceKey && String(item[f.key] ?? '').trim()) : []

  // The top, centred like a contact's page in WhatsApp (board
  // whatsapp-plain-2, approved Dec 12): the picture, the name, what
  // it is and where, whether it's open, and its thumbs-up under them.
  // Save is a tile with the others now, not a bookmark beside the name.
  // The picture is the rows' rounded square, not a circle: a place is a
  // square everywhere, a category a circle (board listing-pictures-dec13;
  // the user, Dec 13: "build the rounded square"). 96px, not the
  // circle's 112: a square shows about as much picture as that circle did
  // (the user, Dec 13: "Yes, make it 96px").
  const longName = item.name.length > 30
  const who = (
    <div className="text-center" data-testid="listing-top">
      <CategoryIcon
        icon={category.icon}
        categoryId={category.id}
        iconImageUrl={photo}
        initials={initialsOf(item.name)}
        shape="big-square"
        color={color}
        wholePicture={!!photo}
        className="mx-auto h-24 w-24 text-4xl"
        sizePx={96}
      />
      <Title className={`mt-3 font-extrabold leading-tight tracking-tight text-balance text-slate-900 ${longName ? 'text-[1.375rem]' : 'text-[1.625rem]'}`}>
        <bdi>{item.name}</bdi>
        <NewLabel item={item} className="ml-2 -translate-y-0.5" />
      </Title>
      {taglineText}
      {/* A food place with no words of its own: its kind, in their place. */}
      {isFood && shownFacts.length > 0 && (
        <p className="mt-1 text-[0.9375rem] leading-snug text-slate-800" data-testid="listing-facts">
          {shownFacts.join(' · ')}
        </p>
      )}
      {(kindLine || distance) && (
        <p className="mt-1 text-[0.9375rem] leading-snug text-muted" data-testid="listing-kind">
          {kindLine}
          {distance && (
            <>
              {kindLine && ' · '}
              <span className="whitespace-nowrap">{distance}</span>
            </>
          )}
        </p>
      )}
      {status.length > 0 && (
        <p className="mt-1 text-[0.9375rem] leading-snug" data-testid="listing-status">
          {status.map((part, i) => (
            <span key={`${part.text}:${i}`}>
              {i > 0 && <span className="text-slate-500"> · </span>}
              {part.prefix && <span className="text-slate-600">{part.prefix}</span>}
              <span className={part.strong ? `font-bold ${TONE[part.tone]}` : TONE[part.tone]}>{part.text}</span>
            </span>
          ))}
        </p>
      )}
      {shownFacts.length > 0 && !isFood && (
        <p className="mt-1 text-[0.9375rem] font-semibold text-slate-900" data-testid="listing-facts">
          {shownFacts.join(' · ')}
        </p>
      )}
      {/* The warning alone, on one line: it decides the visit. What
          isn't kosher is said in full in the details. */}
      {caveat && !caveatFirst && (
        <p className="mt-1 text-sm font-semibold text-caution" data-testid="listing-caveat">
          {caveat.text}
        </p>
      )}
      {upvote && <div className="mt-3 flex justify-center">{upvote}</div>}
    </div>
  )

  // ── What the search found here ─────────────────────────────────────────
  const foundBox = found && (found.items.length > 0 || found.fields.length > 0) && (
    <div className="rounded-lg bg-primary/[0.07] px-3 py-2.5" data-testid="search-found">
      <p className="mb-1.5 text-[0.8125rem] font-semibold text-slate-500">Matches your search</p>
      {found.items.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {found.items.map((m) => (
            <Chip key={m.tag} tone="match" size="expanded">
              <Highlight text={m.tag} terms={found.terms} allowTypos />
              {m.sometimes ? ` · ${itemsF ? itemWording(itemsF).sometimes : 'not always in stock'}` : ''}
            </Chip>
          ))}
        </div>
      )}
      {found.fields.map((f) => (
        <p key={f.label} className="text-sm text-slate-700">
          {f.text ? (
            <>
              <span className="text-muted">{f.label}: </span>
              <Highlight text={f.text} terms={found.terms} />
            </>
          ) : (
            <Highlight text={f.label} terms={found.terms} />
          )}
        </p>
      ))}
    </div>
  )

  // ── 2 · Actions ────────────────────────────────────────────────────────
  const join = main === 'join' ? primaryLink(item, category) : null
  // Where Join leads, its row is Join, Save and Share: any other link is a
  // line in the details, as before Dec 12.
  const acts = listingActions(item, category)
  const buttons = join ? [] : acts.buttons
  const extra = join ? [...acts.buttons, ...acts.extra] : acts.extra
  // Join (or Website) first, under the name, outside the box (the user,
  // Nov 17): what the listing is for, before what it says. A wide filled
  // tile beside Save and Share (board whatsapp-plain-2, Dec 12; two light
  // pills from board B6 until then): blue for a group's Join, the one
  // thing to do there; a lone Website stays grey (Dec 12, less blue).
  const saveTile = ui.map.pins ? (
    <SaveTile saved={isPinned(item.id)} onToggle={() => toggleSaved({ id: item.id, categoryId: category.id })} name={item.name} wide={!!join} />
  ) : null
  const joinRow = join && (
    <div className="mx-auto grid max-w-md grid-cols-[2fr_1fr_1fr] gap-2" data-testid="listing-join-row">
      <a
        href={join.href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => {
          track('listing_action', { action: join.field.linkLabel ?? join.field.label })
          setJoined(true)
        }}
        className={`${WIDE_TILE} ${isWhatsApp(category) ? 'bg-primary text-white hover:bg-primary-dark' : 'bg-slate-100 text-ink hover:bg-slate-200'}`}
      >
        {isWhatsApp(category) ? <JoinIcon className="h-5 w-5 shrink-0" /> : <GlobeIcon className="h-5 w-5 shrink-0" />}
        <span className="truncate">{joinLabel(join.field, category, join.href)}</span>
      </a>
      {saveTile ?? <span />}
      <ShareButton path={path} name={item.name} wide />
    </div>
  )
  // Then who it's for, and the link's date (Oct 6), in a box. Its own Edit
  // only when the listing has another box: on a listing that's this box
  // alone, Edit listing right under it is the same thing (the user, Nov 17).
  const joinFooter = confirmAt?.at === 'join' ? <JoinLinkCheck item={item} joined={joined} /> : undefined
  const joinBox = (onlyBox: boolean) =>
    join &&
    (joinAbout.length > 0 || joinFooter) && (
      <Card testId="listing-join-box" footer={joinFooter} onEdit={onlyBox ? undefined : editRows(rowIds.has('about') ? 'Link and description' : contactTitle, ['contact', 'about'])}>
        {joinAbout.map((f) => (
          <p key={f.key} dir="auto" className="whitespace-pre-line pt-2.5 text-[0.96875rem] leading-snug text-slate-800">{String(item[f.key]).trim()}</p>
        ))}
      </Card>
    )
  // The rest: grey tiles with the word inside, WhatsApp's (board
  // whatsapp-plain-2, Dec 12), only for what the listing has, then Save
  // and Share. Five at most (listingActions), sharing the row's width.
  const tileCount = buttons.length + (saveTile ? 2 : 1)
  const actions = join ? (
    joinRow
  ) : (
    <div className="mx-auto grid max-w-md gap-2" style={{ gridTemplateColumns: `repeat(${tileCount}, minmax(0, 1fr))` }} data-testid="listing-actions">
      {buttons.map((a) => (
        <ActionButton key={actionKey(a)} action={a} item={item} />
      ))}
      {saveTile}
      <ShareButton path={path} name={item.name} />
    </div>
  )

  // A place that comes to you (a delivery, board B, Oct 27): the admin's
  // leadBox on a link, its own box right under the buttons, what it says
  // and the link as one wide button. Dated on its own.
  const lead = leadBox(item, category)
  const leadKey = lead && (lead.text ?? lead.field).key
  // Delivery is one field, its link a part of it: put in one of the
  // admin's boxes, it's drawn there, the same, and not up here too.
  const leadInBox = !!leadKey && (boxesOf(category).some((b) => b.fields.some((f) => f.key === leadKey)) || !!fixedPlace(leadKey))
  const leadBody = lead && (
    <>
      {lead.text && <p dir="auto" className="whitespace-pre-line text-[0.96875rem] leading-snug text-slate-800">{String(item[lead.text.key]).trim()}</p>}
      {lead.href && (
        <a
          href={lead.href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track('listing_action', { action: lead.field.linkLabel ?? lead.field.label })}
          className={`mt-3 mb-1 flex h-12 w-full items-center justify-center gap-2 rounded-full px-5 text-[0.96875rem] font-bold text-white transition-colors sm:max-w-sm ${
            isWhatsAppLink(lead.href) ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-primary hover:bg-primary-dark'
          }`}
        >
          {isWhatsAppLink(lead.href) ? <JoinIcon className="h-5 w-5" /> : <GlobeIcon className="h-5 w-5" />}
          {joinLabel(lead.field, category, lead.href)}
        </a>
      )}
    </>
  )
  const leadBoxView = lead && !leadInBox && (
    <Card
      testId="listing-lead-box"
      title={lead.title}
      footer={<FreshnessFooter resourceId={item.id} {...boxDate(item, leadKey!)} section={leadKey!} onEdit={editBox ? () => editBox({ title: lead.title, fields: lead.text ? [lead.text, lead.field] : [lead.field] }) : undefined} />}
    >
      {leadBody}
    </Card>
  )

  const caveatBox = caveatFirst && (
    <section className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3" data-testid="listing-caveat-box">
      <h2 className="text-base font-extrabold text-caution">{caveatTitle(category.detailFields)}</h2>
      <p className="mt-0.5 text-[0.9375rem] leading-snug text-slate-800">{caveat!.title ?? `${caveat!.text}.`}</p>
    </section>
  )


  // ── 3 · The main thing ─────────────────────────────────────────────────
  // The davening times and the items, as their own boxes or in one of the
  // admin's (the user, Nov 10: "Let's say same for now").
  const daveningOf = (f: CategoryField) => (
    <DaveningCard
      item={item}
      minyanim={item[f.key]}
      schedules={item[schedulesKey(f.key)]}
      category={category}
      onEditBox={editBox ? (box, title, weeks) => editBox({ title, fields: [f], minyanimBox: box, writing: minyanWriting, weeks }) : undefined}
    />
  )
  const itemsBox = itemsF ? <ItemsCard field={itemsF} found={found} api={itemApi} menuUrl={menuUrlOf(item)} onEdit={editItems} add={addItems} /> : null
  let mainSection: ReactNode = null
  const named = main === 'section' ? mainCardOf(category) : null
  if (named) {
    const edit = { title: named.label, fields: [...named.fields] }
    const dated = confirmAt?.at === 'card'
    mainSection = (
      <SectionCard
        item={item}
        title={named.label}
        fields={named.fields}
        footer={dated ? confirmLine(edit) : undefined}
        onAnswer={editBox ? (preset) => editBox({ ...edit, preset }) : undefined}
        onEdit={editBox ? () => editBox(edit) : undefined}
      />
    )
  } else if (main === 'davening') {
    mainSection = daveningOf(category.detailFields.find((x) => x.type === 'minyanim')!)
  } else if (main === 'items' && itemsF) {
    mainSection = itemsBox
  } else if (main === 'groups') {
    mainSection = (
      <GroupBoxes
        item={item}
        groups={audienceGroups(item, category)}
        now={now}
        candlesAt={candlesAt}
        onEdit={
          editBox
            ? (g) => {
                // The section's hours and note, written or not; anything
                // else (a phone, an email) only once it's there, as the box
                // shows it. An empty box for every field was clutter.
                const fields = category.detailFields.filter(
                  (f) => f.audienceKey === g.key && f.renderAs !== 'hidden' && (f.type === 'hours' || f.type === 'textarea' || String(item[f.key] ?? '').trim() !== ''),
                )
                editBox({ title: fields.some((f) => f.type === 'hours') ? `${g.label} hours` : g.label, fields })
              }
            : undefined
        }
      />
    )
  } else if (main === 'walk') {
    const lists = parseWalkLists(category.walkList)
    mainSection = lists.length > 0 && item.geo ? <WalkLists lists={lists} from={item.geo} fromItem={item} /> : null
  }

  // A field that's a box of its own elsewhere, drawn in another box as it
  // is there (the user, Nov 10: "Let's say same for now"). A Status, its
  // line, when this listing has one (board F8); a Map has no row.
  const bigOf = (f: CategoryField): ReactNode | null =>
    f.type === 'eruvStatus'
      ? readEruvStatus(item[f.key]) ? <EruvStatusIn itemId={item.id} /> : null
      : f.type === 'minyanim'
      ? isMinyanim(item[f.key]) && (item[f.key] as unknown[]).length > 0 ? daveningOf(f) : null
      : f.key === itemsF?.key
        ? itemsBox
        : f.key === lead?.text?.key || (lead && !lead.text && f.key === lead.field.key)
          ? <Card title={lead.title}>{leadBody}</Card>
          : null
  const isBig = (f: CategoryField) => f.type === 'eruvStatus' || f.type === 'mapLine' || f.type === 'minyanim' || f.type === 'contacts' || !!f.caveat || f.key === itemsF?.key || f.key === lead?.text?.key || f.key === lead?.field.key
  // Those put in Contact or About: drawn there, under their names.
  const bigIn = (where: 'contact' | 'about') =>
    category.detailFields
      .filter((f) => fixedPlace(f.key) === where && isBig(f) && f.renderAs !== 'hidden')
      .flatMap((f) => {
        const big = bigOf(f)
        // A box drawn in this one names itself (Card, inside one); a
        // Status is a line, under its name as a row is.
        if (big) return [{ f, node: <InBoxProvider value={{ title: '' }}>{big}</InBoxProvider>, named: f.type !== 'eruvStatus' }]
        return hasValue(f, item[f.key]) ? [{ f, node: <BoxField field={f} item={item} />, named: false }] : []
      })
  const bigShown = (where: 'contact' | 'about') =>
    bigIn(where).map(({ f, node, named }) => (
      <div key={f.key} data-testid="placed-big" className="py-2.5">
        {!named && <p className="text-[0.8125rem] font-semibold text-muted">{f.label}</p>}
        {node}
      </div>
    ))
  const contactBig = bigShown('contact')
  const aboutBig = bigShown('about')

  // The admin's boxes, and lists of contacts in none (listingBoxes). Each
  // dated on its own.
  const placed = new Set([...boxesOf(category).flatMap((b) => b.fields.map((f) => f.key)), ...(named?.fields.map((f) => f.key) ?? []), ...(shabbosFieldsOf(category) ?? []).map((f) => f.key)])
  // A Status field in no box (an eruv's, board S1, Nov 30): first, right
  // under the name, whether it's up being what the listing is for. Put in
  // a box, it's drawn there; a listing with no status shows none (board
  // F8: a shul given the field by mistake looks as it did).
  const statusField = category.detailFields.find((f) => f.type === 'eruvStatus' && f.renderAs !== 'hidden' && !placed.has(f.key) && !fixedPlace(f.key))
  const statusBox =
    statusField && readEruvStatus(item[statusField.key]) ? (
      <EruvStatusBox itemId={item.id} onEdit={editBox ? () => editBox({ title: statusField.label, fields: [statusField] }) : undefined} />
    ) : null
  const boxDefs = listingBoxes(item, category)
  const boxes = boxDefs.map((b) => {
    const key = b.key
    const edit = editRows(b.title, [b.row])
    const dated = !!key && confirmAt?.at === 'boxes'
    return (
      <FieldsBox
        key={b.title}
        item={item}
        title={b.title}
        fields={b.fields}
        footer={dated ? <FreshnessFooter resourceId={item.id} {...boxDate(item, key)} section={key} onEdit={edit} /> : undefined}
        onEdit={dated ? undefined : edit}
        big={bigOf}
      />
    )
  })

  // ── 4 · Details ────────────────────────────────────────────────────────
  // In Contact unless the admin put them elsewhere (the user, Nov 10:
  // "move all fields. Including address and phone").
  const inContact = new Set(basicsIn(category, 'contact').map((f) => f.key))
  const showAddress = inContact.has('address') && !!item.address
  const showPhone = inContact.has('phone') && !!item.phone
  // The place's hours, in the contact box: today, opening to the week. A
  // mikvah's are in its own boxes, one per audience.
  // Contact or About, where the admin put a field in one by name (the
  // user, Nov 10: any field in any box but Top).
  const inAbout = (f: CategoryField) => fixedPlace(f.key) === 'about'
  const otherHours = main === 'groups' ? [] : hoursFields.filter((f) => !f.audienceKey && !placed.has(f.key) && !inAbout(f) && hasAny(item[f.key]))
  // When Google last updated the box, at its foot (Oct 6): one date for
  // the box, not a list of which of its lines are Google's.
  const googleLead = googleKeepsBox(item, { hours: otherHours.length > 0 }) ? `Checked with Google, ${shortDate(item.googleSyncedAt!, timezone, clock)}` : null
  // The website, by name, with the address and phone (Oct 6): its round
  // button above says only "Website".
  const website = buttons.find((a): a is Extract<ActionSpec, { kind: 'link' }> => a.kind === 'link' && isWebsite(a.field) && !inAbout(a.field))
  const websiteName = website ? siteName(website.href) : null
  const shownElsewhere = new Set<string>([
    ...placed,
    ...(tagline ? [tagline.key] : []),
    ...(named ? named.fields.map((f) => f.key) : []),
    ...(shabbosFields ?? []).map((f) => f.key),
    ...joinAbout.map((f) => f.key),
    ...(join ? [join.field.key] : []),
    ...(lead ? [lead.field.key, ...(lead.text ? [lead.text.key] : [])] : []),
    ...buttons.flatMap((a) => (a.kind === 'link' || a.kind === 'email' ? [a.field.key] : [])),
    ...extra.flatMap((a) => (a.kind === 'link' || a.kind === 'email' ? [a.field.key] : [])),
  ])
  // Not a hidden field: a hechsher's "what isn't kosher" is one, said with
  // its caveat in the header, not a second time here.
  // A link or an email put in About is said there, and not again in
  // Contact; its button under the name stays.
  const aboutLink = (a: ActionSpec) => (a.kind === 'link' || a.kind === 'email') && inAbout(a.field) && !placed.has(a.field.key)
  for (const a of [...buttons, ...extra]) if (aboutLink(a)) shownElsewhere.delete((a as { field: CategoryField }).field.key)
  const aboutFields = [...basicsIn(category, 'about').filter((f) => fieldText(f, item[f.key])), ...category.detailFields.filter(
    (f) =>
      ((f.type === 'textarea' && fixedPlace(f.key) !== 'contact') || inAbout(f)) &&
      f.renderAs !== 'hidden' &&
      !f.audienceKey &&
      !shownElsewhere.has(f.key) &&
      !(isBig(f) && fixedPlace(f.key)) &&
      fieldText(f, item[f.key]),
  )]
  const contactExtra = extra.filter((a) => !aboutLink(a))
  const detailFields = category.detailFields.filter(
    (f) =>
      (f.type === 'text' || f.type === 'tel' || f.type === 'number' || (f.type === 'textarea' && fixedPlace(f.key) === 'contact')) &&
      !f.audienceKey &&
      !inAbout(f) &&
      !shownElsewhere.has(f.key) &&
      !(isBig(f) && fixedPlace(f.key)) &&
      (f.renderAs ?? 'row') === 'row' &&
      String(item[f.key] ?? '').trim(),
  )
  // Badges that aren't facts in the header: the ones not tied to a filter.
  const quietBadges = category.detailFields.filter(
    (f) =>
      (f.type === 'boolean' || f.type === 'select') &&
      (f.renderAs ?? (f.type === 'boolean' ? 'badge' : 'row')) === 'badge' &&
      !f.filterable &&
      !inAbout(f) &&
      !placed.has(f.key) &&
      !(isBig(f) && fixedPlace(f.key)) &&
      (f.type === 'boolean' ? !!item[f.key] : selectValues(item[f.key]).length > 0),
  )
  // Tags fields other than the items the main thing lists.
  const otherTags = category.detailFields.filter(
    (f) => f.type === 'tags' && f.key !== itemsF?.key && !inAbout(f) && !placed.has(f.key) && selectValues(item[f.key]).length + selectValues(item[`${f.key}_sometimes`]).length > 0,
  )
  // The contact box: address, phone, hours, links. No heading: its icons
  // say what each line is (Oct 6).
  // "Set as my location" under the address, on every listing with one (the
  // user, Oct 10): someone planning where they'll be wants to see how far
  // the next thing is from there. It was a hospital's only (Oct 6).
  const showSetLocation = category.hasAddress !== false && !!item.geo
  // Where the category has a map at all, as its list's Map button.
  const showMapTile = mapTile && showSetLocation && resolveCapabilities(category.capabilities).map
  // Its Edit: the editor's rows for what it shows (editorRows): address,
  // phone and links; the hours; the yes/no lines; other lists.
  const editDetails = editRows(otherHours.length > 0 ? 'Contact and hours' : contactTitle, [
    'contact',
    ...otherHours.map((f) => (rowIds.has(`hours:${f.key}`) ? `hours:${f.key}` : 'hours')),
    ...(quietBadges.length > 0 || (caveat?.title && !caveatFirst) ? ['facts'] : []),
    ...otherTags.map((f) => `field:${f.key}`),
  ])
  // An event's day and its host, first in the box (board N3): what it is
  // is when it is.
  const whenFields = category.detailFields.filter((f) => f.type === 'when' && f.renderAs !== 'hidden' && readWhen(item[f.key]))
  const hostFields = category.detailFields.filter((f) => f.type === 'host' && f.renderAs !== 'hidden' && readHost(item[f.key]))
  // Its foot: Google's date when the sync keeps it; otherwise, where it
  // shows a way to reach the place (an address, phone, website, email or
  // its hours), the box's own "Confirmed Sep 29 · Edit", "Still right?"
  // once old (the user, Oct 15: what someone typed is dated the way every
  // other box is), under the box's own key (migration 082).
  // An event's day and host are dated there too (Dec 6): what a calendar
  // gave, once approved, says whose it was.
  const contactDated = !googleLead && (showAddress || showPhone || !!websiteName || contactExtra.length > 0 || otherHours.length > 0 || whenFields.length > 0 || hostFields.length > 0)
  const detailsFoot = googleLead ? (
    <span data-testid="listing-google">{googleLead}.</span>
  ) : contactDated ? (
    <FreshnessFooter resourceId={item.id} {...boxDate(item, CONTACT_SECTION)} section={CONTACT_SECTION} onEdit={editDetails} />
  ) : undefined
  // A place that hosts events: "Events here", to the events page narrowed
  // to it (eventLinks.ts).
  const hosting = useEventLinks().hosting[item.id] ?? null
  const details = (whenFields.length > 0 || hostFields.length > 0 || hosting !== null || (caveat?.title && !caveatFirst) || showAddress || showSetLocation || showPhone || websiteName || otherHours.length > 0 || detailFields.length > 0 || contactExtra.length > 0 || quietBadges.length > 0 || otherTags.length > 0 || contactBig.length > 0) && (
    <Card testId="listing-details" footer={detailsFoot} onEdit={contactDated ? undefined : editDetails}>
    {showMapTile && <ListingMapTile item={item} category={category} community={community.slug} />}
    <div className="divide-y divide-slate-100">
      {whenFields.map((f) => {
        const w = readWhen(item[f.key])!
        return (
          <Row key={f.key} icon={<CalendarIcon className="h-[17px] w-[17px]" />}>
            <span data-testid="listing-when">
              <b className="font-bold text-slate-900">{whenDayText(w.date)}</b>
              {whenTimeText(w) && <span className="text-slate-600"> · {whenTimeText(w)}</span>}
            </span>
          </Row>
        )
      })}
      {hostFields.map((f) => (
        <HostRow key={f.key} host={readHost(item[f.key])!} community={community.slug} />
      ))}
      {hosting && <EventsHereRow hostId={item.id} page={hosting.page} dates={hosting.dates} community={community.slug} />}
      {caveat?.title && !caveatFirst && (
        <Row>
          <span className="block text-[0.8125rem] font-semibold text-caution">{caveatTitle(category.detailFields)}</span>
          <span className="text-caution" data-testid="listing-caveat-note">{caveat.title}</span>
        </Row>
      )}
      {showAddress && (
        // The address alone (Oct 6): how far is in the line under the name
        // already, and here it read as a second, duller copy of it.
        <Row icon={<PinIcon className="h-[17px] w-[17px]" />}>{item.address}</Row>
      )}
      {showSetLocation && <SetLocationRow item={item} />}
      {showPhone && (
        <Row icon={<PhoneIcon className="h-[17px] w-[17px]" />}>
          <a href={`tel:${item.phone!.replace(/\D/g, '')}`} className="tap-44 inline-block text-ink">
            {item.phone}
          </a>
          {/* Save the number ahead (job 8), as Apple Maps' Add to Contacts. */}
          <a
            href={vcardHref({ name: item.name, phone: item.phone!, address: item.address, url: website?.href ?? null })}
            download={vcardFileName(item.name)}
            onClick={() => track('listing_action', { action: 'Save to contacts' })}
            data-testid="save-contact"
            className="tap-44 ml-3 inline-block text-[0.875rem] font-semibold text-primary"
          >
            Save to contacts
          </a>
        </Row>
      )}
      {website && websiteName && (
        <Row icon={<GlobeIcon className="h-[17px] w-[17px]" />}>
          <a href={website.href} target="_blank" rel="noopener noreferrer" className="tap-44 inline-block break-all text-ink">
            {websiteName}
          </a>
        </Row>
      )}
      {otherHours.map((f) => (
        <Row key={f.key} icon={<ClockIcon className="h-[17px] w-[17px]" />}>
          {otherHours.length > 1 && <span className="block text-[0.8125rem] text-muted">{f.label}</span>}
          <HoursRow value={item[f.key]} now={now} candlesAt={candlesAt} />
        </Row>
      ))}
      {contactExtra.map((a) => (
        <Row
          key={actionKey(a)}
          icon={
            a.kind === 'email' ? (
              <MailIcon className="h-[17px] w-[17px]" />
            ) : a.kind === 'link' && a.field.linkInDetails ? (
              <ExternalIcon className="h-[17px] w-[17px]" />
            ) : (
              <GlobeIcon className="h-[17px] w-[17px]" />
            )
          }
        >
          {a.kind === 'email' ? (
            <a href={`mailto:${a.address}`} className="tap-44 inline-block text-ink">{a.address}</a>
          ) : a.kind === 'link' ? (
            <a href={a.href} target="_blank" rel="noopener noreferrer" className="tap-44 inline-block text-ink">{(isWebsite(a.field) && siteName(a.href)) || a.field.linkLabel || a.field.label}</a>
          ) : null}
        </Row>
      ))}
      {detailFields.map((f) => (
        <Row key={f.key}>
          {!f.hideLabel && <span className="block text-[0.8125rem] text-muted">{f.label}</span>}
          {f.type === 'tel' ? (
            <a href={`tel:${dialable(String(item[f.key]))}`} className="tap-44 inline-block text-ink">{phoneAsWritten(String(item[f.key]))}</a>
          ) : (
            <span dir="auto" className={f.type === 'textarea' ? 'whitespace-pre-line' : undefined}>{String(item[f.key]).trim()}</span>
          )}
        </Row>
      ))}
      {quietBadges.length > 0 && (
        <Row>
          {quietBadges
            .map((f) => (f.type === 'boolean' ? f.label : `${f.label}: ${selectValues(item[f.key]).map((v) => f.options?.find((o) => o.value === v)?.label ?? v).join(', ')}`))
            .join(' · ')}
        </Row>
      )}
      {otherTags.map((f) => (
        <Row key={f.key}>
          <span className="block text-[0.8125rem] text-muted">{f.label}</span>
          {[...selectValues(item[f.key]), ...selectValues(item[`${f.key}_sometimes`]).map((t) => `${t} (sometimes)`)].join(', ')}
        </Row>
      ))}
      {contactBig}
    </div>
    </Card>
  )

  // ── 5 · About ──────────────────────────────────────────────────────────
  // A place with no address is its description: it's said under the name,
  // with Join, rather than again down here.
  // In a box with no heading (Oct 6). "From Google" only when the sync is
  // known to keep it: descriptions fetched before it recorded that aren't
  // marked either way, so nothing is said rather than guessing whose they
  // are.
  const fromGoogle = aboutFields.some((f) => f.key === 'googleDescription') && !!item.placeId && !!item.googleFields?.includes('description')
  // Its foot says when it was last right (the user, Oct 15): Google's
  // date when the sync keeps it, as the contact box says Google's ("Checked
  // with Google, Aug 28."); otherwise its own "Confirmed Sep 29",
  // asked about once that's old, under its first description's key
  // (migration 078). Edit beside either.
  const editAbout = editRows('About', ['about'])
  const aboutKey = aboutFields.find((f) => !isBasicField(f))?.key
  // Google's description on a place Google keeps, fetched before the sync
  // recorded owning it: not marked as Google's, and not put to visitors as
  // "Still right?" either, since it's Google's text, not the community's
  // (Nov 18 review, item 13).
  const googleText = !fromGoogle && aboutKey === 'googleDescription' && !!item.placeId
  const aboutFoot = fromGoogle ? (
    <span data-testid="about-google">{item.googleSyncedAt ? `Checked with Google, ${shortDate(item.googleSyncedAt, timezone, clock)}.` : 'Checked with Google.'}</span>
  ) : aboutKey && !googleText ? (
    <FreshnessFooter resourceId={item.id} {...boxDate(item, aboutKey)} section={aboutKey} onEdit={editAbout} />
  ) : undefined
  const about = (aboutFields.length > 0 || aboutBig.length > 0) && (
    <Card testId="listing-about" footer={aboutFoot} onEdit={fromGoogle || googleText ? editAbout : undefined}>
      <div className="space-y-3 pt-2.5">
        {aboutFields.map((f) =>
          f.type === 'textarea' ? (
            <p key={f.key} dir="auto" className="whitespace-pre-line text-[0.9375rem] leading-relaxed text-slate-800">{String(item[f.key]).trim()}</p>
          ) : (
            // Put in About by the admin: its name over what it says.
            <div key={f.key} data-testid="about-field" className="text-[0.9375rem] text-slate-800">
              {!f.hideLabel && <span className="block text-[0.8125rem] text-muted">{f.label}</span>}
              {f.type === 'tel' ? (
                <a href={`tel:${String(item[f.key]).replace(/\D/g, '')}`} className="text-ink">{fieldText(f, item[f.key])}</a>
              ) : f.type === 'url' ? (
                <a href={String(item[f.key]).trim()} target="_blank" rel="noopener noreferrer" className="break-all text-ink">{(isWebsite(f) && siteName(String(item[f.key]))) || f.linkLabel || f.label}</a>
              ) : f.type === 'hours' ? (
                <HoursRow value={item[f.key]} now={now} candlesAt={candlesAt} />
              ) : (
                fieldText(f, item[f.key])
              )}
            </div>
          ),
        )}
        {aboutBig}
      </div>
    </Card>
  )

  const walkLists = parseWalkLists(category.walkList)
  const walks = walkLists.length > 0 && item.geo && main !== 'walk' ? <WalkLists lists={walkLists} from={item.geo} fromItem={item} /> : null
  // The Shabbos card comes right after the main thing on a Friday or Erev
  // Yom Tov, until candle lighting; the rest of the week, after the places
  // within a walk. On the place's clock, as candle lighting is.
  const nowMinutes = now ? placeClock(now).minutes : null
  const shabbosFirst = candlesAt !== null && nowMinutes !== null && nowMinutes < candlesAt
  // Its date at its foot, with Still right? and Edit (the user, Oct 15:
  // "if it's editable then we should be having last updated and everything
  // with it"), confirmed under its first field with something in it, the
  // eruv usually (migration 079).
  const editShabbos = editRows('Shabbos', ['shabbos'])
  const shabbosKey = shabbosFields?.find((f) => isFilled(item[f.key]))?.key
  const shabbos = shabbosFields ? (
    <ShabbosCard
      item={item}
      fields={shabbosFields}
      zmanim={zmanim}
      candlesAt={candlesAt}
      footer={shabbosKey ? <FreshnessFooter resourceId={item.id} {...boxDate(item, shabbosKey)} section={shabbosKey} onEdit={editShabbos} /> : undefined}
      onEdit={shabbosKey ? undefined : editShabbos}
    />
  ) : null
  // Among the boxes where the admin put it ("after A place to stay"), or
  // after the places within a walk, as it always went.
  const after = shabbosAfter(category)
  const amongBoxes = !!shabbos && !shabbosFirst && after !== null && boxes.length > 0
  const boxesAndShabbos = amongBoxes ? [...boxes.slice(0, after), <div key="shabbos">{shabbos}</div>, ...boxes.slice(after!)] : boxes
  // A place whose list has nothing on it yet: the box, with its Add, after
  // whatever it leads with.
  const emptyItems = main !== 'items' && itemsF && !placed.has(itemsF.key) && itemApi.marks.length === 0 && addItems && <ItemsCard field={itemsF} found={null} api={itemApi} menuUrl={menuUrlOf(item)} onEdit={editItems} add={addItems} />

  // Every box where the admin dragged it (ListingParts.order; the user,
  // Nov 10: "an admin can arrange how they want"), once they have. A box
  // the order doesn't name follows the one it follows anyway. The Shabbos
  // card still comes right after the main thing on a Friday, until candles.
  let arranged: ReactNode = null
  const order = boxOrderOf(category)
  if (order) {
    const usual: { id: string; node: ReactNode }[] = [
      ...leadOrderOf(category).map((slot) => ({ id: slot === 'link' ? 'lead' : slot, node: slot === 'link' ? leadBoxView : slot === 'caveat' ? caveatBox : mainSection })),
      ...boxDefs.map((b, n) => ({ id: b.id, node: boxes[n] })),
      { id: 'walks', node: walks },
      { id: 'shabbos', node: shabbosFirst ? null : shabbos },
      { id: 'items-empty', node: emptyItems },
      { id: 'contact', node: details },
      { id: 'about', node: about },
    ]
    // The admin's list has a box for each of the listing's own sections that
    // the listing draws as one: a link's box, its main thing.
    const tokens = order.map((t) => (t.startsWith('lead:') ? 'lead' : t === 'minyanim' || t === 'items' || t.startsWith('audience:') ? 'main' : t))
    const placed = arrange(usual, tokens)
    if (shabbosFirst && shabbos) placed.splice(placed.findIndex((p) => p.id === 'main') + 1, 0, { id: 'shabbos-first', node: shabbos })
    arranged = placed.map((p) => <Fragment key={p.id}>{p.node}</Fragment>)
  }

  // The join box is the listing's one box: no other box here has an Edit,
  // and Edit listing is under it (foot).
  const onlyBox = !!foot && ![statusBox, leadBoxView, caveatBox, mainSection, ...boxes, walks, shabbos, emptyItems, details, about].some(Boolean)

  return (
    <div className="space-y-5" data-testid="listing-view">
      {who}
      {foundBox}
      <TappedMinyanBox item={item} category={category} />
      {actions}
      {joinBox(onlyBox)}
      {statusBox}
      {arranged ?? (
        <>
      {/* A link's own box, what isn't kosher and the main thing, in the
          order the admin put them (ListingParts.lead). */}
      {leadOrderOf(category).map((slot) => (
        <Fragment key={slot}>{slot === 'link' ? leadBoxView : slot === 'caveat' ? caveatBox : mainSection}</Fragment>
      ))}
      {shabbosFirst && shabbos}
      {boxesAndShabbos}
      {/* A hotel's walk list is its main thing; anywhere else, the places
          within a walk follow it (a hospital's food, shuls and hotels). */}
      {walks}
      {!shabbosFirst && !amongBoxes && shabbos}
      {/* A place whose list has nothing on it yet: the box, with its Add,
          after whatever it leads with. */}
      {emptyItems}
      {details}
      {about}
        </>
      )}
      {/* Part 6: the one thing this listing doesn't say yet that a tap can
          answer (pickListingQuestion); nothing when there's nothing. */}
      <QuestionCard category={category} listing={item} items={main === 'items' && itemsF ? { field: itemsF, api: itemApi } : undefined} />
      {/* No dated strip at the end any more (Oct 6): each date is in the
          box it's about. Just Suggest an edit. */}
      {foot && <div className="pt-1" data-testid="listing-foot">{foot}</div>}
      {onward && <OnwardSection item={item} category={category} color={color} onward={onward} className={onwardClassName} />}
      {/* Its own boundary: loading it the first time otherwise hid the
          listing for a moment, and the listing came back at its top. */}
      <Suspense fallback={null}>
        {boxEdit && boxOpen && <BoxEditSheet item={item} category={category} edit={boxEdit} onClose={() => setBoxOpen(false)} onEditElse={editElse} />}
      </Suspense>
    </div>
  )
}

// ── 7 · Onward ─────────────────────────────────────────────────────────────

/** The three nearest in the same category, each saying how far it is from
 *  this one, then the way back to all of them. At the end of the listing;
 *  on desktop with the map hidden, beside it, where the map was (`aside`). */
export function OnwardSection({
  item,
  category,
  color,
  onward,
  aside = false,
  className = '',
}: {
  item: DirectoryResource
  category: CategoryConfig
  color: string
  onward: Onward
  aside?: boolean
  className?: string
}) {
  const clock = useNow()
  const now = clock === null ? null : new Date(clock)
  const nearby = nearbyListings(item, onward.items)
  if (nearby.length === 0) return null
  const frame = aside ? 'rounded-2xl border border-slate-200 bg-white px-4 pt-4 pb-4' : `${LISTING_GROUP_CLASS} pt-4 pb-3`
  return (
    <section className={`${frame} ${className}`} data-testid={aside ? 'listing-onward-aside' : 'listing-onward'}>
      <h2 className="text-[1.0625rem] font-extrabold text-slate-900">
        {category.hasAddress === false ? `Other ${category.pluralLabel}` : `More ${category.pluralLabel.toLowerCase()} near here`}
      </h2>
      <div className="mt-2">
        {nearby.map(({ item: other, miles }) => (
          <NearbyRow key={other.id} item={other} category={category} color={color} miles={miles} place={onward.place(other)} now={now} onOpen={() => onward.onOpen(other)} />
        ))}
      </div>
      {onward.seeAll && (
        <button
          type="button"
          onClick={onward.seeAll.onClick}
          className="mt-2 flex h-11 w-full cursor-pointer items-center justify-center rounded-xl border border-slate-300 text-[0.9375rem] font-bold text-ink hover:bg-slate-50"
        >
          {onward.seeAll.label}
        </button>
      )}
    </section>
  )
}

// ── Pieces ───────────────────────────────────────────────────────────────────

type StatusBit = { text: string; tone: RowFact['tone']; strong?: boolean; prefix?: string }

/** The header's status, in the row's words: "Until 3 PM, before candles",
 *  "Next: Kabbalas Shabbos 6:13 PM", "Men’s open now · Keilim until 7 PM". */
function statusLine(
  item: DirectoryResource,
  category: CategoryConfig,
  now: Date | null,
  shul: ReturnType<typeof useNextMinyan>,
): StatusBit[] {
  if (audienceGroups(item, category).length > 0) {
    return audienceStatus(item, category, now).map((p) => ({ text: p.text, tone: p.tone === 'open' ? 'open' : 'plain', strong: p.tone === 'open' }))
  }
  if (shul) {
    return shul.tone === 'minyan' ? [{ prefix: 'Next: ', text: shul.text, tone: 'minyan', strong: true }] : [{ text: shul.text, tone: 'quiet', strong: true }]
  }

  const first = listingRowFacts(item, category, now, { whenOpens: true })[0]
  if (!first || first.tone === 'plain') return []
  return [{ text: first.text, tone: first.tone, strong: first.tone !== 'quiet' }]
}

/** Whether a field has anything in it, as confirm_section counts it
 *  (migration 079): words, a list with something on it, a yes, a number. */
function isFilled(v: unknown): boolean {
  if (typeof v === 'string') return v.trim() !== ''
  if (Array.isArray(v)) return v.length > 0
  if (typeof v === 'number') return true
  if (v && typeof v === 'object') return Object.keys(v).length > 0
  return v === true
}

function hasAny(v: unknown): boolean {
  if (typeof v === 'string') return v.trim() !== ''
  return hasAnyHours(v)
}

const isWhatsApp = (category: CategoryConfig) => /whatsapp/i.test(category.label)
const isWhatsAppLink = (href: string) => /^https?:\/\/(chat\.)?whatsapp\.com\//i.test(href)

/** The one link's button: "Join the group" for a WhatsApp group (one line
 *  on a phone, under "WhatsApp Group"); "Website" for a website, as on
 *  every other listing (Dec 10; it was "Visit tribe12.org" from Oct 6, and
 *  the button is blue, not WhatsApp green, so it doesn't read as a group);
 *  otherwise what the admin called it. A WhatsApp link is a group anywhere
 *  (a delivery's, board B). */
function joinLabel(field: CategoryField, category: CategoryConfig, href: string): string {
  const label = field.linkLabel ?? field.label
  if ((isWhatsApp(category) || isWhatsAppLink(href)) && /^join/i.test(label)) return 'Join the group'
  if (/website/i.test(label)) return 'Website'
  return label
}

function actionKey(a: ActionSpec): string {
  return a.kind === 'link' || a.kind === 'email' ? `${a.kind}:${a.field.key}` : a.kind
}

/** An action's tile: a grey rounded square, its icon over its word. */
const TILE =
  'flex h-[62px] min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl bg-slate-100 px-0.5 text-xs font-semibold tracking-tight text-ink transition-colors hover:bg-slate-200'
/** A group's row: the icon beside the word, Join wide among them. */
const WIDE_TILE = 'flex h-12 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-1.5 text-[0.875rem] font-semibold tracking-tight transition-colors'

function SaveTile({ saved, onToggle, name, wide }: { saved: boolean; onToggle: () => void; name: string; wide: boolean }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={saved}
      aria-label={`Save ${name}`}
      data-testid="save-button"
      className={wide ? `${WIDE_TILE} bg-slate-100 text-ink hover:bg-slate-200` : TILE}
    >
      <BookmarkIcon filled={saved} className={`h-5 w-5 shrink-0 ${saved ? 'text-ink' : ''}`} />
      <span className="truncate">{saved ? 'Saved' : 'Save'}</span>
    </button>
  )
}

function ActionButton({ action, item }: { action: ActionSpec; item: DirectoryResource }) {
  const location = useOptionalLocation()
  let href: string
  let label: string
  let icon: ReactNode
  if (action.kind === 'directions') {
    href = directionsUrl(destinationQuery(item.name, item.address!, { alwaysIncludeName: !!item.verifiedPlaceId }), {
      origin: location?.directionsOrigin ?? null,
      placeId: (item.placeId ?? item.verifiedPlaceId) as string | undefined,
    })
    label = 'Directions'
    icon = <DirectionsIcon className="h-5 w-5" />
  } else if (action.kind === 'call') {
    href = `tel:${item.phone!.replace(/\D/g, '')}`
    label = 'Call'
    icon = <PhoneIcon className="h-5 w-5" />
  } else if (action.kind === 'email') {
    href = `mailto:${action.address}`
    label = 'Email'
    icon = <MailIcon className="h-5 w-5" />
  } else {
    href = action.href
    label = action.field.linkLabel ?? action.field.label
    icon = /website/i.test(`${action.field.key} ${label}`) ? (
      <GlobeIcon className="h-5 w-5" />
    ) : isCertificateLink(action.field) ? (
      <CertificateIcon className="h-5 w-5" />
    ) : (
      <ExternalIcon className="h-5 w-5" />
    )
  }
  const external = action.kind === 'link' || action.kind === 'directions'
  return (
    <a
      href={href}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      onClick={() => track('listing_action', { action: label })}
      className={TILE}
    >
      {icon}
      <span className="max-w-full truncate">{label}</span>
    </a>
  )
}

/** Distances everywhere measured from this place: a hospital, for the
 *  family staying near it. The same anchor as the row swipe's Set as
 *  location (useListingActions), as a row under the address. Not drawn where
 *  there's no LocationProvider (the admin's preview). */
function SetLocationRow({ item }: { item: DirectoryResource }) {
  const location = useOptionalLocation()
  if (!location || !item.geo) return null
  const set = location.anchorListingId === item.id
  return (
    <Row icon={set ? <CheckIcon className="h-[17px] w-[17px] text-emerald-700" /> : <CrosshairIcon className="h-[17px] w-[17px]" />}>
      {/* Set, an Undo beside it rather than "Tap to undo" under it (the
          user, Oct 15: what isn't plain is ours to fix). */}
      {set ? (
        <span className="flex items-baseline gap-3">
          <span className="font-semibold text-slate-900">Your location</span>
          <button
            type="button"
            onClick={() => {
              track('listing_action', { action: 'Unset location' })
              location.unsetListingAnchor()
            }}
            className="cursor-pointer text-[0.875rem] font-semibold text-ink hover:underline"
            data-testid="set-location"
          >
            Undo
          </button>
        </span>
      ) : (
        <button
          type="button"
          onClick={() => {
            track('listing_action', { action: 'Set as location' })
            location.setListingAnchor({ id: item.id, name: item.name, coords: item.geo! })
          }}
          className="cursor-pointer text-left font-semibold text-ink hover:underline"
          data-testid="set-location"
        >
          Set as my location
        </button>
      )}
      <span className="block text-[0.8125rem] text-muted">{set ? 'The guide’s distances are from here' : 'The guide’s distances, from here'}</span>
    </Row>
  )
}

/** A one-link listing's Join or Visit and its Share (board B6): one look for
 *  both, so changing it here changes both. */
function ShareButton({ path, name, wide = false }: { path: string; name: string; wide?: boolean }) {
  const { share, copied } = useShareLink(path, name)
  return (
    <button type="button" onClick={(e) => share(e)} aria-label={wide ? (copied ? 'Link copied' : `Share ${name}`) : undefined} className={wide ? `${WIDE_TILE} bg-slate-100 text-ink hover:bg-slate-200` : TILE}>
      <ShareIcon className="h-5 w-5 shrink-0" />
      <span className="truncate">{copied ? 'Copied!' : 'Share'}</span>
    </button>
  )
}

/** A phone field as written when it spells something ("215-EIRUV-11", an
 *  eruv's hotline): formatted, it lost its letters. */
const phoneAsWritten = (v: string) => (/[a-z]/i.test(v) ? v.trim() : formatPhone(v))

/** "Hosted by Kesher Israel" (board N3), the name a link to its listing
 *  where the guide still has it (eventLinks). */
function HostRow({ host, community }: { host: Host; community: string }) {
  const at = useEventLinks().hosts[host.id]
  const name = <b className="font-bold text-slate-900">{host.name}</b>
  return (
    <Row icon={<HomeIcon className="h-[17px] w-[17px]" />}>
      <span data-testid="listing-host">
        <span className="text-slate-600">Hosted by </span>
        {at ? (
          <Link href={routes.listing(community, at.page, at.listing)} className="tap-44 inline-block hover:underline" data-testid="listing-host-link">
            {name}
          </Link>
        ) : (
          name
        )}
      </span>
    </Row>
  )
}

/** "Events here · 2 coming up" (board N4), on a place that hosts events:
 *  the events page narrowed to it. Counted by the community's day once the
 *  page knows it; gone when none is to come. */
function EventsHereRow({ hostId, page, dates, community }: { hostId: string; page: string; dates: string[]; community: string }) {
  const clock = useNow()
  const timezone = useCommunityTimezone()
  const today = clock === null ? null : dayInTimezone(timezone, clock)
  const coming = today === null ? null : dates.filter((d) => d >= today).length
  if (coming === 0) return null
  return (
    <Row icon={<CalendarIcon className="h-[17px] w-[17px]" />}>
      <Link href={`${routes.slug(community, page)}?host=${encodeURIComponent(hostId)}`} className="tap-44 inline-block hover:underline" data-testid="listing-events">
        <b className="font-bold text-slate-900">Events here</b>
        {coming !== null && <span className="text-slate-600"> · {coming} coming up</span>}
      </Link>
    </Row>
  )
}

function Row({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-3 text-[0.9375rem] leading-snug text-slate-800">
      <span className="mt-0.5 w-[17px] shrink-0 text-slate-400">{icon}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}


function WeekLines({ value, now, candlesAt, compact = false }: { value: unknown; now: Date; candlesAt: number | null; compact?: boolean }) {
  const week = compactWeek(value, now, { keepRuns: compact })
  if (!week) {
    const text = formatTodayHours(value, now)
    return text ? <p className="text-[0.9375rem] text-slate-800">{text}</p> : null
  }
  const candles = candlesAt != null ? clockTime(candlesAt) : null
  return (
    <div className={compact ? '' : 'divide-y divide-slate-200/70'}>
      {week.map((line) => (
        <div key={line.label} className={`grid grid-cols-[7.5rem_1fr] gap-2.5 ${compact ? 'py-0.5 text-[0.90625rem]' : 'py-1.5 text-[0.9375rem]'} ${line.isToday && !compact ? 'font-bold text-slate-900' : 'text-slate-700'}`}>
          <span>
            {line.label}
            {line.isToday && !compact && ' · today'}
          </span>
          <span>
            {line.text}
            {line.isToday && candles && !compact && <span className="block text-[0.8125rem] font-medium text-muted">Candle lighting is {candles}</span>}
          </span>
        </div>
      ))}
    </div>
  )
}

/** A place's hours as one line of the contact box: today's, opening to the
 *  week. Hours written as words are just said. */
function HoursRow({ value, now, candlesAt }: { value: unknown; now: Date | null; candlesAt: number | null }) {
  const [open, setOpen] = useState(false)
  if (!now) return null
  const today = formatTodayHours(value, now)
  if (!today) return null
  if (typeof value === 'string') return <p>{today}</p>
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex w-full cursor-pointer items-center justify-between gap-3 text-left">
        <span>{today}</span>
        <ChevronRightIcon className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${open ? '-rotate-90' : 'rotate-90'}`} />
      </button>
      {open && (
        <div className="mt-1.5">
          <WeekLines value={value} now={now} candlesAt={candlesAt} />
        </div>
      )}
    </div>
  )
}


const ITEMS_SHOWN = 6

/** The menu a place's dishes were read from (the admin's Main dishes tab),
 *  when it's a web address. */
function menuUrlOf(item: DirectoryResource): string | null {
  const url = item.menuUrl
  return typeof url === 'string' && /^https?:\/\//i.test(url) ? url : null
}

/** A listing's items, each with when someone last saw it there, and a tap
 *  on one to say whether it still is (agreed Oct 1): "Still here" counts at
 *  once, "Not anymore" warns at once and asks an admin to take it off. A
 *  small ⌄ on each row says it opens; no line explaining it, and none
 *  saying where a menu's dishes came from (the user, Oct 10: clear without
 *  words).
 *
 *  A restaurant's main dishes the same way, in a dish's words ("Still
 *  served"), with "Full menu" for the rest of the menu.
 *
 *  Adding or taking one off is the box's Edit, as under every box (the
 *  user, Oct 15: "Add a dish should just be edit"), not a row of its own:
 *  the list in the editor's own items screen, sent for a check. */
function ItemsCard({
  field,
  found,
  api,
  menuUrl,
  onEdit,
  add,
}: {
  field: CategoryField
  found: SearchFound | null
  api: ItemMarksApi
  menuUrl: string | null
  onEdit?: () => void
  /** With nothing on the list yet, its Add in place of Edit. */
  add?: { label: string; run: () => void }
}) {
  const timezone = useCommunityTimezone()
  const clock = useNow()
  const say = itemWording(field)
  const [all, setAll] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const matched = new Set(found?.items.map((m) => m.tag) ?? [])
  const rows = [...api.marks]
  // What the search asked for first, so "See all" can't hide it.
  rows.sort((a, b) => Number(matched.has(b.name)) - Number(matched.has(a.name)))
  const shown = all ? rows : rows.slice(0, ITEMS_SHOWN)
  return (
    <Card
      title={rows.length ? `${field.label} · ${rows.length}` : field.label}
      testId="listing-items"
      onEdit={rows.length + api.added.length > 0 ? onEdit : undefined}
      // "All 10 items" on the same line as Edit (the user, Oct 15), not a
      // line of its own above it.
      footer={
        rows.length > ITEMS_SHOWN && (
          <button type="button" onClick={() => setAll((v) => !v)} className="inline-flex min-h-9 cursor-pointer items-center gap-1 text-[0.90625rem] font-bold text-ink" data-testid="items-all">
            {all ? 'Fewer' : `All ${rows.length} ${say.nouns}`}
            <ChevronRightIcon className={`h-4 w-4 transition-transform ${all ? '-rotate-90' : ''}`} />
          </button>
        )
      }
      action={
        menuUrl && (
          <a href={menuUrl} target="_blank" rel="noopener noreferrer" className="shrink-0 text-[0.875rem] font-bold text-ink" data-testid="full-menu">
            Full menu
          </a>
        )
      }
    >
      <ul className="divide-y divide-slate-200/70">
        {shown.map((m) => {
          const key = `${m.key}:${m.name}`
          const isOpen = open === key
          const seen = seenLabel(m, clock, timezone)
          return (
            <li key={key} data-testid="listing-item" className={isOpen ? '-mx-2 my-1 rounded-xl border border-slate-300 bg-white px-2' : ''}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : key)}
                className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 py-2 text-left"
              >
                <span className={`text-[0.9375rem] font-semibold ${matched.has(m.name) ? 'text-primary-dark' : 'text-slate-900'}`}>
                  {m.name}
                  {m.sometimes && <span className="ml-1.5 text-[0.78125rem] font-semibold text-caution">{say.sometimes}</span>}
                </span>
                {isOpen ? (
                  <ChevronRightIcon className="h-4 w-4 shrink-0 -rotate-90 text-slate-500" />
                ) : (
                  <span className="flex shrink-0 items-center gap-1">
                    {seen && <span className={`whitespace-nowrap text-[0.8125rem] ${seen.old ? 'text-caution' : 'text-muted'}`}>{seen.text}</span>}
                    <ChevronRightIcon className="h-4 w-4 rotate-90 text-slate-400" />
                  </span>
                )}
              </button>
              {m.goneAt && !isOpen && <GoneNote at={m.goneAt} clock={clock} />}
              {isOpen && <ItemAnswer mark={m} api={api} clock={clock} say={say} />}
            </li>
          )
        })}
        {/* What this visitor added: theirs alone until an admin checks it. */}
        {api.added.map((a) => (
          <li key={`added:${a.name}`} data-testid="listing-item-added" className="py-2">
            <span className="text-[0.9375rem] font-semibold text-slate-900">
              {a.name}
              {a.sometimes && <span className="ml-1.5 text-[0.78125rem] font-semibold text-caution">{say.sometimes}</span>}
            </span>
            {/* No Undo (agreed Oct 1): it only waits for a check, as the
                "where did you see it?" box's does, and a wrong one is
                simply rejected there. */}
            <p role="status" className="mt-0.5 text-[0.8125rem] leading-snug text-muted">
              Added by you · waiting for a check
            </p>
          </li>
        ))}
      </ul>
      {rows.length + api.added.length === 0 &&
        (add ? (
          // Plain, as "+ Add their times" is (the user, Oct 10: the
          // outlined pill was louder than anything else in a box).
          <button type="button" onClick={add.run} className="mt-0.5 inline-flex cursor-pointer items-center gap-1.5 py-1 text-[0.90625rem] font-bold text-ink" data-testid="items-add">
            <PlusIcon className="h-4 w-4" />
            {add.label}
          </button>
        ) : (
          <p className="pt-0.5 text-[0.90625rem] text-slate-700">None listed yet.</p>
        ))}
    </Card>
  )
}

function GoneNote({ at, clock }: { at: string; clock: number | null }) {
  const timezone = useCommunityTimezone()
  return (
    <p className="-mt-1 pb-2 text-[0.8125rem] font-semibold leading-snug text-caution">
      Reported gone {dayText(at, clock, timezone)} · we’ll check before taking it off
    </p>
  )
}

/** An opened item: when it was last seen, and Still here or Not anymore;
 *  once answered, thanks and Undo. */
function ItemAnswer({ mark: m, api, clock, say }: { mark: ItemMark; api: ItemMarksApi; clock: number | null; say: ItemWording }) {
  const timezone = useCommunityTimezone()
  const { mine, busy, error } = api.stateOf(m)
  const button =
    'flex h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border border-slate-300 bg-white text-[0.90625rem] font-bold text-slate-900 transition-colors hover:bg-slate-50 disabled:cursor-default disabled:opacity-60'
  const undo = mine?.undoable && (
    <button type="button" disabled={busy} onClick={() => api.undo(m)} className="ml-1.5 cursor-pointer font-bold text-ink hover:underline disabled:opacity-50">
      {busy ? 'Undoing…' : 'Undo'}
    </button>
  )
  return (
    <div className="pb-2.5">
      {m.goneAt && !mine ? (
        <GoneNote at={m.goneAt} clock={clock} />
      ) : (
        !mine && <p className="text-[0.8125rem] leading-snug text-muted">{lastSeenText(m, clock, timezone)}</p>
      )}
      {mine ? (
        <p role="status" className={`text-[0.875rem] leading-snug ${mine.kind === 'seen' ? 'text-emerald-700' : 'text-caution'}`}>
          {mine.kind === 'seen'
            ? '✓ Thanks! Marked as seen today.'
            : mine.undoable
              ? 'Thanks. We’ll check before taking it off.'
              : 'Someone said so already. We’ll check before taking it off.'}
          {undo}
        </p>
      ) : (
        <div className="mt-2 flex gap-2">
          <button type="button" disabled={busy} onClick={() => api.seen(m, 'row')} className={button}>
            <CheckIcon className="h-4 w-4 text-primary" />
            {say.still}
          </button>
          {api.canReport && !m.goneAt && (
            <button type="button" disabled={busy} onClick={() => api.gone(m, 'row')} className={button}>
              Not anymore
            </button>
          )}
        </div>
      )}
      {busy && !mine && <p className="mt-1.5 text-[0.8125rem] text-muted">Sending…</p>}
      {error && (
        <p role="alert" className="mt-1.5 text-[0.84375rem] text-red-700">
          {error}
        </p>
      )}
      {api.challenge?.from === 'row' && busy && <TurnstileWidget key={api.challenge.attempt} onVerify={api.challenge.onVerify} />}
    </div>
  )
}

/** A mikvah's sections, a box each (Oct 6): today's hours, its phone and
 *  email, and the first sentence of its notes; opened, the week and the
 *  notes whole instead, nothing said twice. "Still right?" about each one's
 *  hours in its own box, on its own date: one line for all three read as
 *  the last one's, and someone who uses one knows that one. */
function GroupBoxes({
  item,
  groups,
  now,
  candlesAt,
  onEdit,
}: {
  item: DirectoryResource
  groups: AudienceGroup[]
  now: Date | null
  candlesAt: number | null
  onEdit?: (group: AudienceGroup) => void
}) {
  return (
    <div className="space-y-3" data-testid="listing-groups">
      {groups.map((g) => (
        <GroupBox key={g.key} item={item} group={g} now={now} candlesAt={candlesAt} onEdit={onEdit ? () => onEdit(g) : undefined} />
      ))}
    </div>
  )
}

function GroupBox({
  item,
  group,
  now,
  candlesAt,
  onEdit,
}: {
  item: DirectoryResource
  group: AudienceGroup
  now: Date | null
  candlesAt: number | null
  onEdit?: () => void
}) {
  const [open, setOpen] = useState(false)
  const hoursF = group.fields.find((f) => f.type === 'hours')
  const today = hoursF && now ? formatTodayHours(item[hoursF.key], now) : null
  const hasWeek = !!hoursF && typeof item[hoursF.key] !== 'string' && hasAnyHours(item[hoursF.key])
  const isEmail = (f: CategoryField) => f.type === 'text' && /@/.test(String(item[f.key]))
  const contacts = group.fields.filter((f) => f.type === 'tel' || isEmail(f))
  const texts = group.fields.filter((f) => (f.type === 'textarea' || f.type === 'text') && !isEmail(f)).map((f) => String(item[f.key]).trim())
  const lead = texts.length > 0 ? firstSentence(texts[0]) : null
  const more = [lead?.rest, ...texts.slice(1)].filter((t): t is string => !!t)
  const foldable = (hasWeek && !!now) || more.length > 0
  const shut = !open || !foldable
  // Each section's own date and its Edit, always (Oct 10): "Confirmed Oct 4
  // · Edit", "Still right?" with Yes and Edit once that's old. It used to
  // wait until the section was opened (Oct 6).
  return (
    <Card
      title={group.label}
      footer={(!!hoursF || !!onEdit) && <FreshnessFooter resourceId={item.id} {...boxDate(item, group.key)} section={group.key} onEdit={onEdit} />}
    >
      <div className="divide-y divide-slate-100">
        {today && shut && (
          <Row icon={<ClockIcon className="h-[17px] w-[17px]" />}>
            <span>{today}</span>
          </Row>
        )}
        {contacts.map((f) => {
          const v = String(item[f.key]).trim()
          return f.type === 'tel' ? (
            <Row key={f.key} icon={<PhoneIcon className="h-[17px] w-[17px]" />}>
              <a href={`tel:${v.replace(/\D/g, '')}`} className="text-ink">
                {formatPhone(v)}
              </a>
            </Row>
          ) : (
            <Row key={f.key} icon={<MailIcon className="h-[17px] w-[17px]" />}>
              <a href={`mailto:${v}`} className="text-ink">
                {v}
              </a>
            </Row>
          )
        })}
        {lead && shut && <p dir="auto" className="py-2.5 text-[0.9375rem] leading-relaxed whitespace-pre-line text-slate-700">{lead.first}</p>}
        {!shut && (
          <div className="space-y-2.5 py-2.5" data-testid="listing-group-more">
            {hasWeek && now && <WeekLines value={item[hoursF!.key]} now={now} candlesAt={candlesAt} />}
            {texts.map((t, i) => (
              <p key={i} dir="auto" className="text-[0.9375rem] leading-relaxed whitespace-pre-line text-slate-700">
                {t}
              </p>
            ))}
          </div>
        )}
      </div>
      {foldable && (
        <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex cursor-pointer items-center gap-1 py-1.5 text-[0.90625rem] font-bold text-ink">
          {/* "More", whatever's folded: "Week and notes" was one more
              thing to read (the user, Oct 10). */}
          {open ? 'Less' : 'More'}
          <ChevronRightIcon className={`h-4 w-4 transition-transform ${open ? '-rotate-90' : 'rotate-90'}`} />
        </button>
      )}
    </Card>
  )
}

function NearbyRow({
  item,
  category,
  color,
  miles,
  place,
  now,
  onOpen,
}: {
  item: DirectoryResource
  category: CategoryConfig
  color: string
  miles: number | null
  place: string | null
  now: Date | null
  onOpen: () => void
}) {
  const shul = useNextMinyan(item.id)
  // The row's own facts, with the distance measured from the place above.
  const facts = listingRowFacts({ ...item, milesFromAddress: miles ?? undefined, milesFromCenter: undefined }, category, now, { shul }).filter((f) => !f.ownLine).map((f) =>
    miles != null && f.text === milesText(miles) ? { ...f, text: `${f.text} away` } : f,
  )
  const description = category.hasAddress === false ? String(item.description ?? '').trim() : ''
  const photo = typeof item[PHOTO_FIELD_KEY] === 'string' && (item[PHOTO_FIELD_KEY] as string).trim() ? (item[PHOTO_FIELD_KEY] as string) : undefined
  return (
    <button type="button" onClick={onOpen} className="flex w-full cursor-pointer items-start gap-3 border-t border-slate-100 py-3 text-left hover:bg-slate-50">
      <CategoryIcon icon={category.icon} categoryId={category.id} iconImageUrl={photo} initials={initialsOf(item.name)} shape="square" color={color} className="h-12 w-12 text-xl" sizePx={48} />
      <span className="min-w-0 flex-1">
        <span className="block truncate">
          <bdi className="text-base font-bold text-slate-900">{item.name}</bdi>
          {place && <span className="text-sm text-muted"> · {place}</span>}
        </span>
        {facts.length > 0 ? (
          <span className="mt-0.5 block truncate text-[0.84375rem] text-slate-600">
            {facts.map((f, i) => (
              <span key={`${f.text}:${i}`}>
                {i > 0 && <span className="px-1 text-slate-400">·</span>}
                <span className={TONE[f.tone]}>{f.text}</span>
              </span>
            ))}
          </span>
        ) : (
          description && <span className="mt-0.5 block truncate text-[0.84375rem] text-slate-600">{description}</span>
        )}
      </span>
    </button>
  )
}
