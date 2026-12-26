/**
 * Builds the spaceship of this world and works out, for every corner, which parts of the sky it can see and what the hull around it throws back.
 * node build-ship.mjs ../assets/ship.gz   (writes the mesh and ship-light.gz)
 */
import { writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { add, ball, box, cross, dot, hoop, lathe, mul, pipe, plate, random, Shape, standing, STUFF as S, sub, TAU, unit } from './ship-kit.mjs'

const ship = new Shape(), rnd = random(7), pick = list => list[Math.floor(rnd() * list.length)], between = (a, b) => a + (b - a) * rnd()
const lamps = []
const put = (shape, where) => ship.put(shape, where)
const at = (x, y, z) => ({ at: [x, y, z] })
const bar = (a, b, r, stuff = S.metal, tone = 1, sides = 6) => put(pipe([a, b], r, stuff, tone, { sides, step: 3 }))

/** Plates all over a cylinder, a few missing, each its own shade: this is what makes a hull look built. */
function clad(r, z0, z1, rows, columns, { stuff = S.hull, tone = .9, rise = .05, gap = .05, skip = 0, r1 = r, keep = () => true, turn = 0 } = {}) {
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
    const a0 = turn + TAU * i / columns, a1 = turn + TAU * (i + 1) / columns, z = z0 + (z1 - z0) * j / rows, zz = z0 + (z1 - z0) * (j + 1) / rows, w = gap / r / 2
    if (rnd() < skip || !keep((a0 + a1) / 2, (z + zz) / 2)) continue
    const R = r + (r1 - r) * j / rows, RR = r + (r1 - r) * (j + 1) / rows, shade = tone * (rnd() < .1 ? between(.55, .75) : between(.88, 1.04))
    put(plate(R, z + gap / 2, zz - gap / 2, a0 + w, a1 - w, rise * between(.7, 1.3), rnd() < .06 ? S.quilt : stuff, shade, { r1: RR, edge: .035 }))
  }
}
/** Small boxes, lids and lines that sit on a hull. */
function clutter(r, z0, z1, a0, a1, count) {
  for (let i = 0; i < count; i++) {
    const a = between(a0, a1), z = between(z0, z1), kind = rnd(), where = standing(r, a, z, pick([0, Math.PI / 2]))
    if (kind < .45) { const h = between(.12, .4); put(box(between(.3, .9), between(.3, 1.3), h, pick([S.hull, S.quilt, S.hull, S.dark]), between(.6, 1), { bevel: .03 }), { ...where, at: mul(where.at, 1).map((v, k) => k < 2 ? v * (1 + h / 2 / r) : v) }) }
    else if (kind < .7) put(lathe([[0, .3], [.14, .3], [.2, .24], [.2, .001]].map(([x, y]) => [x, y * between(.8, 1.4)]), pick([S.metal, S.hull]), between(.6, 1), { sides: 12 }), where)
    else { const l = between(1, 3), b = standing(r, a, z).at, e = standing(r, a, z + l).at, out = standing(r, a, z).z; put(pipe([b, add(b, mul(out, .16)), add(e, mul(out, .16)), e], .035, S.metal, .9, { sides: 6 })) }
  }
}
/** Handrails run along every module that people climb over. */
function rail(r, a, z0, z1) {
  const n = Math.round((z1 - z0) / 1.6), out = standing(r, a, 0).z, h = .22
  put(pipe([add(standing(r, a, z0).at, mul(out, 0)), add(standing(r, a, z0 + .08).at, mul(out, h)), add(standing(r, a, z1 - .08).at, mul(out, h)), standing(r, a, z1).at], .03, S.paint, .8, { sides: 6, step: 1.6 }))
  for (let i = 1; i < n; i++) { const p = standing(r, a, z0 + (z1 - z0) * i / n).at; bar(p, add(p, mul(out, h)), .022, S.metal, .8, 5) }
}
const porthole = (r, a, z, size = .4) => {
  const w = standing(r, a, z)
  put(lathe([[-.05, size * 1.5], [.1, size * 1.5], [.17, size * 1.38], [.17, size * 1.08], [.13, size], [-.04, size]], S.metal, .75, { sides: 20, sharp: 50 }), w)
  const pane = lathe([[.088, size * 1.02], [.1, .001]], S.glass, 1, { sides: 20 }); pane.t = pane.p.map(p => [p[0] / size * .8, p[1] / size * .8]); put(pane, w)
}
const flood = (r, a, z, aim, power, spread = .55) => {
  const w = standing(r, a, z), p = add(w.at, mul(w.z, .55)); bar(w.at, p, .035); const d = unit(aim)
  const x = unit(cross(Math.abs(d[2]) < .9 ? [0, 0, 1] : [1, 0, 0], d)), y = cross(d, x)
  put(lathe([[-.22, .001], [-.22, .1], [.1, .16], [.12, .16], [.12, .13], [.05, .12]], S.dark, 1, { sides: 12 }), { at: p, x, y, z: d }); put(lathe([[.05, .125], [.06, .001]], S.lamp, 1, { sides: 12 }), { at: p, x, y, z: d })
  lamps.push({ p: add(p, mul(d, .2)), d, power: power * 2.6, spread })
}

