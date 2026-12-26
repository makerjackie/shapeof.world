/** Building blocks for the ships: shapes with a colour and a surface, joined into one mesh, all drawn by one material. */
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { dice, inflate, mix, vec } from './math'

/** Linear colour, metalness, roughness and relief. Positive relief is crumpled foil.
 * Negative values select close-range machined surfaces (bell, fairing, steel, deck). */
export type Look = readonly [r: number, g: number, b: number, metal: number, rough: number, crumple: number]
export const looks = {
  white: [0.8, 0.8, 0.78, 0, 0.52, 0], black: [0.022, 0.022, 0.024, 0, 0.55, 0], grey: [0.34, 0.35, 0.36, 0.1, 0.6, 0], steel: [0.62, 0.62, 0.63, 0.95, 0.34, 0], dark: [0.13, 0.12, 0.12, 0.75, 0.46, 0],
  bell: [0.17, 0.155, 0.145, 0.85, 0.42, 0], brown: [0.12, 0.085, 0.07, 0.7, 0.5, 0], silver: [0.82, 0.83, 0.85, 1, 0.2, 0.32], gold: [0.95, 0.56, 0.17, 1, 0.3, 1], amber: [0.8, 0.36, 0.08, 0.95, 0.34, 1], panel: [0.36, 0.365, 0.37, 0.35, 0.5, 0.16],
  red: [0.42, 0.045, 0.025, 0.1, 0.62, 0], concrete: [0.36, 0.35, 0.33, 0, 0.9, 0], blanket: [0.68, 0.68, 0.67, 0.55, 0.45, 0.8], glass: [0.02, 0.025, 0.03, 0.3, 0.12, 0], orange: [0.75, 0.2, 0.03, 0.05, 0.5, 0],
} satisfies Record<string, Look>

const spot = new T.Matrix4(), turnBy = new T.Quaternion(), one = vec(1, 1, 1)
export function put(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s = one) { return spot.clone().compose(vec(x, y, z), turnBy.setFromEuler(new T.Euler(rx, ry, rz)).clone(), s) }

export class Kit {
  private list: T.BufferGeometry[] = []
  add(look: Look, shape: T.BufferGeometry, at?: T.Matrix4) {
    const g = shape.index ? shape.toNonIndexed() : shape.clone(); shape.dispose(); if (at) { g.applyMatrix4(at); if (at.determinant() < 0) { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i += 3) for (const a of [p, n]) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i); a.setXYZ(i, a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)); a.setXYZ(i + 1, x, y, z) } } }
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name)
    const n = g.attributes.position.count, tint = new Float32Array(n * 3), skin = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) { tint.set([look[0], look[1], look[2]], i * 3); skin.set([look[3], look[4], look[5]], i * 3) }
    g.setAttribute('color', new T.BufferAttribute(tint, 3)); g.setAttribute('aSkin', new T.BufferAttribute(skin, 3)); this.list.push(g); return this
  }
  box(look: Look, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) { return this.add(look, new T.BoxGeometry(w, h, d), put(x, y, z, rx, ry, rz)) }
  /** A rod between two points. */
  rod(look: Look, a: T.Vector3, b: T.Vector3, r: number, sides = 6, r2 = r) { const d = b.clone().sub(a), l = d.length(); return this.add(look, new T.CylinderGeometry(r2, r, l, sides, 1), new T.Matrix4().compose(a.clone().addScaledVector(d, 0.5), new T.Quaternion().setFromUnitVectors(vec(0, 1, 0), d.normalize()), one)) }
  /** A turned shape: [radius, height] pairs from the bottom up. */
  turned(look: Look, line: readonly (readonly [number, number])[], sides = 48, at?: T.Matrix4, from = 0, sweep = Math.PI * 2) { return this.add(look, new T.LatheGeometry(line.map(p => new T.Vector2(...p)), sides, from, sweep), at) }
  geometry() { const g = mergeGeometries(this.list)!; this.list.forEach(x => x.dispose()); this.list = []; return g }
  mesh(material: T.Material) { const m = new T.Mesh(this.geometry(), material); m.castShadow = m.receiveShadow = true; return m }
}

/** Slopes of crumpled foil: flat facets at random tilts, with soft creases. */
function crumpled(size = 256) {
  const roll = dice(5), n = 150, spots = Array.from({ length: n }, () => [roll() * size, roll() * size, roll() - 0.5, roll() - 0.5] as const), out = new Uint8Array(size * size * 4)
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    let sum = 0, a = 0, b = 0
    for (const s of spots) { let dx = Math.abs(x - s[0]), dy = Math.abs(y - s[1]); if (dx > size / 2) dx = size - dx; if (dy > size / 2) dy = size - dy; const d = dx * dx + dy * dy; if (d > 1152) continue; const w = Math.exp(-d / 46); sum += w; a += w * s[2]; b += w * s[3] }
    out[i * 4] = 127.5 + (a / (sum || 1)) * 255; out[i * 4 + 1] = 127.5 + (b / (sum || 1)) * 255; out[i * 4 + 2] = 255; out[i * 4 + 3] = 255
  }
  const map = new T.DataTexture(out, size, size); map.wrapS = map.wrapT = T.RepeatWrapping; map.magFilter = T.LinearFilter; map.minFilter = T.LinearMipmapLinearFilter; map.generateMipmaps = true; map.needsUpdate = true; return map
}

