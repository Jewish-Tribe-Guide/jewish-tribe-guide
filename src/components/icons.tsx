import { useId } from 'react'

// Small shared line icons (1.8 stroke) so UI actions read consistently instead
// of relying on emoji, which render differently across platforms. Match the
// inline-SVG style already used in SiteHeader / LocationControl.
type IconProps = { className?: string }
/** A tab bar icon is filled on the tab you're on, as WhatsApp's are
 *  (board listing-pictures-dec13; the user, Dec 13). */
type TabIconProps = IconProps & { filled?: boolean }

const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
}

export function PencilIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
    </svg>
  )
}

/** A camera, for "change this photo" on the editor's avatar. */
export function CameraIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  )
}

export function PlusIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  )
}

export function ClockIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <circle cx="12" cy="12" r="9" />
      <polyline points="12 7 12 12 15 14" />
    </svg>
  )
}

// Location pin — the header's "Set location" mark. Rendered filled once a
// location is actually set (see LocationControl) — that's the only feedback
// mobile gets that the address stuck, since the pill's text collapses down to
// just this icon there.
export function PinIcon({ className, filled }: IconProps & { filled?: boolean }) {
  return (
    <svg {...base} fill={filled ? 'currentColor' : 'none'} className={className}>
      {/* Filled, the centre is cut out (evenodd), not painted white: in dark
          mode the pin itself is white, and a white dot vanished into it
          (the user, Dec 12: "filled in on dark mode doesn't look right"). */}
      {filled ? (
        <path
          fillRule="evenodd"
          d="M12 21c-4.4-3.9-7-7.4-7-10.8A7 7 0 0 1 12 3a7 7 0 0 1 7 7.2c0 3.4-2.6 6.9-7 10.8zM14.6 10a2.6 2.6 0 1 0-5.2 0a2.6 2.6 0 1 0 5.2 0z"
        />
      ) : (
        <>
          <path d="M12 21c-4.4-3.9-7-7.4-7-10.8A7 7 0 0 1 12 3a7 7 0 0 1 7 7.2c0 3.4-2.6 6.9-7 10.8z" />
          <circle cx="12" cy="10" r="2.6" />
        </>
      )}
    </svg>
  )
}

// Bookmark — Save (Oct 14: Save replaced Pin), wherever a place or a search
// is saved, and the You tab's own mark, as Google Maps does. Filled means
// saved. Deliberately not PinIcon's map-marker teardrop, which means "a place
// on a map" (and "set as location").
export function BookmarkIcon({ className, filled }: IconProps & { filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
    </svg>
  )
}

// Magen David — the app's brand mark (thinner 1.7 stroke, no linecap, so it
// renders identically everywhere rather than falling back to the ✡ emoji glyph).
// To rebrand for another community, replace this SVG (and src/app/favicon.ico).
export function StarOfDavid({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 3 L19.8 16.5 L4.2 16.5 Z" />
      <path d="M12 21 L4.2 7.5 L19.8 7.5 Z" />
    </svg>
  )
}

// Outbound-link arrow, shown next to links that open an external site in a new
// tab (eruv status pages, etc.). Defaults to the small size used inline.
export function ExternalIcon({ className = 'h-3.5 w-3.5' }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M8 5H5v10h10v-3M12 4h4v4M16 4l-7 7" />
    </svg>
  )
}

// 2x2 grid — the mobile tab bar's "Categories" tab.
export function GridIcon({ className, filled }: TabIconProps) {
  return (
    <svg {...base} fill={filled ? 'currentColor' : 'none'} className={className}>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  )
}

// A house — the home tab, when the grid has moved to its own Browse tab.
export function HomeIcon({ className, filled }: TabIconProps) {
  if (filled)
    return (
      <svg {...base} className={className}>
        {/* The same house, solid, its door a notch at the bottom. */}
        <path d="M4 10.5 12 4l8 6.5" />
        <path fill="currentColor" d="M6 9.4 12 4.6l6 4.8V20h-4v-5h-4v5H6z" />
      </svg>
    )
  return (
    <svg {...base} className={className}>
      <path d="M4 10.5 12 4l8 6.5" />
      <path d="M6 9v11h12V9" />
      <path d="M10 20v-5h4v5" />
    </svg>
  )
}

