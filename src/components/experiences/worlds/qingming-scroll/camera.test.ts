import * as T from 'three'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { Eye, EYES, type Shot } from './camera'
import { COVER, DAY_SHOT, PLACES, STOPS } from './content'
import { Ground } from './ground'
import { listen, listenKeys } from './hands'
import { deckHeight, footing, fromBridge, onBridge } from './land'
import { buildTown } from './town'

const FRAME = 1 / 60, SHOT: Shot = { at: [-48, 4, 34], yaw: 0.4, pitch: 0.4, dist: 60, fov: 30, sway: 0 }
let ground: Ground, eye: Eye
beforeAll(() => { const town = buildTown(1); ground = new Ground(town.blocks, [...town.chunks, town.deck]); while (ground.read()); }, 120_000)
beforeEach(() => { eye = new Eye(SHOT, ground); eye.camera.aspect = 1.6; run(0.1) })
const run = (seconds: number, each?: () => void) => { for (let t = 0; t < seconds; t += FRAME) { each?.(); eye.update(FRAME) } }
/** The way the picture faces. */
const facing = () => eye.camera.getWorldDirection(new T.Vector3())
const place = () => eye.camera.position.clone()
/** Above zero if `b` lies to the right of `a`, seen from above. */
const rightward = (a: T.Vector3, b: T.Vector3) => a.x * b.z - a.z * b.x
const right = () => { const d = facing(); return new T.Vector3(-d.z, 0, d.x).normalize() }
const level = () => { const d = facing(); d.y = 0; return d.normalize() }
const onScreen = (p: T.Vector3) => { eye.camera.updateMatrixWorld(); return p.clone().project(eye.camera) }
/** Places all over the picture that lie on something, and where they are on the screen. */
const grid = () => { const out: { g: T.Vector3; a: T.Vector3 }[] = []; for (let x = -0.8; x <= 0.8; x += 0.2) for (let y = -0.8; y <= 0.4; y += 0.2) { const g = eye.pick(x, y); if (g.distanceTo(place()) < 260) out.push({ g, a: onScreen(g) }) } return out }
const street = (yaw = 1.62) => { eye.walk(-50, 33, yaw); run(0.1) }

