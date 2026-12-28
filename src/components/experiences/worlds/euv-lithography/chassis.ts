/**
 * Everything in the machine that stands still, built piece by piece so that it can be spread over many frames. Metres.
 * The front of the vacuum chamber is off: one looks at the flange it is bolted to, and in.
 */
import { BoxGeometry, CylinderGeometry, LatheGeometry, Shape, ShapeGeometry, Vector2, Vector3, type BufferGeometry } from 'three'
import { mix, seeded } from './math'
import { grown, rounded, type Kit, type Stuff } from './parts'
import { entry, facing, sourceAxis, stops } from './path'

export const floor = -0.45, back = -0.72, front = 0.42
type P3 = readonly [number, number, number]
type P2 = [number, number]
export type Tiles = { stop: number; shape: BufferGeometry; spots: P2[]; loose: number }

/** The hollow of the chamber: a hall for the mirrors on the left and, lower down on the right, the floor for the wafers. */
const inner: P2[] = [[-2.44, 1.1], [-0.3, 1.1], [-0.3, 0.36], [2.5, 0.36], [2.5, 1.06], [1.78, 1.06], [1.78, 3.04], [-2.44, 3.04]]
/** The frame of the projection optics. */
const frame: P2[] = [[0.02, 1.14], [0.36, 1.14], [0.36, 0.86], [1.1, 0.86], [1.56, 1.5], [1.56, 2.6], [0.24, 2.6], [0.02, 2.2]]
const frameFace = back + 0.17

/** A band around the hollow, from one distance to another, left open at the corner where the light source comes in. */
function band(near: number, far: number, round: number) {
  const f = stops[entry]!, u = sourceAxis, half = 0.16, left = (x: number) => { const s = (x - f.x + u.y * half) / u.x; return f.y + u.y * s + u.x * half }, below = (y: number) => { const s = (y - f.y + u.x * half) / u.y; return f.x + u.x * s + u.y * half }
  const path = (by: number): P2[] => { const o = grown(inner, by); return [[below(1.1 - by), 1.1 - by], ...o.slice(1), [-2.44 - by, left(-2.44 - by)]] }
  return { shape: rounded([...path(far), ...path(near).reverse()], round), path }
}
const inside = (outline: readonly P2[], x: number, y: number, margin: number) => {
  let odd = false, near = Infinity
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) { const [a, b] = outline[i]!, [c, d] = outline[j]!; if (b > y !== d > y && x < (c - a) * (y - b) / (d - b) + a) odd = !odd; const t = Math.min(1, Math.max(0, ((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2))); near = Math.min(near, Math.hypot(x - a - (c - a) * t, y - b - (d - b) * t)) }
  return odd && near > margin
}

