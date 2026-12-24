// Makes art/steps.webp: what the network of 8,707 numbers paints after four numbers of steps, for browsers that cannot run it.
//   magick art/girl.webp -resize 189x224! -depth 8 rgb:girl.rgb && node steps.mjs ../art/net.wasm girl.rgb steps.rgba 6 24 120 3000
//   magick -size 189x896 -depth 8 rgba:steps.rgba -crop 189x224 +repage -alpha off miff:- | magick montage - -tile 2x2 -geometry +3+3 -background '#020306' -quality 82 ../art/steps.webp
import { readFileSync, writeFileSync } from 'node:fs'
const [wasm, raw, out, ...at] = process.argv.slice(2), marks = at.map(Number), W = 189, H = 224, rgb = readFileSync(raw), e = (await WebAssembly.instantiate(readFileSync(wasm), {})).instance.exports, view = (at, n, T = Float32Array) => new T(e.memory.buffer, at, n)
{ const p = view(e.picture(), W * H * 3); for (let i = 0; i < p.length; i++) p[i] = rgb[i] / 127.5 - 1; const s = view(e.shown(), W * H, Uint32Array); for (let i = 0; i < s.length; i++) s[i] = i; e.look(W, H, W * H) }
const pictures = []; e.begin(64, 3, 12)
for (let k = 0; k <= Math.max(...marks); k++) { if (marks.includes(k)) { e.paint(W, H, W / H); pictures.push(Buffer.from(view(e.canvas(), W * H * 4, Uint8Array))) } e.learn(1024, .01 * (.05 + .95 * .5 * (1 + Math.cos(Math.PI * k / 3000)))) }
writeFileSync(out, Buffer.concat(pictures))
