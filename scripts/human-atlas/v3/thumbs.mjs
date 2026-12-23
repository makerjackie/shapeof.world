// Small pictures for the row of organs: node scripts/human-atlas/v3/thumbs.mjs <out folder>
import { execFileSync } from 'node:child_process'
import { readFileSync, mkdirSync } from 'node:fs'
import { load, D } from './lib.mjs'
import { shoot } from './view.mjs'
const REPO = new URL('../../..', import.meta.url).pathname, out = process.argv[2]; mkdirSync(out, { recursive: true })
const src = readFileSync(REPO + '/src/components/experiences/worlds/human-atlas/content.ts', 'utf8'), ids = /ORGANS = \[(.*?)\]/s.exec(src)[1].match(/\w+/g)
for (const id of ids) {
  const line = src.split('\n').find(l => l.startsWith(`  ${id}: {`)), from = JSON.parse(/from: (\[[^\]]*\])/.exec(line)[1].replace(/(^|[^\d])\./g, '$10.')), frame = /frame: \/(.*?)\/i,/.exec(line)?.[1]
  let l = load(`${D}/cache/ch-${id === 'kidneys' ? 'kidney' : id}.bin`); if (frame) l = l.filter(m => new RegExp(frame + '|vein|artery', 'i').test(m.name)); if (id === 'hand') l = l.filter(m => !/radius|ulna|flexor|extensor|abductor/i.test(m.name)); if (id === 'breast') l = l.filter(m => !/fatty/.test(m.name)); if (id === 'lungs') l = l.filter(m => !/pulmonary/.test(m.name)); if (id === 'heart') l = l.filter(m => !/vena cava/.test(m.name))
  const a = [9, 9, 9], b = [-9, -9, -9]; for (const m of l) for (let i = 0; i < m.pos.length; i++) { a[i % 3] = Math.min(a[i % 3], m.pos[i]); b[i % 3] = Math.max(b[i % 3], m.pos[i]) } const f = id === 'heart' ? [0, .1, 1] : from, n = Math.hypot(f[0], f[2]), w = ((b[0] - a[0]) * Math.abs(f[2]) + (b[2] - a[2]) * Math.abs(f[0])) / n, t = Math.max(b[1] - a[1], w) * (id === 'placenta' || id === 'pelvis' ? .98 : .9)
  await shoot(l.map(m => ({ ...m, color: m.tint ?? '#a4483c' })), [{ from: f, at: a.map((x, k) => (x + b[k]) / 2), tall: t, wide: t }], 'thumb.png', 288)
  execFileSync('python3', ['-c', 'import sys; from PIL import Image; Image.open("thumb.png").convert("RGB").resize((96, 96), Image.LANCZOS).save(sys.argv[1], quality=80)', `${out}/${id}.webp`]); console.log(id)
}