// Folded map — the mobile tab bar's "Map" tab.
// Filled, its folds are cut out of the shape rather than drawn over it:
// drawn in the fill's own colour they vanished (the user, Dec 14: "when
// it's clicked and filled in it loses those lines"). A cut shows whatever
// is behind it, so it holds on the grey pill and in dark mode alike.
export function MapFoldIcon({ className, filled }: TabIconProps) {
  const id = useId()
  const sheet = 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z'
  if (!filled) {
    return (
      <svg {...base} className={className}>
        <path d={sheet} />
        <path d="M9 4v14" />
        <path d="M15 6v14" />
      </svg>
    )
  }
  return (
    <svg {...base} className={className}>
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
        <rect width="24" height="24" fill="white" />
        <path d="M9 2v20M15 2v20" stroke="black" strokeWidth={1.6} strokeLinecap="butt" data-fold />
      </mask>
      <path d={sheet} fill="currentColor" mask={`url(#${id})`} />
    </svg>
  )
}

// Speech bubble — the mobile tab bar's "Feedback" tab.
export function MessageIcon({ className, filled }: TabIconProps) {
  return (
    <svg {...base} fill={filled ? 'currentColor' : 'none'} className={className}>
      <path d="M4 5h16v11H8l-4 4V5z" />
    </svg>
  )
}

// A pulse line — the What changed tab (the guide's activity).
export function PulseIcon({ className, filled }: TabIconProps) {
  // A line has nothing to fill: on its own tab it is drawn heavier instead.
  return (
    <svg {...base} strokeWidth={filled ? 2.6 : base.strokeWidth} className={className}>
      <path d="M3 12h4l3-7 4 14 3-7h4" />
    </svg>
  )
}

// Left chevron — the phone map sheet's "Back to list", and the desktop
// map sidebar's edge tab (collapse).
export function ChevronLeftIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M15 18l-6-6 6-6" />
    </svg>
  )
}

// Left arrow — the desktop map's "Back to results", inside the search box.
// An arrow, not a chevron: it's a step back within the map, and the
// chevrons left on that screen (the sidebar's edge tab) collapse things.
export function ArrowLeftIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M19 12H5M12 19l-7-7 7-7" />
    </svg>
  )
}

// ✕ — the desktop map page's Close map, in its top-right corner.
/** Two arrows chasing round: read it again now (a source's Read now). */
export function RefreshIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M20 11a8 8 0 1 0-2.3 5.7" />
      <path d="M20 4v7h-7" />
    </svg>
  )
}

// A calendar: an event's day (When, whenField.ts).
export function CalendarIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </svg>
  )
}

export function CloseIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M18 6L6 18M6 6l12 12" />
    </svg>
  )
}

// Right chevron — a row that drills into/navigates to something, e.g. the
// map category picker's "view this category" affordance.
export function ChevronRightIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M9 18l6-6-6-6" />
    </svg>
  )
}

// Handset — phone number rows on the map place-detail panel.
export function PhoneIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M4.5 4h3.5l1.5 4.5-2 1.5a12 12 0 0 0 5.5 5.5l1.5-2 4.5 1.5v3.5c0 1-.9 1.8-1.9 1.7A17.5 17.5 0 0 1 3.3 5.9c-.1-1 .7-1.9 1.7-1.9z" />
    </svg>
  )
}

// Turn arrow — the map place-detail panel's "Directions" action button.
export function DirectionsIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M9 18l6-6-6-6" />
      <path d="M4 21v-6a3 3 0 0 1 3-3h8" />
    </svg>
  )
}

// Globe (meridians on a circle) — the place-detail panel's "Website" action
// button, matching Google Maps' own icon for that button instead of a
// generic outbound-link arrow.
export function GlobeIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <circle cx="12" cy="12" r="9" />
      <ellipse cx="12" cy="12" rx="4" ry="9" />
      <line x1="3" y1="12" x2="21" y2="12" />
    </svg>
  )
}

// Four outward-pointing corner arrows — the desktop map's "expand to
// fullscreen" control.
export function ExpandIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M9 4H4v5" />
      <path d="M15 4h5v5" />
      <path d="M9 20H4v-5" />
      <path d="M15 20h5v-5" />
    </svg>
  )
}

