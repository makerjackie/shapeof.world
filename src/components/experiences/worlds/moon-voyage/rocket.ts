/** The Saturn V and the Apollo ship on top of it, in metres, nozzles at 0. Sizes: SOURCE.md. */
import * as T from 'three'
import { commandModule } from './capsule'
import { f1, fairings, flange, j2, serviceRuns, thrustFrame } from './hardware'
import { Kit, looks, put, type Look } from './kit'
import { motorCases } from './separation'
import { dice, mix, RAD, vec } from './math'

/** Heights of the joints above the nozzle ends. */
export const joints = { s1: 0, ring: 42.06, s2: 47.6, cone: 66.9, s3: 72.6, unit: 84.75, shroud: 85.66, sm: 94.2, cm: 98.35, les: 101.4, top: 110.6 } as const
export type PartId = 's1' | 'ring' | 's2' | 'cone' | 's3' | 'unit' | 'shroud' | 'lm' | 'sm' | 'cm' | 'les'
const R1 = 5.03, R3 = 3.3, RC = 1.955, TAU = Math.PI * 2

type Pen = (c: CanvasRenderingContext2D, w: number, h: number, y: (metre: number) => number) => void
/** Paint around a stage: `tall` metres high, unrolled. */
function wrap(tall: number, draw: Pen, bump = false) {
  const canvas = document.createElement('canvas')
  canvas.width = tall > 30 && !bump ? 2048 : 1024
  canvas.height = tall > 30 ? 2048 : tall >= 10 ? 1024 : tall >= 3 ? 512 : 128
  const c = canvas.getContext('2d')!
  c.scale(canvas.width / 1024, canvas.height / 1024)
  c.fillStyle = bump ? '#808080' : '#e9e8e4'; c.fillRect(0, 0, 1024, 1024); draw(c, 1024, 1024, m => 1024 * (1 - m / tall))
  if (!bump) panels(c, tall)
  const map = new T.CanvasTexture(canvas); map.colorSpace = bump ? T.NoColorSpace : T.SRGBColorSpace; map.wrapS = T.RepeatWrapping; map.anisotropy = 8; return map
}
const ribs = (c: CanvasRenderingContext2D, top: number, bottom: number, count: number, tone: [string, string]) => { for (let i = 0; i < count; i++) { c.fillStyle = tone[0]; c.fillRect((i / count) * 1024, top, 1024 / count / 2, bottom - top); c.fillStyle = tone[1]; c.fillRect(((i + 0.5) / count) * 1024, top, 1024 / count / 2, bottom - top) } }
const quarters = (c: CanvasRenderingContext2D, top: number, bottom: number, shift = 0) => { c.fillStyle = '#15161a'; for (let i = 0; i < 4; i++) c.fillRect(((i / 4 + shift + 1) % 1) * 1024, top, 128, bottom - top) }
const seams = (c: CanvasRenderingContext2D, y: (m: number) => number, at: number[]) => { c.fillStyle = '#0000002e'; for (const m of at) c.fillRect(0, y(m) - 1, 1024, 2.4) }
function grime(c: CanvasRenderingContext2D, seed: number) { const roll = dice(seed); for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${roll() < 0.5 ? '90,84,74' : '255,255,255'},${0.02 + roll() * 0.045})`; c.fillRect(roll() * 1024, roll() * 1024, 2 + roll() * 26, 20 + roll() * 190) } }
/** Letters down the side, one under another. */
function letters(c: CanvasRenderingContext2D, text: string, x: number, top: number, size: number, step: number, squeeze: number) { c.fillStyle = '#c3202c'; c.font = `700 ${size}px Arial, Helvetica, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'top';[...text].forEach((l, i) => { c.save(); c.translate(x, top + i * step); c.scale(squeeze, 1); c.fillText(l, 0, 0); c.restore() }) }
function flag(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) { for (let i = 0; i < 13; i++) { c.fillStyle = i % 2 ? '#f2f0ea' : '#b22234'; c.fillRect(x, y + (i * h) / 13, w, h / 13 + 0.5) } c.fillStyle = '#2b2f63'; c.fillRect(x, y, w * 0.4, (h * 7) / 13); c.fillStyle = '#f2f0ea'; for (let r = 0; r < 9; r++) for (let k = 0; k < (r % 2 ? 5 : 6); k++) c.fillRect(x + w * 0.4 * ((k + (r % 2 ? 1 : 0.5)) / 6) - 1, y + ((h * 7) / 13) * ((r + 0.8) / 10) - 1, 2, 2) }

