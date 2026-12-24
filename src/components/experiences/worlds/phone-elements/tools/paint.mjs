// node paint.mjs <repo> <folder with layout.json and shade-*.png> <out.webp>: draws the one picture that every painted face of the phone looks at.
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
const [repo, dir, out, quality = '82'] = process.argv.slice(2), { chromium } = createRequire(`${repo}/package.json`)('playwright')
const layout = JSON.parse(readFileSync(`${dir}/layout.json`, 'utf8')), shade = Object.fromEntries(['board', 'boardback', 'sub', 'plate'].map(n => [n, `data:image/png;base64,${readFileSync(`${dir}/shade-${n}.png`).toString('base64')}`]))
const browser = await chromium.launch({ channel: 'chrome' }), page = await browser.newPage()
const url = await page.evaluate(async ({ layout, shade }) => {
  const c = document.createElement('canvas'); c.width = c.height = 2048; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 2048, 2048)
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, R = layout.rects, pick = a => a[Math.floor(rnd() * a.length)]
  const within = (name, draw) => { const [x, y, w, h] = R[name]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); draw(w, h); g.restore() }
  const text = (s, x, y, size, fill, weight = 500, align = 'left', family = 'Menlo, monospace') => { g.fillStyle = fill; g.font = `${weight} ${size}px ${family}`; g.textAlign = align; g.fillText(s, x, y) }
  const image = src => new Promise(done => { const i = new Image(); i.onload = () => done(i); i.src = src })
  const dark = async (name, w, h, ref) => { const i = await image(shade[name]), t = document.createElement('canvas'); t.width = i.width; t.height = i.height; const q = t.getContext('2d'); q.drawImage(i, 0, 0); const d = q.getImageData(0, 0, t.width, t.height), all = []; for (let k = 0; k < d.data.length; k += 4) all.push(d.data[k]); const top = ref ?? 78; for (let k = 0; k < d.data.length; k += 4) { const v = Math.min(255, Math.pow(d.data[k] / top, .9) * 255); d.data[k] = d.data[k + 1] = d.data[k + 2] = v; d.data[k + 3] = 255 } q.putImageData(d, 0, 0); g.globalCompositeOperation = 'multiply'; g.drawImage(t, 0, 0, w, h); g.globalCompositeOperation = 'source-over' }
  const GOLD = '#f7bf55', TRACE = '#2f9a70', MASK = '#125a43', MASK2 = '#18694f'
  function wires(w, h, count, spread) { // bundles of parallel lines that turn at 45 degrees
    g.lineCap = g.lineJoin = 'round'
    for (let i = 0; i < count; i++) {
      const n = 3 + Math.floor(rnd() * 11), gap = 5 + rnd() * 2, dir = Math.floor(rnd() * 4) * Math.PI / 2; let x = rnd() * w, y = rnd() * h; const legs = []; let a = dir
      for (let k = 0; k < 4; k++) { legs.push([a, spread * (.25 + rnd())]); a += pick([-1, 1]) * Math.PI / 4 }
      for (let j = 0; j < n; j++) {
        const o = (j - n / 2) * gap; g.strokeStyle = i % 3 ? TRACE : MASK2; g.lineWidth = i % 3 ? 2 : 3; g.beginPath(); let px = x - Math.sin(dir) * o, py = y + Math.cos(dir) * o; g.moveTo(px, py); const from = [px, py]
        legs.forEach(([t, l], k) => { const next = legs[k + 1], turn = next ? Math.tan((next[0] - t) / 2) * -o : 0; const len = Math.max(4, l + turn + (k ? Math.tan((t - legs[k - 1][0]) / 2) * -o : 0)); px += Math.cos(t) * len; py += Math.sin(t) * len; g.lineTo(px, py) }); g.stroke()
        for (const [vx, vy] of [from, [px, py]]) if (j % 2 === 0) via(vx, vy, 3.6)
      }
    }
  }
  const via = (x, y, r) => { g.fillStyle = GOLD; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = '#072119'; g.beginPath(); g.arc(x, y, r * .42, 0, 7); g.fill() }
  async function board(name, side, px) {
    const [, , w, h] = R[name]; g.save(); g.beginPath(); g.rect(R[name][0], R[name][1], w, h); g.clip(); g.translate(R[name][0], R[name][1]); g.fillStyle = MASK; g.fillRect(0, 0, w, h)
    const at = (x, y) => [side > 0 ? (x + 3.25) * px : (3.25 - x) * px, (7.05 - y) * px]
    for (let i = 0; i < 40; i++) { g.fillStyle = rnd() < .5 ? MASK2 : '#0e4c39'; g.fillRect(rnd() * w, rnd() * h, 60 + rnd() * 240, 40 + rnd() * 160) }
    wires(w, h, 60, 120 * px / 200); for (let i = 0; i < 420; i++) via(rnd() * w, rnd() * h, 2 + rnd() * 1.6)
    for (const [x, y, a, b, kind, s] of layout.pads) if (s === side) {
      const [cx, cy] = at(x, y); if (kind === 'c' || kind === 'r') { const t = kind === 'c', e = 5 * px / 200; g.fillStyle = MASK2; g.fillRect(cx - a * px / 2 - e, cy - b * px / 2 - e, a * px + e * 2, b * px + e * 2); g.fillStyle = GOLD; for (const q of [-1, 1]) { const m = (t ? a : b) * px; t ? g.fillRect(cx + q * m * .4 - m * .16, cy - b * px / 2 - 2, m * .32, b * px + 4) : g.fillRect(cx - a * px / 2 - 2, cy + q * m * .4 - m * .16, a * px + 4, m * .32) } }
      else { g.strokeStyle = '#e8ead9'; g.lineWidth = 1.6; g.strokeRect(cx - a * px / 2 - 6, cy - b * px / 2 - 6, a * px + 12, b * px + 12); g.fillStyle = '#e8ead9'; g.beginPath(); g.arc(cx - a * px / 2 - 12, cy - b * px / 2 - 2, 3, 0, 7); g.fill() }
    }
    for (const [x, y] of layout.holes) { const [cx, cy] = at(x, y); g.fillStyle = GOLD; g.beginPath(); g.arc(cx, cy, .165 * px, 0, 7); g.fill() }
    g.strokeStyle = GOLD; g.lineWidth = 7; g.beginPath(); layout.outline.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](...at(x, y))); g.closePath(); g.setLineDash([26, 9]); g.stroke(); g.setLineDash([])
    for (let i = 0; i < 60; i++) { const s = 11 * px / 200; text(pick(['C', 'R', 'L', 'U', 'TP']) + (100 + Math.floor(rnd() * 800)), rnd() * w, rnd() * h, s, '#cfd6c4', 500) }
    await dark(name, w, h); g.restore()
  }
  await board('board', 1, 200); await board('boardback', -1, 150)
  { const [X, Y, w, h] = R.sub; g.save(); g.beginPath(); g.rect(X, Y, w, h); g.clip(); g.translate(X, Y); g.fillStyle = MASK; g.fillRect(0, 0, w, h); wires(w, h, 16, 70); for (let i = 0; i < 90; i++) via(rnd() * w, rnd() * h, 2.6); g.fillStyle = GOLD; for (const [x, y] of [[-.68, -4.7], [.98, -4.7]]) { g.beginPath(); g.arc((x + .85) * 200, (-4.5 - y) * 200, 34, 0, 7); g.fill() } g.fillRect(20, h - 60, 70, 40); g.fillRect(w - 90, h - 60, 70, 40); await dark('sub', w, h); g.restore() }
  within('battery', (w, h) => {
    g.fillStyle = '#23262c'; g.fillRect(0, 0, w, h); g.fillStyle = '#2b2f37'; g.fillRect(34, 34, w - 68, h - 68); g.strokeStyle = '#4b515c'; g.lineWidth = 2; g.strokeRect(34, 34, w - 68, h - 68)
    text('Li', 70, 250, 190, '#f2efe6', 700, 'left', 'Helvetica Neue, Arial'); text('3', 76, 92, 40, '#f2efe6', 600, 'left', 'Helvetica Neue, Arial'); text('Co', 330, 250, 190, '#6fa3e8', 700, 'left', 'Helvetica Neue, Arial'); text('27', 338, 92, 40, '#6fa3e8', 600, 'left', 'Helvetica Neue, Arial')
    text('Li-ion Polymer Battery', 72, 330, 34, '#d6d3c9', 600, 'left', 'Helvetica Neue, Arial'); text('3.87 V  =  12.6 Wh  ·  LiCoO₂ / C', 72, 376, 26, '#a9a79f', 500, 'left', 'Helvetica Neue, Arial')
    ;['Do not bend, pierce, heat or swallow.', 'Contains about 9 g of cobalt and 1 g of lithium.', 'Not trash: hand it in, it can be used again.'].forEach((s, i) => text(s, 72, 446 + i * 34, 21, '#8d8c86', 500, 'left', 'Helvetica Neue, Arial'))
    let x = 72; while (x < 420) { const b = 2 + Math.floor(rnd() * 3) * 2; g.fillStyle = '#d9d7ce'; g.fillRect(x, 590, b, 84); x += b + 2 + Math.floor(rnd() * 3) * 2 } text('ROCK 2 PHONE 0040 KG', 72, 706, 22, '#a9a79f')
    g.strokeStyle = '#d9d7ce'; g.lineWidth = 4; g.strokeRect(w - 190, 580, 110, 110); g.beginPath(); g.moveTo(w - 196, 574); g.lineTo(w - 74, 696); g.stroke(); g.beginPath(); g.moveTo(w - 168, 612); g.lineTo(w - 102, 612); g.lineTo(w - 110, 676); g.lineTo(w - 160, 676); g.closePath(); g.stroke()
    g.fillStyle = '#d9a441'; g.fillRect(w - 58, 34, 24, h - 68)
  })
  { const [X, Y, w, h] = R.plate; g.save(); g.beginPath(); g.rect(X, Y, w, h); g.clip(); g.translate(X, Y); g.fillStyle = '#a6acb3'; g.fillRect(0, 0, w, h); for (let i = 0; i < 5000; i++) { g.fillStyle = rnd() < .5 ? '#ffffff0a' : '#0000000a'; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2) } g.fillStyle = '#b98a5e'; const r = (x, y, a, b, q) => { g.beginPath(); g.roundRect(x, y, a, b, q); g.fill() }; r(96, 236, 144, 260, 8); g.fillStyle = '#22242a'; r(34, 560, 110, 70, 6); r(206, 610, 96, 60, 6); g.fillStyle = '#d8d2c4'; r(150, 250, 36, 36, 3); await dark('plate', w, h); g.restore() }
  within('oled', (w, h) => { g.fillStyle = '#b4724a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { g.fillStyle = rnd() < .5 ? '#ffffff0c' : '#0000000e'; g.fillRect(0, rnd() * h, w, 1.5) } g.fillStyle = '#1c1c20'; g.beginPath(); g.roundRect(22, 60, w - 44, h - 210, 14); g.fill(); text('49 In   77 Ir', w / 2, h - 96, 24, '#3a2014', 700, 'center') })
  within('flex', (w, h) => { g.fillStyle = '#c9c4bc'; g.fillRect(0, 0, w, h); for (let x = 10; x < w - 8; x += 9) { g.fillStyle = '#ffffff'; g.fillRect(x, 0, 5, h) } g.fillStyle = '#8d867c'; g.fillRect(0, 0, 5, h); g.fillRect(w - 5, 0, 5, h) })
  const LINES = { soc: ['14 Si', 'BRAIN', 'MADE OF SAND', '28.085'], flash: ['14 Si', 'MEMORY 256G'], ram: ['14 Si', 'MEMORY 12G'], pmic: ['PWR', '14 Si'], pmic2: ['PWR'], modem: ['MODEM', '14 Si'], pa1: ['31 Ga', '33 As'], pa2: ['31 Ga', '33 As'], audio: ['AUDIO'], charge: ['CHG'], nfc: ['NFC'], sense: ['SENSE'], sec: ['SAFE'], rf1: ['RF 1'], rf2: ['RF 2'], wifi: ['WI-FI'], gps: ['GPS'], motorlid: ['60 Nd', '74 W'] }
  for (const { name, kind } of layout.labels) within(name, (w, h) => {
    const metal = kind === 'can' || kind === 'motor'; g.fillStyle = metal ? '#cbc9c3' : kind === 'conn' ? '#0c0c0e' : '#17181b'; g.fillRect(0, 0, w, h); if (kind === 'conn') return
    for (let i = 0; i < w * h / 26; i++) { g.fillStyle = rnd() < .5 ? '#ffffff0b' : '#00000018'; g.fillRect(rnd() * w, rnd() * h, metal ? 9 : 1.6, metal ? 1 : 1.6) }
    const ink = metal ? '#4a4a48' : '#a3a49f', ls = LINES[name] ?? [], big = Math.min(w / 4.6, h / (ls.length + 1.2)); ls.forEach((s, i) => text(s, w * .12, h * .16 + big * (i + .75), i ? big * .52 : big, ink, 600, 'left', 'Helvetica Neue, Arial'))
    if (!metal) { g.fillStyle = '#5c5d5b'; g.beginPath(); g.arc(w - big * .5, h - big * .5, big * .17, 0, 7); g.fill() }
  })
  return c.toDataURL('image/png')
}, { layout, shade })
await browser.close(); writeFileSync(`${dir}/atlas.png`, Buffer.from(url.split(',')[1], 'base64'))
execFileSync('cwebp', ['-quiet', '-m', '6', '-sharp_yuv', '-q', quality, `${dir}/atlas.png`, '-o', out]); console.log('atlas', readFileSync(out).length)