describe('on foot', () => {
  it('pulls the picture along: a drag to the right moves everything to the right, a drag to the left to the left', () => { for (const finger of [false, true]) for (const [dx, dy] of [[90, 0], [-90, 0], [0, 90], [0, -90]] as const) { street(); const all = grid(); expect(all.length).toBeGreaterThan(20); eye.drag(dx, dy, 900, finger, false); run(0.1); for (const { g, a } of all) { const b = onScreen(g); expect((b.x - a.x) * dx - (b.y - a.y) * dy).toBeGreaterThan(2) } } })
  it('goes up when the picture is pulled down, and down when it is pushed up', () => { street(); const a = facing().y; eye.turn(0, 150, 900); run(0.1); expect(facing().y).toBeGreaterThan(a + 0.1); eye.turn(0, -300, 900); run(0.1); expect(facing().y).toBeLessThan(a - 0.1) })
  it('looks the same way with the right button', () => { street(); const a = facing(); eye.drag(80, 0, 900, false, true); run(0.1); expect(rightward(a, facing())).toBeLessThan(-0.05) })
  it('coasts a little after a flick, the same way, and then rests', () => { street(); eye.hold(true); run(0.2, () => eye.turn(14, 0, 900)); eye.hold(false); const a = facing(); run(0.5); const b = facing(); expect(rightward(a, b)).toBeLessThan(-0.01); run(1); const c = facing(); run(0.5); expect(facing().angleTo(c)).toBeLessThan(1e-3) })
  it('does not coast for those who ask for less motion', () => { eye.calm = true; street(); eye.hold(true); run(0.2, () => eye.turn(14, 0, 900)); eye.hold(false); const a = facing(); run(0.5); expect(facing().angleTo(a)).toBeLessThan(1e-4) })
  it('walks ahead with W and the up arrow, back with S and the down arrow', () => { for (const [key, sign] of [['ahead', 1], ['back', -1]] as const) { street(); const a = place(), d = level(); eye.keys.add(key); run(1); eye.keys.clear(); expect(place().sub(a).dot(d) * sign).toBeGreaterThan(1.5) } })
  it('steps aside with A and D without turning', () => { for (const [key, sign] of [['right', 1], ['left', -1]] as const) { street(); const a = place(), r = right(), d = facing(); eye.keys.add(key); run(0.6); eye.keys.clear(); expect(place().sub(a).dot(r) * sign).toBeGreaterThan(0.7); expect(facing().angleTo(d)).toBeLessThan(1e-3) } })
  it('turns with the left and right arrows without moving', () => { for (const [key, sign] of [['turnright', 1], ['turnleft', -1]] as const) { street(); const a = place(), d = facing(); eye.keys.add(key); run(0.5); eye.keys.clear(); expect(rightward(d, facing()) * sign).toBeGreaterThan(0.2); expect(place().distanceTo(a)).toBeLessThan(0.1) } })
  it('follows the stick as it follows the keys', () => { for (const [stick, way] of [[{ x: 0, y: -1 }, 'ahead'], [{ x: 0, y: 1 }, 'back'], [{ x: 1, y: 0 }, 'right'], [{ x: -1, y: 0 }, 'left']] as const) { street(); const a = place(), d = way === 'ahead' || way === 'back' ? level() : right(), sign = way === 'ahead' || way === 'right' ? 1 : -1; eye.stick = stick; run(0.6); eye.stick = { x: 0, y: 0 }; expect(place().sub(a).dot(d) * sign).toBeGreaterThan(0.7) } })
  it('turns to a place that was tapped before going there, and looks ahead on the way', () => {
    // North along the street: behind someone who looks south-east.
    street(1.62); const to = { x: -62, z: 33.5 }, back = Math.atan2(-(to.x + 50), -(to.z - 33)); eye.walk(-50, 33, back + Math.PI * 0.9); run(0.1); const a = place(); eye.walkTo(to.x, to.z)
    run(0.25); expect(place().distanceTo(a)).toBeLessThan(0.35)
    let b = place(), worst = 1; run(6, () => { const p = place(), step = p.clone().sub(b); step.y = 0; if (step.length() > 0.03 && p.distanceTo(a) > 2) worst = Math.min(worst, step.normalize().dot(level())); b = p })
    expect(Math.hypot(place().x - to.x, place().z - to.z)).toBeLessThan(0.6); expect(worst).toBeGreaterThan(0.8)
  })
  it('gives the head back as soon as the visitor drags on the way', () => { street(); eye.walkTo(-70, 32); run(1.5); eye.turn(500, 0, 900); run(0.1); const d = facing(), a = place(); run(1); expect(facing().angleTo(d)).toBeLessThan(0.15); expect(place().distanceTo(a)).toBeGreaterThan(1) })
  it('stops walking somewhere when a key is pressed', () => { street(); eye.walkTo(-70, 32); run(0.5); eye.keys.add('back'); run(0.2); eye.keys.clear(); expect(eye.goingTo).toBeNull() })
  it('brings what is under the hand closer and keeps it there', () => { street(); const g = eye.pick(0.4, -0.2), a = onScreen(g), wide = eye.camera.fov; for (let i = 0; i < 8; i++) { eye.zoom(0.88, 0.4, -0.2); run(0.05) } run(1); const b = onScreen(g); expect(eye.camera.fov).toBeLessThan(wide * 0.6); expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(0.12) })
})

