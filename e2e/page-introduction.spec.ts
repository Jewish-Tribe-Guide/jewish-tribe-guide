import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, test } from '@playwright/test'
import { browserIntroduction, introducePage } from '../src/lib/renderPage'

// The watches read a shul's page in a headless browser that says who it
// is. A context's headers cover the first request only: on a redirect
// Chromium sent its own brand header again, "HeadlessChrome", and
// ShulCloud, whose `cal.php` moves to `/calendar`, answered 406 at five
// shuls (the fresh-shuls trial, Dec 18). This server does what ShulCloud
// does. Only a real browser follows the redirect, so it is here, not in
// the unit suite.

let server: Server
let origin = ''

test.beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url === '/cal.php') {
      res.writeHead(302, { location: '/calendar' })
      res.end()
      return
    }
    if (/Headless/.test(String(req.headers['sec-ch-ua'] ?? ''))) {
      res.writeHead(406)
      res.end('Not Acceptable')
      return
    }
    res.writeHead(200, { 'content-type': 'text/html' })
    res.end(`<p>Shacharis 7:00 AM</p><p>${String(req.headers['user-agent'])}</p>`)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

test.afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())))

test('a page the watches read says who it is after a redirect too', { tag: '@desktop' }, async ({ browser }) => {
  const context = await browser.newContext(browserIntroduction())
  try {
    const page = await context.newPage()
    await introducePage(page)
    const response = await page.goto(`${origin}/cal.php`)
    expect(response?.status()).toBe(200)
    expect(page.url()).toBe(`${origin}/calendar`)
    await expect(page.locator('body')).toContainText('Shacharis 7:00 AM')
    await expect(page.locator('body')).toContainText('PhillyJewishGuide')
  } finally {
    await context.close()
  }
})
