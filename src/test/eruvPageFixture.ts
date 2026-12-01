import type { CategoryConfig } from '@/lib/categories'
import { ERUV_FIELDS, ERUV_PARTS } from '@/lib/eruvFields'

/** A page of places with an eruv's fields (a Status and a Map among them),
 *  saved, as Philly's Eruv page has them. It is a listing page like any
 *  other: only its fields make its rows answer with a status. */
export const ERUV_PAGE_START: Pick<CategoryConfig, 'kind' | 'detailFields' | 'listingParts' | 'hasAddress' | 'hasPhone'> = {
  kind: 'listing',
  detailFields: ERUV_FIELDS.map((f) => ({ ...f })),
  listingParts: ERUV_PARTS,
  hasAddress: false,
  hasPhone: false,
}

/** The two fields that make a page's rows eruvs to the rest of the site:
 *  a Status (home answers, search) and a Map (the map's lines). */
export const STATUS_AND_MAP: Pick<CategoryConfig, 'kind' | 'detailFields'> = {
  kind: 'listing',
  detailFields: [
    { key: 'eruvStatus', label: 'Status', type: 'eruvStatus' },
    { key: 'eruvMap', label: 'Map', type: 'mapLine' },
  ],
}
