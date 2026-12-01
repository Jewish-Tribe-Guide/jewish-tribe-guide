import { MENU_LINK_KEY, readMenuLink } from './menuLink'

// Detail keys that belong to the app, not to a person.
//
// Google-sync provenance and geocoding bookkeeping: written by the sync job
// and the submission pipeline, never authored by an admin or a submitter. Two
// places need to agree about them and used to keep their own lists:
// submissionStore (which strips them off an incoming submission) and the
// moderation card (which hides them from the diff).
//
// They drifted, and the drift was visible to a real moderator: the card knew
// about `businessStatus` but not `businessStatusBefore` or
// `businessStatusChangedAt`, so a davening-times edit rendered
// "businessStatusBefore UNKNOWN → —" underneath it, as though the submitter
// had proposed something about it.
//
// One list, so the next bookkeeping field is hidden by both the moment it is
// added here.
export const SYNC_INTERNAL_FIELDS = [
  'googleSyncedAt',
  // The Watches tab's Google page (googleJob.ts, Oct 22): the fields an
  // admin checked themselves (Keep the listing), when they said it isn't on
  // Google, and what the last Check against Google found. An admin's,
  // never a submitter's.
  'googleKept',
  'notOnGoogle',
  // Google matches an admin said were the wrong place (Wrong place, Oct
  // 26), never offered again.
  'googleWrong',
  'googleCheck',
  // Fields an admin stopped Google keeping (Stop, on the listing, Nov 1):
  // Google's version isn't offered for them again unless they say Use
  // Google's.
  'googleStopped',
  'googleStatusCheckedAt',
  'lastSyncError',
  'lastSyncFailedAt',
  'businessStatus',
  'businessStatusBefore',
  'businessStatusChangedAt',
  'businessStatusOverride',
  // When an admin said Keep closed to Google's closure (the Watches tab,
  // piece 4): an admin's, never a submitter's.
  'businessStatusKeptAt',
  'googleDescription',
  // What Google says the place is (googlePlaces.ts's `types`), saved by the
  // sync on every ask (tracker 111). Google's, never a person's.
  'googleTypes',
  'verifiedPlaceId',
  'legacyId',
  // When each grocery item was last seen. Computed on approval from the
  // stored row (submissionStore's withItemDates), never taken from a
  // submission, and not something a moderator is approving.
  'itemSeen',
  // Items a visitor has said are gone, while an admin decides (the
  // removal is its own submission). Set by mark_item, cleared by
  // rejecting that removal or a later "Still here".
  'itemGone',
  // When an admin approved each dish from the place's own menu (the admin's
  // "Main dishes" tab, migration 065). An admin's, never a submitter's: an
  // edit can't date a dish "on its menu".
  'itemMenu',
  // The menu's link. Kept across an edit that doesn't carry it, like the
  // rest; but a person's to suggest too (menuLink.ts), so submitterDetails
  // lets a submitter's own link through and the diff shows it.
  'menuUrl',
  // When each of a mikvah's sections was last confirmed (confirm_section,
  // migration 071): a visitor's tap, never a submitter's or a moderator's.
  'sectionConfirmed',
  // Which check gave a box its date (sourceConfirm.ts, Oct 23): a watch's,
  // never a submitter's.
  'sectionFrom',
  // When the listing was last confirmed, set on approval (withConfirmedNow)
  // or by a visitor's tap. Not a person's to send, and a change reading
  // "Last confirmed Oct 12 → none" is one nobody proposed (the user, Oct 31).
  'confirmedAt',
  // Which outside source dated the listing (Keystone-K's list, Refuah), set
  // on approval from the submission's server-set source. Never a
  // submitter's: an edit can't say it came from the agency.
  'confirmedFrom',
  // Which kind of person dated it (a visitor's tap, confirm_resource; a
  // visitor's approved edit, on approval). Never a submitter's to say.
  'confirmedBy',
  // What the eruv watches read for a status or map line field
  // (eruvFieldTypes.ts, Nov 29), by the field's key: whether it's up and
  // when it was checked, the line and when it was read. A watch's, never a
  // person's: an edit can't say an eruv is up.
  'eruvRead',
  'lineRead',
] as const

/** Additionally hidden from the moderation diff, though a submitter MAY change
 *  them: coordinates and Google ids are carried explicitly by the form, and
 *  `googleFields`/`googleAutofill` are recomputed rather than authored — the
 *  sync cron and the submission form can land on the same set in a different
 *  order, which would otherwise read as a change nobody made. */