// ---- the bridge: a ring of slanted windows round a docking port
{
  const z = 40.6, R = 3.1, r = 1.75, n = 8, slope = 2.5
  put(lathe([[z - 1.6, 3.55], [z - 1.3, 3.62], [z - .5, 3.62], [z - .25, 3.45], [z, R + .16]], S.hull, .86, { sides: 48 }))
  const corner = (k, t, lift = 0) => { const a = TAU * (k + .5) / n, q = R + (r - R) * t; const o = lift; return [Math.cos(a) * (q + o), Math.sin(a) * (q + o), z + slope * t + o * .8] }
  for (let k = 0; k < n; k++) {
    const A = corner(k, .07), B = corner(k + 1, .07), C = corner(k + 1, .93), D = corner(k, .93), normal = unit(cross(sub(B, A), sub(D, A))), out = dot(normal, [Math.cos(TAU * (k + 1) / n), Math.sin(TAU * (k + 1) / n), .5]) > 0 ? normal : mul(normal, -1)
    const pane = new Shape(), N = 5, ids = []
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const u = i / N, v = j / N, p = add(add(mul(A, (1 - u) * (1 - v)), mul(B, u * (1 - v))), add(mul(C, u * v), mul(D, (1 - u) * v))); ids.push(pane.vertex(add(p, mul(out, -.06)), out, [u * 2 - 1, v * 2 - 1], S.glass, .8)) }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) pane.quad(ids[j * (N + 1) + i], ids[j * (N + 1) + i + 1], ids[(j + 1) * (N + 1) + i + 1], ids[(j + 1) * (N + 1) + i])
    put(pane)
    put(pipe([corner(k, -.02), corner(k, 1.02)], .13, S.hull, .72, { sides: 8 }))
    const E = corner(k, .06), F = corner(k + 1, .06), G = corner(k, .95), H = corner(k + 1, .95)
    put(pipe([E, F], .1, S.hull, .72, { sides: 8 })); put(pipe([G, H], .1, S.hull, .72, { sides: 8 }))
    // shutters folded back below the panes
    const m = TAU * (k + 1) / n; put(box(1.7, 1.15, .07, S.quilt, .85, { bevel: .03, step: .6 }), standing(3.72, m, z - .95))
  }
  put(lathe([[z + slope - .1, r + .1], [z + slope + .12, r + .12], [z + slope + .16, 1.45], [z + slope + .55, 1.4], [z + slope + .62, 1.32], [z + slope + .62, .98], [z + slope + .3, .92], [z + slope + .3, .001]], S.metal, .8, { sides: 40 }))
  for (let k = 0; k < 6; k++) { const a = TAU * k / 6 + .3; put(box(.34, .2, .5, S.dark, 1), { at: [Math.cos(a) * 1.18, Math.sin(a) * 1.18, z + slope + .72] }) }
}

