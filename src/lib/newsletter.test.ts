import { describe, expect, it } from 'vitest'
import {
  answeredCheck,
  guessPlace,
  ownSitePlace,
  isEventsOnlyNewsletter,
  isIgnoredSender,
  isNewsletterWatch,
  isWaitingSender,
  NEWSLETTER_EVENTS_ONLY_CREATOR,
  NEWSLETTER_IGNORED_CREATOR,
  NEWSLETTER_NO_EVENTS_CREATOR,
  NEWSLETTER_WATCH_CREATOR,
  nextSenderEmail,
  readsEvents,
  newsletterText,
  newsletterUrl,
  quietError,
  senderAddress,
  senderName,
} from './newsletter'

describe('a sender', () => {
  it('is the address in the From header, lower case', () => {
    expect(senderAddress('"Young Israel" <Office@YIOC.org>')).toBe('office@yioc.org')
    expect(senderAddress('Young Israel <office@yioc.org>')).toBe('office@yioc.org')
    expect(senderAddress('office@yioc.org')).toBe('office@yioc.org')
    expect(senderAddress('Young Israel')).toBeNull()
    expect(senderAddress('')).toBeNull()
  })

  it('has a name when the header gives one', () => {
    expect(senderName('"Young Israel" <office@yioc.org>')).toBe('Young Israel')
    expect(senderName('Mekor Habracha <info@mekorhabracha.org>')).toBe('Mekor Habracha')
    expect(senderName('office@yioc.org')).toBeNull()
  })

  it('is watched at its mailto: address, and an ignored one is told apart', () => {
    const url = newsletterUrl('Office@YIOC.org')
    expect(url).toBe('mailto:office@yioc.org')
    expect(isNewsletterWatch({ createdBy: NEWSLETTER_WATCH_CREATOR, url })).toBe(true)
    expect(isNewsletterWatch({ createdBy: NEWSLETTER_IGNORED_CREATOR, url })).toBe(false)
    expect(isIgnoredSender({ createdBy: NEWSLETTER_IGNORED_CREATOR, url })).toBe(true)
    // An admin's own page watch is never one, whoever added it.
    expect(isNewsletterWatch({ createdBy: NEWSLETTER_WATCH_CREATOR, url: 'https://yioc.org/' })).toBe(false)
    expect(isNewsletterWatch({ createdBy: 'me@x.co', url })).toBe(false)
  })
})

// Dec 7, boards N1-N2b and N6d: a newsletter is a place's, waiting for
// one, read for events only, or a place's with its events turned off.
describe('kinds of newsletter', () => {
  const url = 'mailto:office@yioc.org'
  it('reads a place’s, an events-only one and one with events off; not an ignored one', () => {
    for (const createdBy of [NEWSLETTER_WATCH_CREATOR, NEWSLETTER_EVENTS_ONLY_CREATOR, NEWSLETTER_NO_EVENTS_CREATOR]) expect(isNewsletterWatch({ createdBy, url })).toBe(true)
    expect(isEventsOnlyNewsletter({ createdBy: NEWSLETTER_EVENTS_ONLY_CREATOR, url })).toBe(true)
    expect(isEventsOnlyNewsletter({ createdBy: NEWSLETTER_WATCH_CREATOR, url })).toBe(false)
  })

  it('waits for its place when it has none and isn’t events only', () => {
    expect(isWaitingSender({ createdBy: NEWSLETTER_WATCH_CREATOR, url, resourceId: null })).toBe(true)
    expect(isWaitingSender({ createdBy: NEWSLETTER_WATCH_CREATOR, url, resourceId: 'shul' })).toBe(false)
    expect(isWaitingSender({ createdBy: NEWSLETTER_EVENTS_ONLY_CREATOR, url, resourceId: null })).toBe(false)
    expect(isWaitingSender({ createdBy: NEWSLETTER_IGNORED_CREATOR, url, resourceId: null })).toBe(false)
  })

  it('feeds the Events watch unless its events were turned off', () => {
    expect(readsEvents({ createdBy: NEWSLETTER_WATCH_CREATOR })).toBe(true)
    expect(readsEvents({ createdBy: NEWSLETTER_EVENTS_ONLY_CREATOR })).toBe(true)
    expect(readsEvents({ createdBy: NEWSLETTER_NO_EVENTS_CREATOR })).toBe(false)
  })
})