describe('from the air', () => {
  it('pulls the whole picture along, near and far, wherever the view starts', () => { for (const shot of [COVER, DAY_SHOT, ...STOPS.map(q => q.shot)]) for (const [dx, dy] of [[60, 0], [-60, 0], [0, 40], [0, -40]] as const) { eye.go({ ...shot, sway: 0 }, 0); run(0.1); /* What stands higher than the eye goes up as one comes closer. */ const all = grid().filter(q => dx || q.g.y < place().y - 3); eye.drag(dx, dy, 900, false, false, [dx / 720, -0.4 - dy / 450]); eye.update(0); eye.update(0); for (const { g, a } of all) { const b = onScreen(g); expect((b.x - a.x) * dx - (b.y - a.y) * dy).toBeGreaterThan(0) } } })
  it('keeps the place that was taken hold of under the hand', () => { eye.go({ ...SHOT, pitch: 0.7 }, 0); run(0.1); for (const [x, y] of [[-0.3, -0.5], [0.4, 0.2]] as const) { const g = eye.pick(x, y); eye.hold(true); let X = x, Y = y; for (let i = 0; i < 20; i++) { X += 0.02; Y -= 0.015; eye.drag(0.02 * 720, 0.015 * 450, 900, false, false, [X, Y]); run(0.017) } const b = onScreen(g); expect(Math.hypot(b.x - X, b.y - Y)).toBeLessThan(0.03); eye.hold(false); run(1.5) } })
  it('glides on after a throw, the same way, and then rests', () => { eye.hold(true); let X = 0; run(0.2, () => { X += 0.03; eye.drag(21.6, 0, 900, false, false, [X, 0]) }); eye.hold(false); const a = place(), side = right(); run(0.6); expect(place().sub(a).dot(side)).toBeLessThan(-1); run(3); const b = place(); run(0.5); expect(place().distanceTo(b)).toBeLessThan(0.1) })
  it('turns with the fingers that twist, round the place between them', () => { eye.go({ ...SHOT, pitch: 0.9 }, 0); run(0.1); const g = eye.pick(0.2, 0.1), up = eye.pick(0.2, 0.5), a = onScreen(g), c = onScreen(up); for (let i = 0; i < 10; i++) { eye.twist(0.03, 0.2, 0.1); run(0.02) } run(0.3); const b = onScreen(g); expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(0.03); expect(onScreen(up).x).toBeGreaterThan(c.x + 0.05) })
  it('turns the bridge on the workbench with the same hand that pulls the town', () => { eye.bench = true; const yaw = eye.now.yaw, at = eye.now.at.clone(); eye.drag(80, 0, 900, false, false, [0.1, 0]); run(0.2); expect(eye.now.yaw).toBeLessThan(yaw - 0.1); expect(eye.now.at.distanceTo(at)).toBeLessThan(0.01); eye.drag(80, 0, 900, false, true, [0.1, 0]); run(0.2); expect(eye.now.at.distanceTo(at)).toBeGreaterThan(1) })
  it('turns the town with the right button, like the other worlds', () => { // Dragged to the right, the near side of the town comes along: the eye itself moves left. Dragged down, it rises.
    const a = place(), side = right(); eye.turn(60, 0, 900); run(0.1); const b = place(); expect(b.clone().sub(a).dot(side)).toBeLessThan(-3); eye.turn(0, 100, 900); run(0.1); expect(place().y).toBeGreaterThan(b.y + 3) })
  it('goes all the way round', () => { for (let i = 0; i < 40; i++) { eye.turn(60, 0, 900); run(0.05) } expect(Math.abs(eye.now.yaw - SHOT.yaw)).toBeGreaterThan(Math.PI * 2) })
  it('carries the ground along with the hand', () => { const g = eye.pick(0, 0), a = onScreen(g); eye.pan(120, 0, 900); run(0.2); const b = onScreen(g); expect(b.x).toBeGreaterThan(a.x + 0.05); eye.pan(0, 120, 900); run(0.2); expect(onScreen(g).y).toBeLessThan(b.y - 0.05) })
  it('comes closer to what is under the pointer and moves away again', () => { const g = eye.pick(0.5, 0.3), a = onScreen(g), d = place().distanceTo(g); for (let i = 0; i < 4; i++) { eye.zoom(0.85, 0.5, 0.3); run(0.05) } run(1); const b = onScreen(g); expect(place().distanceTo(g)).toBeLessThan(d * 0.65); expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(0.05); const near = place().y; run(0.4); for (let i = 0; i < 4; i++) { eye.zoom(1.2); run(0.05) } run(1); expect(place().y).toBeGreaterThan(near * 1.3) })
  it('moves with W A S D in the direction one looks', () => { for (const [key, sign, side] of [['ahead', 1, 0], ['back', -1, 0], ['right', 1, 1], ['left', -1, 1]] as const) { eye.go(SHOT, 0); run(0.1); const a = place(), d = side ? right() : level(); eye.keys.add(key); run(0.5); eye.keys.clear(); expect(place().sub(a).dot(d) * sign).toBeGreaterThan(3) } })
  it('flies closer to a place that was tapped twice', () => { eye.go(COVER, 0); run(0.1); const g = eye.pick(0.3, 0.05), d = place().distanceTo(g); eye.dive(0.3, 0.05); run(2); expect(place().distanceTo(g)).toBeLessThan(d * 0.75) })
  it('cranes over the roofs that come between it and what it turns round', () => {
    eye.go(COVER, 0); run(0.1); for (let i = 0; i < 70; i++) {
      eye.turn(20, 0, 900); run(0.6); const p = place(), q = new T.Vector3(...COVER.at); let open = true; for (let u = 0; u < 0.6; u += 0.02) { const s = p.clone().lerp(q, u); if (s.y < ground.top(s.x, s.z) - 0.3) open = false } expect(open).toBe(true)
    }
  })
  it('never sinks below the ground, whatever the hand does', () => { for (let i = 0; i < 300; i++) { eye.turn(Math.sin(i) * 90, -60, 900); eye.pan(Math.cos(i * 0.7) * 80, Math.sin(i * 0.3) * 90, 900); if (i % 3 === 0) eye.zoom(1.02); run(0.03); if (eye.view === 'air') expect(eye.camera.position.y).toBeGreaterThan(ground.floor(eye.camera.position.x, eye.camera.position.z) + 0.2) } })
})