// ---- where people live: two clad modules with a narrower joint between them
const module = (z0, z1, R, rows, columns, tone, turn) => {
  put(lathe([[z0 - 1.1, R * .62], [z0 - .9, R * .7], [z0 - .1, R * .97], [z0, R], [z1, R], [z1 + .1, R * .97], [z1 + .9, R * .7], [z1 + 1.1, R * .62]], S.dark, 2.2, { sides: 56, step: 1.2 }))
  clad(R + .02, z0 + .1, z1 - .1, rows, columns, { tone, turn, skip: .035 })
  clad(R * .985, z0 - .88, z0 - .1, 1, columns, { tone: tone * .85, turn, r1: R * .985, rise: -.02, keep: () => false })
  for (const z of [z0, z1]) put(lathe([[z - .16, R + .02], [z - .13, R + .14], [z + .13, R + .14], [z + .16, R + .02]], S.metal, .85, { sides: 64, sharp: 25 }))
}
module(25.6, 37.6, 3.7, 6, 14, .95, .1)
module(14.4, 22.4, 3.35, 4, 12, .9, .22)
put(lathe([[37.4, 3.3], [39.2, 3.5]], S.dark, 2, { sides: 48 }))
put(lathe([[22.2, 2.4], [25.8, 2.4]], S.quilt, .85, { sides: 40, step: .6 })); for (let i = 0; i < 4; i++) put(hoop(2.44, .07, S.metal, .8), at(0, 0, 22.9 + i * .75))
for (const a of [.55, 1.7, 2.75, 3.6, 4.9, 5.8]) rail(3.82, a, 26.2, 37)
for (const a of [.9, 2.4, 4.1, 5.5]) rail(3.45, a, 14.8, 22)
clutter(3.76, 26, 37, 0, TAU, 34); clutter(3.42, 15, 22, 0, TAU, 24)
for (const [a, zs] of [[.33, [28, 29.6, 31.2, 32.8, 34.4]], [2.98, [28, 29.6, 32.8, 34.4]], [4.45, [30, 33.2]], [1.35, [27.6, 35.4]]]) for (const z of zs) porthole(3.74, a, z)
for (const [a, zs] of [[.55, [16.6, 18.4, 20.2]], [3.4, [16.6, 20.2]], [4.9, [18.4]]]) for (const z of zs) porthole(3.38, a, z, .36)

// thruster pods on the shoulders
for (let k = 0; k < 4; k++) {
  const a = TAU * k / 4 + .8, z = 23.9, w = standing(2.4, a, z); bar(w.at, add(w.at, mul(w.z, 1.9)), .2, S.metal, .8, 10)
  const c = add(w.at, mul(w.z, 2.1)); put(box(1, 1.5, .8, S.quilt, .9, { bevel: .1, step: .5 }), { ...w, at: c })
  for (const [d, s] of [[w.y, 1], [w.y, -1], [w.x, 1], [w.x, -1]]) { const z = mul(d, s), x = w.z, y = cross(z, x); put(lathe([[0, .09], [.12, .1], [.46, .2], [.48, .19], [.14, .07], [.14, .001]], S.bell, 1, { sides: 14, step: .3 }), { at: add(c, mul(z, d === w.y ? .74 : .49)), x, y, z }) }
}

