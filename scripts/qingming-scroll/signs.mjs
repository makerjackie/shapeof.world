/** Draws the sheet of shop signs. The words are those legible in the painting; the typeface is LXGW WenKai TC (SIL OFL 1.1). */
import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
const home = new URL('../../src/components/experiences/worlds/qingming-scroll/', import.meta.url).pathname, out = process.argv[2] ?? home + 'signs.webp', ts = process.argv[3] ?? home + 'sign-sheet.ts'
const W = 1024, H = 640
// id, x, y, w, h, words (columns from right to left, split by |), style
const cells = [
  ['jiaodian', 0, 0, 130, 230, '十千|腳店', 'box'], ['meilu', 130, 0, 130, 230, '天之|美祿', 'box'], ['zhengdian', 260, 0, 130, 230, '正店', 'box'], ['yinzi', 390, 0, 80, 200, '飲子', 'slip'], ['xiangyin', 470, 0, 80, 200, '香飲子', 'slip'],
  ['xinjiu', 550, 0, 150, 300, '新酒', 'flag'], ['xiaojiu', 700, 0, 150, 300, '小酒', 'flag'], ['sunyang', 850, 0, 90, 300, '孫羊店', 'cloth'], ['jie', 940, 0, 84, 84, '解', 'slip'], ['xiang', 940, 84, 84, 84, '香', 'slip'],
  ['shenke', 0, 230, 80, 170, '神課', 'slip'], ['kanming', 80, 230, 80, 170, '看命', 'slip'], ['jueyi', 160, 230, 80, 170, '決疑', 'slip'],
  ['liujia', 240, 230, 80, 400, '劉家上色沉檀楝香', 'slip'], ['wangyuanwai', 320, 230, 80, 400, '久住王員外家', 'slip'], ['yangjia', 400, 230, 80, 330, '楊家應症', 'slip'], ['jixiang', 480, 300, 80, 330, '治酒所傷真方集香丸', 'slip'],
  ['zhao', 560, 310, 460, 100, '趙太丞家', 'board'], ['wangjia', 560, 420, 460, 100, '王家羅錦匹帛鋪', 'board'], ['lizhang', 560, 530, 460, 100, '孫羊店', 'board'],
]
const browser = await chromium.launch({ channel: 'chrome' }), page = await browser.newPage({ viewport: { width: W, height: H } })
const words = [...new Set(cells.map(c => c[5]).join(''))].join('')
await page.setContent(`<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=LXGW+WenKai+TC:wght@700&text=${encodeURIComponent(words)}"><style>body{margin:0;font-family:'LXGW WenKai TC'}</style><canvas width=${W} height=${H}></canvas><p>${words}</p>`, { waitUntil: 'networkidle' })
await page.evaluate(() => document.fonts.ready)
const loaded = await page.evaluate(() => document.fonts.check("700 40px 'LXGW WenKai TC'", '腳')); if (!loaded) throw new Error('font did not load')
const png = await page.evaluate(({ cells }) => {
  const c = document.querySelector('canvas').getContext('2d'); c.textAlign = 'center'; c.textBaseline = 'middle'
  for (const [, x, y, w, h, text, style] of cells) {
    const p = 5, dark = '#2a2019'
    if (style === 'flag') { c.fillStyle = '#3d4b52'; c.fillRect(x + p, y + p, w - 2 * p, h - 2 * p); c.fillStyle = '#e9dab2'; c.fillRect(x + w * .33, y + p, w * .34, h - 2 * p) }
    else { c.fillStyle = style === 'cloth' ? '#ead9ae' : '#eddfb8'; c.fillRect(x + p, y + p, w - 2 * p, h - 2 * p); c.strokeStyle = '#6a4a30'; c.lineWidth = style === 'cloth' ? 0 : 5; if (style !== 'cloth') c.strokeRect(x + p + 3, y + p + 3, w - 2 * p - 6, h - 2 * p - 6) }
    c.fillStyle = dark; const font = s => c.font = `700 ${s}px 'LXGW WenKai TC'`
    if (style === 'board') { const list = [...text].reverse(), s = Math.min(h * .74, (w - 40) / list.length * .92); font(s); list.forEach((ch, i) => c.fillText(ch, x + 20 + (i + .5) * (w - 40) / list.length, y + h / 2)); continue }
    const cols = style === 'flag' ? [text] : text.split('|'), cw = (w - 2 * p) / cols.length
    cols.forEach((col, k) => { const cx = style === 'flag' ? x + w / 2 : x + w - p - (k + .5) * cw, n = col.length, s = Math.min(cw * (style === 'flag' ? .3 : .84), (h - 2 * p - 16) / n * .96); font(s); [...col].forEach((ch, i) => c.fillText(ch, cx, y + p + 8 + (i + .5) * (h - 2 * p - 16) / n)) })
  }
  return document.querySelector('canvas').toDataURL('image/png').split(',')[1]
}, { cells })
await browser.close()
writeFileSync(out.replace(/webp$/, 'png'), Buffer.from(png, 'base64')); spawnSync('magick', [out.replace(/webp$/, 'png'), '-quality', '82', out], { stdio: 'inherit' })
const u = v => Math.round(v * 1e4) / 1e4
writeFileSync(ts, `/** Made by scripts/qingming-scroll/signs.mjs. Left, bottom, right, top of each sign on the sheet. */\nexport const SHEET = {\n${cells.map(([id, x, y, w, h]) => `  ${id}: [${u((x + 6) / W)}, ${u(1 - (y + h - 6) / H)}, ${u((x + w - 6) / W)}, ${u(1 - (y + 6) / H)}],`).join('\n')}\n} as const satisfies Record<string, readonly [number, number, number, number]>\n`)
