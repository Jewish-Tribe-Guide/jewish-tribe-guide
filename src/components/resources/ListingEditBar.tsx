'use client'

import { PencilIcon } from '@/components/icons'
import { EDIT_LISTING_LABEL } from './editListingLabel'

// ── The one visible way to edit an open listing ──────────────────────────
// A full-width pill that sits BELOW the listing rather than inside it, in
// the same floating layer the directory's Add button already occupies (see
// GenericDirectory's own floating "+" and its doc). That placement is the
// whole point, and it's why this is a component rather than a row each
// surface builds for itself:
//
// Edit used to be reachable two ways, both of which read as "chrome you can
// ignore." It sat in the kebab (ListingActionsMenu), which people open
// expecting Share/Save — never expecting to author anything — and it sat as
// FreshnessFooter's 12px grey "Suggest a correction" link, at the same
// visual weight as the timestamp beside it. Repeated feedback was that the
// site doesn't look editable at all. Anything rendered *inside* the content
// competes with the content and loses; anything in an overflow menu is
// found by accident. So this is neither: it's its own object, below the
// listing, at full width, and nothing beside it competes with it.
//
// Request removal sat beside it as a round red bin (Oct 15 to Dec 6). It
// moved under the edit's Send as "Ask to remove it" (board E6): fixing and
// removing are one way in, and only Edit listing is on the listing.
// It used to be last in a ••• fan here, with Share, Save and Set as location
// — but each of those now has a button of its own on the listing (Share
// among Directions and Call, Save beside the name, Set as my location under
// the address), so the fan opened onto one thing that wasn't anywhere else.
//
// It opens the listing's editor itself, everywhere (the user, Oct 15: "when
// you click edit on a listing we should show actual edit. Not AI"). It used
// to open the "+ Add" box about the listing on a category page, with "Edit
// the details myself" a second step to the editor.
//
// Filled on every listing (the user, Nov 17). A listing that is one link
// (a WhatsApp group's Join, a network's website) had it outlined from
// Oct 6, while its Join was a big filled button right above; Join is a
// light pill now (board B6), so it's the same Edit listing as everywhere.
//
// The label is "Edit listing" (Oct 15): every box above it has its own
// plain "Edit" for that box alone, so this one says it's the whole
// listing. It was "Suggest an edit" while it was the only way in; that an
// admin checks it is said on the screen after Send.
//
// stopPropagation because every surface that shows this has a click handler
// somewhere above it — the dialog's backdrop closes on a click that reaches
// it, and the directory card's row toggles itself.
//
// Nothing at all where the listing can't be edited.
export default function ListingEditBar({
  onEdit,
  className = '',
}: {
  /** Omitted when the listing can't be edited — then nothing renders. */
  onEdit?: () => void
  /** Surface-specific spacing. The shape itself never varies. */
  className?: string
}) {
  if (!onEdit) return null
  return (
    <div className={`flex w-full ${className}`}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onEdit()
        }}
        className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-full border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-ink shadow-sm transition-transform active:scale-[0.98]"
      >
        <PencilIcon className="h-4 w-4 shrink-0" />
        {EDIT_LISTING_LABEL}
      </button>
    </div>
  )
}