// ---- the spine: a square lattice with everything that has to run from the reactor to the crew
const T = 1.75, zA = -17, zB = 14.2, bays = 10, L = (zB - zA) / bays, corners = [[T, T], [-T, T], [-T, -T], [T, -T]]
for (let b = 0; b <= bays; b++) {
  const z = zA + b * L
  corners.forEach(([x, y], k) => {
    const [X, Y] = corners[(k + 1) % 4]
    bar([x, y, z], [X, Y, z], .075, S.metal, .95); put(box(.42, .42, .5, S.metal, .8, { bevel: .06, step: .5 }), at(x, y, z))
    if (b < bays) { bar([x, y, z], [x, y, z + L], .12, S.metal, 1, 8); if ((b + k) % 2) bar([x, y, z], [X, Y, z + L], .06, S.metal, .85); else bar([X, Y, z], [x, y, z + L], .06, S.metal, .85) }
  })
}
put(pipe([[.5, .4, zA], [.5, .4, zB + 1]], .3, S.quilt, .85, { sides: 14, step: 1 })); put(pipe([[-.55, .3, zA], [-.55, .3, zB + 1]], .22, S.foil, .9, { sides: 12, step: 1 })); put(pipe([[0, -.6, zA], [0, -.6, zB + 1]], .26, S.metal, .7, { sides: 12, step: 1 }))
for (let i = 0; i < 26; i++) { const z = zA + 1 + i * 1.18; put(hoop(.36, .05, S.metal, .7, { sides: 14, round: 6 }), at(.5, .4, z)) }
for (let b = 0; b < bays; b++) for (const [x, y, w, h] of [[T, 0, .5, 1.6], [0, T, 1.7, .5], [-T, 0, .5, 1.5], [0, -T, 1.6, .5]]) if (rnd() < .72) { const z = zA + (b + .5) * L, d = between(1.1, 2.2); put(box(w * between(.7, 1.3), h * between(.7, 1.1), d, pick([S.quilt, S.hull, S.hull, S.foil, S.dark]), between(.65, 1), { bevel: .05, step: .7 }), at(x, y, z)); if (rnd() < .5) put(box(w * .6, h * .5, d * .4, S.metal, .7), at(x * 1.16, y * 1.16, z + between(-.4, .4))) }

// ---- propellant: four long tanks and four round ones, wrapped in cloth, strapped to the spine
for (let k = 0; k < 4; k++) {
  const a = TAU * k / 4, c = [Math.cos(a) * 4.75, Math.sin(a) * 4.75, 0], R = 2.55, z0 = -14.6, z1 = -3.4
  const cap = (z, s) => Array.from({ length: 9 }, (_, i) => { const t = Math.PI / 2 * i / 8; return [z + s * Math.sin(t) * R * .72, Math.max(.001, Math.cos(t) * R)] })
  put(lathe([...cap(z0, -1).reverse(), ...cap(z1, 1)], S.quilt, k % 2 ? .97 : .9, { sides: 48, step: .8, sharp: 40, phase: a }), { at: c })
  for (const z of [z0 + .3, -10.9, -7.1, z1 - .3]) { put(hoop(R + .03, .09, S.metal, .7, { sides: 48, round: 6 }), { at: add(c, [0, 0, z]) }); const inner = [Math.cos(a) * 1.6, Math.sin(a) * 1.6, z], side = [-Math.sin(a), Math.cos(a), 0]; for (const s of [-1, 1]) bar(add(inner, mul(side, s * 1.3)), add(add(c, [0, 0, z]), add(mul([Math.cos(a), Math.sin(a), 0], -1.9), mul(side, s * 1.7))), .08) }
  put(pipe([add(c, [0, 0, z0 - 1.8]), add(c, [0, 0, z0 - 2.4]), [Math.cos(a) * 3, Math.sin(a) * 3, z0 - 2.9], [Math.cos(a) * 1.2, Math.sin(a) * 1.2, z0 - 2.9]], .16, S.foil, .9, { sides: 10, step: .6 }))
  put(pipe([add(c, [Math.cos(a) * 2.68, Math.sin(a) * 2.68, z0]), add(c, [Math.cos(a) * 2.68, Math.sin(a) * 2.68, z1])], .07, S.metal, .8, { sides: 6, step: 1 })); clutterTank(c, a, R)
  const b = a + TAU / 8, d = [Math.cos(b) * 3.7, Math.sin(b) * 3.7, 1.3]; put(ball(1.5, S.foil, 1, { sides: 40, rings: 22 }), { at: d }); put(hoop(1.53, .06, S.metal, .7, { sides: 40, round: 6 }), { at: d }); for (const s of [-1, 1]) bar([Math.cos(b) * 2.2, Math.sin(b) * 2.2, 1.3 + s * 1.2], add(d, [0, 0, s * .9]), .07)
}
function clutterTank(c, a, R) { for (let i = 0; i < 7; i++) { const b = a + between(-1.6, 1.6), w = standing(R, b, between(-13.6, -4.6)); put(box(between(.4, .9), between(.5, 1.2), .2, pick([S.hull, S.metal]), between(.6, .95), { bevel: .04 }), { ...w, at: add(w.at, c) }) } }

