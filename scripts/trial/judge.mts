// A watch trial's third step: the judging page.
//
//   npx tsx scripts/trial/judge.mts <trial-name>
//
// Opens http://localhost:4317. Each page is the shul's page as it was
// saved (a screenshot, and a link to it live) beside every line any
// contestant read off it, each line once and with no name on it, so the
// judge marks what's true, not whose it is. Right or Wrong per line, the
// times everyone missed (one a line, counted), notes, or "Can't see the
// page" to leave it for later. Marks go to trials/<name>/marks.json as they're made; /score adds
// them up per contestant.
//
// One round: the usual times and this week's dated ones together, as the
// page gives them (Dec 17: judging them apart left the judge asking which
// was which).
//
// JUDGE_KIND=places is the wording for a trial that reads places off a
// list (the kosher list trial, Dec 21), and JUDGE_PORT runs a second judge
// beside another.

import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import path from 'node:path'
import { countMissed } from './countMissed'

const PLACES = process.env.JUDGE_KIND === 'places'
const W = PLACES
  ? { none: 'No one read any places off this page.', hint: '', missed: 'Missed places', missedHint: 'One a line: a place on the list that isn’t above, e.g. Cherry Grill. Leave empty if nothing.', noTimes: 'This page gives no list of places' }
  : { none: 'No one read any times off this page.', hint: ' ×2 is two minyanim at that time.', missed: 'Missed times', missedHint: 'One a line: a time on the page that isn’t above, e.g. Maariv Sun–Thu 8:00 PM. ×3 at the end for one missed on three days. Leave empty if nothing.', noTimes: 'This page gives no minyan times' }

const name = process.argv[2]
if (!name) {
  console.error('Usage: npx tsx scripts/trial/judge.mts <trial-name>')
  process.exit(1)
}
const root = path.resolve('trials', name)
const itemsDir = path.join(root, 'items')
const marksFile = path.join(root, 'marks.json')
const FETCHERS = ['ours', 'jina', 'firecrawl']
const LABEL: Record<string, string> = { ours: 'Ours', jina: 'Jina', firecrawl: 'Firecrawl' }
/** Every contestant with a read on any page: the three fetchers, then a
 *  model read.mts was given ("ours-claude-haiku-5-5", our copy read by
 *  Claude), so a line only Claude gave waits here to be judged. */
const contestants = (): string[] => {
  const found = new Set(readdirSync(itemsDir).flatMap((id) => readdirSync(path.join(itemsDir, id)).flatMap((f) => f.match(/^read-(.+)\.json$/)?.[1] ?? [])))
  return [...FETCHERS.filter((f) => found.delete(f)), ...[...found].sort()]
}
const labelOf = (c: string) => LABEL[c] ?? c.replace(/^ours-/, 'Ours read by ')

/** A page is judged once saved with every line marked; `unseen` is the
 *  judge's "Can't see the page", which leaves it for later. */
// `missed` was one box for missed times and comments alike (to Dec 19); it
// shows as the notes now. `missedTimes` is one missed time a line, counted.
type Marks = Record<string, { lines: Record<string, 'right' | 'wrong'>; missed: string; missedTimes?: string; noTimes?: boolean; saved?: boolean; unseen?: boolean }>
const marks: Marks = existsSync(marksFile) ? JSON.parse(readFileSync(marksFile, 'utf8')) : {}
const save = () => writeFileSync(marksFile, JSON.stringify(marks, null, 1))