// Four inward-pointing corner arrows — the desktop map's "exit fullscreen"
// control, shown in the same spot once expanded.
export function CollapseIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M4 9h5V4" />
      <path d="M20 9h-5V4" />
      <path d="M4 15h5v5" />
      <path d="M20 15h-5v5" />
    </svg>
  )
}

// Crosshair — "measure distances from this listing" (see SetLocationButton).
// Deliberately NOT PinIcon: this button sits immediately right of the address
// row, whose own left gutter is already a PinIcon, and the header location
// pill and the pinned-shortlist toggle both use it too. A second pin inches
// from the first would read as decoration rather than an action.
export function CrosshairIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M12 2v3" />
      <path d="M12 19v3" />
      <path d="M2 12h3" />
      <path d="M19 12h3" />
    </svg>
  )
}

export function CheckIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M20 6 9 17l-5-5" />
    </svg>
  )
}

// A simple city-skyline silhouette — filled shapes, not stroked lines like
// every icon above, since a skyline reads as solid rooftops against sky
// rather than an outlined pictogram. A row of plain rectangle "rooftops"
// flanking one taller, stepped tower loosely standing in for Philadelphia
// City Hall's own silhouette, without depicting the real building closely
// enough to need a licensed asset. Purely decorative wherever it's used
// (HeroHeading, SiteFooter) — callers render it aria-hidden.
export function SkylineIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 -14 200 104" fill="currentColor" aria-hidden="true" className={className}>
      <rect x="0" y="46" width="22" height="44" />
      <rect x="26" y="30" width="18" height="60" />
      <rect x="48" y="54" width="16" height="36" />
      {/* The stepped tower, with a slim spire on top. */}
      <rect x="86" y="10" width="28" height="80" />
      <rect x="92" y="0" width="16" height="14" />
      <rect x="97" y="-14" width="6" height="16" />
      <rect x="118" y="38" width="20" height="52" />
      <rect x="142" y="24" width="18" height="66" />
      <rect x="164" y="50" width="16" height="40" />
      <rect x="184" y="36" width="16" height="54" />
    </svg>
  )
}

// People — the trust sheet and band's "People fill in the rest" (once
// UpdateListingsCard's). Two overlapping figures, not one — "kept by the community" is
// about the group, not an individual.
export function PeopleIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M15.5 14.2c2.6.4 4.5 2.6 4.5 5.3" />
    </svg>
  )
}

// A single stylized leaf — stands in for the Sukkot/schach greenery this
// banner is themed around without depicting a real sukkah. Used both as the
// photo placeholder's faint watermark glyph and the banner's own decorative
// corner accent (see CampaignBannerCard's desktop block).
export function LeafIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M11 20c8 0 11-6 11-13-7 0-13 3-13 11 0-8-6-11-13-11 0 7 3 13 15 13Z" />
      <path d="M11 20V7" />
    </svg>
  )
}


// A candle and its flame — the Shabbos card's mark (ShabbatTimesCard), in
// gold, the colour kept for candle lighting.
export function CandleIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M12 3c1 1.2 1.5 2.1 1.5 3a1.5 1.5 0 1 1-3 0c0-.9.5-1.8 1.5-3z" />
      <path d="M9 10.5h6V20a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-9.5z" />
    </svg>
  )
}

/** An outline thumbs-up: Recommend on an opened listing, and a row's likes. */
export function ThumbIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M7 10v12" />
      <path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" />
    </svg>
  )
}

/** A rosette with a tick: a kosher certificate link. */
export function CertificateIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  )
}

/** An envelope: Email. */
export function MailIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <rect width="20" height="16" x="2" y="4" rx="2" />
      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
    </svg>
  )
}

/** A box with an arrow up out of it: Share. */
export function ShareIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
      <path d="m16 6-4-4-4 4" />
      <path d="M12 2v13" />
    </svg>
  )
}

/** A person with a plus: Join a group. */
export function JoinIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M19 8v6" />
      <path d="M22 11h-6" />
    </svg>
  )
}

/** Filters: two sliders. The Map page's Filters button. */
export function SlidersIcon({ className }: IconProps) {
  return (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20 7h-9" />
      <path d="M14 17H5" />
      <circle cx="17" cy="17" r="3" />
      <circle cx="7" cy="7" r="3" />
    </svg>
  )
}

/** A bin with a lid: Request removal, beside an opened listing's Edit. */
export function TrashIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M3 6h18" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  )
}