// ---- radiators: two wings of four panels, feed pipes along the hinge
for (const side of [-1, 1]) {
  const z = 8.2, y = 0; bar([side * T, y, z], [side * 4.4, y, z], .22, S.metal, .9, 12); bar([side * T, y, z - 2.4], [side * 4.4, y, z], .09); bar([side * T, y, z + 2.4], [side * 4.4, y, z], .09)
  put(pipe([[side * 1.8, .35, z], [side * 4.5, .35, z], [side * 4.5, .35, z - 3.9]], .09, S.foil, .9, { sides: 8 })); put(pipe([[side * 1.8, -.35, z], [side * 4.5, -.35, z], [side * 4.5, -.35, z + 3.9]], .09, S.foil, .9, { sides: 8 }))
  put(box(.36, .5, 8.4, S.metal, .8, { bevel: .06, step: .7 }), at(side * 4.4, y, z))
  for (let k = 0; k < 4; k++) {
    const x = side * (6.55 + k * 3.95), tilt = (k % 2 ? 1 : -1) * .06, w = 3.7
    put(box(w, .09, 7.8, S.fins, k === 2 && side < 0 ? .84 : between(.93, 1), { bevel: .03, step: .55 }), { at: [x, tilt, z], x: unit([1, side * tilt * 1.4, 0]), y: unit([-side * tilt * 1.4, 1, 0]), z: [0, 0, 1] })
    for (const e of [-1, 1]) { bar([x - w / 2, tilt, z + e * 3.95], [x + w / 2, tilt, z + e * 3.95], .075, S.metal, .85); put(box(.3, .3, .5, S.metal, .7), at(x + side * w / 2, tilt, z + e * 3.6)) }
    for (const e of [-.62, .62]) bar([x - w / 2, tilt + .1, z + e * 3.9], [x + w / 2, tilt + .1, z + e * 3.9], .035, S.metal, .8)
  }
}

// ---- dish, whip aerials, a crane arm folded along the spine
{
  const base = [0, 3.4, 18.4], top = [0, 7.6, 18.9]; bar(base, top, .14, S.metal, .9, 10); bar([0, 3.4, 16.6], [0, 6.4, 18.75], .06); bar([-.9, 3.3, 18.4], [0, 6.4, 18.75], .06)
  const d = unit([.35, .55, .76]), x = unit(cross([0, 1, 0], d)), y = cross(d, x), D = 2.3, dish = Array.from({ length: 11 }, (_, i) => { const r = Math.max(.001, D * i / 10); return [r * r * .17, r] })
  put(lathe([...dish, ...dish.map(([a, b]) => [a - .06, b]).reverse()].reverse(), S.hull, .98, { sides: 44, sharp: 30, step: 9 }), { at: top, x, y, z: d }); put(hoop(D, .06, S.metal, .8, { sides: 44, round: 6 }), { at: add(top, mul(d, D * D * .17)), x, y, z: d })
  const focus = add(top, mul(d, 1.75)); for (let k = 0; k < 3; k++) { const a = TAU * k / 3 + .4; bar(add(top, add(mul(d, .6), add(mul(x, Math.cos(a) * 1.85), mul(y, Math.sin(a) * 1.85)))), focus, .035, S.metal, .8, 5) } put(lathe([[-.25, .001], [-.25, .2], [.18, .13], [.18, .001]], S.dark, 1, { sides: 14 }), { at: focus, x, y, z: d })
  for (const [a, z, l, lean] of [[2.2, 36.6, 5.2, .5], [2.35, 36.6, 3.8, .3], [5.3, 15.2, 4.4, -.3]]) { const w = standing(3.6, a, z); bar(w.at, add(w.at, add(mul(w.z, l), [0, 0, lean * l])), .028, S.metal, .8, 5); put(box(.3, .3, .3, S.dark, 1), { ...w, at: w.at }) }
  const arm = [[-1.75, 2.1, 12.6], [-2.05, 2.75, 10], [-2, 2.6, 4.4], [-2.3, 2.9, 1.2]]; put(pipe(arm, .17, S.hull, .95, { sides: 12, step: .8 })); for (const p of arm) put(ball(.3, S.metal, .75, { sides: 16, rings: 8 }), { at: p })
}