function* chamber(kit: Kit) {
  const random = seeded(5)
  kit.plate('cast', band(0, 0.075, 0.05).shape, back, front - 0.05 - back, [], 0, 'z'); kit.plate('mill', band(0, 0.13, 0.045).shape, front - 0.055, 0.055, [], 0.005)
  kit.plate('black', band(0.03, 0.041, 0.03).shape, front - 0.0002, 0.0008, [], 0); kit.plate('dark', grown(inner, 0.02), back - 0.03, 0.03, [], 0)
  { const line = band(0, 0.092, 0).path(0.092); for (let i = 0; i < line.length - 1; i++) { const [a, b] = line[i]!, [c, d] = line[i + 1]!, long = Math.hypot(c - a, d - b), n = Math.round(long / 0.125); for (let k = i ? 0 : 0.5; k < n; k++) kit.screw([mix(a, c, k / n), mix(b, d, k / n), front], [0, 0, 1], 0.0125) } }
  yield
  // The wall behind is lined with plates of a few kinds, screwed on.
  const plates = (x0: number, wide: readonly number[], y0: number, high: readonly number[]) => {
    let y = y0
    for (const h of high) {
      let x = x0
      for (const w of wide) {
        const cx = x + w / 2, cy = y + h / 2, kind = random(), stuff: Stuff = kind < 0.1 ? 'dark' : 'cast', face = back + 0.02; kit.box(stuff, [cx, cy, back + 0.01], [w - 0.012, h - 0.012, 0.02], 0.004, 0, kind < 0.6 ? 'x' : 'y')
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) kit.screw([cx + sx * (w / 2 - 0.028), cy + sy * (h / 2 - 0.028), face], [0, 0, 1], 0.0065)
        if (kit.fine && kind > 0.82) for (let k = 0; k < 6; k++) kit.box('dark', [cx, cy - 0.075 + k * 0.03, face], [w * 0.56, 0.012, 0.012], 0.003)
        else if (kind > 0.68) { kit.box('cast', [cx, cy, face], [w * 0.62, h * 0.5, 0.014], 0.004, 0, 'y'); for (const sx of [-1, 1]) kit.screw([cx + sx * w * 0.24, cy, face + 0.007], [0, 0, 1], 0.008) }
        x += w
      }
      y += h
    }
  }
  plates(-2.44, [0.5, 0.42, 0.42, 0.5, 0.42, 0.42, 0.5, 0.42, 0.62], 1.1, [0.5, 0.56, 0.48, 0.4]); yield
  plates(-0.3, [0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.4], 0.36, [0.7])
  for (const x of [-1.52, -0.68, 0.24]) { kit.box('cast', [x, 2.07, back + 0.045], [0.026, 1.92, 0.07], 0.005); kit.box('mill', [x, 2.07, back + 0.082], [0.066, 1.92, 0.01], 0.003); for (let y = 1.2; y < 3; y += 0.2) for (const s of [-1, 1]) kit.screw([x + s * 0.022, y, back + 0.087], [0, 0, 1], 0.0055) }
  for (const [x, y, r] of [[-1.99, 2.6, 0.1], [-1.99, 1.9, 0.075], [-0.32, 2.6, 0.08], [1.66, 2.72, 0.07], [1.66, 1.4, 0.07], [-1.02, 1.9, 0.07], [2.1, 0.72, 0.1]] as const) { kit.flange('steel', [x, y, back + 0.018], [0, 0, 1], r, r * 0.6, 0.026, 12); kit.rod('ceramic', [x, y, back + 0.016], [0, 0, 1], 0.012, r * 0.6) }
  // Water and wires: a tray along the top, thin lines down the ribs.
  kit.box('dark', [-0.33, 2.985, back + 0.075], [4.12, 0.02, 0.11], 0.004); for (let k = 0; k < 5; k++) kit.run(k === 3 ? 'copper' : 'black', [[-2.4, 3.002 + (k & 1) * 0.008, back + 0.034 + k * 0.02], [1.74, 3.002 + (k & 1) * 0.008, back + 0.034 + k * 0.02]], k === 3 ? 0.004 : 0.0075)
  yield
  if (kit.fine) for (const [x, y, w, h] of [[-1.31, 2.21, 0.3, 0.36], [1.02, 1.16, 0.26, 0.3]] as const) { const way: P3[] = []; for (let k = 0; k < 6; k++) { const yy = y + h * k / 5, a = [x, yy, back + 0.032] as const, b = [x + w, yy, back + 0.032] as const; way.push(...(k & 1 ? [b, a] : [a, b])) } kit.run('steel', [[x, y - 0.3, back + 0.032], ...way, [x + 0.02, y + h + 0.3, back + 0.032]], 0.0065, 0.03, 8) }
  for (const [x, y] of [[-1.545, 2.1], [-0.705, 2.0], [0.215, 2.2]] as const) for (let k = 0; k < 3; k++) kit.run(k ? 'black' : 'steel', [[x - k * 0.016, 2.98, back + 0.06], [x - k * 0.016, y - 0.8 - k * 0.05, back + 0.06]], k ? 0.006 : 0.005, 0.03, 8)
  // Inside walls and ceiling: ribs, rails of screws, a lamp that is off.
  for (let k = 0; k < 7; k++) kit.box('dark', [-2.425, 1.62 + k * 0.2, -0.16], [0.03, 0.035, 0.98], 0.006); kit.box('cast', [-2.418, 2.2, 0.26], [0.044, 1.5, 0.05], 0.008); kit.box('cast', [-2.418, 2.2, -0.52], [0.044, 1.5, 0.05], 0.008)
  for (const z of [-0.5, 0.2]) { kit.box('mill', [-1.38, 1.108, z], [1.9, 0.016, 0.05], 0.004); for (let x = -2.2; x < -0.5; x += 0.17) kit.screw([x, 1.116, z], [0, 1, 0], 0.0065) }
  kit.box('dark', [-1.2, 1.112, -0.14], [1.4, 0.024, 0.4], 0.006); for (let x = -1.8; x < -0.6; x += 0.1) kit.box('black', [x, 1.126, -0.14], [0.05, 0.004, 0.3], 0.001)
}