// A first pass by Claude (the user, Dec 22: "I'm ok with you giving a first
// go at the judging"), kept in its own file so marks.json stays what a
// person marked or agreed to. Shown beside each line as a suggestion; a
// page isn't judged until the person saves it or agrees. An agreed page is
// marked `firstPass`, so it's known which marks nobody looked at one by one.
type First = Record<string, { lines: Record<string, 'right' | 'wrong'>; why?: Record<string, string>; missed?: string; missedTimes?: string; noTimes?: boolean }>
const firstFile = path.join(root, 'marks-claude.json')
const claude: First = existsSync(firstFile) ? JSON.parse(readFileSync(firstFile, 'utf8')) : {}
/** Take Claude's marks for a page, wherever the person hasn't marked. */
function agree(id: string) {
  const f = claude[id]
  if (!f) return
  const m = (marks[id] ??= { lines: {}, missed: '' })
  for (const [line, v] of Object.entries(f.lines)) m.lines[line] ??= v
  if (!m.missedTimes && f.missedTimes) m.missedTimes = f.missedTimes
  if (!m.missed && f.missed) m.missed = f.missed
  if (f.noTimes) m.noTimes = true
  m.saved = true
  m.unseen = false
  ;(m as { firstPass?: boolean }).firstPass = true
}
const firstCount = (id: string) => {
  const f = claude[id]
  if (!f) return null
  return { wrong: Object.values(f.lines).filter((v) => v === 'wrong').length, missed: countMissed(f.missedTimes), doubt: Object.keys(f.why ?? {}).filter((l) => f.lines[l] === 'right').length }
}

// A dated line names a month: "Mincha Sun Dec 20 4:25 PM". The usual
// times are listed first, then the dated ones.
const DATED = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d/

// `times`: how often each reader gave the line. Two minyanim at one time
// (two rooms) are two identical lines, and drawn once they looked like one.
type Item = { id: string; shul: string; url: string; lines: { line: string; by: string[]; times: Record<string, number> }[]; failed: Record<string, string>; shot: string | null; text: string | null }

/** Firecrawl's whole page where shots.mts took one (ours was blank or one
 *  screenful), else ours. */
