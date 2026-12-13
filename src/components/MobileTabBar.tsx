'use client'

import { useEffect, useState } from 'react'
import type { AppMode } from '@/types'
import { isBuiltInTabTarget, type MobileTabConfig } from '@/lib/siteSettings'
import { BookmarkIcon, GridIcon, HomeIcon, MapFoldIcon, MessageIcon, PulseIcon } from './icons'
import { CategoryGlyph, hasCategoryIcon } from '@/lib/categoryIcons'
import { useYouDot } from '@/lib/useYouDot'
import { YouDot } from './YouDot'
import { useCategoriesIfAny } from '@/lib/contentContext'
import { glyphKeyById } from '@/lib/pageIcon'
import { backSpent, cameBack } from '@/lib/cameBack'

// The tab each category page was first opened from, so coming back to it
// (‹ on the Map tab, or the browser's Back) lights that tab again rather
// than the one just left (the user, Nov 16: Back from the Map tab to Food
// lit Map). Opening it anew from another tab still lights that tab.
const openedFrom = new Map<string, AppMode>()

/** Which app screens each built-in target counts as "current" for. Card tabs
 *  don't appear here — they're matched on the open category instead (see
 *  `activeTarget` in page.tsx). */
const BUILT_IN_MODES: Record<string, AppMode[]> = {
  categories: ['home', 'community-home', 'find'],
  map: ['map'],
  feedback: ['feedback'],
  browse: ['browse'],
  you: ['you'],
  changes: ['changes'],
}

const BUILT_IN_ICONS: Record<string, typeof GridIcon | typeof BookmarkIcon> = {
  categories: GridIcon,
  map: MapFoldIcon,
  feedback: MessageIcon,
  browse: GridIcon,
  // The Save mark itself, as Google Maps does: You is what's been saved.
  you: BookmarkIcon,
  changes: PulseIcon,
}

/** A built-in tab's line icon; with a Browse tab, the home tab is a house.
 *  Shared with the admin's list of tabs (MobileTabsEditor). */
export function builtInTabIcon(target: string, hasBrowse: boolean): typeof GridIcon | null {
  if (!isBuiltInTabTarget(target)) return null
  return target === 'categories' && hasBrowse ? HomeIcon : BUILT_IN_ICONS[target]
}

type Props = {
  /** Current screen — decides which tab reads as active. */
  mode: AppMode
  /** The configured bar, already filtered for visibility by the caller. */
  tabs: MobileTabConfig[]
  onSelect: (tab: MobileTabConfig) => void
  /** The card id currently open, when the visitor is inside a category — lets
   *  a card tab (e.g. "Shuls") read as active while its directory is open,
   *  the same way the built-in tabs do for their screens. Null anywhere else. */
  activeCardId?: string | null
  /** Emoji per card target, from the category/form the tab points at. Card
   *  tabs have no hand-drawn SVG the way the three built-in screens do. */
  iconForTarget?: (target: string) => string | undefined
}

// Fixed bottom tab bar, mobile only — the phone-width equivalent of the
// desktop SiteHeader/SiteFooter chrome. Always visible (even over wizard
// overlays) so the visitor never loses their way back to the other tabs.
// It floats (board phone-layout, take 1; the user, Dec 11: "we want to do
// footer"): rounded, 14px in from the edges, over the page, which runs
// behind it, with a shadow; the tabs' icons 28px, the current one in a
// tinted pill with its word. Its size and place are --tab-bar-gap/--tab-bar-top in
// globals.css. The admin's bar (AdminFrame) is drawn from TAB_BAR_CLASS
// and TAB_PILL_CLASS too.
//
// The bar is admin-configurable (labels, order, and which destinations are on
// it — see the Mobile tab in /admin). Its three original entries survive as
// the built-in targets below; anything else is a card id and opens that
// category/form exactly as tapping its home-screen tile would.
/** The floating bar's own box, for the site's and the admin's. Its shadow
 *  is short and faint, with the chips' hairline (board bar-shadow, Dec 11:
 *  "I still want it to look floating"): the old 30px one turned the Map's
 *  white strip grey beneath the bar, so the colour flipped between tabs. */
export const TAB_BAR_CLASS =
  'fixed inset-x-3.5 bottom-[var(--tab-bar-gap)] flex h-[62px] rounded-[31px] px-1.5 bg-white/[0.86] backdrop-blur-[18px] backdrop-saturate-[1.6] shadow-[0_2px_8px_rgba(15,23,42,0.08),0_0_0_1px_rgba(15,23,42,0.08)]'

/** The pill a tab's icon and word sit in together, tinted on the current
 *  tab, as WhatsApp's bar does (the user, Dec 11: "Yes, build it"). It was
 *  behind the icon alone, the word hanging below it. As wide as its tab, so
 *  every tab's pill is one size whatever its word. WhatsApp's proportions
 *  too (the user, Dec 11: "Footer looks like it got really big"): 24px
 *  icons, 11px words, in a 62px bar (were 28px, 13px bold, 72px).
 *  The public bar's pill is grey and its tab ink, as WhatsApp's is (the
 *  user, Dec 12: "Tab highlight not being blue"); the admin's stays blue. */
