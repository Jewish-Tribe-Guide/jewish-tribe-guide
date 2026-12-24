import { describe, expect, it } from 'vitest'
import { embeddedFrames } from './embeddedFrames'

// A made-up agency page, built as one that keeps its list in a frame is.
describe('the frames a page embeds', () => {
  const base = 'https://agency.example/local-info/'

  it('are the ones that may hold its content, late-loaded ones too, each once', () => {
    const html = `<h2>Local Establishments</h2>
      <iframe class="lazyload" data-src="https://tables.example/embed/pages/abc/blocks/local-establishments" width="100%" height="1000"></iframe>
      <iframe src="/embed/calendar?id=7&amp;view=month"></iframe>
      <iframe src="https://tables.example/embed/pages/abc/blocks/local-establishments"></iframe>`
    expect(embeddedFrames(html, base)).toEqual(['https://tables.example/embed/pages/abc/blocks/local-establishments', 'https://agency.example/embed/calendar?id=7&view=month'])
  })

  it('are never a map, a video, a tracker, a sign-in box or a hidden frame', () => {
    const html = `<iframe src="https://www.google.com/maps/embed?pb=1"></iframe>
      <iframe src="https://www.youtube.com/embed/xyz"></iframe>
      <iframe aria-hidden="true" height="0" width="0" src="https://www.googletagmanager.com/ns.html?id=G" style="display:none"></iframe>
      <iframe src="https://newassets.hcaptcha.com/captcha/v1/x"></iframe>
      <iframe src="about:blank"></iframe>
      <iframe src="https://hidden.example/x" style="display:none"></iframe>`
    expect(embeddedFrames(html, base)).toEqual([])
  })
})
