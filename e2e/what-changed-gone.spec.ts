import { expect, test } from '@playwright/test'
import { defaultCommunity } from './helpers'

// What changed, the public feed of every update, is off the site (job 15,
// Dec 16, docs/what-the-site-is.md): a new place wears "New" where it shows
// instead, and the list of every change stays the admin's. The seed still
// saves a What changed tab, as a community that had one does; it is dropped
// when the settings are read, so the feed and its nights are not found.
test('What changed and its nights are not found, even with a tab saved to it', async ({ page, request }) => {
  const community = await defaultCommunity(page)
  expect((await request.get(`/${community}/changes`)).status()).toBe(404)
  expect((await request.get(`/${community}/changes/validated/none`)).status()).toBe(404)
})

// All places, every place A to Z, went with the home's numbers that
// opened it (the user, Dec 16).
test('All places is not found', async ({ page, request }) => {
  const community = await defaultCommunity(page)
  expect((await request.get(`/${community}/all`)).status()).toBe(404)
})