// A waiting sender is one To do card, however many emails it sends.
describe('nextSenderEmail', () => {
  const NOW = '2026-12-07T12:00:00Z'
  const first = { subject: 'Shabbos Vayeshev', from: 'Shul Office <shuloffice@gmail.com>', date: '2026-12-03T10:00:00Z', receivedId: 'a' }
  it('keeps the first email, counted once', () => {
    expect(nextSenderEmail(null, first, NOW)).toEqual({ subject: 'Shabbos Vayeshev', from: first.from, at: first.date, receivedId: 'a', count: 1, since: first.date })
  })

  it('shows the newer of two, counts both, and says since the first', () => {
    const one = nextSenderEmail(null, first, NOW)
    const two = nextSenderEmail(one, { ...first, subject: 'Chanukah', date: '2026-12-07T09:00:00Z', receivedId: 'b' }, NOW)
    expect(two).toMatchObject({ subject: 'Chanukah', receivedId: 'b', count: 2, since: first.date })
    // One that arrives late, older than the one shown, is only counted.
    const three = nextSenderEmail(two, { ...first, subject: 'Old', date: '2026-12-01T09:00:00Z', receivedId: 'c' }, NOW)
    expect(three).toMatchObject({ subject: 'Chanukah', count: 3, since: '2026-12-01T09:00:00Z' })
  })

  it('doesn’t count the same email sent again', () => {
    const one = nextSenderEmail(null, first, NOW)
    expect(nextSenderEmail(one, first, NOW)).toBe(one)
  })

  it('dates an undated email when it came', () => {
    expect(nextSenderEmail(null, { ...first, date: null }, NOW).at).toBe(NOW)
  })
})

describe('guessPlace', () => {
  const places = [
    { id: 'mekor', website: 'https://www.mekorhabracha.org/about' },
    { id: 'kesher', website: 'kesher.shulcloud.com' },
    { id: 'none', website: null },
  ]
  it('is the place whose website is on the sender’s domain', () => {
    expect(guessPlace(['info@mekorhabracha.org'], places)?.id).toBe('mekor')
    expect(guessPlace(['news@mail.mekorhabracha.org'], places)?.id).toBe('mekor')
  })

  it('guesses nothing from a mail service’s address, or a host’s own mail', () => {
    expect(guessPlace(['shuloffice@gmail.com'], places)).toBeNull()
    expect(guessPlace(['us1@list-manage.com'], places)).toBeNull()
    expect(guessPlace(['support@shulcloud.com'], places)).toBeNull()
    expect(guessPlace([], places)).toBeNull()
  })

  it('guesses nothing when two places share the domain', () => {
    expect(guessPlace(['info@mekorhabracha.org'], [...places, { id: 'twin', website: 'mekorhabracha.org' }])).toBeNull()
  })
})

// The user, Dec 24: a new sender links itself only when its address is at
// one place's own website. Made-up places and senders.
describe('ownSitePlace', () => {
  const places = [
    { id: 'elm', website: 'https://www.elmstreetshul.example/minyanim' },
    { id: 'deli', website: 'pinedeli.example' },
    { id: 'page', website: 'https://www.facebook.com/oakstreetminyan' },
    { id: 'hosted', website: 'https://birchshul.shulcloud.com' },
    { id: 'mailbox', website: 'https://gmail.com' },
    { id: 'none', website: null },
  ]
  it('is the one place whose website is the site the address is at, "www." or not', () => {
    expect(ownSitePlace('office@elmstreetshul.example', places)?.id).toBe('elm')
    expect(ownSitePlace('orders@www.pinedeli.example', places)?.id).toBe('deli')
  })

  it('is stricter than the guess: a domain under the website’s is no place', () => {
    expect(guessPlace(['news@mail.elmstreetshul.example'], places)?.id).toBe('elm')
    expect(ownSitePlace('news@mail.elmstreetshul.example', places)).toBeNull()
  })

  it('is never a mail provider’s, a mailing service’s or a shared host’s address', () => {
    expect(ownSitePlace('elmstreetshul@gmail.com', places)).toBeNull()
    expect(ownSitePlace('elmstreetshul@outlook.com', places)).toBeNull()
    expect(ownSitePlace('us1@mcsv.net', places)).toBeNull()
    expect(ownSitePlace('notification@facebook.com', places)).toBeNull()
    expect(ownSitePlace('office@birchshul.shulcloud.com', places)).toBeNull()
    expect(ownSitePlace('support@shulcloud.com', places)).toBeNull()
  })

  it('is no place when two share the site, or none has it', () => {
    expect(ownSitePlace('office@elmstreetshul.example', [...places, { id: 'twin', website: 'elmstreetshul.example/school' }])).toBeNull()
    expect(ownSitePlace('office@mapleshul.example', places)).toBeNull()
    expect(ownSitePlace('not an address', places)).toBeNull()
  })
})