/** Engraved panel joints, paired rivets and inspection stencils on the unrolled skin. */
function panels(c: CanvasRenderingContext2D, tall: number) {
  const rows = Math.max(1, Math.round(tall / 3.2)), roll = dice(Math.round(tall * 100))
  c.save()
  c.scale(1, 1024 / tall)
  for (let row = 0; row < rows; row++) {
    const y = row * tall / rows
    c.fillStyle = 'rgba(35,31,25,.22)'; c.fillRect(0, y, 1024, 0.019)
    c.fillStyle = 'rgba(255,255,245,.45)'; c.fillRect(0, y + 0.025, 1024, 0.018)
    for (let i = 0; i < 24; i++) {
      const x = (i + (row % 2) * 0.5) * 1024 / 24
      c.fillStyle = 'rgba(32,39,48,.15)'; c.fillRect(x, y, 0.5, tall / rows)
      for (let j = 0; j < 7; j++) c.fillRect(x + 6 * j, y + 0.085, 1.06, 0.04)
      if (roll() < 0.86 || tall < 2) continue
      const s = y + 0.19 + roll() * 0.25
      c.fillStyle = 'rgba(28,31,34,.45)'
      c.fillRect(x + 4, s, 11, 0.035)
      c.fillRect(x + 4, s + 0.065, 7, 0.028)
      c.fillRect(x + 4, s + 0.114, 8, 0.024)
      c.fillStyle = '#a21f1ccc'; c.fillRect(x + 4, s + 0.178, 3, 0.044)
    }
  }
  c.restore()
}