describe('one place, from the sky to the street', () => {
  it('sets the visitor down by coming ever closer, and lifts them off by moving away', () => {
    eye.go(COVER, 0); run(0.1); for (let i = 0; i < 60 && eye.view === 'air'; i++) { eye.zoom(0.88, 0.2, -0.1); run(0.05) } expect(eye.view).toBe('foot'); run(1.4); expect(eye.foot).not.toBeNull(); expect(ground.stand(eye.foot!.x, eye.foot!.z)).toBe(true); expect(place().y).toBeCloseTo(footing(eye.foot!.x, eye.foot!.z) + EYES, 1)
    const low = place().y; run(0.5); for (let i = 0; i < 12; i++) { eye.zoom(1.15); run(0.05) } expect(eye.view).toBe('air'); run(2); expect(place().y).toBeGreaterThan(low + 6)
  })
  it('keeps the same bearing going down and up', () => { street(0.6); const d = level(); eye.rise(); run(2); expect(level().dot(d)).toBeGreaterThan(0.98); eye.descend(); run(2); expect(eye.view).toBe('foot'); expect(level().dot(d)).toBeGreaterThan(0.9) })
  it('lands facing the same way, a little away from other people', () => { eye.busy = (x, z) => Math.hypot(x + 50, z - 33) < 6; for (const yaw of [0, 1.5, 3, -1.5]) { eye.go({ ...SHOT, at: [-50, 3, 33], yaw }, 0); run(0.1); const d = level(); eye.descend(); run(1.5); expect(eye.view).toBe('foot'); expect(level().dot(d)).toBeGreaterThan(0.6); expect(eye.busy(place().x, place().z)).toBe(false) } })
  it('comes down in the middle of the bridge when that is where one looks, and can walk on from there', () => { for (const [q, t, yaw, up] of [[0, 0, 1, 0], [-8, 4.4, 1.2, 0], [6, -4.4, -1.6, 1], [-11, 6, 1.8, 2]] as const) { const [x, z] = fromBridge(q, t); eye.go({ ...SHOT, at: [x, deckHeight(q) + up, z], yaw, pitch: 0.6, dist: 30 }, 0); run(0.1); (eye as unknown as { land: (g: T.Vector3) => void }).land(new T.Vector3(x, deckHeight(q) + up, z)); run(1.5); const f = eye.foot!; expect(Math.abs(onBridge(f.x, f.z).t)).toBeLessThan(1.8); expect(ground.roomy(f.x, f.z)).toBe(true); expect(ground.run(f.x, f.z, f.yaw, 9)).toBeGreaterThan(3) } })
  it('comes down with a step or two of room and an open way ahead, wherever one zooms in', () => {
    let seed = 11; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647
    for (let i = 0; i < 60; i++) { const yaw = r() * 6.28; eye.go({ ...SHOT, at: [-300 + r() * 520, 5, -70 + r() * 150], yaw, pitch: 0.5, dist: 30 }, 0); run(0.05); eye.descend(); run(1.5); const f = eye.foot!; expect(ground.roomy(f.x, f.z)).toBe(true); expect(ground.run(f.x, f.z, f.yaw, 9)).toBeGreaterThan(2.5) }
  })
  it('does not come down while the bridge is in pieces', () => { eye.grounded = false; for (let i = 0; i < 60; i++) { eye.zoom(0.85); run(0.05) } expect(eye.view).toBe('air') })
  it('belongs to the visitor from the first touch until they ask for the tour again', () => {
    eye.go(COVER, 3); run(1); expect(eye.free).toBe(false); eye.turn(3, 0, 900); expect(eye.free).toBe(true); const a = place(); run(1.5); expect(place().distanceTo(a)).toBeLessThan(6)
    eye.go(COVER, 1.5); expect(eye.free).toBe(false); run(3); expect(eye.now.at.distanceTo(new T.Vector3(...COVER.at))).toBeLessThan(0.1); expect(Math.abs(eye.now.dist - COVER.dist)).toBeLessThan(0.5)
  })
})

