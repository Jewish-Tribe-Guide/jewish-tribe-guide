import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EVENTS_PAGE, hasEventsPage } from './eventsPage'
import { isPageIcon } from './pageIcon'

const MIGRATION = readFileSync(join(process.cwd(), 'supabase/migrations/20240101000133_events_page.sql'), 'utf8')
const LINK_MIGRATION = readFileSync(join(process.cwd(), 'supabase/migrations/20240101000136_event_page_link.sql'), 'utf8')

describe('the Events page every community has', () => {
  it('starts hidden, with a When, a Hosted by and an Event page, and a line icon', () => {
    expect(EVENTS_PAGE.active).toBe(false)
    expect(EVENTS_PAGE.fields.map((f) => f.type)).toEqual(['when', 'host', 'textarea', 'url'])
    expect(isPageIcon(EVENTS_PAGE.icon)).toBe(true)
  })

  // Existing communities get it from the migration, new ones from the code:
  // the two must make the same page.
  it('is the page the migration makes for existing communities', () => {
    const fields = JSON.parse(/'(\[[\s\S]*?\])'::jsonb/.exec(MIGRATION)![1])
    const link = JSON.parse(/'(\[[\s\S]*?\])'::jsonb/.exec(LINK_MIGRATION)![1])
    expect([...fields, ...link]).toEqual(EVENTS_PAGE.fields)
    const caps = JSON.parse(/'(\{[^']*\})'::jsonb/.exec(MIGRATION)![1])
    expect(caps).toEqual(EVENTS_PAGE.capabilities)
    expect(MIGRATION).toContain(`'${EVENTS_PAGE.id}', c.slug, '${EVENTS_PAGE.label}', '${EVENTS_PAGE.pluralLabel}', '${EVENTS_PAGE.icon}'`)
    expect(MIGRATION).toMatch(new RegExp(`${EVENTS_PAGE.sortOrder}, 'listing', true, false, false`))
  })

  it('counts any page with a When field, whatever it is called', () => {
    expect(hasEventsPage([{ detailFields: [{ type: 'text' }] }, { detailFields: [{ type: 'when' }] }])).toBe(true)
    expect(hasEventsPage([{ detailFields: [{ type: 'text' }] }, {}])).toBe(false)
  })
})
