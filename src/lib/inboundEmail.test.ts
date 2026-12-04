import { afterEach, describe, expect, it, vi } from 'vitest'
import { sentFrom } from './emailAuth'
import { newsletterText } from './newsletter'
import { communityInboundAddress, communityOfRecipients, headerOf, inboundDomain, isAutomatic, isNewsletterMail, listAddress, listIdAddress, listsOf, plainText, readableAttachment, toNewsletterEmail, topHeader, INBOUND_AUTH_SERVERS } from './inboundEmail'

afterEach(() => vi.unstubAllEnvs())

describe('the community’s own address', () => {
  it('is <community>@ the receiving domain, once there is one', () => {
    vi.stubEnv('INBOUND_EMAIL_DOMAIN', ' In.PhillyJewishGuide.com ')
    expect(inboundDomain()).toBe('in.phillyjewishguide.com')
    expect(communityInboundAddress('philly')).toBe('philly@in.phillyjewishguide.com')
    vi.stubEnv('INBOUND_EMAIL_DOMAIN', '')
    expect(communityInboundAddress('philly')).toBeNull()
  })
})

describe('communityOfRecipients', () => {
  const slugs = ['philly', 'riverton']
  const domain = 'in.example.org'

  it('finds the community the email was sent to', () => {
    expect(communityOfRecipients(['Philly Guide <PHILLY@in.example.org>'], domain, slugs)).toBe('philly')
    expect(communityOfRecipients(['someone@else.org', 'riverton@in.example.org'], domain, slugs)).toBe('riverton')
  })

  it('takes a +tag as the community’s, and nothing at another domain or for no community', () => {
    expect(communityOfRecipients(['philly+eruv@in.example.org'], domain, slugs)).toBe('philly')
    expect(communityOfRecipients(['philly@example.org'], domain, slugs)).toBeNull()
    expect(communityOfRecipients(['admin@in.example.org'], domain, slugs)).toBeNull()
    expect(communityOfRecipients(['not an address'], domain, slugs)).toBeNull()
  })
})

// Dec 2: the address is for watches and To do, so a list no watch reads
// isn't forwarded.
describe('isNewsletterMail: a list or newsletter, never forwarded', () => {
  it('knows one by its List- headers', () => {
    expect(isNewsletterMail({ 'List-Id': '<jcor-ne-philadelphia.groups.io>' })).toBe(true)
    expect(isNewsletterMail({ 'List-Post': '<mailto:JCOR-NE-Philadelphia@groups.io>' })).toBe(true)
    expect(isNewsletterMail({ 'list-unsubscribe': '<https://news.shul.org/u?x=1>' })).toBe(true)
  })

  it('lets a person’s email and a list’s confirmation through', () => {
    expect(isNewsletterMail({ From: 'Dana <dana@gmail.com>' })).toBe(false)
    expect(isNewsletterMail(null)).toBe(false)
    expect(isNewsletterMail({ 'Auto-Submitted': 'auto-generated', From: 'Groups.io <noreply@groups.io>' })).toBe(false)
    expect(isNewsletterMail({ 'List-Id': '  ' })).toBe(false)
  })
})

describe('isAutomatic: never forwarded, so auto-responders can’t answer each other', () => {
  it('knows an auto-reply and a bounce', () => {
    expect(isAutomatic({ 'Auto-Submitted': 'auto-replied' }, 'a@b.org')).toBe(true)
    expect(isAutomatic({ 'x-autoreply': 'yes' }, 'a@b.org')).toBe(true)
    expect(isAutomatic({ Precedence: 'auto_reply' }, 'a@b.org')).toBe(true)
    expect(isAutomatic({}, 'MAILER-DAEMON@mx.example.org')).toBe(true)
  })

  it('lets a person’s email through', () => {
    expect(isAutomatic({ 'Auto-Submitted': 'no' }, 'Dana <dana@gmail.com>')).toBe(false)
    expect(isAutomatic(null, 'dana@gmail.com')).toBe(false)
    // A mailing list's post is a person's, passed on.
    expect(isAutomatic({ Precedence: 'list' }, 'dana@gmail.com')).toBe(false)
  })

  // Nov 28: groups.io's "confirm your address" was dropped, and the admin
  // moving the list over couldn't click it.
  it('passes on a list’s confirmation, a receipt and a newsletter', () => {
    expect(isAutomatic({ 'Auto-Submitted': 'auto-generated' }, 'Groups.io <noreply@groups.io>')).toBe(false)
    expect(isAutomatic({}, 'Shop <no-reply@shop.com>')).toBe(false)
    expect(isAutomatic({ Precedence: 'bulk' }, 'news@shul.org')).toBe(false)
  })
})