function shotOf(dir: string): string | null {
  if (existsSync(path.join(dir, 'shot-firecrawl.png'))) return 'shot-firecrawl.png'
  if (existsSync(path.join(dir, 'shot.jpg'))) return 'shot.jpg'
  return existsSync(path.join(dir, 'page.pdf')) ? 'page.pdf' : null
}
function load(): Item[] {
  // A page the trial is still writing has no meta.json yet: left out until it does.
  return readdirSync(itemsDir).sort().filter((id) => existsSync(path.join(itemsDir, id, 'meta.json'))).map((id) => {
    const dir = path.join(itemsDir, id)
    const meta = JSON.parse(readFileSync(path.join(dir, 'meta.json'), 'utf8'))
    const by = new Map<string, Record<string, number>>()
    const failed: Record<string, string> = {}
    for (const f of contestants()) {
      const file = path.join(dir, `read-${f}.json`)
      if (!existsSync(file)) continue
      const r = JSON.parse(readFileSync(file, 'utf8'))
      if (r.fetchFailed) failed[f] = 'couldn’t get the page'
      else if (r.readFailed) failed[f] = 'reader failed'
      for (const line of (r.read ?? []) as string[]) {
        const t = by.get(line) ?? {}
        t[f] = (t[f] ?? 0) + 1
        by.set(line, t)
      }
    }
    const lines = [...by].map(([line, times]) => ({ line, by: Object.keys(times), times })).sort((a, b) => Number(DATED.test(a.line)) - Number(DATED.test(b.line)))
    return { id, shul: meta.shul, url: meta.url, lines, failed, shot: shotOf(dir), text: existsSync(path.join(dir, 'read-text.txt')) ? readFileSync(path.join(dir, 'read-text.txt'), 'utf8') : null }
  })
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

function done(item: Item) {
  const m = marks[item.id]
  return !!m?.saved && !m.unseen && item.lines.every((l) => m.lines[l.line])
}
const unseen = (item: Item) => !!marks[item.id]?.unseen

const page = (title: string, body: string) => `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
body{font:15px -apple-system,system-ui,sans-serif;margin:0;color:#1d1d1f;background:#f5f5f7}
a{color:#0a64d6}
.top{display:flex;gap:16px;align-items:center;padding:10px 18px;background:#fff;border-bottom:1px solid #ddd;position:sticky;top:0;z-index:2}
.top h1{font-size:17px;margin:0;flex:1}
.wrap{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(340px,1fr);height:calc(100vh - 50px)}
.shot{overflow:auto;background:#fff;border-right:1px solid #ddd}
.shot img{width:100%;display:block}
.side{overflow:auto;padding:16px 18px}
.line{display:flex;align-items:center;gap:8px;background:#fff;border-radius:10px;padding:8px 10px;margin-bottom:6px}
.line span{flex:1}
button{font:inherit;border:1px solid #ccc;background:#fff;border-radius:8px;padding:4px 12px;cursor:pointer}
button.on.right{background:#1f8a3b;color:#fff;border-color:#1f8a3b}
button.hint.right{border:2px dashed #1f8a3b}button.hint.wrong{border:2px dashed #c62828}
.line small{display:block;font-size:12px;margin-top:2px}.flag{color:#b45309}
.first{background:#fff8e6;border:1px solid #f0d28a;border-radius:8px;padding:10px 12px;margin:14px 0;font-size:13px}.first p{margin:6px 0}
button.on.wrong{background:#c62828;color:#fff;border-color:#c62828}
textarea{width:100%;box-sizing:border-box;min-height:90px;font:inherit;border-radius:10px;border:1px solid #ccc;padding:8px}
.muted{color:#6e6e73;font-size:13px}
.list a{display:block;padding:8px 18px;background:#fff;border-bottom:1px solid #eee;text-decoration:none;color:inherit}
.list a.done{color:#6e6e73}
table{border-collapse:collapse;background:#fff;margin:18px}td,th{padding:8px 14px;border-bottom:1px solid #eee;text-align:left}
</style></head><body>${body}</body></html>`

function listPage(items: Item[]) {
  const n = items.filter(done).length
  const first = items.find((x) => !done(x) && !unseen(x))
  const said = (it: Item) => {
    const c = firstCount(it.id)
    if (!c) return ''
    const parts = [c.wrong ? `${c.wrong} wrong` : '', c.missed ? `${c.missed} missed` : '', c.doubt ? `${c.doubt} in doubt` : ''].filter(Boolean)
    return ` <span class="${parts.length ? 'flag' : 'muted'}">· Claude: ${parts.length ? parts.join(', ') : 'all right'}</span>`
  }
  const waiting = items.filter((it) => claude[it.id] && !done(it)).length
  return page('Trial', `<div class="top"><h1>${esc(name)} · ${n} of ${items.length} judged</h1>${waiting ? `<button id="agreeAll">Agree with Claude on the ${waiting} not judged</button>` : ''}${first ? `<a href="/item/${first.id}">Next to judge ›</a>` : ''}<a href="/score">Score</a></div><div class="list">${items
    .map((it) => `<a class="${done(it) ? 'done' : ''}" href="/item/${it.id}">${done(it) ? '✓ ' : unseen(it) ? '<span class="muted">Can’t see · </span>' : ''}${esc(it.shul)} <span class="muted">${esc(it.url.replace(/^https?:\/\/(www\.)?/, ''))} · ${it.lines.length} lines</span>${said(it)}</a>`)
    .join('')}</div><script>const b=document.getElementById('agreeAll');if(b)b.onclick=async()=>{await fetch('/agree-all',{method:'POST'});location.reload();};</script>`)
}

function itemPage(items: Item[], id: string) {
  const i = items.findIndex((x) => x.id === id)
  const it = items[i]
  const m = marks[id] ?? { lines: {}, missed: '' }
  const f = claude[id]
  const left = (x: Item) => !done(x) && !unseen(x) && x.id !== id
  const next = items.slice(i + 1).find(left) ?? items.find(left)
  const lines = it.lines.length
    ? it.lines.map((l) => {
        const v = m.lines[l.line]
        const c = f?.lines[l.line]
        const why = f?.why?.[l.line]
        return `<div class="line" data-line="${esc(l.line)}"><span>${esc(l.line)}${Math.max(...Object.values(l.times)) > 1 ? ` <b>×${Math.max(...Object.values(l.times))}</b>` : ''}${c ? `<small class="${c === 'wrong' || why ? 'flag' : 'muted'}">Claude: ${c}${why ? `. ${esc(why)}` : ''}</small>` : ''}</span><button class="right ${v === 'right' ? 'on' : ''} ${!v && c === 'right' ? 'hint' : ''}">Right</button><button class="wrong ${v === 'wrong' ? 'on' : ''} ${!v && c === 'wrong' ? 'hint' : ''}">Wrong</button></div>`
      }).join('')
    : `<p class="muted">${W.none}</p>`
  return page(it.shul, `<div class="top"><a href="/">All pages</a><h1>${esc(it.shul)} <span class="muted">${i + 1} of ${items.length}</span></h1><a href="${esc(it.url)}" target="_blank">Open the page live</a>${next ? `<a href="/item/${next.id}">Next ›</a>` : ''}</div>
<div class="wrap"><div class="shot">${it.shot?.endsWith('.pdf') ? `<iframe src="/shot/${it.id}" style="width:100%;height:100%;border:0"></iframe>` : it.shot ? `<img src="/shot/${it.id}">` : '<p class="muted" style="padding:18px">No screenshot: open the page live.</p>'}</div>
<div class="side"><p class="muted">Saved ${esc(it.url)}. Mark each line as the page says it, as it was when saved.${W.hint}</p>${lines}
${it.text ? `<details><summary>What the reader read (a calendar's next weeks aren't in the picture)</summary><pre style="white-space:pre-wrap;max-height:50vh;overflow:auto;font-size:12px">${esc(it.text)}</pre></details>` : ''}
${f ? `<div class="first"><b>Claude’s first pass</b>${f.missedTimes ? `<p>Missed:<br>${esc(f.missedTimes).replace(/\n/g, '<br>')}</p>` : ''}${f.missed ? `<p>${esc(f.missed)}</p>` : ''}<button id="agree">Agree with Claude on this page</button></div>` : ''}
<h3>${W.missed} <span class="muted" id="missedCount"></span></h3><textarea id="missedTimes" placeholder="${W.missedHint}">${esc(m.missedTimes ?? '')}</textarea>
<h3>Notes</h3><textarea id="missed" placeholder="Anything else about this page.">${esc(m.missed ?? '')}</textarea>
<p><label><input type="checkbox" id="noTimes" ${m.noTimes ? 'checked' : ''}> ${W.noTimes}</label></p>
<p><button id="save">${next ? 'Save and next' : 'Save'}</button> <button id="unseen">Can’t see the page</button> <span class="muted" id="saved"></span></p></div></div>
<script>
const id=${JSON.stringify(id)};
const post=(body)=>fetch('/mark/'+id,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
document.querySelectorAll('.line').forEach(row=>row.querySelectorAll('button').forEach(b=>b.onclick=()=>{
  const v=b.classList.contains('right')?'right':'wrong';
  row.querySelectorAll('button').forEach(x=>x.classList.remove('on'));b.classList.add('on');
  post({line:row.dataset.line,value:v});
}));
const mt=document.getElementById('missedTimes'),mc=document.getElementById('missedCount');
const count=()=>{const n=mt.value.split('\\n').map(l=>l.trim()).filter(Boolean).reduce((n,l)=>n+Number((l.match(/[×x]\\s*(\\d+)$/i)||[])[1]||1),0);mc.textContent=n?n+' missed':'';};
mt.oninput=count;count();
const go=()=>{${next ? `location.href='/item/${next.id}'` : `location.href='/'`}};
document.getElementById('save').onclick=async()=>{
  await post({missed:document.getElementById('missed').value,missedTimes:mt.value,noTimes:document.getElementById('noTimes').checked,saved:true,unseen:false});
  go();
};
document.getElementById('unseen').onclick=async()=>{await post({unseen:true});go();};
const ag=document.getElementById('agree');if(ag)ag.onclick=async()=>{await fetch('/agree/'+id,{method:'POST'});go();};
</script>`)
}

function scorePage(items: Item[]) {
  const rows = contestants().map((f) => {
    let right = 0, wrong = 0, missed = 0, failed = 0, unjudged = 0
    for (const it of items) {
      const m = marks[it.id]
      if (it.failed[f]) failed++
      for (const l of it.lines.filter((l) => l.by.includes(f))) {
        const v = m?.lines[l.line]
        const n = l.times[f] ?? 1
        if (v === 'right') right += n
        else if (v === 'wrong') wrong += n
        else unjudged += n
      }
      // Right lines on the page this contestant didn't give, plus the times everyone missed.
      const others = it.lines.filter((l) => !l.by.includes(f) && m?.lines[l.line] === 'right').length
      if (!it.failed[f]) missed += others + countMissed(m?.missedTimes)
    }
    const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : '–')
    return `<tr><td>${labelOf(f)}</td><td>${right}</td><td>${wrong}</td><td>${missed}</td><td>${pct(right, right + wrong)}</td><td>${pct(right, right + missed)}</td><td>${failed}</td><td>${unjudged}</td></tr>`
  })
  const notSeen = items.filter(unseen).length
  return page('Score', `<div class="top"><a href="/">All pages</a><h1>Score${notSeen ? ` · ${notSeen} page${notSeen === 1 ? '' : 's'} you couldn’t see` : ''}</h1></div>
<table><tr><th></th><th>Right lines</th><th>Wrong lines</th><th>Missed times</th><th>Right of what it gave</th><th>Found of what's there</th><th>Pages it couldn’t get</th><th>Not judged yet</th></tr>${rows.join('')}</table>`)
}