const paints = {
  s1: (bump: boolean): Pen => (c, _w, _h, y) => {
    if (bump) { ribs(c, y(27), y(20.6), 108, ['#b8b8b8', '#484848']); ribs(c, y(42.06), y(39.4), 108, ['#b8b8b8', '#484848']); ribs(c, y(10), y(4), 72, ['#a0a0a0', '#606060']); return }
    grime(c, 1)
    const band = c.createLinearGradient(0, y(40), 0, y(26))
    band.addColorStop(0, '#c7d0d9'); band.addColorStop(0.06, '#fbfcff'); band.addColorStop(0.9, '#edf1f6'); band.addColorStop(1, '#c6cdd0')
    c.fillStyle = band; c.fillRect(0, y(40), 1024, y(26) - y(40))
    const roll = dice(68)
    for (let i = 0; i < 950; i++) {
      c.fillStyle = 'rgba(239,245,255,.36)'
      c.fillRect(1024 * roll(), y(27.3), 0.4 + 3 * roll(), 5 + 17 * roll() ** 3)
    }
    quarters(c, y(10.6), y(3)); quarters(c, y(27), y(20.6), 0.125); quarters(c, y(42.06), y(39.4)); seams(c, y, [7, 10.6, 13.6, 16.8, 20.6, 27, 30.2, 33.4, 36.5, 39.4]); ribs(c, y(27), y(20.6), 108, ['#ffffff12', '#00000024'])
    for (const u of [0.1875, 0.4375, 0.6875, 0.9375]) {
      letters(c, 'USA', u * 1024, y(19.85), 77, 77, 0.9)
      flag(c, u * 1024 - 48, y(25.5), 96, 52)
      c.fillStyle = '#343841'; c.font = 'bold 9px Arial'; c.fillText('S-IC-6', u * 1024, y(11.14))
    }
  },
  ring: (bump: boolean): Pen => (c, w, h) => { if (bump) { ribs(c, 0, h, 108, ['#b8b8b8', '#484848']); return } quarters(c, 0, h); ribs(c, 0, h, 108, ['#ffffff10', '#0000002a']); c.fillStyle = '#e9e8e4'; c.fillRect(0, 0, w, h * 0.05) },
  s2: (bump: boolean): Pen => (c, _w, _h, y) => {
    if (bump) { ribs(c, y(2.6), y(0), 108, ['#b8b8b8', '#484848']); ribs(c, y(19.3), y(16.2), 108, ['#b0b0b0', '#505050']); return }
    grime(c, 2); ribs(c, y(2.6), y(0), 108, ['#ffffff10', '#00000020']); ribs(c, y(19.3), y(16.2), 108, ['#ffffff10', '#00000020']); seams(c, y, [2.6, 5.4, 8.1, 10.8, 13.5, 16.2]); c.fillStyle = '#15161a'; c.fillRect(0, y(0.5), 1024, 60)
    for (const u of [0.1875, 0.4375, 0.6875, 0.9375]) letters(c, 'UNITED', u * 1024 - 26, y(15.6), 64, 66, 0.62), letters(c, 'STATES', u * 1024 + 26, y(15.6), 64, 66, 0.62)
  },
  cone: (bump: boolean): Pen => (c, _w, h) => { if (bump) { ribs(c, 0, h, 80, ['#b0b0b0', '#505050']); return } quarters(c, h * 0.42, h, 0.125); ribs(c, 0, h, 80, ['#ffffff10', '#00000020']) },
  s3: (bump: boolean): Pen => (c, _w, _h, y) => {
    if (bump) { ribs(c, y(2.2), y(0), 80, ['#b0b0b0', '#505050']); ribs(c, y(12.15), y(9.1), 80, ['#b0b0b0', '#505050']); return }
    grime(c, 3); ribs(c, y(12.15), y(9.1), 80, ['#ffffff10', '#00000020']); quarters(c, y(2.2), y(0)); seams(c, y, [2.2, 4.6, 6.9, 9.1]); c.fillStyle = '#15161a'; c.fillRect(0, y(11.9), 1024, 46)
  },
  unit: (bump: boolean): Pen => (c, w, h) => { if (bump) return; c.fillStyle = '#d9d8d2'; c.fillRect(0, 0, w, h); quarters(c, 0, h, 0.06) },
  shroud: (bump: boolean): Pen => (c, w, _h, y) => { if (bump) return; grime(c, 4); c.fillStyle = '#d8d9da'; c.fillRect(0, y(8.6), w, y(6.6) - y(8.6)); c.fillStyle = '#0000003a'; for (let i = 0; i < 4; i++) c.fillRect((i / 4) * w + 126, 0, 3, y(1.9)); seams(c, y, [1.9, 6.6]) },
  sm: (bump: boolean): Pen => (c, w, h) => { if (bump) return; c.fillStyle = '#c9cbce'; c.fillRect(0, 0, w, h); c.fillStyle = '#ecebe6'; for (const [x, v] of [[90, 0.45], [600, 0.45]] as const) c.fillRect(x, h * v, 210, h * 0.42); c.fillStyle = '#ffffff'; for (let i = 0; i < 8; i++) c.fillRect((i / 8) * w + 20, h * 0.06, 88, h * 0.17); c.fillStyle = '#00000040'; for (let i = 0; i < 6; i++) c.fillRect((i / 6) * w, 0, 3, h); c.fillRect(0, h * 0.27, w, 3); c.fillStyle = '#9c1f28'; c.font = '700 60px Arial'; for (const x of [370, 880]) c.fillText('UNITED STATES', x - 60, h * 0.37, 210) },
}

/** A bell nozzle: throat at the top, exit at the bottom, seen from both sides. */
function bell(k: Kit, look: Look, exit: number, throat: number, tall: number, at: T.Matrix4, sides = 28, bands = 0) {
  const line = Array.from({ length: 12 }, (_, i) => { const t = i / 11; return [mix(exit, throat, t ** 1.75), t * tall] as const }); k.turned(look, line, sides, at); k.turned(looks.dark, line.map(([r, y]) => [r * 0.965, y] as const).reverse(), sides, at)
  for (let i = 0; i < bands; i++) { const t = (i + 0.5) / bands; k.add(look, new T.TorusGeometry(mix(exit, throat, t ** 1.75) * 1.015, 0.035, 5, sides), at.clone().multiply(put(0, t * tall, 0, Math.PI / 2))) }
}
/** Liquids inside, by colour. */
export const fuels = { kerosene: 0xe08a24, oxygen: 0x5fa4dc, hydrogen: 0xdfeefb } as const
type Fuel = keyof typeof fuels
export type Rocket = { parts: Record<PartId, T.Group>; root: T.Group; petals: T.Group[]; antenna: T.Mesh; cases: (age: number) => void; legs: (out: boolean) => void; dispose: () => void }

