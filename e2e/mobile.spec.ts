import { expect, test } from '@playwright/test'
import { categoryWithGeocodedListings, categoryWithHoursField, defaultCommunity, largestCategory, openListingEditor, ready } from './helpers'

// The mobile tab bar and the inline card grid only exist below the `sm`
// breakpoint, so the desktop project can't cover them at all. Mobile is also
// the primary way this site is used — someone standing in a hospital with a
// phone — which makes it the worse place to have no coverage.
test.describe('mobile', { tag: '@mobile' }, () => {

  test('the tab bar is present and navigates', async ({ page }) => {
    const community = await defaultCommunity(page)
    await page.goto(`/${community}`)
    await ready(page)

    const bar = page.getByRole('navigation', { name: 'Primary' })
    await expect(bar).toBeVisible()

    await bar.getByRole('button', { name: 'Map' }).click()
    await expect(page).toHaveURL(`/${community}/map`)
  })

  test('the active tab reflects the URL', async ({ page }) => {
    const community = await defaultCommunity(page)

    await page.goto(`/${community}/map`)
    await ready(page)
    const bar = page.getByRole('navigation', { name: 'Primary' })

    // aria-current is how the bar marks the current screen; it's derived from
    // the path now rather than from a `mode` in state.
    await expect(bar.getByRole('button', { name: 'Map' })).toHaveAttribute('aria-current', 'page')
  })

  test('the tab bar survives navigating between screens', async ({ page }) => {
    const community = await defaultCommunity(page)
    await page.goto(`/${community}`)
    await ready(page)

    const bar = page.getByRole('navigation', { name: 'Primary' })
    await bar.getByRole('button', { name: 'Map' }).click()
    await expect(page).toHaveURL(`/${community}/map`)

    // The chrome lives in the layout, so it should persist rather than
    // remount — a bar that disappears mid-navigation is the visible symptom.
    await expect(bar).toBeVisible()
  })

  // The user, Dec 4: a category's Map, then Back, and the top bar was gone.
  // Next keeps the map's page in the document, hidden (React's Activity),
  // so its [data-collapses-header] marker still matched globals.css's
  // `body:has(...)` rule on the category page.
  test('the header comes back after the map and Back', async ({ page, request }) => {
    const community = await defaultCommunity(page)
    const { category } = await categoryWithGeocodedListings(request, community)
    await page.goto(`/${community}/${category.id}`)
    await ready(page)
    const header = page.locator('header').first()
    await expect(header).toBeVisible()

    await page.getByRole('main').getByRole('link', { name: 'Map', exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`/${community}/map\\?`))
    await expect(header).toBeHidden()

    await page.goBack()
    await expect(page).toHaveURL(`/${community}/${category.id}`)
    await expect(header).toBeVisible()
  })

  // The fixed tab bar drifted up the screen mid-flick on iOS. The cause was
  // `overflow-x: hidden` on <body> in globals.css: an axis specified `visible`
  // next to a non-visible, non-clip axis computes to `auto`, so that one
  // declaration made <body> a scroll container and iOS then repositioned its
  // fixed children a frame behind the momentum scroll.
  //
  // The rule now sits on <html> alone, which is the element whose overflow
  // propagates to the viewport and so the only one that was ever doing the
  // clipping. Switching it to `overflow-x: clip` instead was tried first and
  // broke the trackpad back-navigation gesture — the viewport inherits the
  // value, and `clip` leaves no horizontal scroll port to overscroll, so the
  // gesture never arms. Hence: `hidden`, on the root only.
  //
  // Neither the iOS drift nor the trackpad gesture is reproducible in a
  // headless browser, so this asserts the CSS contract underneath both — which
  // is the part that regresses the next time someone reaches for
  // `overflow-hidden` to stop something dragging sideways.
  test('the body is not a scroll container, but the page still clips sideways', async ({ page }) => {
    const community = await defaultCommunity(page)
    await page.goto(`/${community}`)
    await ready(page)

    const overflow = await page.evaluate(() => {
      const body = getComputedStyle(document.body)
      const root = getComputedStyle(document.documentElement)
      return { bodyX: body.overflowX, bodyY: body.overflowY, rootX: root.overflowX }
    })
    // Nothing on <body>: any value here drags `overflow-y` to `auto` with it.
    expect(overflow.bodyX).toBe('visible')
    expect(overflow.bodyY).toBe('visible')
    // `hidden`, not `clip` — `clip` on the root disables trackpad swipe-back.
    expect(overflow.rootX).toBe('hidden')

    // The horizontal backstop the rule exists for is still in force.
    const widths = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }))
    expect(widths.scroll).toBeLessThanOrEqual(widths.client)
  })

  // The user, Nov 16: the Activity page slid sideways on a phone. A join
  // link or a long minyan line has nowhere to wrap, and a row with one
  // pushed the page past the screen (421px on a 375px phone, live). The
  // root's overflow-x doesn't stop a phone panning. What the rows say
  // depends on the data, so the test puts one such line in a row itself.
  test('a line with nowhere to wrap keeps the Activity page phone-wide', async ({ page }) => {
    const community = await defaultCommunity(page)
    await page.goto(`/${community}/changes`)
    await ready(page)
    const row = page.getByTestId('change').first()
    await expect(row).toBeVisible()
    await row.getByRole('link').first().evaluate((link) => {
      const line = document.createElement('span')
      line.className = 'block'
      line.textContent = `chat.whatsapp.com/${'CWC22du8mHX978ypdeImjw'.repeat(3)}`
      link.parentElement!.append(line)
    })
    // Text spilling out of its box widens what the page scrolls, not the box.
    const widths = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      screen: document.documentElement.clientWidth,
    }))
    expect(widths.scroll).toBeLessThanOrEqual(widths.screen)
  })

  test('the home screen renders its card grid inline', async ({ page }) => {
    const community = await defaultCommunity(page)
    await page.goto(`/${community}`)
    await ready(page)

    // Mobile has no "All categories" page — its home screen IS the index.
    await expect(page.getByRole('button').filter({ hasText: /\w/ }).first()).toBeVisible()
  })

  // The user, Oct 15: "not much room to click feedback, about, privacy on
  // mobile". They were 23px-tall words whose last line sat 37px over the
  // tab bar; a first fix pushed them ~100px up ("way too far"). Each is a
  // 44px tap target now, the words about 25px over the bar (58px until the
  // footer moved down to the bar on Nov 14). Positional, so
  // jsdom can't see it.
  test('Feedback, About and Privacy are each a full tap target, near the tab bar but not crowded by it', async ({ page }) => {
    const community = await defaultCommunity(page)
    await page.goto(`/${community}`)
    await ready(page)

    const links = page.getByRole('navigation', { name: 'About the guide' }).getByRole('link')
    await expect(links.first()).toBeVisible()
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    const bar = page.getByRole('navigation', { name: 'Primary' })
    await expect(async () => {
      const barTop = (await bar.boundingBox())!.y
      for (const link of await links.all()) {
        const name = await link.textContent()
        expect((await link.boundingBox())!.height, `${name} is tall enough to tap`).toBeGreaterThanOrEqual(44)
        // The words themselves, not the padded box around them.
        const wordsBottom = await link.evaluate((a) => {
          const r = document.createRange()
          r.selectNodeContents(a)
          return r.getBoundingClientRect().bottom
        })
        // Closer since Nov 14 (the user: the footer read as sitting high):
        // the screen leaves the bar plus 4px (TAB_BAR_CLEARANCE), so the
        // words end about 25px over it, in their own 44px box.
        expect(barTop - wordsBottom, `${name}: room over the tab bar`).toBeGreaterThanOrEqual(16)
        expect(barTop - wordsBottom, `${name}: not floating far above it`).toBeLessThanOrEqual(40)
      }
    }).toPass({ timeout: 5_000 })
  })

  // Scroll-direction header hiding. This exists because it silently broke:
  // the scroll handler read its "previous Y" variable from inside a
  // setState updater, and React only sometimes runs an updater eagerly —
  // once anything else is queued it defers it to render, by which point the
  // variable had already been reassigned to the CURRENT y. Comparing y to
  // itself fails both direction checks in nextHeaderVisible, so it returned
  // the existing state and the header froze wherever it was. A single slow
  // scroll evaluated eagerly and looked fine, which is what made it so hard
  // to pin down.
  //
  // nextHeaderVisible's own unit tests cover the maths and all passed
  // throughout — the bug was entirely in the wiring, which is why this has
  // to drive a real scroll.
  test('the header hides scrolling down and comes back scrolling up', async ({ page, request }) => {
    const community = await defaultCommunity(page)
    // The BIGGEST category, not just any populated one: the first populated
    // category is routinely 4 entries whose page is shorter than the phone
    // viewport, and a scroll test that scrolls zero pixels proves nothing.
    const { category } = await largestCategory(request, community)

    await page.goto(`/${community}/${category.id}`)
    await ready(page)

    const header = page.locator('header').first()
    await expect(header).toBeVisible()

    // Guard the premise, with a POLL rather than a one-shot read. Two jobs:
    // if content ever shrinks to where this page no longer scrolls, every
    // assertion below would still "pass" against a header that simply never
    // had reason to move — and the listings are client-rendered, so a single
    // read right after navigation measures the empty shell and gets 0.
    // (Real height no longer means React has hydrated: the listings arrive
    // with the HTML now. `ready()` after the goto is what waits for that.)
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight))
      .toBeGreaterThan(1400)

    // Scroll in SMALL steps, the way a finger or trackpad actually does —
    // a browser fires a scroll event about once a frame, so real scrolling
    // arrives as a stream of single-digit-pixel moves. This matters more
    // than it looks: an earlier version of this test moved 1200px in one
    // jump, which sailed past the threshold and passed against a header
    // that was completely broken for every real gesture.
    //
    // scrollBy rather than mouse.wheel: this project emulates a touch
    // device, where a wheel event doesn't scroll the page at all.
    // One step PER FRAME, via rAF inside the page. This is load-bearing: the
    // browser coalesces scroll events to one a frame, so firing eight
    // scrollBy calls back to back produces a single event carrying their
    // whole 48px sum — which clears the threshold and passes even against a
    // header that is broken for every real gesture. Spacing them by a frame
    // is what makes each one arrive as its own small-delta event, the way a
    // finger's does.
    const drag = async (px: number, steps = 8) => {
      await page.evaluate(
        async ({ d, n }) => {
          for (let i = 0; i < n; i++) {
            window.scrollBy(0, d)
            await new Promise((r) => requestAnimationFrame(() => r(null)))
          }
        },
        { d: px, n: steps },
      )
    }

    // Get well down the page first, so scrolling back up lands mid-page
    // rather than at the top — the header always shows at the top, so a test
    // that drifts back to 0 would pass without proving anything.
    await page.evaluate(() => window.scrollTo(0, 2000))

    await drag(6)
    await expect(header).toHaveClass(/-translate-y-full/)

    // Up, but nowhere near the top — the case that regressed.
    await drag(-6)
    await expect(header).not.toHaveClass(/-translate-y-full/)
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(500)

    await drag(6)
    await expect(header).toHaveClass(/-translate-y-full/)
  })

  // The edit form's Hours editor laid out each day as a single non-wrapping
  // row (label + Closed checkbox + two <input type="time">) — real `time`
  // inputs have a fixed minimum width that can't shrink, so on a phone
  // screen the row was wider than the card and the close-time input was
  // silently clipped off the right edge by the wrapping div's
  // overflow-hidden. Caught for real on Sababa Falafel after an admin edit;
  // this asserts the close-time input actually lands inside the viewport
  // rather than trusting a screenshot.
  test("the edit form's hours editor doesn't clip its time inputs off-screen", async ({ page, request }) => {
    const community = await defaultCommunity(page)
    const { category, item } = await categoryWithHoursField(request, community)

    await page.goto(`/${community}/${category.id}/${item.id}`)
    await ready(page)

    // Edit is its own labelled bar below the opened listing (ListingEditBar)
    // — it used to be a row inside the kebab menu, and before that a quiet
    // "Suggest a correction" link in the footer. Only the opened listing has
    // one, so no scoping by name is needed here.
    // On a category page it opens the "+ Add" box first (Oct 6); "Edit the
    // details myself" there is the editor.
    await openListingEditor(page)

    // The editor is the listing's boxes as rows (Oct 11): Hours is a row,
    // or a line under "Not on the listing yet" for a listing with none, and
    // opens the week where it is. (This looked for the old editor's
    // "Today: …" line, gone since the rows rewrite.)
    await expect(page.getByTestId('editor-list')).toBeVisible()
    const hoursToggle = page.getByTestId('editor-row-hours').or(page.getByTestId('editor-add-hours'))
    await expect(hoursToggle).toBeVisible()
    await hoursToggle.click()

    // Sunday is guaranteed present regardless of this listing's real hours;
    // force it open so both time inputs are on screen no matter what data
    // looks like today. Found via the checkbox's aria-label ("Sunday
    // closed"), not the visible day text — that's abbreviated to "Sun" for
    // layout, but the full name still reaches the accessibility tree.
    const closedCheckbox = page.getByRole('checkbox', { name: 'Sunday closed' })
    if (await closedCheckbox.isChecked()) await closedCheckbox.uncheck()
    const sundayRow = closedCheckbox.locator('..').locator('..')

    const closeTimeInput = sundayRow.locator('input[type="time"]').last()
    await expect(closeTimeInput).toBeVisible()

    const box = await closeTimeInput.boundingBox()
    if (!box) throw new Error('close-time input has no bounding box')
    const viewportWidth = page.viewportSize()!.width
    expect(box.x + box.width).toBeLessThanOrEqual(viewportWidth)

    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth),
    ).toBe(false)
  })

  // With no location set, rows used to show a "Distance" chip with no number
  // and the page a rust banner that read as an error. Now each row's facts
  // line has a real distance, measured from the community's centre, and one
  // quiet line says so, with "Use my location".
  //
  // Here rather than in a unit test because it needs real layout: that the
  // link is a usable tap target on a phone.
  test('shows distances from the centre, with a tappable "Use my location"', async ({ page, request }) => {
    const community = await defaultCommunity(page)
    const { category } = await categoryWithGeocodedListings(request, community)

    await page.goto(`/${community}/${category.id}`)
    await ready(page)

    // The desktop copy under the title is in the page too, hidden.
    await expect(page.getByText(/^Distances from central /).locator('visible=true')).toBeVisible()
    await expect(page.getByTestId('row-facts').filter({ hasText: / mi(?:\b|$)/ }).first()).toBeVisible()

    const link = page.getByRole('button', { name: 'Use my location' })
    // WCAG 2.5.8 wants 24x24 at least; the padding that gets it there is
    // invisible, so it's the kind of thing a tidy-up deletes.
    const box = (await link.boundingBox())!
    expect(Math.round(box.height), 'tap target height').toBeGreaterThanOrEqual(24)

    await link.click()
    await expect(page.getByPlaceholder('Enter your address')).toBeVisible()
  })
})
