import { test, expect } from '@playwright/test'
import { defaultCommunity, ready } from './helpers'

// Set location (boards T1 to T3, Dec 24): one list, in a sheet from the
// bottom on a phone and a window on a computer. A phone's sheet was taken
// back on Dec 11 because the keyboard came up over its box, so where the
// box sits and whether it's focused are checked here, in a real browser.
// The addresses are made up, and put on the device as ones used before:
// nothing is asked of Google.

const USED = [
  { label: '12 Made-up St, Philadelphia, PA 19100, USA', lat: 39.9496, lng: -75.1503 },
  { label: 'Made-up Hospital', lat: 39.9571, lng: -75.1639 },
]

test('Set location: used before, pick one, it’s the one in use, and the centre puts it back', async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.addInitScript((used) => {
    if (!localStorage.getItem('jpc:used-locations')) localStorage.setItem('jpc:used-locations', JSON.stringify(used))
  }, USED)
  await page.goto(`/${community}`)
  await ready(page)
  const phone = (page.viewportSize()?.width ?? 0) < 640

  const pin = page.getByRole('button', { name: 'Set location' }).filter({ visible: true }).first()
  await pin.click()
  const dialog = page.getByRole('dialog', { name: 'Set location' })
  const box = dialog.getByRole('textbox', { name: 'Search for an address' })
  await expect(box).toBeVisible()
  await expect(dialog.getByRole('heading')).toContainText(['Nearby', 'Used before'])
  await expect(dialog.getByTestId('location-centre')).toHaveAttribute('data-on', 'true')
  await expect(dialog.getByTestId('location-used')).toHaveText(['12 Made-up StPhiladelphia, PA 19100', 'Made-up Hospital'])

  const screen = page.viewportSize()!
  const boxFoot = async () => {
    const at = (await box.boundingBox())!
    return at.y + at.height
  }
  if (phone) {
    // Once the sheet has come up: the box is in the top third, where no
    // keyboard reaches, and the keyboard waits for a tap in it.
    await expect.poll(boxFoot, { message: 'the box sits above where a keyboard comes up' }).toBeLessThan(screen.height / 3)
    await expect(box).not.toBeFocused()
    // The sheet comes from the bottom: it reaches the foot of the screen.
    // At or past it, not exactly on it: measured as it settled, its foot
    // was once 11px under the screen's (1 run in 3).
    const sheetFoot = async () => {
      const sheet = (await dialog.boundingBox())!
      return Math.round(sheet.y + sheet.height)
    }
    await expect.poll(sheetFoot).toBeGreaterThanOrEqual(screen.height - 1)
  } else {
    await expect(box).toBeFocused()
    // A window in the middle, not hung from the button. Within 10px:
    // where a scrollbar takes room (CI's browser, 15px) the middle of
    // what's left is 7.5px left of the window's.
    const win = (await dialog.boundingBox())!
    expect(Math.abs(win.x + win.width / 2 - screen.width / 2)).toBeLessThan(10)
  }
  // Rows reach the edges of what holds them and no further: whatever
  // scrolls in it has nothing to scroll sideways.
  expect(await dialog.evaluate((el) => [el, ...el.querySelectorAll('*')].filter((n) => /auto|scroll/.test(getComputedStyle(n).overflowY)).every((n) => n.scrollWidth <= n.clientWidth + 1))).toBe(true)

  await dialog.getByTestId('location-used').nth(1).click()
  await expect(dialog).toHaveCount(0)
  // The button says a place is set (a computer's in words).
  const set = page.getByRole('button', { name: 'Made-up Hospital' }).filter({ visible: true }).first()
  await expect(set).toBeVisible()

  await set.click()
  const used = dialog.getByTestId('location-used')
  await expect(used.first()).toHaveText('Made-up HospitalDistances count from here')
  await expect(used.first()).toHaveAttribute('data-on', 'true')
  await expect(dialog.getByTestId('location-centre')).not.toHaveAttribute('data-on', 'true')

  // The centre's row: back to nothing set.
  await dialog.getByTestId('location-centre').click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Set location' }).filter({ visible: true }).first()).toBeVisible()

  // Done closes it without changing anything.
  await page.getByRole('button', { name: 'Set location' }).filter({ visible: true }).first().click()
  await dialog.getByRole('button', { name: 'Done' }).click()
  await expect(dialog).toHaveCount(0)
})