/** A mirror: a thick block of dark polished glass in a slim belt, held by three pairs of struts on a ring, on an arm from the wall. */
function mirror(glass: Kit, kit: Kit, i: number) {
  const s = stops[i]!, face = facing(i), axis: P3 = [face.x, face.y, 0], at: P3 = [s.x, s.y, 0], faceted = s.id === 'field' || s.id === 'pupil', deep = s.id === 'shrink' ? 1.12 : 1, bowl = faceted ? 0.02 : 0.09
  const r = s.wide * 1.08, R = r + 0.018, thick = 0.04 + s.wide * 0.24, dip = r * bowl, scale: P3 = [1, 1, deep], edge = 0.007, held = s.id === 'shrink' ? frameFace : back + 0.02
  const curve = Array.from({ length: 11 }, (_, k): P2 => { const q = 1 - k / 10; return [r * q, dip * (q * q - 1) + dip * 0.5] })
  const place = (a: number, rr: number, h: number): P3 => [s.x + face.y * Math.sin(a) * rr + face.x * h, s.y - face.x * Math.sin(a) * rr + face.y * h, -Math.cos(a) * rr * deep], down: P3 = [-face.x, -face.y, 0]
  glass.turn(faceted ? 'dark' : 'glass', at, axis, [[0, -thick], [R - edge, -thick], [R, -thick + edge], [R, dip * 0.5 - edge], [R - edge, dip * 0.5], ...curve], 84, scale)
  if (!faceted) glass.turn('coat', at, axis, curve.map(([a, b]): P2 => [a, b + 0.0012]), 84, scale)
  glass.turn('mill', at, axis, [[R + 0.001, -thick * 0.78], [R + 0.013, -thick * 0.78], [R + 0.016, -thick * 0.74], [R + 0.016, -thick * 0.5], [R + 0.013, -thick * 0.46], [R + 0.001, -thick * 0.46]], 84, scale)
  // The ring behind it, turned and drilled.
  const ring = R * 0.98, low = -thick - 0.016, hole = R * 0.42; kit.turn('mill', at, axis, [[hole, low - 0.024], [ring - 0.004, low - 0.024], [ring, low - 0.02], [ring, low - 0.004], [ring - 0.004, low], [hole, low], [hole, low - 0.024]], 84, scale)
  const n = Math.round(14 + s.wide * 50); for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; if (kit.fine || k % 2) kit.screw(place(a, ring - 0.013, low - 0.024), down, 0.0052); if (kit.fine) kit.rod('black', place(a, R + 0.0155, -thick * 0.62), new Vector3(...place(a, 1, 0)).sub(new Vector3(...at)), 0.001, 0.0042, 0.0042, 8) }
  for (const a of [-2.2, 0, 2.2]) {
    for (const q of [-0.3, 0.3]) kit.strut('steel', place(a + q * 0.12 / (R + 0.05), R + 0.021, -thick * 0.6), place(a + q * 0.4 / (R + 0.05), ring + 0.012, low - 0.012), 0.0048, 10)
    kit.rod('dark', place(a, R + 0.012, -thick * 0.62), new Vector3(...place(a, 1, 0)).sub(new Vector3(...at)), 0.022, 0.015, 0.012, 16); const rr = R * 0.72; kit.rod('dark', place(a + 1, rr, low - 0.022), down, 0.05, 0.021, 0.021, 24); kit.rod('steel', place(a + 1, rr, low - 0.072), down, 0.012, 0.0165, 0.013, 20); if (a) kit.turn('copper', place(a + 1, rr, low - 0.062), down, [[0.0212, 0], [0.0222, 0.0015], [0.0222, 0.0045], [0.0212, 0.006]], 24)
    // Each motor has its wire, back to the wall.
    if (kit.fine) { const from = place(a + 1, rr, low - 0.084); kit.run('black', [from, [from[0] - face.x * 0.03, from[1] - face.y * 0.03, from[2]], [s.x - face.x * (thick + 0.12) + a * 0.01, s.y - face.y * (thick + 0.12), -R * deep - 0.04], [s.x - face.x * (thick + 0.1) + a * 0.01, s.y - face.y * (thick + 0.1), held + 0.01]], 0.0042, 0.05, 7) }
  }
  const spin = Math.atan2(-face.x, face.y), arm = low - 0.03, cx = s.x + face.x * arm, cy = s.y + face.y * arm, from = -R * 0.3 * deep, wide = 0.05 + s.wide * 0.3
  kit.box('cast', [cx, cy, (from + held) / 2], [wide, 0.034, from - held], 0.006, spin, 'z'); for (const q of [-1, 1]) kit.box('mill', [cx + face.y * q * wide / 2, cy - face.x * q * wide / 2, (from + held) / 2 - 0.02], [0.012, 0.058, from - held - 0.04], 0.004, spin, 'z')
  kit.box('mill', [cx, cy, held + 0.008], [wide + 0.1, 0.13, 0.016], 0.005, spin, 'x'); for (const u of [-1, 0, 1]) for (const v of [-1, 1]) kit.screw([cx + face.y * u * (wide / 2 + 0.032) - face.x * v * 0.048, cy - face.x * u * (wide / 2 + 0.032) + face.y * -v * 0.048, held + 0.016], [0, 0, 1], 0.0075)
}

