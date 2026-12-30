import { GREENLAND, readCoast, relocate } from './atlas-model'

function makeSurface(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d')!
}

/** This stays a silhouette in geographic coordinates. The fragment shader
 * projects and relocates it, including the smaller islands off the coast. */
export function coast(buffer: ArrayBuffer) {
  const g = makeSurface(512, 832)
  for (const ring of readCoast(buffer)) {
    g.beginPath()
    for (const p of ring) {
      const local = relocate(p, GREENLAND, { re: 0, im: 0 })
      g.lineTo(256 + local.re * 1600, 416 - local.im * 1600)
    }
    g.closePath()
    g.fill()
  }
  return g.canvas
}

/** Hand-lettered with the same slightly tipped nib. No font or external image.
 * Read from the printed point z back to the street, with two repeats per turn. */
export function signature() {
  const g = makeSurface(1400, 196)
  g.setTransform(2.3, 0, -.20, 2.3, 24, 0)
  const glyphs = {
    w: [46,'M6 31 Q-1 70 17 53 Q27 40 26 31 Q12 72 35 51 Q51 31 40 31'],
    '=': [40,'M4 38 L32 37 M5 47 L33 46'],
    e: [29,'M2 47 C26 46 24 25 13 33 Q-6 46 6 55 Q12 60 26 48'],
    x: [34,'M1 37 Q10 25 17 43 T30 52 M4 55 Q18 35 29 31'],
    p: [34,'M8 31 L3 76 M7 42 Q21 23 26 35 Q30 55 8 54'],
    '(': [20,'M16 14 Q-8 41 10 69'],
    ')': [20,'M5 14 Q26 43 3 70'],
    '1': [26,'M3 30 L17 21 L13 55 M3 56 L22 55'],
    '−': [34,'M3 43 L31 42'],
    i: [19,'M10 33 Q1 67 17 52 M12 20 L11 22'],
    l: [20,'M4 46 Q22 22 12 15 C4 9 -3 77 17 51'],
    n: [36,'M7 31 L3 56 C11 31 33 19 25 49 Q23 61 34 51'],
    '6': [34,'M28 17 C4 17 -3 60 15 55 Q28 54 27 43 Q23 30 7 41'],
    '/': [23,'M1 61 L23 20'],
    π: [38,'M2 37 Q5 30 14 32 L36 32 M14 32 Q13 46 7 56 M28 32 Q20 62 32 55'],
    o: [28,'M16 31 C-2 31 -5 62 12 56 C23 53 26 32 16 31 Q17 43 29 35'],
    g: [34,'M24 35 C12 19 -5 63 11 55 Q25 48 26 32 C26 92 -19 78 12 63 L34 50'],
    z: [33,'M1 37 Q6 30 27 32 L4 55 Q23 49 30 57'],
    ' ': [10,''],
  } as const
  g.lineCap = g.lineJoin = 'round'
  let x = 0
  const line = Array.from('w = exp((1 − i ln 6/π) log z)') as (keyof typeof glyphs)[]
  const width = line.reduce((n,key) => n + glyphs[key][0], 0)
  g.scale(597 / width, 1)
  for (const key of line) {
    const [advance, d] = glyphs[key]
    g.save()
    g.translate(x, .91*Math.sin(x*.071) + 2)
    g.lineWidth = 3.24 + .3*Math.cos(x)
    const stroke = new Path2D(d)
    g.stroke(stroke)
    g.translate(.85,.26)
    g.lineWidth = 2.4
    g.stroke(stroke)
    g.restore()
    x += advance
  }
  return g.canvas
}