/** Mild weathering in object space, band-limited so the grooves disappear at distance. */
const finish = /* glsl */`
  float roughnessFactor = vSkin.y;
  float channel = 0.;
  if (vSkin.z < -.5) {
    vec3 local = vOwn;
    vec2 xy = local.xy + local.z * vec2(.67, -.38);
    if (vSkin.z < -3.5) xy = local.xz + local.y * vec2(-.72, .54);
    float footprint = max(length(dFdx(local)), length(dFdy(local)));
    float near = 1. - smoothstep(.025, .15, footprint);
    vec3 grain = textureLod(uScuff, xy * .017, 0.).rgb - .5;
    vec3 grit = textureLod(uScuff, xy * .43, 0.).rgb - .5;
    float wear = (grain.r * .26 + grit.r * .14) * near;
    roughnessFactor = clamp(roughnessFactor + wear * .38, .18, .95);
    if (vSkin.z > -1.5) {
      // Dull nickel alloy, vertical cooling passages and burnt metal around the welds.
      vec2 delta = local.xz - sign(local.xz) * 3.267;
      if (dot(local.xz,local.xz) < dot(delta,delta)) delta = local.xz;
      float turn = atan(delta.y,delta.x);
      float band = abs(fract((local.y + .025) * 3.16) - .5);
      channel = sin(turn * 142.) * (1. - smoothstep(.006,.036,footprint));
      float soot = .31 * (1. - smoothstep(0.,.56,local.y)) + .29 * smoothstep(.33,.49,band);
      diffuseColor.rgb *= (.82 + wear * 1.72 + .22 * channel - soot) * mix(vec3(1.21,1.,.79), vec3(.72,.89,1.1), grain.g + .5);
      roughnessFactor = clamp(roughnessFactor + soot * .33 + .05 * channel, .16, .8);
    } else if (vSkin.z > -2.5) {
      float drip = textureLod(uScuff, vec2(xy.x * .24, xy.y * .009), 0.).g * near;
      float base = 1. - smoothstep(2.19, 3.31, local.y);
      diffuseColor.rgb *= .94 + wear * .42 - (.07 + .24 * base) * drip;
    } else {
      float streak = textureLod(uScuff, xy * vec2(.011, .13), 0.).r * near;
      diffuseColor.rgb *= max(.24, .90 + wear * 2. + .16 * streak);
      if (vSkin.z < -3.5) {
        float dist = max(abs(local.x), abs(local.z));
        vec2 grid = abs(fract((local.xz + .2) / vec2(2.42,1.65)) - .5);
        float seam = smoothstep(.488, .5, max(grid.x, grid.y)) * near;
        float charred = 1. - smoothstep(6.9, 11.8, dist + .48 * grain.b);
        diffuseColor.rgb *= (.78 - seam * .61) * (1. - .77 * charred);
      }
    }
  }`

/** One merged material per ship. A small amount of warm light bounces up from the exhaust. */
export function shipMaterial(scuff: T.Texture) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1, side: T.DoubleSide }), foil = { value: crumpled() }, heat = { value: new T.Vector4(0, 0, 0, 0) }
  m.onBeforeCompile = s => {
    s.uniforms.uFoil = foil; s.uniforms.uHeat = heat; s.uniforms.uScuff = { value: scuff }
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aSkin; varying vec3 vSkin, vOwn, vOwnNormal; varying mat3 vTurn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin = aSkin; vOwn = position; vOwnNormal = normal; vTurn = mat3(modelMatrix);')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSkin, vOwn, vOwnNormal; varying mat3 vTurn; uniform sampler2D uFoil, uScuff; uniform vec4 uHeat;')
      .replace('#include <roughnessmap_fragment>', finish).replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSkin.x;')
      .replace('#include <normal_fragment_maps>', /* glsl */`if (channel != 0.) normal = normalize(normal + .15 * channel * cross(normal, mat3(viewMatrix) * vTurn[1]));
      if (vSkin.z > 0.) {
        vec3 w = pow(abs(vOwnNormal), vec3(4.)); w /= w.x + w.y + w.z; vec3 q = vOwn * .62;
        vec2 a = texture2D(uFoil, q.zy).rg * 2. - 1. + (texture2D(uFoil, q.zy * 3.1).rg * 2. - 1.) * .6, b = texture2D(uFoil, q.xz).rg * 2. - 1. + (texture2D(uFoil, q.xz * 3.1).rg * 2. - 1.) * .6, c = texture2D(uFoil, q.xy).rg * 2. - 1. + (texture2D(uFoil, q.xy * 3.1).rg * 2. - 1.) * .6;
        vec3 k = vec3(0., a.y, a.x) * w.x + vec3(b.x, 0., b.y) * w.y + vec3(c.x, c.y, 0.) * w.z; normal = normalize(normal + (viewMatrix * vec4(vTurn * k, 0.)).xyz * vSkin.z * .85);
      }`).replace('#include <opaque_fragment>', /* glsl */`
        if (uHeat.w > 0.) {
          vec3 rel = (cameraPosition - vViewPosition * mat3(viewMatrix)) - uHeat.xyz;
          vec3 dir = mat3(viewMatrix) * normalize(-rel);
          float rim = pow(1. - abs(dot(normal,normalize(vViewPosition))), 3.);
          float glow = (.027 + max(0.,dot(normal,dir)) + .27 * rim) * uHeat.w / (1. + dot(rel,rel) * .033);
          outgoingLight += vec3(1.,.27,.031) * glow * (vec3(.49) + diffuseColor.rgb);
        }
        #include <opaque_fragment>`)
  }
  m.addEventListener('dispose', () => foil.value.dispose())
  m.userData.heat = heat.value
  m.userData.frost = new T.Vector2()
  m.userData.scuff = scuff
  return m
}

