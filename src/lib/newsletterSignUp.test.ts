import { describe, expect, it } from 'vitest'
import { findSignUp, hasSignUpForm, signUpLinks } from './newsletterSignUp'

// Shapes from about 110 shuls' own sites (Jan 2): every one below is how a
// real one is built, with the names changed.
const pad = '<a href="/x">x</a>'.repeat(8)
const site = (pages: Record<string, string>) => async (url: string) => (url in pages ? { url, html: pages[url] + pad } : null)
const find = (pages: Record<string, string>, notThese?: string[]) => findSignUp('https://shul.example/', null, { fetchOne: site(pages), notThese })

describe('findSignUp', () => {
  it('a mailing service’s own sign-up page, without what Cloudflare adds to it', async () => {
    const home = '<a href="https://lp.constantcontactpages.com/su/Hz/shul?__cf_chl_f_tk=abc">Click here</a>'
    expect(await find({ 'https://shul.example/': home })).toEqual({ url: 'https://lp.constantcontactpages.com/su/Hz/shul' })
    expect(await find({ 'https://shul.example/': '<a href="https://shul.us10.list-manage.com/subscribe?u=1&amp;id=2"><img alt="Subscribe"></a>' })).toEqual({ url: 'https://shul.us10.list-manage.com/subscribe?u=1&id=2' })
  })

  it('a link that says so, once its page is seen to have the form', async () => {
    const home = '<a href="/join">Join our mailing list</a>'
    expect(await find({ 'https://shul.example/': home, 'https://shul.example/join': '<form><input type="email"></form>' })).toEqual({ url: 'https://shul.example/join' })
    expect(await find({ 'https://shul.example/': home, 'https://shul.example/join': '<p>Nothing here</p>' })).toBeNull()
  })

  it('a page of past newsletters isn’t one', async () => {
    expect(await find({ 'https://shul.example/': '<a href="/newsletters">Newsletters</a>', 'https://shul.example/newsletters': '<a href="/jan.pdf">January newsletter</a>' })).toBeNull()
  })

  it('a form on the home page, or one a script draws under "Subscribe for emails"', async () => {
    expect(await find({ 'https://shul.example/': '<h3>Join Our Mailing List</h3><form action="/subscribe.php"><input name="email"></form>' })).toEqual({ url: 'https://shul.example/' })
    expect(await find({ 'https://shul.example/': '<p><span>Subscribe for emails</span></p>' })).toEqual({ url: 'https://shul.example/' })
  })

  it('one an admin said no to isn’t given again, and a site that doesn’t open says so', async () => {
    const pages = { 'https://shul.example/': '<a href="http://eepurl.com/cj4">Subscribe</a>' }
    expect(await find(pages, ['http://eepurl.com/cj4'])).toBeNull()
    expect(await find({})).toEqual({ error: 'its website didn’t open' })
  })
})

describe('what isn’t a newsletter', () => {
  it.each(['Subscribe to our calendar', 'Subscribe to the podcast', 'Sign up to sponsor a kiddush', 'Join our WhatsApp for weekly announcements', 'Contact us'])('a link, %s', (text) => {
    expect(signUpLinks(`<a href="/a">${text}</a>`, 'https://shul.example/')).toEqual([])
  })
  it('a login or a contact form', () => {
    expect(hasSignUpForm('<form>Sign in <input type="email"><input type="password"></form>', true)).toBe(false)
    expect(hasSignUpForm('<h3>Contact us</h3><form><input type="email"><textarea></textarea></form>')).toBe(false)
  })
  it('a script that only mentions one', () => {
    expect(hasSignUpForm('<script>const a = "<p>Join our mailing list</p>"</script>')).toBe(false)
  })
})