describe('getting about', () => {
  it('starts every walk somewhere with room to stand', () => { for (const p of Object.values(PLACES)) if (p.at) expect(ground.stand(p.at[0], p.at[1])).toBe(true) })
  it('crosses the bridge from bank to bank', () => { const [ax, az] = fromBridge(-24, 0), [bx, bz] = fromBridge(24, 0); eye.walk(ax, az, 0); run(0.1); eye.walkTo(bx, bz); let top = 0; run(30, () => { top = Math.max(top, place().y) }); expect(top).toBeGreaterThan(8); expect(onBridge(place().x, place().z).s).toBeGreaterThan(20) })
  it('finds the bridge when the other bank is tapped', () => { eye.walk(-13, 33.5, 0); run(0.1); const way = ground.path(eye.foot!, { x: 30, z: -28 }); expect(way.length).toBeGreaterThan(1); expect(way.some(p => Math.abs(onBridge(p.x, p.z).s) < 14)).toBe(true); for (let i = 1; i < way.length; i++) expect(ground.clear(way[i - 1]!, way[i]!)).toBe(true) })
  it('goes down to the water but not into it', () => { eye.walk(-24, -32, 0); run(0.1); const p = ground.near(-30, -12.5)!; expect(footing(p.x, p.z)).toBeLessThan(2.4); eye.walkTo(p.x, p.z); run(12); expect(footing(place().x, place().z)).toBeGreaterThan(0.2); expect(footing(place().x, place().z)).toBeLessThan(2.4) })
  it('slides along railings and walls and is never left inside something', () => {
    let seed = 7; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647
    for (const [x, z] of [[-13, 33.5], [-50, 33], [-206, 27], [104, -6], fromBridge(0, 0)] as [number, number][]) { eye.walk(x, z, 0); run(0.1); let gone = 0, a = place(); eye.keys.add('ahead'); for (let i = 0; i < 30; i++) { eye.foot!.yaw = r() * 6.28; run(1); expect(ground.stand(eye.foot!.x, eye.foot!.z)).toBe(true); gone += place().distanceTo(a); a = place() } eye.keys.clear(); expect(gone).toBeGreaterThan(25) }
  })
  it('can be walked all over: both banks, bridge, wharf, country, gate and city hang together', () => {
    eye.walk(-13, 33.5, 0); eye.update(FRAME)
    for (const [x, z] of [[0, 0], [30, -28], [104, -6], [62, -10], [190, -24], [240, -30], [20, -31], [-24, -32], [-62, -68], [-50, 33], [-120, 27], [-150, 26], [-186, 26], [-246, 26], [-246, -40], [-247, 70], [-300, 27]] as const) {
      const to = ground.near(x, z)!, off = () => Math.hypot(eye.foot!.x - to.x, eye.foot!.z - to.z); expect(Math.hypot(to.x - x, to.z - z)).toBeLessThan(9)
      for (let i = 0; i < 6 && off() > 1; i++) { eye.walkTo(to.x, to.z, true); for (let t = 0; t < 90 && eye.goingTo; t += 1 / 30) eye.update(1 / 30) } expect([x, z, off() < 1]).toEqual([x, z, true])
    }
  })
  it('leads someone out who ended up inside a wall', () => { const b = ground.blocks.find(k => k.w > 6 && k.d > 5)!; eye.walk(b.x, b.z, 0); run(6); expect(ground.stand(eye.foot!.x, eye.foot!.z)).toBe(true) })
  it('takes a few steps on a deck that moves, but not over the side', () => {
    let s = 0; eye.seat = (_i, p) => ({ at: new T.Vector3(p.x + s, 3, p.z), yaw: Math.PI }); eye.room = (_i, p) => Math.abs(p.x) < 1.5 && p.z > 5 && p.z < 10; eye.ride(0, { x: 0, z: 7 }); run(0.1); const a = eye.deck; eye.keys.add('ahead'); run(1, () => { s += 0.01 }); expect(eye.deck.z).toBeGreaterThan(a.z + 1); run(4, () => { s += 0.01 }); eye.keys.clear(); expect(eye.deck.z).toBeLessThan(10); expect(eye.deck.z).toBeGreaterThan(9.8); expect(Math.abs(place().x - s)).toBeLessThan(0.3)
    eye.pace({ x: 1, z: 6 }); run(4); expect(Math.hypot(eye.deck.x - 1, eye.deck.z - 6)).toBeLessThan(0.2)
  })
  it('goes ashore where the bank was tapped', () => { eye.seat = () => ({ at: new T.Vector3(-30, 3, -12), yaw: 0 }); eye.ride(0, { x: 0, z: 7 }); run(0.1); expect(eye.ashore(-30, -200)).toBe(false); expect(eye.ashore(-20, -30)).toBe(true); run(2); expect(eye.view).toBe('foot'); expect(ground.stand(eye.foot!.x, eye.foot!.z)).toBe(true) })
  it('goes round the sedan chair on the bridge with the key held down, and stops at a long wall', () => {
    eye.walk(-8, 20, -0.35); eye.keys.add('ahead'); run(16); expect(onBridge(eye.foot!.x, eye.foot!.z).s).toBeGreaterThan(12); const b = ground.blocks.find(k => k.w > 9 && !k.turn && ground.stand(k.x, k.z + k.d / 2 + 2))!
    eye.walk(b.x, b.z + b.d / 2 + 2, 0); run(6); eye.keys.clear(); expect(Math.abs(eye.foot!.x - b.x)).toBeLessThan(1); expect(eye.foot!.z).toBeGreaterThan(b.z + b.d / 2)
  })
  it('gets through a crowd in the end', () => { street(1.62); const d = level(), a = place(); eye.keys.add('ahead'); run(5, () => { eye.round = [-0.8, 0, 0.8].map(s => ({ x: a.x + d.x * 3 - d.z * s, z: a.z + d.z * 3 + d.x * s, r: 0.5 })) }); eye.keys.clear(); expect(place().sub(a).dot(d)).toBeGreaterThan(4) })
})