/** This weathering follows the hull, including through a seek. A mapped
 * oxygen-tank band sheds frost in patches once the rocket starts moving.
 * Position is in metres on the stage, so the grain stays put on a close-up. */
function cryogenicSkin(m: T.MeshStandardMaterial, ship: T.Material, low: number, high: number) {
  m.onBeforeCompile = shader => {
    shader.uniforms.uTank = { value: new T.Vector2(low, high) }
    shader.uniforms.uScuff = { value: ship.userData.scuff }
    shader.uniforms.uFrost = { value: ship.userData.frost }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHull;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHull = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHull; uniform sampler2D uScuff; uniform vec2 uTank, uFrost;')
      .replace('#include <roughnessmap_fragment>', /* glsl */`
        float roughnessFactor = roughness;
        float near = 1. - smoothstep(.027, .21, max(length(dFdx(vHull)), length(dFdy(vHull))));
        vec2 hull = vec2(vMapUv.x, vHull.y);
        vec3 vertical = textureLod(uScuff, hull * vec2(2., .018), 0.).rgb - .5;
        vec3 speckle = textureLod(uScuff, hull * vec2(7., .35), 0.).rgb - .5;
        float level = vHull.y + vertical.g*.37 + speckle.r*.11;
        float edge = min(level-uTank.x, uTank.y-level);
        float frost = smoothstep(-.15, .34, edge) * uFrost.x;
        vec2 streak = hull * vec2(1.,.041);
        float plate = textureLod(uScuff, streak, 0.).g*.63 + .37*(vertical.r+.5);
        frost *= smoothstep(uFrost.y-.094, uFrost.y+.004, plate);
        diffuseColor.rgb *= 1. - (.08 - .09*vertical.g - .036*speckle.g)*near;
        vec3 hoar = vec3(.82,.88,.935)*(.96 + (.15*vertical.r + .21*speckle.b)*near);
        diffuseColor.rgb = mix(diffuseColor.rgb, hoar, frost*.78);
        roughnessFactor = mix(roughness + vertical.r*.16*near, .86, frost);
      `)
      .replace('#include <normal_fragment_maps>', /* glsl */`
        #include <normal_fragment_maps>
        normal = normalize(normal + frost * near * (speckle * .22 + vertical * .047));
      `)
  }
}

