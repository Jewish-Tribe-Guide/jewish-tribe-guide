import { describe, expect, it } from 'vitest'
import { framesMarkup, isZmanimTable, mayHoldFramedWords, readableFrames } from './framedWords'

// Young Israel of Cherry Hill's /schedule, Dec 22: its two frames' words.
const table = { url: 'https://wix-visual-data.appspot.com/index?pageId=vlzfv', text: '\t\nShacharis, Weekday \t6:45 a.m. \nShacharis, Sunday & Legal Holidays \t8:30 a.m. \nMincha/Maariv \t20 minutes before Shkia \n \t \nShabbos Shacharis \t8:30 a.m. ' }
const zmanim = { url: 'https://www-yicherryhill-com.filesusr.com/html/225ed4.html', text: 'Zmanim for Cherry Hill\nDecember 22\n  Dawn\t  \t  5:51  \n  Sunrise\t  \t  7:19  \n  Latest shema\t  \t  9:38  \n  Latest shacharis\t  \t  10:25  \n  Earliest mincha\t  \t  12:29  \n  Sunset\t  \t  4:38  ' }
const counter = { url: 'https://labs.wixapps.net/apps/tpa-unavailable/widget?app=Hit_Counter', text: '' }

describe('isZmanimTable', () => {
  it('knows the day’s zmanim from a minyan schedule', () => {
    expect(isZmanimTable(zmanim.text)).toBe(true)
    expect(isZmanimTable(table.text)).toBe(false)
    // A schedule that sets one minyan by sunset is still a schedule.
    expect(isZmanimTable('Shacharis 6:45\nMincha 20 minutes before sunset\nMaariv at nightfall')).toBe(false)
  })
})

describe('readableFrames and framesMarkup', () => {
  it('keeps the schedule’s frame and leaves out the zmanim table and an empty counter', () => {
    expect(readableFrames([table, zmanim, counter])).toEqual([table])
    const html = framesMarkup([table, zmanim, counter])
    expect(html).toContain('<p>Shacharis, Weekday 6:45 a.m.</p>')
    expect(html).toContain('<p>Mincha/Maariv 20 minutes before Shkia</p>')
    expect(html).not.toContain('Latest shacharis')
  })

  it('leaves out a zmanim service’s own frame, a video and a map, whatever they say', () => {
    const frames = [
      { url: 'https://www.myzmanim.com/widget.aspx?key=x', text: 'Shacharis 6:45 a.m. every day at our shul' },
      { url: 'https://www.youtube.com/embed/abc', text: 'Shacharis 6:45 a.m. livestream every day' },
      { url: 'https://www.google.com/maps/embed?pb=1', text: 'Open in Maps, Shacharis 6:45 a.m.' },
    ]
    expect(readableFrames(frames)).toEqual([])
    expect(framesMarkup(frames)).toBe('')
  })

  it('writes a frame’s words safely', () => {
    expect(framesMarkup([{ url: 'https://x.example/f', text: 'Mincha <b>1:45</b> & Maariv 8:00 p.m.' }])).toBe('<section><p>Mincha &lt;b&gt;1:45&lt;/b&gt; &amp; Maariv 8:00 p.m.</p></section>')
  })
})

describe('mayHoldFramedWords', () => {
  it('is so for a frame Wix fills in as it draws, and one from the shul’s own files', () => {
    expect(mayHoldFramedWords('<p>Minyan schedule</p><iframe class="UkML6" title="Table Master" scrolling="no"></iframe>')).toBe(true)
    expect(mayHoldFramedWords('<iframe src="https://www-yicherryhill-com.filesusr.com/html/x.html"></iframe>')).toBe(true)
  })

  it('isn’t for a page with no frame, or only a video and a map', () => {
    expect(mayHoldFramedWords('<p>Shacharis 6:45</p>')).toBe(false)
    expect(mayHoldFramedWords('<iframe src="https://www.youtube.com/embed/abc"></iframe><iframe src="//www.google.com/maps/embed?pb=1"></iframe>')).toBe(false)
  })
})
