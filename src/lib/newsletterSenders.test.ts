import { describe, expect, it } from 'vitest'
import { senderCards } from './newsletterSenders'
import { NEWSLETTER_EVENTS_ONLY_CREATOR, NEWSLETTER_IGNORED_CREATOR, NEWSLETTER_WATCH_CREATOR, type SenderEmail } from './newsletter'
import type { Watch, WatchCheck } from './watches'

function email(over: Partial<SenderEmail> = {}): SenderEmail {
  return { subject: 'Shabbos Vayeshev', from: 'Shul Office <office@mekor.org>', at: '2026-12-07T10:00:00.000Z', receivedId: 'r1', count: 1, since: '2026-12-07T10:00:00.000Z', ...over }
}

function sender(id: string, address: string, e: SenderEmail | null, over: Partial<Watch> = {}): Watch {
  const lastCheck = e ? ({ at: e.at, what: 'times', from: null, result: 'nothing', read: [], differences: [], queue: null, email: e } as WatchCheck) : null
  return {
    id,
    communityId: 'philly',
    kind: 'website',
    url: `mailto:${address}`,
    resourceId: null,
    label: 'Shul Office',
    active: false,
    createdAt: '2026-12-01T00:00:00.000Z',
    createdBy: NEWSLETTER_WATCH_CREATOR,
    lastRunAt: null,
    lastOkAt: null,
    lastError: null,
    failingSince: null,
    lastFiled: null,
    pageHash: null,
    pageChangedAt: null,
    lastCheck,
    ...over,
  }
}

const places = [
  { id: 'mekor', name: 'Mekor Habracha', category: 'Shuls', website: 'https://www.mekor.org/' },
  { id: 'kt', name: 'Kol Tzedek', category: 'Shuls', website: 'koltzedek.org' },
]

describe('a new newsletter’s To do card', () => {
  it('is one per waiting sender, with its latest email and the place its domain names', () => {
    const cards = senderCards([sender('a', 'office@mekor.org', email())], places)
    expect(cards).toEqual([
      { watchId: 'a', label: 'Shul Office', address: 'office@mekor.org', email: email(), guess: { id: 'mekor', name: 'Mekor Habracha', category: 'Shuls' } },
    ])
  })

  it('guesses no place for a Gmail or Mailchimp sender', () => {
    const cards = senderCards([sender('a', 'shuloffice@gmail.com', email({ from: 'shuloffice@gmail.com' }))], places)
    expect(cards[0].guess).toBeNull()
  })

  it('guesses from who wrote it when a list sent it', () => {
    const cards = senderCards([sender('a', 'news@lists.example.com', email({ from: 'Rabbi <rabbi@koltzedek.org>' }))], places)
    expect(cards[0].guess?.id).toBe('kt')
  })

  it('leaves out linked, events-only and ignored newsletters, and a sender with no email yet', () => {
    const cards = senderCards(
      [
        sender('linked', 'a@mekor.org', email(), { resourceId: 'mekor', active: true }),
        sender('events', 'b@x.org', email(), { createdBy: NEWSLETTER_EVENTS_ONLY_CREATOR, active: true }),
        sender('ignored', 'c@x.org', email(), { createdBy: NEWSLETTER_IGNORED_CREATOR }),
        sender('none', 'd@x.org', null),
        sender('page', 'e@x.org', email(), { url: 'https://x.org/', createdBy: 'admin@example.org' }),
      ],
      places,
    )
    expect(cards).toEqual([])
  })

  it('puts the newest email first', () => {
    const cards = senderCards(
      [sender('old', 'a@x.org', email({ at: '2026-12-01T00:00:00.000Z' })), sender('new', 'b@x.org', email({ at: '2026-12-06T00:00:00.000Z' }))],
      places,
    )
    expect(cards.map((c) => c.watchId)).toEqual(['new', 'old'])
  })
})