/** `open`: the skin is cut away so the tanks show. */
export function buildRocket(ship: T.Material, eagle: T.BufferGeometry, folded: T.BufferGeometry, open: boolean): Rocket {
  const root = new T.Group(), made: { dispose: () => void }[] = [], parts = {} as Record<PartId, T.Group>, cut = 0.34, from = open ? -Math.PI * 0.12 : 0, sweep = open ? TAU * (1 - cut) : TAU
  const part = (id: PartId, y: number) => { const g = new T.Group(); g.position.y = y; g.name = id; root.add(g); parts[id] = g; return g }
  const skin = (g: T.Group, id: keyof typeof paints, line: readonly (readonly [number, number])[], tall: number, whole = false) => {
    const f = whole ? 0 : from, s = whole ? TAU : sweep, shape = new T.LatheGeometry(line.map(p => new T.Vector2(...p)), 96, f, s), uv = shape.attributes.uv, at = shape.attributes.position
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * s + f) / TAU, at.getY(i) / tall)
    const map = wrap(tall, paints[id](false))
    const bump = id === 'shroud' || id === 'sm' || id === 'unit' ? null : wrap(tall, paints[id](true), true)
    const shell = id === 'ring' || id === 'cone' || id === 'shroud'
    const m = new T.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 0.43, roughness: id === 'sm' ? 0.33 : 0.6, metalness: id === 'sm' ? 0.56 : 0.07, side: shell || (open && !whole) ? T.DoubleSide : T.FrontSide })
    if (id === 's1') cryogenicSkin(m, ship, 26.84, 39.37)
    if (id === 's2') cryogenicSkin(m, ship, 2.32, 16.15)
    if (id === 's3') cryogenicSkin(m, ship, 2.42, 9.1)
    const mesh = new T.Mesh(shape, m)
    // The thin shells cast from both sides, matching the tower's depth pass.
    // Paint does not cut holes into the hull, so its texture is unnecessary here.
    m.shadowSide = T.DoubleSide
    mesh.onBeforeShadow = (_gl, _scene, _camera, _light, _shape, depth) => {
      if (depth instanceof T.MeshDepthMaterial) depth.map = null
    }
    mesh.castShadow = mesh.receiveShadow = true
    g.add(mesh); made.push(shape, map, m)
    if (bump) made.push(bump)
    return mesh
  }
  const join = (g: T.Group, k: Kit) => { const m = k.mesh(ship); g.add(m); made.push(m.geometry); return m }
  const tank = (g: T.Group, fuel: Fuel, line: readonly (readonly [number, number])[]) => { const shape = new T.LatheGeometry(line.map(p => new T.Vector2(...p)), 56), m = new T.MeshStandardMaterial({ color: fuels[fuel], roughness: 0.32, metalness: 0.02, emissive: fuels[fuel], emissiveIntensity: 0.1 }), mesh = new T.Mesh(shape, m); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh); made.push(shape, m) }
  const dome = (r: number, y: number, tall: number, up: boolean, n = 9) => Array.from({ length: n }, (_, i) => { const a = ((up ? i : n - 1 - i) / (n - 1)) * (Math.PI / 2); return [Math.max(0.001, r * Math.cos(a)), y + (up ? 1 : -1) * tall * Math.sin(a)] as const })

  // First stage
  let g = part('s1', joints.s1), k = new Kit()
  f1(k, 0, 0, !open); for (let i = 0; i < 4; i++) { const a = (i * 90 + 45) * RAD; f1(k, Math.cos(a) * 4.62, Math.sin(a) * 4.62, !open) }
  skin(g, 's1', [[R1, 3.12], [R1, 5.2], [R1, 7], [R1, 20.6], [R1 + 0.05, 20.62], [R1 + 0.05, 27], [R1, 27.02], [R1, 42.06]], 42.06)
  fairings(k, open)
  serviceRuns(k, R1, 10.8, 28.5, 4, open)
  thrustFrame(k, R1, 5.24, 16)
  if (!open) {
    // The tank dome becomes visible when the first stage is discarded.
    k.turned(looks.grey, dome(4.95, 39.3, 2.44, true), 48)
    k.turned(looks.dark, [[4.94, 39.3], [4.94, 42.04], [5.027, 42.04]], 64)
    for (const y of [3.12, 4.27, 10.62, 20.6, 27, 39.4, 41.98]) flange(k, looks.grey, R1, y, 0.076, 0.066, 80)
    for (let i = 0; i < 32; i++) {
      const a = TAU * i / 32
      k.box(looks.steel, 0.19, 0.45, 0.12, Math.sin(a) * 5.05, 3.4, Math.cos(a) * 5.05, 0, a)
    }
  }
  if (open) { tank(g, 'kerosene', [...dome(4.86, 11.0, 3.3, false), ...dome(4.86, 17.4, 2.8, true)]); tank(g, 'oxygen', [...dome(4.86, 24.6, 3.1, false), ...dome(4.86, 37.4, 3.2, true)]); k.turned(looks.steel, [[4.9, 20.9], [4.9, 21.15]], 48) }
  join(g, k)

  g = part('ring', joints.ring); skin(g, 'ring', [[R1, 0], [R1, 5.54]], 5.54)

  if (!open) {
    k = new Kit()
    motorCases(k, 'ring')
    for (const y of [0.08, 5.43]) flange(k, looks.dark, 4.82, y, 0.24, 0.077, 80)
    for (let i = 0; i < 32; i++) {
      const a = TAU * i / 32
      k.box(looks.grey, 0.11, 5.5, 0.09, Math.sin(a) * 4.96, 2.77, Math.cos(a) * 4.96, 0, a)
      // Paired splice plates and fasteners on the two independent rims.
      // Leave the separation plane at y=0 completely clear.
      for (const dy of [.21, 5.31]) {
        k.box(looks.steel, .215, .35, .052, Math.sin(a) * 5.052, dy, Math.cos(a) * 5.052, 0, a)
        for (const y of [dy - .098, dy + .098]) k.rod(looks.dark,
          new T.Vector3(Math.sin(a) * 5.07, y, Math.cos(a) * 5.07),
          new T.Vector3(Math.sin(a) * 5.1, y, Math.cos(a) * 5.1), .032, 6)
      }
    }
    join(g, k)
  }

  // Second stage
  g = part('s2', joints.s2); k = new Kit(); for (let i = 0; i < 5; i++) { const a = (i * 90 + 45) * RAD, r = i ? 2.67 : 0; j2(k, Math.cos(a) * r, Math.sin(a) * r) }
  // Engines hang below the joint, inside the ring.
  { const m = k.mesh(ship); m.position.y = -3.3; g.add(m); made.push(m.geometry) } k = new Kit()
  skin(g, 's2', [[R1, 0], [R1, 19.3]], 19.3); k.turned(looks.grey, [[0.01, -0.5], [3.4, -0.35], [R1 - 0.05, 0.4]], 48)
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 2.2; k.turned(looks.white, [[0.001, 0.2], [0.26, 0.6], [0.26, 5], [0.001, 6]], 10, put(Math.sin(a) * R1, 0.4, Math.cos(a) * R1)) }
  serviceRuns(k, R1, 2.65, 13.48, 2, open)
  thrustFrame(k, R1, -0.18, 16)
  if (!open) for (const y of [0.05, 2.55, 16.22, 19.25]) flange(k, looks.grey, R1, y, 0.067, 0.051, 80)
  if (open) { tank(g, 'oxygen', [...dome(4.86, 3.4, 3, false), ...dome(4.86, 3.4, 2.5, true)]); tank(g, 'hydrogen', [[4.86, 4.3], [4.86, 15.4], ...dome(4.86, 15.4, 2.9, true)]) }
  join(g, k)

  g = part('cone', joints.cone); skin(g, 'cone', [[R1, 0], [R3, 5.7]], 5.7)

  if (!open) { k = new Kit(); motorCases(k, 'cone'); join(g, k) }

  // Third stage
  g = part('s3', joints.s3); k = new Kit(); j2(k, 0, 0); { const m = k.mesh(ship); m.position.y = -3.5; g.add(m); made.push(m.geometry) } k = new Kit()
  skin(g, 's3', [[R3, 0], [R3, 12.15]], 12.15); k.turned(looks.grey, [[0.01, -0.6], [2, -0.5], [R3 - 0.04, 0.3]], 40)
  for (const a of open ? [2.4] : [0.6, 0.6 + Math.PI]) { k.turned(looks.white, [[0.001, 0], [0.45, 0.5], [0.45, 1.7], [0.001, 2.4]], 12, put(Math.sin(a) * (R3 + 0.12), 0.2, Math.cos(a) * (R3 + 0.12))); k.box(looks.white, 0.24, 9.4, 0.2, Math.sin(a + 0.8) * (R3 + 0.08), 6.4, Math.cos(a + 0.8) * (R3 + 0.08), 0, a + 0.8) }
  thrustFrame(k, R3, -0.38, 14)
  // The two little S-IVB solids leave their cases in orbit once the J-2
  // has settled into its burn. Rotate each about its own centre of mass.
  const shells = open ? [] : [1, -1].map(side => {
    const metal = new Kit()
    motorCases(metal, 's3', side)
    const mesh = join(g, metal)
    mesh.geometry.computeBoundingBox()
    const hub = mesh.geometry.boundingBox!.getCenter(vec())
    const radial = hub.clone().setY(0).normalize()
    mesh.geometry.translate(-hub.x, -hub.y, -hub.z)
    mesh.position.copy(hub)
    return { mesh, hub, radial, side }
  })
  const cases = (age: number) => {
    const dt = Math.max(0, age)
    for (const { mesh, hub, radial, side } of shells) {
      mesh.visible = dt < 6
      if (!mesh.visible) continue
      mesh.position.copy(hub).addScaledVector(radial, dt * 3.6)
      mesh.position.y -= dt*(1.5 + 3.7*dt)
      mesh.rotation.set(dt * .56 * side, dt * .34, dt * 1.1)
    }
  }
  serviceRuns(k, R3, 2.4, 6.55, 3, open)
  if (!open) for (const y of [0.05, 2.2, 9.08, 12.1]) flange(k, looks.grey, R3, y, 0.056, 0.04, 64)
  if (open) { tank(g, 'oxygen', [...dome(3.16, 2.5, 2.1, false), ...dome(3.16, 2.5, 1.6, true)]); tank(g, 'hydrogen', [[3.16, 3.2], [3.16, 9], ...dome(3.16, 9, 2.1, true)]) }
  join(g, k)

  g = part('unit', joints.unit); skin(g, 'unit', [[R3, 0], [R3, 0.91]], 0.91); k = new Kit(); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; if (open && a > TAU * 0.66 + from && a < TAU + from) continue; k.box(i % 3 ? looks.grey : looks.orange, 0.7, 0.55, 0.2, Math.sin(a) * (R3 - 0.2), 0.45, Math.cos(a) * (R3 - 0.2), 0, a) } join(g, k)

  // The shroud over the lunar module: four panels that open and fly away.
  g = part('shroud', joints.shroud); const petals: T.Group[] = []
  if (open) skin(g, 'shroud', [[R3, 0], [RC, 8.54]], 8.54)
  else {
    skin(g, 'shroud', [[R3, 0], [mix(R3, RC, 1.9 / 8.54), 1.9]], 8.54, true)
    // Model each sector in its hinge frame. The hinge line stays put while it opens.
    const arm = mix(R3, RC, 1.9 / 8.54)
    for (let i = 0; i < 4; i++) {
      const hinge = new T.Group(), a = (i + 0.5) * 90 * RAD
      hinge.position.set(Math.sin(a) * arm, 1.9, Math.cos(a) * arm)
      hinge.rotation.y = a
      const band = new Kit()
      const centre = put(0, 0, -arm)
      band.turned(looks.white, [[arm, 0], [RC, 6.64]], 24, centre, -45 * RAD, 90 * RAD)
      band.turned(looks.panel, [[RC - 0.045, 6.64], [arm - 0.045, 0]], 24, centre, -45 * RAD, 90 * RAD)
      for (const y of [0.05, 1.61, 3.27, 4.97, 6.59]) {
        const rr = mix(arm, RC, y / 6.64)
        band.turned(looks.grey, [[rr - 0.04, y + 0.05], [rr - 0.115, y + 0.03], [rr - 0.115, y - 0.03], [rr - 0.04, y - 0.05]], 24, centre, -45 * RAD, 90 * RAD)
      }
      for (let j = -3; j <= 3; j++) {
        const b = j * 15 * RAD
        const pt = (r: number, h: number) => vec(r * Math.sin(b), h, r * Math.cos(b) - arm)
        band.rod(looks.grey, pt(arm - 0.064, 0), pt(RC - 0.064, 6.64), 0.05, 4)
        if (Math.abs(j) === 3) band.rod(looks.steel, pt(arm, 0), pt(RC, 6.64), 0.025, 4)
      }
      for (const dx of [-0.38, 0.38]) band.rod(looks.steel, vec(dx - 0.19, 0, 0), vec(dx + 0.19, 0, 0), 0.093, 10)
      join(hinge, band); g.add(hinge); petals.push(hinge)
    }
  }

  g = part('lm', joints.shroud + 0.5); const eagles = [eagle, folded].map(e => { const m = new T.Mesh(e, ship); m.castShadow = m.receiveShadow = true; g.add(m); return m }), gear = (out: boolean) => { eagles[0].visible = out; eagles[1].visible = !out }; gear(false)

  g = part('sm', joints.sm); skin(g, 'sm', [[RC, 0], [RC, 3.94], [RC - 0.12, 4.05]], 3.94, true); k = new Kit(); k.turned(looks.grey, [[0.01, 0.02], [RC - 0.02, 0.01]], 40); k.turned(looks.grey, [[RC - 0.12, 4.05], [0.01, 4.1]], 40)
  bell(k, looks.brown, 1.24, 0.32, 2.75, put(0, -2.85, 0), 40, 6); k.turned(looks.blanket, [[0.34, -0.1], [1.5, 0]], 24)
  for (let i = 0; i < 4; i++) { const a = (i * 90 + 7) * RAD, q = (l: T.Matrix4) => put(0, 0, 0, 0, a, 0).multiply(l); k.box(looks.white, 0.7, 0.85, 0.14, ...tuple(q(put(0, 2.75, RC + 0.03))), 0, a); for (const [dx, dy, rx, rz] of [[0, 0.34, 0, 0], [0, -0.34, Math.PI, 0], [0.34, 0, 0, -Math.PI / 2], [-0.34, 0, 0, Math.PI / 2]] as const) k.add(looks.dark, new T.CylinderGeometry(0.15, 0.05, 0.32, 10, 1, true), q(put(dx, 2.75 + dy, RC + 0.24, rx, 0, rz))) }
  for (const y of [0.04, 1.48, 3.87]) flange(k, looks.steel, RC, y, 0.022, 0.03)
  for (let i = 0; i < 6; i++) {
    const a = (i * 60 + 19) * RAD
    const q = put(0, 0, 0, 0, a)
    k.add(looks.grey, new T.BoxGeometry(0.04, 3.76, 0.045), q.clone().multiply(put(0, 1.95, RC)))
    for (const y of [0.25, 0.75, 1.96, 3.52]) {
      k.add(looks.dark, new T.CylinderGeometry(0.038, 0.038, 0.03, 8), q.clone().multiply(put(0.1, y, RC, Math.PI / 2)))
    }
  }
  join(g, k); k = new Kit()
  // High-gain antenna: four dishes on a boom, deployed only after the adapter opens.
  const hub = vec(1.91, -1.52, 2.57)
  for (const side of [-1, 1]) {
    const foot = vec(0.96 + 0.29 * side, 0.02, 1.41 - 0.2 * side)
    k.rod(looks.grey, foot, hub, 0.051, 8)
    k.rod(looks.steel, foot, foot.clone().lerp(hub, 0.23), 0.085, 8)
  }
  k.add(looks.dark, new T.SphereGeometry(0.17, 10, 7), put(hub.x, hub.y, hub.z))
  // All four reflectors share one gimbal. Place each at the tip of its support.
  const array = put(hub.x, hub.y, hub.z, 0, 0.60).multiply(put(0, 0, 0, 1.2))
  for (const x of [-0.423, 0.423]) for (const z of [-0.423, 0.423]) {
    const at = array.clone().multiply(put(x, 0.12, z))
    const point = (u: number, v: number, w: number) => vec(u, v, w).applyMatrix4(at)
    k.rod(looks.steel, hub, point(0, 0, 0), 0.036, 6)
    k.turned(looks.white, [[0.001, 0], [0.22, 0.05], [0.4, 0.17], [0.406, 0.18]], 24, at)
    k.add(looks.grey, new T.TorusGeometry(0.401, 0.012, 4, 24), at.clone().multiply(put(0, 0.17, 0, Math.PI / 2)))
    k.rod(looks.dark, point(0, 0, 0), point(0, 0.32, 0), 0.022)
    k.rod(looks.steel, point(0, 0.29, 0), point(0, 0.36, 0), 0.052, 8)
  }
  const antenna = join(g, k)
  antenna.visible = open

  // The command module: the only part that comes home.
  g = part('cm', joints.cm)
  k = new Kit()
  commandModule(k)
  join(g, k)

  // The escape tower with the cover it pulls off.
  g = part('les', joints.les); k = new Kit(); if (!open) k.turned(looks.white, [[1.97, -3.05], [1.95, -2.6], [1.1, -0.9], [0.66, -0.2], [0.5, 0]], 40)
  const legs = [[1, 1], [1, -1], [-1, -1], [-1, 1]] as const; legs.forEach(([x, z], i) => { const a = vec(x * 0.52, -0.6, z * 0.52), b = vec(x * 0.3, 2.6, z * 0.3), [u, w] = legs[(i + 1) % 4]; k.rod(looks.white, a, b, 0.055); for (let j = 0; j < 3; j++) { const s = j / 3, t = (j + 1) / 3; k.rod(looks.white, a.clone().lerp(b, s), vec(u * 0.52, -0.6, w * 0.52).lerp(vec(u * 0.3, 2.6, w * 0.3), t), 0.035, 5) } })
  k.turned(looks.white, [[0.5, 2.5], [0.42, 3.1], [0.33, 3.3], [0.33, 7.7], [0.3, 8], [0.12, 8.9], [0.02, 9.2]], 24); k.turned(looks.black, [[0.335, 6.6], [0.335, 6.9]], 24); for (let i = 0; i < 4; i++) { const a = i * 90 * RAD; k.add(looks.dark, new T.CylinderGeometry(0.1, 0.24, 0.6, 12, 1, true), put(Math.cos(a) * 0.52, 2.55, Math.sin(a) * 0.52, Math.sin(a) * 0.6, 0, -Math.cos(a) * -0.6)) } join(g, k)
  return { parts, root, petals, antenna, cases, legs: gear, dispose: () => made.forEach(m => m.dispose()) }
}
function tuple(m: T.Matrix4): [number, number, number] { const e = m.elements; return [e[12], e[13], e[14]] }
