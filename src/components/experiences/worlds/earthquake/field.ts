/** One small copy of the block for every magnitude 7 that fits into a larger quake, laid out to the horizon. */
import * as T from 'three'
import { heightAt, type Map } from './land'
import { FLOOR, LIT, NOISE, RINGS, ROCK, world, X0, X1, Z0, Z1 } from './shade'
import { energy } from './waves'

export const BIG = 9.5
export const COPIES = Math.round(energy(7, BIG))
const GAP_X = 158, GAP_Z = 90
export const count = { uMany: { value: 1 }, uSmall: { value: 1 }, uFar: { value: 3000 }, uEdge: { value: 0 } }
/** The camera on this view looks this way; the copies fill what it can see, nearest first. Number 0 is the block itself. */
export const LOOK = 0.42
export const PLACES = (() => {
  const all: Array<[number, number, number]> = [], c = Math.cos(LOOK), s = Math.sin(LOOK)
  for (let i = -95; i <= 60; i++) for (let j = -170; j <= 6; j++) { const x = i * GAP_X, z = j * GAP_Z, far = -(x * s + z * c), side = x * c - z * s; if (far > -90 && Math.abs(side) < 430 + (far + 90) * 0.5) all.push([x, z, i || j ? Math.hypot(Math.max(0, far), side * 0.8) + 1 : 0]) }
  return all.sort((a, b) => a[2] - b[2]).slice(0, COPIES).map(([x, z]) => [x, z] as const)
})()

function piece(map: Map, step: number) {
  const p: number[] = [], e: number[] = [], index: number[] = [], nx = Math.round((X1 - X0) / step), nz = Math.round((Z1 - Z0) / step), high = (x: number, z: number) => { let m = 0; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) m = Math.max(m, heightAt(map, x + a * step * 0.3, z + b * step * 0.3)); return m }
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = X0 + ((X1 - X0) * i) / nx, z = Z0 + ((Z1 - Z0) * j) / nz; p.push(x, high(x, z), z); e.push(0, 0) }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; index.push(a, c, b, b, c, d) }
  const wall = (points: Array<[number, number]>, kind: number) => { const first = p.length / 3; points.forEach(([x, z]) => { const y = high(x, z); p.push(x, y, z, x, FLOOR, z); e.push(kind, y, kind, y) }); for (let k = 0; k < points.length - 1; k++) { const a = first + k * 2; index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3) } }
  const row = (n: number, at: (t: number) => [number, number]) => Array.from({ length: n + 1 }, (_, i) => at(i / n))
  wall(row(nx, t => [X0 + (X1 - X0) * t, Z1]), 1); wall(row(nz, t => [X1, Z1 - (Z1 - Z0) * t]), 2); wall(row(nz, t => [X0, Z0 + (Z1 - Z0) * t]), 2)
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('kind', new T.BufferAttribute(new Float32Array(e), 2)); g.setIndex(index); return g
}