/** The frame of the projection optics: one thick plate, milled out to a net of triangles. */
function optics(kit: Kit) {
  const side = 0.235, high = side * Math.sqrt(3) / 2, holes: P2[][] = [], knots = new Set<string>()
  for (let j = 0; j < 9; j++) for (let i = -1; i < 9; i++) for (const up of [true, false]) {
    const x = 0.09 + i * side + (j & 1) * side / 2, y = 0.905 + j * high, tri: P2[] = up ? [[x, y], [x + side, y], [x + side / 2, y + high]] : [[x + side / 2, y + high], [x + side, y], [x + side * 1.5, y + high]]
    if (!tri.every(([a, b]) => inside(frame, a, b, 0.018))) continue
    const mx = (tri[0]![0] + tri[1]![0] + tri[2]![0]) / 3, my = (tri[0]![1] + tri[1]![1] + tri[2]![1]) / 3; holes.push(rounded(tri.map(([a, b]): P2 => [mix(mx, a, 0.77), mix(my, b, 0.77)]), 0.022, 4)); for (const [a, b] of tri) knots.add(`${a.toFixed(3)},${b.toFixed(3)}`)
  }
  const shape = rounded(frame, 0.05); kit.plate('dark', shape, back + 0.088, 0.02, [], 0); kit.plate('cast', shape, back + 0.1, 0.07, holes, 0.005, null)
  for (const knot of knots) { const [x, y] = knot.split(',').map(Number) as P2; kit.screw([x, y, frameFace], [0, 0, 1], 0.0085) }
  // It hangs on three soft mounts, so that the building cannot shake it.
  for (const [x, y] of [[0.16, 2.42], [1.5, 2.5], [1.44, 1.42]] as const) { kit.rod('dark', [x, y, frameFace], [0, 0, 1], 0.05, 0.05, 0.044, 28); kit.turn('steel', [x, y, frameFace + 0.05], [0, 0, 1], [[0, 0], [0.034, 0], [0.034, 0.012], [0.028, 0.018], [0, 0.018]], 28); kit.screw([x, y, frameFace + 0.068], [0, 0, 1], 0.014) }
}