describe('reading the email', () => {
  it('finds a header whatever its case', () => {
    expect(headerOf({ 'List-Post': '<mailto:x@groups.io>' }, 'list-post')).toBe('<mailto:x@groups.io>')
    expect(headerOf(null, 'from')).toBeNull()
  })

  it('reads a list’s address from List-Post, as the Gmail script does', () => {
    expect(listAddress('<mailto:JCOR-NE-Philadelphia@groups.io>')).toBe('jcor-ne-philadelphia@groups.io')
    expect(listAddress('NO')).toBeNull()
    expect(listAddress(null)).toBeNull()
  })

  it('reads the HTML, the copy people see, and the text part only when the HTML has no words', () => {
    expect(plainText('Mincha 6pm', '<p>Mincha 6:15pm</p>')).toBe('Mincha 6:15pm')
    expect(plainText(null, '<style>p{}</style><p>Eruv is <b>up</b></p><p>Good&nbsp;Shabbos &amp; more</p>')).toBe('Eruv is up\nGood Shabbos & more')
    expect(plainText('Mincha 6pm', '<table><tr><td><img src="times.png"></td></tr></table>')).toBe('Mincha 6pm')
    expect(plainText('Mincha 6pm', null)).toBe('Mincha 6pm')
    expect(plainText(null, null)).toBe('')
  })

  // The Shtiebel's Dec 3 2026 email: Mailchimp's text part still held last
  // December's Mikeitz email, the HTML this week's.
  it('files a Mailchimp email’s current times when its text part is last year’s', () => {
    const email = toNewsletterEmail(
      {
        from: 'shul@example.org',
        subject: 'Shabbat VaYeishev 5787',
        message_id: '<m@x>',
        created_at: '2026-12-03T22:12:00Z',
        headers: null,
        text: '** Shabbat Parshat Mikeitz\n** Friday, 12/19\n5:00pm: Kabbalat Shabbat\n** Shabbat, 12/13\n9:00am: Shacharit',
        html:
          '<html><head><style>td{}</style></head><body><span style="display:none">This week</span>' +
          '<table><tr><td><h2>Shabbat Parshat VaYeishev</h2></td></tr>' +
          '<tr><td><h3>Friday, 12/4</h3><p>4:16pm: Candle Lighting<br>4:30pm: Kabbalat Shabbat</p></td></tr>' +
          '<tr><td><h3>Shabbat, 12/5</h3><p>9:00am: Shacharit<br>4:05pm: Mincha</p></td></tr></table></body></html>',
      },
      null,
    )
    expect(email.text).toContain('Friday, 12/4\n4:16pm: Candle Lighting\n4:30pm: Kabbalat Shabbat')
    expect(email.text).toContain('Shabbat, 12/5\n9:00am: Shacharit')
    expect(email.text).not.toMatch(/Mikeitz|12\/19|12\/13/)
  })

  it('writes a link after its words, as a text part does, so a minyan’s WhatsApp link is kept', () => {
    const html = '<p>Mincha 1:30pm <a href="https://chat.whatsapp.com/Gx7kQ2LmN9pR4tV">Join</a> · <a href="https://shul.org/a?b=1&amp;c=2">More</a> · <a href="mailto:a@b.org">Email</a></p>'
    expect(plainText(null, html)).toBe('Mincha 1:30pm Join (https://chat.whatsapp.com/Gx7kQ2LmN9pR4tV) · More (https://shul.org/a?b=1&c=2) · Email')
    expect(newsletterText(plainText(null, html)).replace(/\s+/g, ' ')).toBe('Mincha 1:30pm Join https://chat.whatsapp.com/Gx7kQ2LmN9pR4tV · More · Email')
  })

  it('picks the first PDF or picture under the size cap', () => {
    const a = [
      { content_type: 'text/calendar', size: 10 },
      { content_type: 'image/png', size: 5_000_000 },
      { content_type: 'application/pdf', size: 20_000 },
    ]
    expect(readableAttachment(a)).toBe(a[2])
    expect(readableAttachment([{ content_type: 'text/plain', size: 1 }])).toBeNull()
  })

  it('hands the readers what the Gmail script would, the server vouching for it included', () => {
    const email = toNewsletterEmail(
      {
        from: 'info@mekor.org',
        subject: 'This Shabbos',
        message_id: '<abc@mekor.org>',
        created_at: '2026-11-27T15:00:00Z',
        text: null,
        html: '<p>Mincha 4:15</p>',
        headers: { From: 'Mekor <info@mekor.org>', Date: 'Fri, 27 Nov 2026 09:30:00 -0500', 'List-Post': '<mailto:mekor@groups.io>', 'Authentication-Results': 'mx.example; dkim=pass header.d=mekor.org' },
      },
      null,
    )
    expect(email).toEqual({
      messageId: '<abc@mekor.org>',
      from: 'Mekor <info@mekor.org>',
      list: 'mekor@groups.io',
      subject: 'This Shabbos',
      date: '2026-11-27T14:30:00.000Z',
      text: 'Mincha 4:15',
      attachment: null,
      recipients: [],
      auth: 'mx.example; dkim=pass header.d=mekor.org',
      authServers: INBOUND_AUTH_SERVERS,
    })
  })

  // Dec 2: JCOR's Chanukah post reached the admins. Its From was the
  // poster's, rewritten by groups.io, and no List-Post came to go by; it
  // was sent To the list, and every groups.io post says its List-Id.
  it('finds the list a post came through without its List-Post', () => {
    const post = { from: 'dsimons1=yahoo.com@groups.io', to: ['JCOR-NE-Philadelphia@groups.io'], cc: [], subject: '[JCOR] Chanukah concert', message_id: '<1@groups.io>', created_at: '2026-12-01T15:00:00Z', text: 'Concert', html: null, headers: null }
    expect(listsOf(toNewsletterEmail(post, null))).toEqual(['jcor-ne-philadelphia@groups.io'])
    const bcc = { ...post, to: ['philly@phillyjewishguide.com'], headers: { 'List-Id': 'JCOR NE <JCOR-NE-Philadelphia.groups.io>' } }
    expect(listsOf(toNewsletterEmail(bcc, null))).toEqual(['jcor-ne-philadelphia@groups.io', 'philly@phillyjewishguide.com'])
    expect(listIdAddress('<shul.example.org>')).toBeNull()
  })

  // Read off the first real email to philly@ (Nov 28): Resend's receiving
  // server, ahead of the results, as the eruv check reads it.
  it('believes Resend’s receiving server, and only on top', () => {
    const real = 'receive.forge.rmta.net; spf=pass smtp.mailfrom=yhagler@gmail.com; dkim=pass header.d=gmail.com header.s=20230601'
    expect(sentFrom(real, 'someone@gmail.com', INBOUND_AUTH_SERVERS)).toBe(true)
    expect(sentFrom(real, 'eruv@example.org', INBOUND_AUTH_SERVERS)).toBe(false)
    expect(sentFrom('mx.attacker.net; dkim=pass header.d=example.org', 'eruv@example.org', INBOUND_AUTH_SERVERS)).toBe(false)
  })

  // A sender can write their own Authentication-Results into the email;
  // Resend then gives both as one JSON list, its own first.
  it('reads the receiving server’s header when there are two', () => {
    const ours = 'receive.forge.rmta.net; dkim=fail header.d=example.org'
    const forged = 'receive.forge.rmta.net; dkim=pass header.d=example.org'
    const both = JSON.stringify([ours, forged])
    expect(topHeader(both)).toBe(ours)
    expect(topHeader('[not json')).toBe('[not json')
    expect(topHeader(null)).toBeNull()
    const email = toNewsletterEmail(
      { from: 'eruv@example.org', subject: 'Eruv is up', message_id: '<x@example.org>', created_at: '2026-11-28T15:00:00Z', text: 'up', html: null, headers: { 'authentication-results': both } },
      null,
    )
    expect(email.auth).toBe(ours)
    expect(sentFrom(email.auth, 'eruv@example.org', INBOUND_AUTH_SERVERS)).toBe(false)
  })
})