/** NASA's lunar module, thinned by tools/pack_lm.py: feet at 0, hatch toward +z. */
export async function openEagle(data: ArrayBuffer): Promise<T.BufferGeometry> {
  const head = new DataView(data), nv = head.getUint32(4, true), nf = head.getUint32(8, true), scale = head.getFloat32(12, true), raw = await inflate(new Uint8Array(data, 16)), p16 = new Int16Array(raw.buffer, 0, nv * 3), n8 = new Int8Array(raw.buffer, nv * 6, nv * 3), kind = raw.subarray(nv * 9, nv * 10), corners = new Uint8Array(raw.subarray(nv * 10)), f16 = new Uint16Array(corners.buffer, 0, nf * 3)
  const at = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), tint = new Float32Array(nv * 3), skin = new Float32Array(nv * 3), index = new Uint16Array(nf * 3)
  // Shiny foil below, thin metal panels above, as on Eagle: patches of black, gold and amber.
  const table: Look[] = [looks.panel, looks.black, looks.gold, looks.amber, looks.steel, looks.bell]
  for (let i = 0; i < nv; i++) {
    const x = p16[i] * scale, y = p16[nv + i] * scale, z = p16[2 * nv + i] * scale, a = n8[i] / 127, b = n8[nv + i] / 127, c = n8[2 * nv + i] / 127, k = 1 / (Math.hypot(a, b, c) || 1); at.set([x, y, z], i * 3); nor.set([a * k, b * k, c * k], i * 3)
    let look: Look = table[kind[i]] ?? looks.panel
    if (kind[i] === 0) { const face = Math.round(Math.atan2(c, a) * 2.6) + Math.round(b * 3) * 7 + (y > 4.6 ? 3 : 0), s = Math.abs(Math.sin(face * 12.99) * 437.5) % 1, v = mix(0.72, 1.25, s); look = s < 0.16 ? [0.05, 0.05, 0.055, 0.2, 0.5, 0.12] : [look[0] * v, look[1] * v, look[2] * v * 0.98, look[3], look[4], look[5]] }
    if (kind[i] === 2 && y > 1.4 && y < 3.6 && Math.hypot(x, z) < 2.4) { const side = Math.floor(((Math.atan2(z, x) / Math.PI + 1) * 4 + 0.5) % 8); look = side % 2 ? looks.amber : side === 2 || side === 6 ? [0.05, 0.045, 0.04, 0.6, 0.4, 1] : looks.gold }
    tint.set([look[0], look[1], look[2]], i * 3); skin.set([look[3], look[4], look[5]], i * 3)
  }
  for (let i = 0; i < nf; i++) index.set([f16[i], f16[nf + i], f16[2 * nf + i]], i * 3)
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(at, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('color', new T.BufferAttribute(tint, 3)); g.setAttribute('aSkin', new T.BufferAttribute(skin, 3)); g.setIndex(new T.BufferAttribute(index, 1)); return g
}

/** Eagle with its legs folded, as it rode inside the rocket and all the way to the Moon. Each leg turns about its knee. */
export function foldLegs(open: T.BufferGeometry) {
  const g = open.clone(), p = g.attributes.position as T.BufferAttribute, n = g.attributes.normal as T.BufferAttribute, knee = 2.95, high = 2.8
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), alongX = Math.abs(x) > Math.abs(z), out = Math.max(Math.abs(x), Math.abs(z)), across = Math.min(Math.abs(x), Math.abs(z)); if (out < 2.2 || y > 3.05 || across > 1.35) continue
    const k = Math.min(1, Math.max(0, (out - 2.2) / 0.75)), a = 0.72 * k * k * (3 - 2 * k), c = Math.cos(a), s = Math.sin(a), sign = Math.sign(alongX ? x : z), dx = out - knee, dy = y - high, far = knee + dx * c + dy * s, up = high + dy * c - dx * s
    if (alongX) p.setX(i, sign * far); else p.setZ(i, sign * far); p.setY(i, up)
    const no = (alongX ? n.getX(i) : n.getZ(i)) * sign, ny = n.getY(i), nf = (no * c + ny * s) * sign; if (alongX) n.setX(i, nf); else n.setZ(i, nf); n.setY(i, ny * c - no * s)
  }
  return g
}
