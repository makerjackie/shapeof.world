/**
 * node scripts/webb-telescope/foil.mjs
 * Original, seamless folded-foil normal + cavity map. Requires cwebp.
 * Press a sequence of triangular ridges into the sheet. Preserve the sharp
 * fold and feather its ends, then take the periodic gradient just once.
 */
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
const n = 768, heights = new Float32Array(n * n)
let state = 47
const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
const index = (x, y) => (x + n) % n + n * ((y + n) % n)
function crease(x, y, angle, length, width, strength) {
  const c = Math.cos(angle), s = Math.sin(angle)
  const w = Math.ceil(Math.abs(c) * length + Math.abs(s) * width * 2)
  const h = Math.ceil(Math.abs(c) * width * 2 + Math.abs(s) * length)
  const asymmetry = random() - .5
  const curve = (random() - .5) * .43
  for (let i = -w; i <= w; i++) for (let j = -h; j <= h; j++) {
    const u = (i*c + j*s) / length
    if (Math.abs(u) >= 1) continue
    const radius = 1 - u*u
    const v = ((j*c - i*s) / width + curve * u*u) / (.19 + radius)
    const d = Math.abs(v) + v * asymmetry
    if (d >= 1) continue
    const a = (1 - d) ** 2 * (1 - .55 * d)
    heights[index(x+i,y+j)] += a * strength * radius * width
  }
}
for (const [count, length, width, strength] of [
  [225, 128, 36, .39], [940, 59, 18, .24], [2820, 33, 7, .21],
  [6100, 16, 4.2, .15], [6600, 7, 2.4, .12],
]) {
  for (let i = 0; i < count; i++) {
    const x = Math.floor(random()*n), y = Math.floor(random()*n)
    const phi = random() * Math.PI, size = (.32 + .94 * random()) * length
    const spread = (.25 + random()) * width
    const steepness = strength * (random() - .5) * 2
    crease(x, y, phi, size, spread, steepness)
    if (random() < .3) crease(x, y, phi + (random() - .5) * .5, size * .71, spread * .62, -steepness * .82)
  }
}
const pixels = Buffer.alloc(n * n * 3)
const encode = v => Math.round(Math.min(1,Math.max(0, .5 + .44 * v))*255)
for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
  const k = index(x, y)
  pixels[k*3] = encode((heights[index(x+1,y)] - heights[index(x-1,y)]) * .5)
  pixels[k*3+1] = encode((heights[index(x,y+1)] - heights[index(x,y-1)]) * .5)
  pixels[k*3+2] = encode(heights[k] * .133)
}
execFileSync('cwebp', ['-quiet','-sharp_yuv','-m','6','-q','90','-o',resolve(import.meta.dirname, '../../src/components/experiences/worlds/webb-telescope/art/foil-normal.webp'),'--','-'], {
  input: Buffer.concat([Buffer.from('P6\n'+n+' '+n+'\n255\n'), pixels]),
})
