import { isCategorySyncEligible } from './categories'
import { readContacts } from './contacts'
import { EVENTS_KEY, readEvents } from './events'
import { keepsMenuLink } from './menuLink'
import { validateSubmission } from './resourceStore'
import { SERVER_ONLY_PAYLOAD_KEYS } from './submissionSource'
import { submitterDetails } from './syncFields'
import { normalizeUrl } from './validation'
import { visitorEruvStatus, visitorMapLine } from './eruvFieldTypes'
import type { ResourceSubmission } from '@/types'
import type { CategoryConfig } from './categories'

/**
 * What every visitor's listing goes through before it is filed, from the
 * listing form (/api/submissions) and the "+ Add" box (/api/message/send)
 * alike, in place on `payload`:
 *
 * - The site's own keys come off: where it came from ("Read by AI"), an
 *   admin's fixes, sync state, an admin's status override, item dates.
 *   Nothing downstream refuses them and the moderation diff hides them.
 * - A list of contacts is tidied as typed ("215-805-8668, ").
 * - A bare website gets its scheme, before validating and storing.
 *
 * Returns the validator's messages; empty when it can be filed.
 */
export function prepareSubmission(
  payload: ResourceSubmission,
  category: CategoryConfig | null | undefined,
  opts: { operation: 'create' | 'update'; storedPlaceId?: string | null; stored?: Record<string, unknown> | null; now?: string },
): string[] {
  for (const k of SERVER_ONLY_PAYLOAD_KEYS) delete (payload as Record<string, unknown>)[k]
  if (payload.details && typeof payload.details === 'object') {
    payload.details = submitterDetails(payload.details, {
      operation: opts.operation,
      fieldKeys: category?.detailFields.map((f) => f.key) ?? [],
      syncEligible: category ? isCategorySyncEligible(category) : false,
      storedPlaceId: opts.storedPlaceId ?? undefined,
      keepsMenuLink: keepsMenuLink(category),
    })
    // Events are taken only while the page has the field: while Events is
    // off (events.ts) one sent anyway comes off.
    if (!category?.detailFields.some((f) => f.key === EVENTS_KEY)) delete payload.details[EVENTS_KEY]
    for (const field of category?.detailFields ?? []) {
      if (field.type === 'events' && field.key in payload.details) payload.details[field.key] = readEvents(payload.details[field.key])
      if (field.type === 'contacts' && field.key in payload.details) payload.details[field.key] = readContacts(payload.details[field.key])
      // Where an eruv's status is read from stays the listing's; a
      // visitor's edit says only Up or Down (board G2).
      if (field.type === 'eruvStatus' && opts.operation === 'update') {
        const v = visitorEruvStatus(opts.stored?.[field.key], payload.details[field.key], opts.now ?? new Date().toISOString())
        if (v) payload.details[field.key] = v
        else delete payload.details[field.key]
      }
      // A map's notes and a newer map's address are a visitor's to send;
      // what of the map shows stays the listing's (board G3).
      if (field.type === 'mapLine' && opts.operation === 'update' && field.key in payload.details) {
        const v = visitorMapLine(opts.stored?.[field.key], payload.details[field.key], opts.now ?? new Date().toISOString())
        if (v) payload.details[field.key] = v
        else delete payload.details[field.key]
      }
      if (field.type !== 'url') continue
      const raw = payload.details[field.key]
      if (typeof raw === 'string' && raw.trim()) payload.details[field.key] = normalizeUrl(raw)
    }
  }
  return validateSubmission(payload, category ?? null)
}
