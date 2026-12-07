'use client'

import { useIsMobile } from '@/lib/useIsMobile'
import { orderForPicking } from '@/lib/listGroups'
import { CategoryGlyph } from '@/lib/categoryIcons'
import MobileSheet from '@/components/resources/MobileSheet'
import { FILTER_LABEL, ClearAll, FilterChip, FiltersDialog, SwitchRow, type FilterSelect } from '@/components/resources/FiltersSheet'

// ── The Map page's Filters (agreed Sep 30) ───────────────────────────────────
// The category pages' own sheet (FiltersSheet), with a section for each
// category the map is showing: its Open now where it keeps hours, its
// yes/no switches, its pick-lists, in the category's own order. Above them,
// headed "All categories", one Open now for everything showing that keeps
// hours, when two or more do: on turns each one on, off turns them all off,
// and it reads as on only when all of them are (see mapFilters.ts).
//
// A sheet from the bottom on a phone, a dialog on a wider screen, as on a
// category page. The map updates as each is switched; "Show N places" just
// closes.

export type MapFilterSection = {
  id: string
  label: string
  icon?: string
  color: string
  /** "5 of 73", or "all 14" while nothing narrows it. */
  note: string
  /** Where the category keeps hours. */
  openNow: boolean | null
  booleans: { key: string; label: string; on: boolean }[]
  selects: FilterSelect[]
}

type Props = {
  isOpen: boolean
  onClose: () => void
  top: { shown: boolean; on: boolean; note: string | null }
  onTopOpenNow: () => void
  sections: MapFilterSection[]
  onOpenNow: (categoryId: string) => void
  onBoolean: (categoryId: string, key: string) => void
  onSelect: (categoryId: string, key: string, value: string) => void
  onClearAll: () => void
  anyOn: boolean
  /** How many places the map shows with these filters. */
  count: number
  /** What the map shows when it isn't places: "Show 5 eruvim". */
  doneLabel?: string
}

export default function MapFiltersSheet(props: Props) {
  const isMobile = useIsMobile()
  const body = <Body {...props} />
  // On the title's line, as on a category page's sheet (a tester, Dec 6).
  const clear = props.anyOn ? <ClearAll onClick={props.onClearAll} /> : null
  return isMobile ? (
    <MobileSheet isOpen={props.isOpen} onClose={props.onClose} title="Filters" action={clear} draggable>
      {body}
    </MobileSheet>
  ) : (
    <FiltersDialog isOpen={props.isOpen} onClose={props.onClose} action={clear} wide>
      {body}
    </FiltersDialog>
  )
}

function Body({ top, onTopOpenNow, sections, onOpenNow, onBoolean, onSelect, onClose, count, doneLabel }: Props) {
  return (
    <div className="space-y-4" data-testid="map-filters">
      {/* Headed like each category's own section below it, so it reads as
          Open now for every category rather than for the first one (the
          user, Oct 10). The eruv lines are the map's Eruv button, not a
          filter (the user, Oct 15). */}
      {top.shown && (
        <section aria-label="All categories" className="space-y-3" data-testid="map-filters-open-all">
          <h3 className="text-[1.0625rem] font-extrabold text-ink">All categories</h3>
          <SwitchRow label="Open now" on={top.on} onToggle={onTopOpenNow} />
          {top.note && <p className="-mt-2 text-[0.8125rem] text-muted">{top.note}</p>}
        </section>
      )}
      {sections.length === 0 && <p className="text-[0.9375rem] text-muted">Nothing showing has filters. Turn on a category above.</p>}
      {/* A line between sections, none above the first: with no "All
          categories" over it, a rule under the title left a gap (a tester,
          Dec 6). */}
      {sections.map((s, i) => (
        <section key={s.id} aria-label={s.label} className={`space-y-3 ${i > 0 || top.shown ? 'border-t border-slate-200 pt-4' : ''}`} data-testid={`map-filters-${s.id}`}>
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white" style={{ backgroundColor: s.color }} aria-hidden="true">
              {s.icon && <CategoryGlyph categoryId={s.id} icon={s.icon} className="h-4 w-4" />}
            </span>
            <h3 className="text-[1.0625rem] font-extrabold text-ink">{s.label}</h3>
            <span className="ml-auto text-[0.8125rem] text-muted">{s.note}</span>
          </div>
          {/* Open now first, as on a category page (the user, Dec 6). */}
          {s.openNow !== null && <SwitchRow label="Open now" on={s.openNow} onToggle={() => onOpenNow(s.id)} />}
          {s.selects.map((sel) => (
            <fieldset key={sel.key} className="space-y-2">
              <legend className={`mb-2 ${FILTER_LABEL}`}>{sel.label}</legend>
              <div className="flex flex-wrap gap-2">
                {orderForPicking(sel.values).map((v) => (
                  <FilterChip key={v} label={v} on={sel.chosen.includes(v)} onToggle={() => onSelect(s.id, sel.key, v)} />
                ))}
              </div>
            </fieldset>
          ))}
          {s.booleans.map((b) => (
            <SwitchRow key={b.key} label={b.label} on={b.on} onToggle={() => onBoolean(s.id, b.key)} />
          ))}
        </section>
      ))}
      <button
        type="button"
        onClick={onClose}
        className="h-12 w-full cursor-pointer rounded-xl bg-primary text-[0.96875rem] font-bold text-white transition-transform active:scale-[0.99]"
      >
        {doneLabel ?? `Show ${count} place${count === 1 ? '' : 's'}`}
      </button>
    </div>
  )
}