function* light(glass: Kit, kit: Kit) {
  const A: P3 = [sourceAxis.x, sourceAxis.y, 0], C = stops[0]!, on = (h: number, r = 0, z = 0): P3 => [C.x + sourceAxis.x * h + sourceAxis.y * r, C.y + sourceAxis.y * h - sourceAxis.x * r, z], place = kit.turned([C.x, C.y, 0], A)
  const half = (stuff: Stuff, profile: P2[], parts = 60, into = kit) => into.add(stuff, new LatheGeometry(profile.map(([r, h]) => new Vector2(r, h)), kit.fine ? parts : 32, Math.PI / 2, Math.PI), place, 'turned')
  const area = (o: P2[]) => o.reduce((sum, [x, y], k) => { const [u, v] = o[(k + 1) % o.length]!; return sum + x * v - u * y }, 0)
  /** The face of a cut: bright, just off the saw. */
  const section = (outline: P2[]) => { for (const s of [1, -1]) { const shape = new ShapeGeometry(new Shape(outline.map(([r, h]) => new Vector2(r * s, h)))); if (s < 0 !== area(outline) < 0) { const n = shape.attributes.normal!; for (let k = 0; k < n.count; k++) n.setXYZ(k, 0, 0, 1) } kit.add('mill', shape, kit.turned([C.x, C.y, 0.001], A), 'x') } }
  const closed = (o: P2[]): P2[] => [...o, o[0]!]
  const skin: P2[] = [[0.4, -0.1], [0.4, 0.52], [0.115, 1.6], [0.115, 1.7], [0.15, 1.7], [0.15, 1.62], [0.436, 0.535], [0.436, -0.1]]
  half('cast', closed(skin)); section(skin)
  for (let h = 0.6; h < 1.5; h += 0.075) { const r = 0.4 - (h - 0.52) * 0.264; half('dark', [[r, h], [r - 0.045, h + 0.018], [r - 0.045, h + 0.022], [r, h + 0.006]]) }
  // Flanges where the vessel comes apart, and water pipes wound around it.
  for (const h of [0.44, 0.02]) { const f: P2[] = [[0.436, h], [0.49, h], [0.494, h + 0.004], [0.494, h + 0.05], [0.49, h + 0.054], [0.436, h + 0.054]]; half('mill', closed(f)); section(f); for (let k = 0; k < 13; k++) { const a = Math.PI * (0.04 + k / 13); kit.screw(on(h + 0.054, Math.cos(a) * 0.465, -Math.sin(a) * 0.465), A, 0.011) } }
  for (let h = 0.62; h < 1.56; h += 0.052) { const r = 0.436 - (h - 0.535) * 0.2636 + 0.012; half('steel', Array.from({ length: 9 }, (_, k): P2 => { const a = -k / 8 * Math.PI * 2; return [r + Math.cos(a) * 0.0095, h + Math.sin(a) * 0.0095] }), 48) }
  yield
  const bowl = (from: number, to: number, off: number) => Array.from({ length: 33 }, (_, k): P2 => { const a = mix(from, to, k / 32), r = 0.36 / (1 + 0.8 * Math.cos(a)) + off; return [Math.sin(a) * r, 0.2 - Math.cos(a) * r] })
  half('bowl', bowl(0.235, 1.34, 0), 90, glass); const shell: P2[] = [...bowl(0.235, 1.34, 0.0015), ...bowl(0.235, 1.34, 0.034).reverse()]; half('dark', closed(shell)); section(shell)
  const lid: P2[] = [[0.12, -0.13], [0.46, -0.13], [0.46, -0.1], [0.12, -0.1]]; half('mill', closed(lid)); section(lid); for (let k = 0; k < 13; k++) { const a = Math.PI * (0.04 + k / 13); kit.screw(on(-0.13, Math.cos(a) * 0.43, -Math.sin(a) * 0.43), [-A[0], -A[1], 0], 0.011) }
  // The way in of the laser.
  kit.turn('steel', on(-1.6), A, [[0.07, 0], [0.07, 1.44], [0.1, 1.44], [0.1, 1.47]], 48); for (const h of [-0.2, -0.42, -0.62]) kit.flange('mill', on(h), A, 0.118, 0.07, 0.024, 12); for (let h = -0.38; h < -0.2; h += 0.02) kit.turn('steel', on(h), A, [[0.071, 0], [0.09, 0.006], [0.09, 0.009], [0.071, 0.015]], 40)
  // Tin comes from the upper left, and what is not hit is caught at the lower right.
  const down: P3 = [sourceAxis.y, -sourceAxis.x, 0], up: P3 = [-down[0], -down[1], 0], gun = (d: number) => on(0.2, -d)
  kit.rod('steel', gun(0.24), up, 0.12, 0.005, 0.012); kit.rod('steel', gun(0.36), up, 0.07, 0.03, 0.042); kit.rod('dark', gun(0.43), up, 0.2, 0.058); kit.flange('mill', gun(0.45), up, 0.1, 0.05, 0.022, 10); kit.rod('steel', gun(0.63), up, 0.24, 0.074); kit.flange('mill', gun(0.87), up, 0.1, 0.03, 0.024, 12); kit.rod('steel', gun(0.89), up, 0.08, 0.02)
  for (let k = 0; k < 9; k++) kit.turn(k === 4 ? 'copper' : 'dark', gun(0.65 + k * 0.023), up, [[0.075, 0], [0.084, 0.003], [0.084, 0.012], [0.075, 0.015]], 36)
  kit.turn('steel', on(0.2, 0.28), down, [[0.026, 0], [0.034, 0], [0.04, 0.2], [0.04, 0.3], [0.03, 0.3], [0.026, 0]], 30); kit.rod('dark', on(0.2, 0.58), down, 0.18, 0.075); kit.flange('mill', on(0.2, 0.56), down, 0.105, 0.05, 0.022, 10); for (let k = 0; k < 6; k++) kit.turn('dark', on(0.2, 0.61 + k * 0.024), down, [[0.075, 0], [0.09, 0.003], [0.09, 0.009], [0.075, 0.012]], 30)
  yield
  for (const [h, r] of [[0.75, 0.16], [0.24, -0.3], [1.15, -0.05]] as const) { const q = on(h, r, -0.42 + h * 0.12); kit.rod('steel', q, [0, 0, -1], 0.3, 0.1); kit.flange('mill', [q[0], q[1], q[2] - 0.02], [0, 0, -1], 0.13, 0.08, 0.02, 14); kit.rod('dark', [q[0], q[1], q[2] - 0.3], [0, 0, -1], 0.07, 0.075) }
  // Its cradle.
  for (const z of [-0.5, 0.02]) { kit.strut('dark', on(0.1, -0.5, z), [-3.95, floor, z], 0.032, 4); kit.strut('dark', on(0.05, 0.5, z), [-2.72, floor, z], 0.032, 4); kit.strut('dark', on(1.0, 0.33, z), [-2.42, 0.95, z], 0.026, 4); for (const x of [-3.95, -2.72]) { kit.box('mill', [x, floor + 0.1, z], [0.13, 0.02, 0.13], 0.005); for (const s of [-1, 1]) kit.screw([x + s * 0.045, floor + 0.11, z + 0.045], [0, 1, 0], 0.011) } }
  kit.box('dark', [-3.35, floor + 0.05, -0.24], [1.5, 0.09, 0.66], 0.012); kit.flange('mill', [C.x + sourceAxis.x * -0.61, floor, 0], [0, 1, 0], 0.2, 0.09, 0.02, 12)
  kit.run('steel', [gun(0.95), [-4.12, 1.12, -0.06], [-4.3, 0.98, -0.5], [-4.3, 0.1, -0.8]], 0.012, 0.12); kit.run('steel', [on(0.3, -0.42, -0.2), [-3.95, 0.8, -0.5], [-4.02, 1.4, -0.75], [-3.98, 2.2, -0.8]], 0.028, 0.14); kit.run('steel', [on(0.95, 0.3, -0.25), [-2.42, 0.6, -0.6], [-2.4, 0.2, -0.8]], 0.022, 0.1)
  kit.run('black', [gun(0.7), [-3.95, 1.05, 0.06], [-4.12, 0.5, 0], [-4.05, floor, -0.1]], 0.009, 0.3); kit.run('black', [gun(0.84), [-3.99, 1.02, 0.1], [-4.18, 0.45, 0.04], [-4.12, floor, -0.06]], 0.007, 0.3); kit.run('black', [on(0.2, 0.74), [-2.45, -0.2, 0.05], [-2.4, floor, 0.02]], 0.011, 0.14)
}