export class Field {
  readonly scene = new T.Scene()
  constructor(map: Map, light: boolean) {
    const near = light ? 14 : 36, make = (from: number, to: number, step: number, rough: boolean) => {
      const base = piece(map, step), g = new T.InstancedBufferGeometry(); g.index = base.index; for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k]); const at = new Float32Array((to - from) * 3); for (let i = from; i < to; i++) at.set([PLACES[i][0], PLACES[i][1], i], (i - from) * 3); g.setAttribute('at', new T.InstancedBufferAttribute(at, 3)); g.instanceCount = to - from
      const m = new T.Mesh(g, new T.ShaderMaterial({ defines: rough ? { ROUGH: 1 } : {}, uniforms: { ...(world as unknown as Record<string, T.IUniform>), ...count }, side: T.DoubleSide, vertexShader: /* glsl */`attribute vec2 kind; attribute vec3 at; uniform float uMany, uSmall, uEdge; varying vec3 vP, vW; varying vec2 vK; varying float vId, vNew;
void main() { vP = position; vK = kind; vId = at.z; float on = at.z > uMany - .5 && at.z > .5 ? 0. : mix(1., clamp((uMany - at.z) / max(1., uMany * .12), 0., 1.), uEdge); vNew = on; float s = on <= 0. ? 0. : at.z < .5 ? uSmall : .55 + .45 * on; vec3 p = position - vec3(28., ${FLOOR.toFixed(1)}, 0.); vW = p * s + vec3(at.x + 28., ${FLOOR.toFixed(1)} + (1. - on) * (1. - on) * 60. * step(.5, at.z), at.y); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`, fragmentShader: /* glsl */`precision highp float; uniform float uT, uMany, uFar; varying vec3 vP, vW; varying vec2 vK; varying float vId, vNew; ${NOISE} ${RINGS} ${LIT} ${ROCK}
void main() {
  vec3 c; float px = fwidth(vP.x) + fwidth(vP.z);
  if (vK.x < .5) { vec2 uv = mapAt(vP.xz); vec3 a = pow(texture2D(uColor, uv).rgb, vec3(2.2)), l = texture2D(uLight, uv).rgb; c = a * (lamp() * l.r * l.r + room() * (.25 + .75 * l.g) * 1.15); }
  else {
    #ifdef ROUGH
    float y = -vP.y; vec3 a = y < 1. ? vec3(.6, .42, .2) : y < 4. ? vec3(.35, .3, .2) : y < 8. ? vec3(.3, .3, .28) : y < 19. ? vec3(.2, .27, .36) : y < 35. ? vec3(.15, .12, .17) : vec3(.25, .33, .08);
    #else
    vec4 k = rock(vP, vK.x < 1.5 ? vP.x : vP.z, vK.y, sign(vP.x), 0.); vec3 a = mix(k.rgb, vec3(1.6, .95, .32), k.a * .7);
    #endif
    c = a * mix(vec3(1.12, 1.02, .9), vec3(.3, .34, .42), uDim) * (.3 + .7 * smoothstep(${FLOOR.toFixed(1)}, 2., vP.y)) * (vK.x > 1.5 ? .62 : 1.);
  }
  // The break in each block glows; the light runs through the field like embers.
  float beat = .5 + .5 * sin(uTime * 1.1 + hash1(vec2(vId, 3.)) * 6.283), w = max(.5, px * .75), crack = smoothstep(w, w * .2, abs(vP.x)) * (vK.x < .5 || vK.x < 1.5 && vP.y > -17. ? 1. : 0.);
  float far = distance(vW, uEye), haze = 1. - exp(-pow(far / uFar, 2.2)); vec3 air = vec3(.075, .034, .018); c = mix(c, air, haze);
  float r = distance(vP, uHypo); vec3 fire = vec3(6.5, 1.75, .32) * crack * (.4 + .95 * beat) * mix(1., .55, smoothstep(.5, 6., w)) + vec3(1.7, .27, .06) * exp(-r * .055) * (.2 + .4 * beat) + vec3(3., 1.1, .3) * (1. - vNew) * .8;
  c += fire * mix(1., .16, haze); gl_FragColor = vec4(c, blur(vW));
}` })); m.frustumCulled = false; this.scene.add(m); return m
    }
    make(0, near, 2.5, false); make(near, COPIES, light ? 14 : 10, true)
    const floor = new T.Mesh(new T.PlaneGeometry(60000, 60000).rotateX(-Math.PI / 2).translate(0, FLOOR - 0.2, 0), new T.ShaderMaterial({ uniforms: { ...(world as unknown as Record<string, T.IUniform>), ...count }, vertexShader: 'varying vec3 vW; void main() { vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: `precision highp float; varying vec3 vW; uniform float uFar; ${LIT} void main() { float far = distance(vW, uEye); gl_FragColor = vec4(mix(vec3(.03, .0175, .012), vec3(.075, .034, .018), 1. - exp(-pow(far / uFar, 2.2))), .3); }` })); floor.frustumCulled = false; this.scene.add(floor)
  }
  dispose() { this.scene.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material | undefined)?.dispose() }) }
}
/** How many blocks a quake of this size is worth, and the width of the ground they cover. */
export const worth = (magnitude: number) => energy(7, magnitude)