export const DIFF_ONLY_HIDDEN_FIELDS = ['geo', 'placeId', 'googleFields', 'googleAutofill'] as const

/** `googleDescription` is the one exception in either direction: some
 *  categories configure it as a real, human-editable "Description" field, and
 *  there it IS content a moderator should see. The diff hides it only when the
 *  category never configured it — see SKIP_WHEN_UNCONFIGURED. */
export const SHOWN_WHEN_CONFIGURED = 'googleDescription'

/** The other one a submission may carry: a food place's menu link, typed in
 *  Edit listing's Main dishes (menuLink.ts). Shown in the moderation diff
 *  whenever a submission carries it. */
export const MENU_LINK_PROPOSED = MENU_LINK_KEY

/** The one internal a submission may still carry: picking an address reads
 *  the place's status off Google (AddressInput → ListingForm), so a new
 *  listing isn't published with no status at all. Shown in the moderation
 *  diff whenever a submission carries it — see submitterDetails for when
 *  that is. */
export const SHOWN_WHEN_PROPOSED = 'businessStatus'

const GOOGLE_BUSINESS_STATUSES: ReadonlySet<unknown> = new Set(['OPERATIONAL', 'CLOSED_TEMPORARILY', 'CLOSED_PERMANENTLY'])

/**
 * A submitter's `details` with the app's own keys taken off, for the public
 * submissions route to file.
 *
 * Nothing else stood in the way. The validator checks only the category's
 * configured fields and ignores the rest, approval keeps a stored internal
 * only when the edit didn't supply one, and the diff hides every one of these
 * keys — so a hand-made POST could set `businessStatusOverride`,
 * `googleSyncedAt` or `verifiedPlaceId` on a listing, and the admin approving
 * it would see nothing about it in the queue.
 *
 * Three kinds are a person's to send, and are kept:
 * - `googleDescription` where the category configures it as a field (it is
 *   then a real, editable Description — see SHOWN_WHEN_CONFIGURED);
 * - `businessStatus` read off a place picked just now: a real Google status,
 *   in a category the sync covers, with a placeId that is new — every create,
 *   or an edit that changed the place. An edit that kept its place drops it,
 *   and approval keeps the listing's stored status, which the sync may have
 *   updated since the form loaded;
 * - `menuUrl` where the category's items are dishes (`keepsMenuLink`): a web
 *   address, tidied, or '' to take the link off. Anything else is dropped.
 */
export function submitterDetails(
  details: Record<string, unknown>,
  ctx: {
    operation: 'create' | 'update'
    fieldKeys: readonly string[]
    syncEligible: boolean
    storedPlaceId?: unknown
    /** The category keeps a menu link (menuLink.ts's keepsMenuLink). */
    keepsMenuLink?: boolean
  },
): Record<string, unknown> {
  const placeId = details.placeId
  const pickedNewPlace =
    typeof placeId === 'string' && placeId !== '' && (ctx.operation === 'create' || placeId !== ctx.storedPlaceId)
  const keepStatus = ctx.syncEligible && pickedNewPlace && GOOGLE_BUSINESS_STATUSES.has(details[SHOWN_WHEN_PROPOSED])
  const next = { ...details }
  for (const key of SYNC_INTERNAL_FIELDS) {
    if (key === SHOWN_WHEN_CONFIGURED && ctx.fieldKeys.includes(key)) continue
    if (key === SHOWN_WHEN_PROPOSED && keepStatus) continue
    delete next[key]
  }
  const menu = ctx.keepsMenuLink ? readMenuLink(details[MENU_LINK_PROPOSED]) : undefined
  if (menu !== undefined) next[MENU_LINK_PROPOSED] = menu
  return next
}

/** The keys the site keeps for itself, moving out of `details` into the
 *  listing's own `state` column (migration 110, Nov 21; the plan is in
 *  docs/history.md). The app's own keys above, less the two a
 *  person may write (`googleDescription` where configured, `menuUrl`), plus
 *  `googleFields`, which the sync and the editor work out rather than
 *  anyone authoring it. Must match `site_state_keys()` in migration 110:
 *  resourceState.test.ts holds them together. */
export const SITE_STATE_KEYS: readonly string[] = [
  ...SYNC_INTERNAL_FIELDS.filter((k) => k !== SHOWN_WHEN_CONFIGURED && k !== MENU_LINK_PROPOSED),
  'googleFields',
]