function* below(kit: Kit) {
  // The floor of the wafer chamber: plates over a bed of magnets, on which the wafer stages float.
  kit.box('dark', [1.1, 0.44, -0.15], [2.74, 0.1, 1.08], 0.008); for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { const x = -0.03 + i * 0.4523, z = -0.505 + j * 0.355; kit.box('ceramic', [x, 0.51, z], [0.4483, 0.03, 0.351], 0.003, 0, null); if (kit.fine) for (const a of [-1, 1]) for (const b of [-1, 1]) kit.rod('dark', [x + a * 0.206, 0.5247, z + b * 0.158], [0, 1, 0], 0.0006, 0.007, 0.007, 12) }
  kit.box('mill', [1.1, 0.4, 0.4], [2.74, 0.05, 0.016], 0.004); for (let k = 0; k < 13; k++) { const x = -0.16 + k * 0.21; kit.screw([x, 0.4, 0.408], [0, 0, 1], 0.0085); if (k % 3 === 1) { kit.rod('steel', [x + 0.105, 0.46, 0.386], [0, 0, 1], 0.03, 0.013, 0.013, 14); kit.rod('black', [x + 0.105, 0.46, 0.414], [0, 0, 1], 0.004, 0.009, 0.009, 12) } }
  // The bridge that measures the second wafer while the first one is exposed.
  kit.box('mill', [1.88, 0.985, -0.1], [0.36, 0.08, 0.52], 0.01); kit.box('cast', [1.88, 1.035, -0.3], [0.3, 0.05, 0.4], 0.008); for (const [x, z] of [[1.8, -0.06], [1.88, 0.05], [1.96, -0.06], [1.88, -0.2]] as const) { kit.turn('dark', [x, 0.946, z], [0, -1, 0], [[0, 0], [0.032, 0], [0.032, 0.03], [0.026, 0.036], [0.026, 0.056], [0.018, 0.07], [0.012, 0.07]], 26); kit.turn('steel', [x, 0.946, z], [0, -1, 0], [[0.0265, 0.04], [0.0285, 0.042], [0.0285, 0.05], [0.0265, 0.052]], 26); kit.rod('ceramic', [x, 0.877, z], [0, -1, 0], 0.0008, 0.012, 0.012, 16) }
  yield
  // Rails of the mask stage, with the motor between them.
  for (const z of [-0.27, 0.25]) { kit.box('mill', [0.08, 2.965, z], [1.5, 0.046, 0.06], 0.006); kit.box('dark', [0.08, 3.01, z], [1.62, 0.05, 0.12], 0.006); for (let x = -0.62; x < 0.8; x += 0.14) kit.screw([x, 2.965, z + 0.03], [0, 0, 1], 0.0075) }
  for (let x = -0.62; x < 0.8; x += 0.062) kit.box('dark', [x, 3.0, -0.01], [0.044, 0.04, 0.36], 0.008); kit.run('black', [[-0.7, 2.99, 0.32], [0.86, 2.99, 0.32]], 0.008); kit.run('steel', [[-0.7, 3.012, 0.33], [0.86, 3.012, 0.33]], 0.005)
  // What it stands on: a frame, and legs with air springs.
  kit.box('dark', [1.1, 0.19, -0.15], [2.96, 0.13, 1.2], 0.016); kit.box('mill', [1.1, 0.19, 0.452], [2.9, 0.02, 0.006], 0.002); for (let x = -0.3; x < 2.6; x += 0.29) kit.screw([x, 0.225, 0.45], [0, 0, 1], 0.012)
  for (const x of [-0.12, 1.1, 2.32]) for (const z of [-0.6, 0.3]) { kit.rod('dark', [x, floor + 0.05, z], [0, 1, 0], 0.26, 0.085); kit.turn('black', [x, floor + 0.3, z], [0, 1, 0], [[0.09, 0], [0.125, 0.012], [0.125, 0.03], [0.1, 0.045], [0.125, 0.06], [0.125, 0.078], [0.1, 0.093], [0.125, 0.108], [0.125, 0.126], [0.09, 0.14]], 36); kit.rod('steel', [x, floor + 0.44, z], [0, 1, 0], 0.045, 0.13, 0.13, 40); kit.rod('steel', [x, floor + 0.285, z], [0, 1, 0], 0.018, 0.13, 0.13, 40); kit.box('mill', [x, floor + 0.022, z], [0.3, 0.044, 0.3], 0.008); for (const s of [-1, 1]) kit.screw([x + s * 0.11, floor + 0.044, z + 0.11], [0, 1, 0], 0.014) }
  yield
  for (const x of [-2.2, -1.38, -0.55]) { kit.box('dark', [x, 0.32, -0.45], [0.09, 1.45, 0.11], 0.008); kit.box('dark', [x, 0.32, 0.3], [0.09, 1.45, 0.09], 0.008); kit.box('mill', [x, 0.985, 0.3], [0.16, 0.05, 0.13], 0.006); for (const s of [-1, 1]) kit.screw([x + s * 0.06, 0.985, 0.365], [0, 0, 1], 0.012) }
  kit.box('dark', [-1.38, floor + 0.05, -0.1], [2.0, 0.09, 0.95], 0.012); kit.box('dark', [-1.38, 0.24, -0.62], [1.7, 1.0, 0.04], 0.01)
  // Under the chamber: two pumps that hang from it, and the cabinets that feed everything.
  for (const x of [-1.79, -1.0]) { kit.flange('mill', [x, 0.985, 0.0], [0, 1, 0], 0.19, 0.13, 0.036, 16); kit.turn('steel', [x, 0.6, 0.0], [0, 1, 0], [[0, 0], [0.1, 0], [0.104, 0.004], [0.104, 0.09], [0.155, 0.11], [0.158, 0.114], [0.158, 0.385]], 52); for (let k = 0; k < 7; k++) kit.turn('dark', [x, 0.735 + k * 0.031, 0.0], [0, 1, 0], [[0.158, 0], [0.18, 0.002], [0.18, 0.011], [0.158, 0.013]], 52); kit.rod('dark', [x, 0.5, 0], [0, 1, 0], 0.1, 0.07); kit.box('dark', [x + 0.02, 0.64, 0.15], [0.12, 0.1, 0.09], 0.008); kit.box('screen', [x + 0.045, 0.665, 0.1955], [0.03, 0.008, 0.002], 0.001); kit.run('steel', [[x + 0.1, 0.65, 0], [x + 0.26, 0.65, 0], [x + 0.26, 0.5, 0.02], [x + 0.26, 0.05, 0.02]], 0.026, 0.07); kit.run('black', [[x - 0.02, 0.6, 0.15], [x - 0.02, 0.3, 0.17], [x - 0.12, 0.05, 0.1]], 0.009, 0.08) }
  for (let k = 0; k < 4; k++) { const x = -1.98 + k * 0.4; kit.box('panel', [x, -0.02, 0.02], [0.376, 0.62, 0.5], 0.01, 0, null); kit.box('dark', [x, 0.18, 0.272], [0.31, 0.13, 0.008], 0.004); for (let j = 0; j < 9; j++) kit.box('black', [x, 0.04 - j * 0.026, 0.27], [0.3, 0.012, 0.006], 0.002); kit.box('steel', [x + 0.13, 0.18, 0.279], [0.01, 0.08, 0.014], 0.003); kit.box('screen', [x - 0.12, 0.22, 0.2765], [0.03, 0.006, 0.002], 0.001) }
}

