import * as T from 'three'
import { random } from './noise'

/** Leaves drawn once into one picture: a needle twig on the left, a feather-shaped frond in the middle, a leafy twig on the right. */
export function leafAtlas() {
  const W = 1024, H = 512, canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H
  const c = canvas.getContext('2d')!, r = random(3); c.lineCap = 'round'
  const line = (x: number, y: number, X: number, Y: number, w: number, l: number) => { c.strokeStyle = `rgb(${l * .82},${l},${l * .74})`; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.lineTo(X, Y); c.stroke() }
  // needles, stem from the bottom up
  const twig = (x: number, y: number, a: number, len: number, w: number, depth: number) => {
    const X = x + Math.sin(a) * len, Y = y - Math.cos(a) * len; line(x, y, X, Y, w, 90)
    for (let t = .04; t < 1; t += depth ? .028 : .012) { const px = x + (X - x) * t, py = y + (Y - y) * t; for (const s of [-1, 1]) { const b = a + s * (.75 + r() * .5), l = (depth ? 22 : 15) * (1.1 - t * .55) * (.7 + r() * .6); line(px, py, px + Math.sin(b) * l, py - Math.cos(b) * l, 2.3, 120 + r() * 120) } }
    if (depth) for (let t = .1; t < .95; t += .085) for (const s of [-1, 1]) twig(x + (X - x) * t, y + (Y - y) * t, a + s * (.72 + r() * .3), len * (.40 - t * .26) * (.8 + r() * .4), 2.4, depth - 1)
  }
  twig(170, 506, 0, 480, 6, 1)
  // frond
  line(512, 508, 512, 14, 7, 105)
  for (let t = 0; t < 1; t += .021) { const y = 500 - t * 486, l = 150 * Math.sin(Math.PI * (.10 + .90 * t) ** .75) * (.9 + r() * .15) + 4; for (const s of [-1, 1]) { const g = 135 + r() * 110; c.fillStyle = `rgb(${g * .82},${g},${g * .7})`; c.beginPath(); c.moveTo(512, y); c.quadraticCurveTo(512 + s * l * .5, y - 24, 512 + s * l, y - 30); c.quadraticCurveTo(512 + s * l * .5, y - 2, 512, y + 7); c.fill() } }
  // broad leaves
  for (let i = 0; i < 190; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 150, x = 853 + Math.cos(a) * d, y = 250 + Math.sin(a) * d * 1.5, g = 95 + r() * 150, s = 13 + r() * 13; c.save(); c.translate(x, y); c.rotate(r() * 6.28); c.fillStyle = `rgb(${g * .84},${g},${g * .66})`; c.beginPath(); c.ellipse(0, 0, s, s * .42, 0, 0, 6.29); c.fill(); c.restore() }
  const map = new T.CanvasTexture(canvas); map.anisotropy = 4; map.generateMipmaps = true; map.minFilter = T.LinearMipmapLinearFilter
  return map
}
type Builder = { at: number[]; uv: number[]; kind: number[]; index: number[] }
/** One leaf card, bent over its length; `kind` is 0 for wood, otherwise a random number that decides when it drops. */
function card(b: Builder, root: T.Vector3, way: T.Vector3, side: T.Vector3, length: number, width: number, droop: number, zone: number, drop: number, parts = 1) {
  const u0 = zone / 3 + .004, u1 = (zone + 1) / 3 - .004, first = b.at.length / 3
  for (let i = 0; i <= parts; i++) { const t = i / parts, p = root.clone().addScaledVector(way, length * t); p.y -= droop * length * t * t; for (const s of [-1, 1]) { const q = p.clone().addScaledVector(side, s * width / 2); b.at.push(q.x, q.y, q.z); b.uv.push(s < 0 ? u0 : u1, t); b.kind.push(drop) } }
  for (let i = 0; i < parts; i++) { const k = first + i * 2; b.index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) }
}
function trunk(b: Builder, height: number, wide: number, top = .12, bend = 0) {
  const n = 7, rows = 5, first = b.at.length / 3
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= n; i++) { const t = j / rows, a = i / n * 6.2832, w = wide * (1 - t * (1 - top)) * (j ? 1 : 1.5); b.at.push(Math.cos(a) * w + bend * t * t, t * height, Math.sin(a) * w); b.uv.push(.01 + i / n * .02, t); b.kind.push(0) }
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const k = first + j * (n + 1) + i; b.index.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2) }
}
const finish = (b: Builder) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(b.at, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(b.uv, 2)); g.setAttribute('kind', new T.Float32BufferAttribute(b.kind, 1)); g.setIndex(b.index); g.computeVertexNormals(); return g }
const begin = (): Builder => ({ at: [], uv: [], kind: [], index: [] })
/** Heights of 1; scaled when planted. */
export function conifer(seed: number, thin = 1) {
  const b = begin(), r = random(seed); trunk(b, 1, .014)
  for (let y = .16 + r() * .06; y < .97; y += .034 + r() * .012) {
    const reach = (.23 * (1 - y) ** .8 + .018) * thin * (.8 + r() * .4), n = 4 + Math.floor(r() * 2), a0 = r() * 6.28
    for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.283 + r() * .5, way = new T.Vector3(Math.cos(a), .18 + r() * .22, Math.sin(a)).normalize(), side = new T.Vector3(-Math.sin(a), (r() - .5) * .7, Math.cos(a)).normalize(); card(b, new T.Vector3(0, y, 0), way, side, reach * 1.2, reach * .92, .42, 0, .05 + r() * .95, 2) }
  }
  return finish(b)
}
export function palm(seed: number) {
  const b = begin(), r = random(seed), bend = (r() - .5) * .3; trunk(b, .72, .0165, .72, bend)
  for (let i = 0; i < 26; i++) { const a = i * 2.4, up = 1.05 - i * .05, way = new T.Vector3(Math.cos(a), up, Math.sin(a)).normalize(); card(b, new T.Vector3(bend, .71, 0), way, new T.Vector3(-Math.sin(a), 0, Math.cos(a)), .46 + r() * .1, .19, .55 + r() * .3, 1, .05 + r() * .95, 5) }
  return finish(b)
}
export function broadleaf(seed: number) {
  const b = begin(), r = random(seed); trunk(b, .8, .022, .3)
  for (let i = 0; i < 64; i++) { const a = r() * 6.28, y = .34 + r() * .62, d = .30 * Math.sqrt(Math.max(0, 1 - ((y - .62) / .4) ** 2)) * Math.sqrt(r()), way = new T.Vector3(r() - .5, .3 + r(), r() - .5).normalize(), side = new T.Vector3(r() - .5, (r() - .5) * .5, r() - .5).normalize(); card(b, new T.Vector3(Math.cos(a) * d, y - .1, Math.sin(a) * d), way, side, .25, .24, .1, 2, .05 + r() * .95) }
  return finish(b)
}
export function fern(seed: number) {
  const b = begin(), r = random(seed)
  for (let i = 0; i < 11; i++) { const a = i * 2.4 + r(), up = .55 + r() * .9, way = new T.Vector3(Math.cos(a), up, Math.sin(a)).normalize(); card(b, new T.Vector3(), way, new T.Vector3(-Math.sin(a), 0, Math.cos(a)), .9 + r() * .5, .36, .5 + r() * .25, 1, .05 + r() * .95, 5) }
  return finish(b)
}