// ---- a small lander on its port: something with a known size
{
  const w = standing(3.35, -1.9, 18.4), z = w.z, x = [0, 0, 1], y = cross(z, x), frame = { at: w.at, x, y, z }
  put(lathe([[0, 1.05], [.5, 1.05], [.6, .95], [1, .95], [1.05, 1.5], [1.2, 1.72], [2.9, 1.95], [3.2, 1.9], [3.32, 1.6], [3.32, .001]], S.hull, .95, { sides: 40, step: .6 }), frame)
}

// ---- the end nobody goes to: a shield, the reactor, three engines
put(lathe([[-20.6, .001], [-20.6, 4.2], [-20.45, 4.35], [-19.5, 4.35], [-19.3, 4.2], [-19.3, .001]], S.hull, .82, { sides: 64, step: .8 })); put(hoop(4.36, .1, S.metal, .7, { sides: 64, round: 6 }), at(0, 0, -20))
for (let k = 0; k < 12; k++) { const a = TAU * k / 12, c = Math.cos(a), s = Math.sin(a); put(box(.35, 2.7, .16, S.metal, .75, { step: .8 }), { at: [c * 2.75, s * 2.75, -19.24], x: [-s, c, 0], y: [c, s, 0], z: [0, 0, 1] }) }
for (const [x, y] of corners) bar([x, y, zA], [x * 1.25, y * 1.25, -19.4], .13, S.metal, .9, 8)
for (let k = 0; k < 8; k++) { const a = TAU * k / 8 + .2, b = a + .42; bar([Math.cos(a) * 3.3, Math.sin(a) * 3.3, -20.5], [Math.cos(b) * 2.1, Math.sin(b) * 2.1, -26.2], .1, S.metal, .8, 8); bar([Math.cos(a) * 3.3, Math.sin(a) * 3.3, -20.5], [Math.cos(a - .42) * 2.1, Math.sin(a - .42) * 2.1, -26.2], .1, S.metal, .8, 8) }
put(lathe([[-26.4, .001], [-26.4, 1.75], [-26.2, 1.9], [-25.9, 1.9], [-25.7, 1.7], [-21.9, 1.7], [-21.6, 1.5], [-21.2, 1], [-20.6, 1]], S.dark, 2.4, { sides: 48, step: .7 })); for (let i = 0; i < 6; i++) put(hoop(1.72, .08, i % 2 ? S.foil : S.metal, .8, { sides: 44, round: 6 }), at(0, 0, -22.2 - i * .62))
put(lathe([[-27, 2.5], [-26.9, 2.62], [-26.5, 2.62], [-26.4, 2.5], [-26.4, .001]], S.metal, .7, { sides: 48 })); put(lathe([[-27, .001], [-27, 2.5]], S.metal, .5, { sides: 48 }))
export const engines = []
for (let k = 0; k < 3; k++) {
  const a = TAU * k / 3 + Math.PI / 2, c = [Math.cos(a) * 2.25, Math.sin(a) * 2.25, 0], out = [], inn = [], z0 = -29.2, len = 5.2
  for (let i = 0; i <= 14; i++) { const t = i / 14, r = .42 + 1.5 * Math.pow(t, .62) - .12 * t; out.push([z0 - len * t, r + .06]); inn.push([z0 - len * t, r]) }
  put(lathe([...out.slice().reverse()], S.bell, 1, { sides: 48, step: 9, sharp: 60 }), { at: c }); put(lathe([[z0 - len, out[14][1] + .03], ...inn.slice().reverse()].reverse(), S.bell, .55, { sides: 48, step: 9, sharp: 60 }), { at: c })
  put(lathe(inn.slice(0, 1).concat([[z0 + .05, .001]]).reverse(), S.dark, 1, { sides: 24 }), { at: c })
  put(lathe([[z0, .5], [z0 + .25, .72], [z0 + 1.5, .78], [z0 + 1.75, .6], [z0 + 2.3, .6]], S.metal, .75, { sides: 28, step: .5 }), { at: c }); for (const i of [2, 4, 7, 10]) put(hoop(out[i][1] + .02, .06, S.metal, .6, { sides: 40, round: 6 }), { at: add(c, [0, 0, out[i][0]]) }); put(hoop(out[14][1], .08, S.metal, .55, { sides: 48, round: 6 }), { at: add(c, [0, 0, out[14][0]]) })
  for (const s of [-1, 1]) { const b = a + s * .55; bar([Math.cos(b) * 2.5, Math.sin(b) * 2.5, -27], add(c, [Math.cos(b) * .95, Math.sin(b) * .95, z0 - 1]), .09, S.metal, .9, 8) }
  put(pipe([add(c, [.5, 0, z0 + 1.8]), add(c, [1.05, .2, z0 + 1.2]), add(c, [1.1, .2, z0 - .4]), add(c, [.86, .1, z0 - .9])], .1, S.foil, .9, { sides: 8, step: .4 }))
  engines.push([...c.slice(0, 2), z0 - len])
}