function* hall(kit: Kit) {
  const rack = (x: number, w: number, h: number) => { kit.box('panel', [x, floor + h / 2, -1.28], [w - 0.01, h, 0.62], 0.012, 0, null); kit.box('dark', [x, floor + h * 0.34, -0.968], [w * 0.74, h * 0.3, 0.006], 0.003); for (let j = 0; j < 14; j++) kit.box('black', [x, floor + h * (0.205 + j * 0.0205), -0.963], [w * 0.68, h * 0.009, 0.006], 0.002); kit.box('steel', [x + w * 0.38, floor + h * 0.62, -0.955], [0.014, 0.22, 0.02], 0.004); kit.box('dark', [x, floor + h * 0.86, -0.968], [w * 0.74, 0.004, 0.004], 0.001); kit.box('screen', [x - w * 0.3, floor + h * 0.9, -0.967], [0.05, 0.007, 0.002], 0.001) }
  for (const [x, w, h] of [[-4.5, 0.62, 2.75], [-3.87, 0.62, 2.75], [-3.24, 0.62, 2.75], [-2.6, 0.62, 3.1], [2.96, 0.68, 2.6], [3.66, 0.68, 2.6]] as const) rack(x, w, h)
  yield
  // Over the chamber: air, water, wires.
  kit.box('dark', [-0.33, 3.32, -0.86], [4.4, 0.32, 0.3], 0.016); for (let x = -2.3; x < 1.8; x += 0.34) { kit.box('black', [x, 3.32, -0.708], [0.24, 0.17, 0.006], 0.003); for (let j = 0; j < 5; j++) kit.box('dark', [x, 3.262 + j * 0.029, -0.704], [0.23, 0.007, 0.008], 0.002) }
  for (const x of [-2.1, -1.2, -0.3, 0.6, 1.5]) { kit.run('steel', [[x, 3.46, -0.9], [x, 3.9, -0.92], [x + 0.2, 4.1, -1.02], [x + 0.2, 5.4, -1.05]], 0.07, 0.16, 20); kit.flange('mill', [x, 3.5, -0.9], [0, 1, 0], 0.112, 0.07, 0.02, 10); for (const y of [3.62, 3.7]) kit.turn('dark', [x, y, -0.9], [0, 1, 0], [[0.07, 0], [0.079, 0.002], [0.079, 0.018], [0.07, 0.02]], 28) }
  for (let k = 0; k < 6; k++) { const s = k * 0.036, r = k % 3 === 1 ? 0.009 : 0.013; kit.run(k === 4 ? 'copper' : k % 3 === 1 ? 'black' : 'steel', [[-4.7, 2.62 + s, -0.9], [-2.56, 2.62 + s, -0.9], [-2.56, 3.17 + s, -0.64], [1.94 + s, 3.17 + s, -0.62], [1.94 + s, 1.3 + s, -0.64], [2.6, 1.3 + s, -0.64], [2.6, 1.3 + s, -0.9], [3.9, 1.3 + s, -0.9]], r, 0.09) }
  for (const x of [-2.0, -0.9, 0.2, 1.3]) { kit.box('mill', [x, 3.26, -0.6], [0.03, 0.27, 0.012], 0.003); for (const y of [3.14, 3.38]) kit.screw([x, y, -0.594], [0, 0, 1], 0.008) }
  yield
  // Wafers come in from the right, twenty-five to a box.
  kit.box('panel', [2.98, 0.4, -0.16], [0.72, 1.7, 1.12], 0.016, 0, null); kit.box('dark', [2.98, 0.86, 0.401], [0.46, 0.34, 0.01], 0.008); kit.box('screen', [2.98, 0.87, 0.4065], [0.34, 0.2, 0.002], 0.002); kit.box('dark', [2.98, 0.32, 0.401], [0.62, 0.004, 0.004], 0.001); for (let j = 0; j < 8; j++) kit.box('black', [2.98, 0.06 - j * 0.03, 0.4], [0.5, 0.012, 0.006], 0.002)
  kit.box('mill', [3.56, 0.36, -0.12], [0.46, 0.036, 0.5], 0.008); kit.box('panel', [3.52, -0.05, -0.12], [0.36, 0.8, 0.42], 0.012, 0, null); kit.box('amber', [3.56, 0.56, -0.12], [0.36, 0.33, 0.36], 0.03); kit.box('amber', [3.56, 0.735, -0.12], [0.16, 0.02, 0.16], 0.008); for (let k = 0; k < 25; k++) kit.rod('steel', [3.56, 0.425 + k * 0.01, -0.12], [0, 1, 0], 0.0011, 0.15, 0.15, 40)
}