export function tabPillClass(active: boolean, tint: 'grey' | 'blue' = 'blue'): string {
  return `flex w-full min-w-0 flex-col items-center rounded-[25px] pb-1 pt-1.5 ${active ? (tint === 'grey' ? 'bg-slate-100' : 'bg-blue-100') : ''}`
}

export default function MobileTabBar({ mode, tabs, onSelect, activeCardId, iconForTarget }: Props) {
  // With a Browse tab, the grid is Browse's, and the home tab is a house.
  const categories = useCategoriesIfAny()
  const hasBrowse = tabs.some((t) => t.target === 'browse')
  const youDot = useYouDot()
  // The tab whose screen the visitor was last on. A category page belongs to
  // no tab of its own, so the one it was reached from stays lit, as Spotify
  // does (the user, Nov 4): before, nothing was lit there. A first load onto
  // a category counts as reached from home.
  const [cameFrom, setCameFrom] = useState<AppMode>(mode === 'find' ? 'home' : mode)
  if (mode !== 'find' && mode !== cameFrom) setCameFrom(mode)
  const screenKey = mode === 'find' ? `find:${activeCardId ?? ''}` : mode
  const [lastKey, setLastKey] = useState(screenKey)
  if (lastKey !== screenKey) {
    setLastKey(screenKey)
    const before = mode === 'find' && cameBack() && activeCardId ? openedFrom.get(activeCardId) : undefined
    if (before && before !== cameFrom) setCameFrom(before)
  }
  useEffect(() => {
    // The router can show the category's mode a render before its id; the
    // Back only counts as spent once the page it landed on is known.
    if (mode === 'find' && !activeCardId) return
    backSpent()
    if (mode === 'find') openedFrom.set(activeCardId!, cameFrom)
  }, [mode, activeCardId, cameFrom])
  const ownTab = mode === 'find' && tabs.some((t) => t.target === activeCardId)
  return (
    <nav
      className={`desktop:hidden z-40 ${TAB_BAR_CLASS}`}
      aria-label="Primary"
    >
      {tabs.map((tab) => {
        const builtIn = isBuiltInTabTarget(tab.target)
        // A card tab is active only when its own category is the one open —
        // otherwise every card tab would light up alongside Categories, which
        // shares the 'find' mode with them.
        const active = builtIn
          ? mode === 'find'
            ? !ownTab && BUILT_IN_MODES[tab.target].includes(cameFrom)
            : BUILT_IN_MODES[tab.target].includes(mode)
          : mode === 'find' && activeCardId === tab.target
        const Icon = builtInTabIcon(tab.target, hasBrowse)
        const emoji = builtIn ? undefined : iconForTarget?.(tab.target)
        // Only the emoji fallback needs the grayscale/opacity dimming trick
        // below — a hand-built line icon already takes `currentColor`, so
        // `text-ink`/`text-slate-600` (set on the button above) already
        // dims/tints it correctly, same as the built-in SVGs; grayscale-ing
        // an already-monochrome currentColor icon would just wash out its
        // active-state color for nothing.
        const hasLineIcon = !builtIn && hasCategoryIcon(glyphKeyById(tab.target, categories))

        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSelect(tab)}
            aria-current={active ? 'page' : undefined}
            className={`flex min-w-0 flex-1 flex-col items-center justify-center px-0.5 cursor-pointer ${
              active ? 'text-ink' : 'text-slate-600'
            }`}
          >
            <span className={tabPillClass(active, 'grey')} data-current-tab={active || undefined}>
              <span className="flex h-6 items-center justify-center">
              {Icon && tab.target === 'you' ? (
                <span className="relative">
                  <Icon className="h-6 w-6" filled={active} />
                  {youDot && <YouDot className="-right-1 -top-0.5" />}
                </span>
              ) : Icon ? (
                <Icon className="h-6 w-6" filled={active} />
              ) : hasLineIcon ? (
                <CategoryGlyph categoryId={tab.target} icon={emoji ?? ''} className="h-6 w-6" />
              ) : (
                // Sized and centered to occupy the same 28px box the SVGs do, so
                // a mixed bar keeps one baseline. Dimmed to match when inactive,
                // since an emoji carries its own color and would otherwise read
                // as permanently selected.
                <span
                  className={`flex h-6 w-6 items-center justify-center text-[1.125rem] leading-none ${
                    active ? '' : 'opacity-45 grayscale'
                  }`}
                  aria-hidden="true"
                >
                  {emoji ?? '•'}
                </span>
              )}
              </span>
              <span className={`max-w-full truncate px-1 text-[0.6875rem] leading-[14px] ${active ? 'font-bold' : 'font-semibold'}`}>{tab.label}</span>
            </span>
          </button>
        )
      })}
    </nav>
  )
}
