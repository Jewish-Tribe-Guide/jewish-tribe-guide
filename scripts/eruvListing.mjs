// ── An eruv table row as a listing in the Eruv page (Nov 29, tracker 110) ──
// The user, Nov 29: "I'd rather it all just be one thing." Each row of the
// old `eruv` table becomes a listing (`resource`) in its community's Eruv
// page, and the page gains the two kinds of field only an eruv had
// (src/lib/eruvFieldTypes.ts). Used by scripts/move-eruvs-to-listings.mjs
// (dev, then live with the user's yes) and by the test seed
// (make-test-seed.mjs), so both copy the same way.
//
// - What a person set stays in `details`: where it goes, the website, the
//   hotline, the alerts link, the page's own fields, and where its status
//   and map are read from (the `eruvStatus` and `eruvMap` fields).
// - What the watches read goes in the site's own keys (SITE_STATE_KEYS):
//   `eruvRead.eruvStatus` and `lineRead.eruvMap`, and the old id
//   (`center-city`) in `legacyId`, so a link or a saved eruv from before
//   still finds it.
// - A hidden eruv is an archived listing. None is hidden today.
//
// The listing's id is made from the community and the old id, so copying
// twice finds the same listing rather than making a second.

import { createHash } from 'node:crypto'

/** The Eruv page's two new fields, by the keys the copy uses. */
export const STATUS_FIELD = { key: 'eruvStatus', label: 'Status', type: 'eruvStatus' }
export const MAP_FIELD = { key: 'eruvMap', label: 'Map', type: 'mapLine' }

/** A uuid made from the community and the eruv's old id: the same every time. */
export function eruvListingId(community, oldId) {
  const h = createHash('sha1').update(`eruv:${community}:${oldId}`).digest('hex')
  // Shaped as a version 5 uuid.
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${((parseInt(h[16], 16) & 3) | 8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`
}

const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0)))

/** The Eruv page's fields with the two new ones after its own, once each. */
export function eruvPageFields(fields) {
  const list = Array.isArray(fields) && fields.length > 0 ? fields : [
    { key: 'covers', label: 'Where it goes', type: 'textarea' },
    { key: 'website', label: 'Website', type: 'url' },
    { key: 'hotline', label: 'Hotline', type: 'tel' },
    { key: 'alertsUrl', label: 'Email alerts', type: 'url' },
  ]
  const has = (type) => list.some((f) => f.type === type)
  return [...(has('eruvStatus') ? [] : [STATUS_FIELD]), ...list, ...(has('mapLine') ? [] : [MAP_FIELD])]
}

/** One eruv row as the listing it becomes. `pageId` is its Eruv page's. */
export function eruvRowToListing(row, pageId) {
  const status = clean({ page: row.status_url, email: row.status_url ? null : row.status_email, dated: row.status_url && row.status_dated ? true : null })
  const map = clean({ url: row.line_url, leaveOut: row.line_leave_out ?? [], hidePoints: row.line_hide_points ? true : null })
  const eruvRead = clean({
    status: row.status,
    words: row.status_words,
    postedOn: row.status_posted_on,
    checkedAt: row.status_checked_at,
    errorAt: row.status_error_at,
    error: row.status_error,
    emailKept: row.status_email_kept,
  })
  const lineRead = clean({ file: row.line, readAt: row.line_read_at, error: row.line_error, missing: row.line_missing ?? [] })
  const state = clean({
    legacyId: row.id,
    eruvRead: Object.keys(eruvRead).length ? { [STATUS_FIELD.key]: eruvRead } : null,
    lineRead: Object.keys(lineRead).length ? { [MAP_FIELD.key]: lineRead } : null,
  })
  const details = {
    ...(row.details ?? {}),
    ...clean({ covers: row.covers, website: row.website, hotline: row.hotline, alertsUrl: row.alerts_url }),
    ...(status.page || status.email ? { [STATUS_FIELD.key]: status } : {}),
    ...(map.url ? { [MAP_FIELD.key]: map } : {}),
    ...state,
  }
  return {
    id: eruvListingId(row.community_id, row.id),
    community_id: row.community_id,
    category: pageId,
    name: row.name,
    address: null,
    phone: null,
    details,
    state,
    status: row.active === false ? 'archived' : 'approved',
    created_at: row.created_at,
    reviewed_at: row.updated_at ?? row.created_at,
  }
}