/** What the light touches goes into one box, the mirrors; everything else into another, so that it can be kept dark. */
export function* buildChassis(glass: Kit, kit: Kit): Generator<void, Tiles[]> {
  yield* chamber(kit); yield
  for (let i = entry + 1; i < stops.length - 1; i++) if (stops[i]!.id !== 'mask') { mirror(glass, kit, i); yield }
  optics(kit); yield
  yield* light(glass, kit); yield
  yield* below(kit); yield
  yield* hall(kit)
  // The two mirrors made of hundreds of little ones.
  const field: P2[] = [], pupil: P2[] = [], fr = stops[2]!.wide * 1.02, pr = stops[3]!.wide * 1.02
  for (let a = -5; a <= 5; a++) for (let b = -26; b <= 26; b++) { const x = b * 0.0092, z = a * 0.0435; if (Math.hypot(x, Math.abs(z) + 0.012) < fr) field.push([x, z]) }
  for (let a = -16; a <= 16; a++) for (let b = -18; b <= 18; b++) { const x = (b + (a & 1) * 0.5) * 0.0118, z = a * 0.0102; if (Math.hypot(x, z) < pr) pupil.push([x, z]) }
  return [{ stop: 2, shape: new BoxGeometry(0.0082, 0.007, 0.0415), spots: field, loose: 0.09 }, { stop: 3, shape: new CylinderGeometry(0.0053, 0.0053, 0.008, 12), spots: pupil, loose: 0.12 }]
}
