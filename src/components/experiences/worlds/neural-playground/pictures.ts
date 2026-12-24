/** The pictures to copy: three old paintings and whatever the visitor draws, cut to the size the network learns from. */
import girl from './art/girl.webp?url'
import starry from './art/starry.webp?url'
import wave from './art/wave.webp?url'
import type { Picture } from './net'

export const PAINTINGS = { girl, wave, starry } as const
export type PaintingId = keyof typeof PAINTINGS
const ROWS = 224, MOST = 100_000

const kept = new Map<PaintingId, Promise<ImageBitmap | HTMLImageElement>>()
export function painting(id: PaintingId) {
  let it = kept.get(id)
  if (!it) { it = new Promise<HTMLImageElement>((done, fail) => { const i = new Image(); i.decoding = 'async'; i.onload = () => done(i); let more = 2; i.onerror = () => { if (more--) window.setTimeout(() => { i.src = `${PAINTINGS[id]}#${more}` }, 1500); else { kept.delete(id); fail(new Error(id)) } }; i.src = PAINTINGS[id] }); kept.set(id, it) }
  return it
}
const board = (wide: number, high: number) => { const c = document.createElement('canvas'); c.width = wide; c.height = high; const g = c.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'high'; return { c, g } }
/** What a canvas shows, as numbers from -1 to 1. */
export function read(c: HTMLCanvasElement): Picture {
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data, rgb = new Float32Array(c.width * c.height * 3)
  for (let i = 0, k = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) rgb[k++] = d[i + j] / 127.5 - 1
  return { wide: c.width, high: c.height, rgb }
}
/** Draws `from` smaller so that every pixel is an average of what it covers: halving again and again, the last time exactly. */
function shrink(from: CanvasImageSource, w: number, h: number, wide: number, high: number) {
  let now = from, x = w, y = h; const to = (a: number, b: number) => { const { c, g } = board(a, b); g.drawImage(now, 0, 0, a, b); now = c; x = a; y = b; return c }
  while (x > wide * 4) to(Math.round(x / 2), Math.round(y / 2)); to(wide * 2, high * 2); return to(wide, high)
}
/** The painting itself, 224 rows high. */
export async function whole(id: PaintingId) { const i = await painting(id), w = Math.round((ROWS * i.width) / i.height); return shrink(i, i.width, i.height, w, ROWS) }

/** Where the painting sits on a screen of this shape, in shares of the screen: beside the title, or below it on a phone, where the words end at `words`. */
export function seat(shapeOfScreen: number, shapeOfPainting: number, words = 0) {
  if (shapeOfScreen >= 1) { const w = shapeOfPainting / shapeOfScreen; return { x: Math.max(0.645 - w / 2, 0.9 - w), y: 0, w, h: 1 } }
  const h = Math.min(0.66, 1.05 - words, (1.16 * shapeOfScreen) / shapeOfPainting), w = (h * shapeOfPainting) / shapeOfScreen; return { x: 0.5 - w * 0.535, y: 0.97 - h, w, h }
}
/** The painting on a sheet of the shape of the screen. Its dark ground is carried on to the edges, which is ours, not the painter's. */
export async function spread(id: PaintingId, shapeOfScreen: number, words = 0) {
  const i = await painting(id), high = Math.floor(Math.min(shapeOfScreen < 1 ? 460 : ROWS, Math.sqrt(MOST / shapeOfScreen))), wide = Math.round(high * shapeOfScreen), at = seat(shapeOfScreen, i.width / i.height, words)
  const x = at.x * wide, y = at.y * high, w = at.w * wide, h = at.h * high, small = shrink(i, i.width, i.height, Math.round(w), Math.round(h)), { c, g } = board(wide, high)
  const strip = (sx: number, sy: number, sw: number, sh: number, cols: number, rows: number) => { const b = board(cols, rows); b.g.drawImage(small, sx, sy, sw, sh, 0, 0, cols, rows); return b.c }
  const left = strip(0, 0, small.width * 0.06, small.height, 1, 5)
  g.drawImage(left, 0, y - h * 0.1, x + w / 2, h * 1.2); g.drawImage(left, x + w / 2, y - h * 0.1, wide - x - w / 2, h * 1.2)
  if (y > 1) { const top = strip(0, 0, small.width, small.height * 0.05, 4, 1); g.drawImage(top, 0, 0, wide, y + h * 0.1); }
  // The painting's own edge fades into it.
  const soft = board(small.width, small.height); soft.g.drawImage(small, 0, 0); soft.g.globalCompositeOperation = 'destination-in'
  const edge = soft.g.createLinearGradient(0, 0, small.width, 0); edge.addColorStop(0, '#0000'); edge.addColorStop(0.09, '#000'); edge.addColorStop(0.95, '#000'); edge.addColorStop(1, '#0000'); soft.g.fillStyle = edge; soft.g.fillRect(0, 0, small.width, small.height)
  if (y > 1) { const lid = soft.g.createLinearGradient(0, 0, 0, small.height); lid.addColorStop(0, '#0000'); lid.addColorStop(0.1, '#000'); soft.g.fillStyle = lid; soft.g.fillRect(0, 0, small.width, small.height) }
  g.drawImage(soft.c, x, y); return { canvas: c, /** How much finer than usual the network has to begin, because the painting takes up less of the sheet. */ finer: 1 / at.h }
}