const PORT = Number(process.env.JUDGE_PORT ?? 4317)
// A failure on one request answers it with the error; the server stays up.
async function handle(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? '/', 'http://x')
  const items = load()
  if (req.method === 'POST' && (url.pathname === '/agree-all' || url.pathname.startsWith('/agree/'))) {
    for (const it of items) if (url.pathname === '/agree-all' ? !done(it) : it.id === url.pathname.slice(7)) agree(it.id)
    save()
    res.end('ok')
    return
  }
  if (req.method === 'POST' && url.pathname.startsWith('/mark/')) {
    const id = url.pathname.slice(6)
    let body = ''
    for await (const c of req) body += c
    const b = JSON.parse(body)
    const m = (marks[id] ??= { lines: {}, missed: '' })
    if (b.line) m.lines[b.line] = b.value
    if ('missed' in b) m.missed = b.missed
    if ('missedTimes' in b) m.missedTimes = b.missedTimes
    if ('noTimes' in b) m.noTimes = b.noTimes
    if ('saved' in b) m.saved = b.saved
    if ('unseen' in b) m.unseen = b.unseen
    save()
    res.end('ok')
    return
  }
  if (url.pathname.startsWith('/shot/')) {
    const dir = path.join(itemsDir, path.basename(url.pathname.slice(6)))
    const file = shotOf(dir)
    if (!file) return void res.writeHead(404).end()
    res.setHeader('content-type', file.endsWith('.pdf') ? 'application/pdf' : file.endsWith('.png') ? 'image/png' : 'image/jpeg')
    res.end(readFileSync(path.join(dir, file)))
    return
  }
  res.setHeader('content-type', 'text/html; charset=utf-8')
  const itemId = url.pathname.startsWith('/item/') ? url.pathname.slice(6) : null
  // An id that isn't (or isn't yet) a page goes back to the list rather than stopping the server.
  if (itemId && !items.some((x) => x.id === itemId)) return void res.writeHead(302, { location: '/' }).end()
  if (itemId) res.end(itemPage(items, itemId))
  else if (url.pathname === '/score') res.end(scorePage(items))
  else res.end(listPage(items))
}
createServer((req, res) =>
  handle(req, res).catch((e) => {
    console.error(e)
    if (!res.headersSent) res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' })
    res.end(String(e))
  }),
).listen(PORT, () => console.log(`Judge at http://localhost:${PORT}`))
