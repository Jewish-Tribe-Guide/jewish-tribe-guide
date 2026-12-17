// A watch trial's third step: the judging page.
//
//   npx tsx scripts/trial/judge.mts <trial-name> [round]
//
// Opens http://localhost:4317. Each page is the shul's page as it was
// saved (a screenshot, and a link to it live) beside every line any
// contestant read off it, each line once and with no name on it, so the
// judge marks what's true, not whose it is. Right or Wrong per line, and
// what everyone missed in words. Marks go to trials/<name>/marks.json as
// they're made; /score adds them up per contestant.
//
// Round "usual" (the default) shows the usual weekly times only; round
// "week" this week's dated ones.

import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import path from 'node:path'

const name = process.argv[2]
const round = (process.argv[3] ?? 'usual') as 'usual' | 'week'
if (!name) {
  console.error('Usage: npx tsx scripts/trial/judge.mts <trial-name> [usual|week]')
  process.exit(1)
}
const root = path.resolve('trials', name)
const itemsDir = path.join(root, 'items')
const marksFile = path.join(root, `marks-${round}.json`)
const FETCHERS = ['ours', 'jina', 'firecrawl'] as const
const LABEL: Record<string, string> = { ours: 'Ours', jina: 'Jina', firecrawl: 'Firecrawl' }

type Marks = Record<string, { lines: Record<string, 'right' | 'wrong'>; missed: string; noTimes?: boolean }>
const marks: Marks = existsSync(marksFile) ? JSON.parse(readFileSync(marksFile, 'utf8')) : {}
const save = () => writeFileSync(marksFile, JSON.stringify(marks, null, 1))

// A dated line names a month: "Mincha Sun Dec 20 4:25 PM".
const DATED = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d/
const inRound = (line: string) => (round === 'week' ? DATED.test(line) : !DATED.test(line))

type Item = { id: string; shul: string; url: string; lines: { line: string; by: string[] }[]; failed: Record<string, string>; shot: string | null }

/** Ours, unless it came out blank (a site that turned our browser away):
 *  then Firecrawl's, taken a little later by shots.mts. */