describe('answeredCheck', () => {
  it('marks a sender an admin answered about, keeping its card’s email', () => {
    const email = { subject: 'This Shabbos', from: 'office@elmstreetshul.example', at: '2026-12-20T13:00:00.000Z', receivedId: 'em_1', count: 2, since: '2026-12-13T13:00:00.000Z' }
    expect(answeredCheck({ at: email.at, what: 'times', from: null, result: 'nothing', read: [], differences: [], queue: null, email }, '2026-12-24T00:00:00.000Z')).toMatchObject({ answered: true, email })
    const bare = answeredCheck(null, '2026-12-24T00:00:00.000Z')
    expect(bare).toMatchObject({ answered: true, at: '2026-12-24T00:00:00.000Z' })
    expect(bare.email).toBeUndefined()
  })
})

describe('newsletterText', () => {
  it('takes out a mailing list’s links, so the times fit in the reader’s window', () => {
    const mailchimp = [
      'Shabbos Times',
      'View this email in your browser ( https://us5.campaign-archive.com/?e=abc&u=1234567890&id=99 )',
      '',
      '',
      '',
      'Mincha 6:05pm <https://yioc.org/r?u=tracking>',
      'Shacharis 9:00am [https://yioc.org/x]',
      'https://click.mailchimp.com/track/click/30010842/yioc.org?p=eyJzIjoiSFlVRlBuSUdDOWxGNDBkTlFhb3RyZnRqb3Jv',
    ].join('\n')
    expect(newsletterText(mailchimp)).toBe('Shabbos Times\nView this email in your browser\n\nMincha 6:05pm\nShacharis 9:00am')
  })

  // Nov 5: a sign-up minyan's WhatsApp group, or its Zoom, is the
  // newsletter's own link for it, and the reader gives it to the minyan.
  it('keeps a WhatsApp group’s and a Zoom’s address', () => {
    const text = 'Maariv 8pm, sign up ( https://chat.whatsapp.com/Ab12Cd34Ef56Gh ) <https://yioc.org/r?u=tracking>\nMincha on Zoom [https://us02web.zoom.us/j/8123456789]'
    expect(newsletterText(text)).toBe('Maariv 8pm, sign up  https://chat.whatsapp.com/Ab12Cd34Ef56Gh\nMincha on Zoom  https://us02web.zoom.us/j/8123456789')
  })

  it('cuts a long one to the window', () => {
    expect(newsletterText('a'.repeat(20_000))).toHaveLength(8_000)
  })
})

describe('quietError', () => {
  const now = Date.parse('2026-11-20T12:00:00Z')
  it('is nothing for a newsletter that skipped a week', () => {
    expect(quietError('2026-11-06T12:00:00Z', '2026-10-01T00:00:00Z', now)).toBeNull()
  })
  // Dec 28: five weekly newsletters had been silent for 18 days, and the
  // warning was still 12 days off.
  it('says so once two weeks have been missed', () => {
    expect(quietError('2026-11-04T12:00:00Z', '2026-10-01T00:00:00Z', now)).toBe('No newsletter from them since Nov 4')
  })
  it('says since when once it has gone quiet a month', () => {
    expect(quietError('2026-10-15T12:00:00Z', '2026-10-01T00:00:00Z', now)).toBe('No newsletter from them since Oct 15')
  })
  it('counts from when it was linked when none has come yet', () => {
    expect(quietError(null, '2026-11-10T00:00:00Z', now)).toBeNull()
    expect(quietError(null, '2026-10-10T00:00:00Z', now)).toBe('No newsletter from them since it was linked, Oct 10')
  })
})