// ---- work lights: small pools of light, so the night side is not a black hole of its own
flood(3.75, 1.1, 25.9, [Math.cos(1.1) * -.12, Math.sin(1.1) * -.12, 1], 9); flood(3.75, 4.3, 37.3, [Math.cos(4.3) * -.12, Math.sin(4.3) * -.12, -1], 9); flood(3.75, 5.6, 25.9, [Math.cos(5.6) * -.1, Math.sin(5.6) * -.1, 1], 8)
flood(3.4, 2.6, 14.6, [.35, -.3, -1], 16, .6); flood(3.4, -.7, 14.6, [-.3, .3, -1], 16, .6); flood(3.4, 3.6, 22.2, [-Math.cos(3.6) * .12, -Math.sin(3.6) * .12, -1], 7)
for (const [x, y, z] of [[1.2, 1.2, 1.6], [-1.2, -1.2, -8]]) lamps.push({ p: [x, y, z], d: [0, 0, 1], power: 2.2, spread: -1.1 })

// ---- lights that others steer by: red to port, green to starboard, white fore and aft
for (const [x, tone] of [[-1, .5], [1, .75]]) for (const z of [4.4, 12]) { put(box(.24, .24, .3, S.dark, 1), at(x * 20.4, x > 0 ? .06 : .06, z)); put(ball(.13, S.lamp, tone, { sides: 12, rings: 8 }), at(x * 20.4, .24, z)) }
put(ball(.13, S.lamp, 1.25, { sides: 12, rings: 8 }), at(0, 3.98, 36.4)); put(ball(.13, S.lamp, 1.25, { sides: 12, rings: 8 }), at(0, -4.5, -19.9))

export { ship, lamps }
if (process.argv[2]) (await import('./bake-ship.mjs')).bake(ship, lamps, process.argv[2], { writeFileSync, gzipSync })