function shotOf(dir: string): string | null {
  const ours = path.join(dir, 'shot.jpg')
  if (existsSync(ours) && statSync(ours).size > 12_000) return 'shot.jpg'
  return existsSync(path.join(dir, 'shot-firecrawl.png')) ? 'shot-firecrawl.png' : null
}
function load(): Item[] {
  return readdirSync(itemsDir).sort().map((id) => {
    const dir = path.join(itemsDir, id)
    const meta = JSON.parse(readFileSync(path.join(dir, 'meta.json'), 'utf8'))
    const by = new Map<string, string[]>()
    const failed: Record<string, string> = {}
    for (const f of FETCHERS) {
      const file = path.join(dir, `read-${f}.json`)
      if (!existsSync(file)) continue
      const r = JSON.parse(readFileSync(file, 'utf8'))
      if (r.fetchFailed) failed[f] = 'couldn’t get the page'
      else if (r.readFailed) failed[f] = 'reader failed'
      for (const line of (r.read ?? []) as string[]) if (inRound(line)) by.set(line, [...(by.get(line) ?? []), f])
    }
    const lines = [...by].map(([line, b]) => ({ line, by: b }))
    return { id, shul: meta.shul, url: meta.url, lines, failed, shot: shotOf(dir) }
  })
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

function done(item: Item) {
  const m = marks[item.id]
  if (!m) return false
  return item.lines.every((l) => m.lines[l.line]) && (m.missed !== undefined)
}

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
button.on.wrong{background:#c62828;color:#fff;border-color:#c62828}
textarea{width:100%;box-sizing:border-box;min-height:90px;font:inherit;border-radius:10px;border:1px solid #ccc;padding:8px}
.muted{color:#6e6e73;font-size:13px}
.list a{display:block;padding:8px 18px;background:#fff;border-bottom:1px solid #eee;text-decoration:none;color:inherit}
.list a.done{color:#6e6e73}
table{border-collapse:collapse;background:#fff;margin:18px}td,th{padding:8px 14px;border-bottom:1px solid #eee;text-align:left}
</style></head><body>${body}</body></html>`

function listPage(items: Item[]) {
  const n = items.filter(done).length
  return page('Trial', `<div class="top"><h1>${esc(name)} · ${round === 'usual' ? 'usual weekly times' : 'this week'} · ${n} of ${items.length} judged</h1><a href="/score">Score</a></div><div class="list">${items
    .map((it) => `<a class="${done(it) ? 'done' : ''}" href="/item/${it.id}">${done(it) ? '✓ ' : ''}${esc(it.shul)} <span class="muted">${esc(it.url.replace(/^https?:\/\/(www\.)?/, ''))} · ${it.lines.length} lines</span></a>`)
    .join('')}</div>`)
}

function itemPage(items: Item[], id: string) {
  const i = items.findIndex((x) => x.id === id)
  const it = items[i]
  const m = marks[id] ?? { lines: {}, missed: '' }
  const next = items.slice(i + 1).find((x) => !done(x)) ?? items.find((x) => !done(x) && x.id !== id)
  const lines = it.lines.length
    ? it.lines.map((l) => {
        const v = m.lines[l.line]
        return `<div class="line" data-line="${esc(l.line)}"><span>${esc(l.line)}</span><button class="right ${v === 'right' ? 'on' : ''}">Right</button><button class="wrong ${v === 'wrong' ? 'on' : ''}">Wrong</button></div>`
      }).join('')
    : `<p class="muted">No one read any ${round === 'usual' ? 'usual weekly times' : 'dated times'} off this page.</p>`
  return page(it.shul, `<div class="top"><a href="/">All pages</a><h1>${esc(it.shul)} <span class="muted">${i + 1} of ${items.length}</span></h1><a href="${esc(it.url)}" target="_blank">Open the page live</a>${next ? `<a href="/item/${next.id}">Next ›</a>` : ''}</div>
<div class="wrap"><div class="shot">${it.shot ? `${it.shot === 'shot.jpg' ? '' : '<p class="muted" style="padding:8px 18px">The site turned our browser away, so this picture is Firecrawl’s, taken a few minutes after the rest.</p>'}<img src="/shot/${it.id}">` : '<p class="muted" style="padding:18px">No screenshot: open the page live.</p>'}</div>
<div class="side"><p class="muted">Saved ${esc(it.url)}. Mark each line as the page says it, as it was when saved.</p>${lines}
<h3>What did they all miss?</h3><textarea id="missed" placeholder="A minyan on the page that isn't above, e.g. Maariv Sun–Thu 8:00 PM. Leave empty if nothing.">${esc(m.missed ?? '')}</textarea>
<p><label><input type="checkbox" id="noTimes" ${m.noTimes ? 'checked' : ''}> This page gives no ${round === 'usual' ? 'usual weekly times' : 'times for this week'}</label></p>
<p><button id="save">${next ? 'Save and next' : 'Save'}</button> <span class="muted" id="saved"></span></p></div></div>
<script>
const id=${JSON.stringify(id)};
const post=(body)=>fetch('/mark/'+id,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
document.querySelectorAll('.line').forEach(row=>row.querySelectorAll('button').forEach(b=>b.onclick=()=>{
  const v=b.classList.contains('right')?'right':'wrong';
  row.querySelectorAll('button').forEach(x=>x.classList.remove('on'));b.classList.add('on');
  post({line:row.dataset.line,value:v});
}));
document.getElementById('save').onclick=async()=>{
  await post({missed:document.getElementById('missed').value,noTimes:document.getElementById('noTimes').checked});
  ${next ? `location.href='/item/${next.id}'` : `document.getElementById('saved').textContent='Saved'`};
};
</script>`)
}

function scorePage(items: Item[]) {
  const rows = FETCHERS.map((f) => {
    let right = 0, wrong = 0, missedPages = 0, failed = 0, unjudged = 0
    for (const it of items) {
      const m = marks[it.id]
      if (it.failed[f]) failed++
      for (const l of it.lines.filter((l) => l.by.includes(f))) {
        const v = m?.lines[l.line]
        if (v === 'right') right++
        else if (v === 'wrong') wrong++
        else unjudged++
      }
      // Right lines on the page this contestant didn't give, plus what everyone missed.
      const others = it.lines.filter((l) => !l.by.includes(f) && m?.lines[l.line] === 'right').length
      if (!it.failed[f] && (others || m?.missed?.trim())) missedPages++
    }
    return `<tr><td>${LABEL[f]}</td><td>${right}</td><td>${wrong}</td><td>${missedPages}</td><td>${failed}</td><td>${unjudged}</td></tr>`
  })
  return page('Score', `<div class="top"><a href="/">All pages</a><h1>Score · ${round === 'usual' ? 'usual weekly times' : 'this week'}</h1></div>
<table><tr><th></th><th>Right lines</th><th>Wrong lines</th><th>Pages with something missed</th><th>Pages it couldn’t get</th><th>Not judged yet</th></tr>${rows.join('')}</table>`)
}

const PORT = 4317
createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://x')
  const items = load()
  if (req.method === 'POST' && url.pathname.startsWith('/mark/')) {
    const id = url.pathname.slice(6)
    let body = ''
    for await (const c of req) body += c
    const b = JSON.parse(body)
    const m = (marks[id] ??= { lines: {}, missed: '' })
    if (b.line) m.lines[b.line] = b.value
    if ('missed' in b) m.missed = b.missed
    if ('noTimes' in b) m.noTimes = b.noTimes
    save()
    res.end('ok')
    return
  }
  if (url.pathname.startsWith('/shot/')) {
    const dir = path.join(itemsDir, path.basename(url.pathname.slice(6)))
    const file = shotOf(dir)
    if (!file) return void res.writeHead(404).end()
    res.setHeader('content-type', file.endsWith('.png') ? 'image/png' : 'image/jpeg')
    res.end(readFileSync(path.join(dir, file)))
    return
  }
  res.setHeader('content-type', 'text/html; charset=utf-8')
  if (url.pathname.startsWith('/item/')) res.end(itemPage(items, url.pathname.slice(6)))
  else if (url.pathname === '/score') res.end(scorePage(items))
  else res.end(listPage(items))
}).listen(PORT, () => console.log(`Judge at http://localhost:${PORT}`))