describe('hands on the picture', () => {
  const box = () => { const el = document.createElement('div'); Object.defineProperties(el, { clientHeight: { value: 900 }, getBoundingClientRect: { value: () => ({ left: 0, top: 0, width: 1440, height: 900 }) }, setPointerCapture: { value: () => {} } }); return el }
  const send = (el: HTMLElement, type: string, x: number, y: number, more: object = {}) => { const e = new Event(type, { cancelable: true }); Object.assign(e, { clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', button: 0, deltaMode: 0, ...more }); el.dispatchEvent(e); return e }
  let taps: string[], el: HTMLElement, stop: () => void
  beforeEach(() => { taps = []; el = box(); stop = listen(el, () => eye, () => ({ tap: () => taps.push('tap'), twice: () => taps.push('twice'), moved: () => taps.push('moved') })); return () => stop() })
  it('pulls the picture to the right for a drag to the right, by mouse and by finger, on foot and from the air', () => { for (const low of [true, false]) for (const pointerType of ['mouse', 'touch']) { if (low) street(); else { eye.go(SHOT, 0); run(0.1) } const g = eye.pick(0, -0.3), a = onScreen(g); send(el, 'pointerdown', 700, 600, { pointerType }); for (let x = 710; x <= 860; x += 10) { send(el, 'pointermove', x, 600, { pointerType }); eye.update(FRAME) } send(el, 'pointerup', 860, 600, { pointerType }); expect(onScreen(g).x).toBeGreaterThan(a.x + 0.1) } expect(taps).toEqual(['moved', 'moved', 'moved', 'moved']) })
  it('turns the town with the right button and opens no menu', () => { const yaw = eye.now.yaw, at = eye.now.at.clone(); send(el, 'pointerdown', 700, 400, { button: 2 }); for (let x = 720; x <= 900; x += 20) send(el, 'pointermove', x, 400, { button: 2 }); send(el, 'pointerup', 900, 400, { button: 2 }); run(0.3); expect(eye.now.yaw).toBeLessThan(yaw - 0.3); expect(eye.now.at.distanceTo(at)).toBeLessThan(0.01); expect(send(el, 'contextmenu', 0, 0).defaultPrevented).toBe(true) })
  it('comes closer when two fingers part, and further when they meet', () => {
    const pinch = (from: number, to: number) => { const t = { pointerType: 'touch' }; send(el, 'pointerdown', 700 - from, 450, { ...t, pointerId: 1 }); send(el, 'pointerdown', 700 + from, 450, { ...t, pointerId: 2 }); for (let i = 1; i <= 8; i++) { const d = from + (to - from) * i / 8; send(el, 'pointermove', 700 - d, 450, { ...t, pointerId: 1 }); send(el, 'pointermove', 700 + d, 450, { ...t, pointerId: 2 }) } send(el, 'pointerup', 0, 0, { ...t, pointerId: 1 }); send(el, 'pointerup', 0, 0, { ...t, pointerId: 2 }); run(0.8) }
    const a = eye.now.dist; pinch(60, 90); const b = eye.now.dist; expect(b).toBeLessThan(a * 0.8); pinch(90, 50); expect(eye.now.dist).toBeGreaterThan(b * 1.3); expect(taps).not.toContain('tap')
  })
  it('turns with two fingers side by side and lets the ground lie', () => { const yaw = eye.now.yaw, dist = eye.now.dist, t = { pointerType: 'touch' }; send(el, 'pointerdown', 600, 450, { ...t, pointerId: 1 }); send(el, 'pointerdown', 700, 450, { ...t, pointerId: 2 }); for (let i = 1; i <= 10; i++) { send(el, 'pointermove', 600 + i * 12, 450, { ...t, pointerId: 1 }); send(el, 'pointermove', 700 + i * 12, 450, { ...t, pointerId: 2 }); eye.update(FRAME) } run(0.3); expect(eye.now.yaw).toBeLessThan(yaw - 0.15); expect(eye.now.dist).toBeCloseTo(dist, 1) })
  it('does not jump when the second finger is lifted', () => { const t = { pointerType: 'touch' }; send(el, 'pointerdown', 600, 450, { ...t, pointerId: 1 }); send(el, 'pointerdown', 700, 450, { ...t, pointerId: 2 }); for (let i = 1; i <= 8; i++) { send(el, 'pointermove', 600 - i * 6, 450, { ...t, pointerId: 1 }); send(el, 'pointermove', 700 + i * 6, 450, { ...t, pointerId: 2 }); eye.update(FRAME) } run(0.5); send(el, 'pointerup', 748, 450, { ...t, pointerId: 2 }); const a = place(); send(el, 'pointermove', 553, 450, { ...t, pointerId: 1 }); run(0.05); expect(place().distanceTo(a)).toBeLessThan(1) })
  it('comes closer when the wheel turns up', () => { const a = eye.now.dist; for (let i = 0; i < 3; i++) send(el, 'wheel', 720, 450, { deltaY: -90 }); run(0.8); expect(eye.now.dist).toBeLessThan(a * 0.8) })
  it('tells a tap from a double tap and from a drag', () => { send(el, 'pointerdown', 500, 500); send(el, 'pointermove', 502, 501); send(el, 'pointerup', 502, 501); send(el, 'pointerdown', 503, 500); send(el, 'pointerup', 503, 500); expect(taps).toEqual(['tap', 'twice']); expect(eye.free).toBe(false) })
  it('reads the keys: letters step aside, arrows turn', () => {
    const off = listenKeys(window, () => eye, () => {}), hit = (type: string, code: string) => window.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code }))
    for (const [code, name] of [['KeyW', 'ahead'], ['ArrowUp', 'ahead'], ['KeyS', 'back'], ['ArrowDown', 'back'], ['KeyA', 'left'], ['KeyD', 'right'], ['ArrowLeft', 'turnleft'], ['ArrowRight', 'turnright']] as const) { hit('keydown', code); expect([...eye.keys]).toEqual([name]); hit('keyup', code); expect(eye.keys.size).toBe(0) }
    // The page around the world leaves for the next one on the down arrow, unless it is taken here first.
    let left = 0; const page = (e: Event) => { if (!e.defaultPrevented) left++ }; window.addEventListener('keydown', page); hit('keydown', 'ArrowDown'); hit('keyup', 'ArrowDown'); expect(left).toBe(0); hit('keydown', 'PageDown'); expect(left).toBe(1); window.removeEventListener('keydown', page)
    off()
  })
})
