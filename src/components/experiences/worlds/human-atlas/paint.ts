/** How the body is drawn: every system is one mesh; a small table tells the shaders about each piece. */
import * as T from 'three'
import type { SystemId } from './anatomy'
import type { Atlas } from './atlas-file'
import { tintOf } from './shapes'

const WIDE = 4096
/** Shared by all systems. */
export const look = {
  table: { value: null as T.DataTexture | null },
  /** Height of the sweep that turns one stage into the next, head to toe. */
  front: { value: 9 }, edge: { value: 0 },
  /** The opening view: two slanted borders between three slices. */
  slices: { value: 0 }, borders: { value: new T.Vector2(-.06, .1) },
  /** Everything not picked steps back. */
  hush: { value: 0 }, hot: { value: new T.Color('#ff9a1f') },
}
/** Rows: 0 shift + show, 1 colour + picked, 2 grain direction + start, 3 grain end + stretch + size. */
export class Table {
  readonly data = new Float32Array(WIDE * 4 * 4)
  readonly texture = new T.DataTexture(this.data, WIDE, 4, T.RGBAFormat, T.FloatType)
  constructor(atlas: Atlas) {
    const c = new T.Color()
    for (const p of atlas.pieces) { c.set(tintOf(p)); if (p.system === 'muscular') c.multiplyScalar(.86 + (p.index * 37 % 17) / 17 * .3); this.data.set([c.r, c.g, c.b, 0], (WIDE + p.index) * 4); this.data.set(p.grain.slice(0, 4), (WIDE * 2 + p.index) * 4); this.data.set([p.grain[4], p.grain[5], p.size, 0], (WIDE * 3 + p.index) * 4) }
    this.texture.needsUpdate = true
  }
  /** `show`: 0 follow the stage, 1 always, -1 never. */
  place(i: number, x: number, y: number, z: number, show: number) { const o = i * 4; this.data[o] = x; this.data[o + 1] = y; this.data[o + 2] = z; this.data[o + 3] = show }
  pick(i: number, on: boolean) { this.data[(WIDE + i) * 4 + 3] = on ? 1 : 0 }
}
const NOISE = `
float hash3(vec3 p) { p = fract(p * vec3(.1031, .103, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float cloud(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); float v = 0.;
  for (int k = 0; k <= 1; k++) for (int j = 0; j <= 1; j++) for (int n = 0; n <= 1; n++) { vec3 g = vec3(float(n), float(j), float(k)), w = mix(1. - f, f, g); v += hash3(i + g) * w.x * w.y * w.z; } return v; }`
const HEAD = `attribute float aOwner; uniform sampler2D uTable; varying vec3 vWas, vWorld, vTint; varying float vShow, vPicked, vAlong, vSize; varying vec3 vGrain; varying float vStretch;`
const BODY = `
int own = int(aOwner + .5); vec4 s0 = texelFetch(uTable, ivec2(own, 0), 0), s1 = texelFetch(uTable, ivec2(own, 1), 0), s2 = texelFetch(uTable, ivec2(own, 2), 0), s3 = texelFetch(uTable, ivec2(own, 3), 0);
vWas = position; vWorld = position; transformed += s0.xyz; vShow = s0.w; vTint = s1.rgb; vPicked = s1.a; vGrain = s2.xyz; vAlong = (dot(position, s2.xyz) - s2.w) / max(1e-4, s3.x - s2.w); vStretch = s3.y; vSize = s3.z;`
const GATE = `
float edgeAt = 9.;
if (vShow < -.5) discard;
if (vShow < .5) {
  float shown;
  if (uSlices > .5) { float x = vWorld.x + (vWorld.y - .9) * .1; shown = x < uBorders.x ? uSlice.x : x < uBorders.y ? uSlice.y : uSlice.z; edgeAt = min(abs(x - uBorders.x), abs(x - uBorders.y)); }
  else { float y = vWorld.y - uFront; if (abs(y) < .03) y += cloud(vWorld * 60.) * .02; shown = y > 0. ? uShown.x : uShown.y; edgeAt = uShown.x == uShown.y ? 9. : abs(y); }
  if (shown < .5) discard;
}`
export type Flags = { shown: T.IUniform<T.Vector2>; slice: T.IUniform<T.Vector3> }
export type Painted = { flags: Flags; solid: T.MeshPhysicalMaterial; depth: T.MeshDepthMaterial }
const KIND: Partial<Record<SystemId, string>> = { muscular: 'muscle', skeletal: 'bone', integumentary: 'skin', arterial: 'vessel', venous: 'vessel' }
const FINISH: Record<string, [rough: number, coat: number]> = { muscle: [.56, .22], bone: [.62, .06], skin: [.6, .08], vessel: [.36, .5], soft: [.46, .35] }
export function paint(system: SystemId, plain: boolean): Painted {
  const kind = KIND[system] ?? 'soft', [rough, coat] = FINISH[kind], flags: Flags = { shown: { value: new T.Vector2() }, slice: { value: new T.Vector3() } }
  const uniforms = { uTable: look.table, uFront: look.front, uEdge: look.edge, uSlices: look.slices, uBorders: look.borders, uHush: look.hush, uHot: look.hot, uShown: flags.shown, uSlice: flags.slice }
  const solid = new T.MeshPhysicalMaterial({ roughness: rough, clearcoat: plain ? 0 : coat, clearcoatRoughness: .42, side: T.DoubleSide, sheen: kind === 'skin' && !plain ? .5 : 0, sheenRoughness: .5, sheenColor: new T.Color('#ffb79a') })
  solid.customProgramCacheKey = () => `atlas-${kind}-${plain}`
  solid.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${BODY}`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWas, vWorld, vTint, vGrain; varying float vShow, vPicked, vAlong, vSize, vStretch; uniform float uFront, uEdge, uSlices, uHush; uniform vec2 uBorders, uShown; uniform vec3 uSlice, uHot;
${NOISE}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${GATE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb = vTint;
${kind === 'muscle' ? `
// Fibres run along the muscle; long muscles turn pale towards their ends, where the tendon is.
vec3 across = vWas - vGrain * dot(vWas, vGrain); float run = dot(vWas, vGrain), strand = cloud(across * 620. + vGrain * run * 26.) - .5, broad = cloud(across * 170. + vGrain * run * 9. + 7.) - .5;
float ends = min(vAlong, 1. - vAlong), tendon = smoothstep(.86, .97, vStretch) * smoothstep(.17, .03, ends + broad * .09);
diffuseColor.rgb *= 1. + strand * .34 + broad * .3; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .78, .66) * (1. + strand * .16), tendon * .85);` : kind === 'bone' ? `
float worn = cloud(vWas * 70.) - .5, fine = cloud(vWas * 420.) - .5; diffuseColor.rgb *= 1. + worn * .16 + fine * .1;` : kind === 'skin' ? `
float flush = cloud(vWas * 16.) - .5; diffuseColor.rgb *= 1. + flush * .12;
// Plain shorts: this is a figure for everyone.
float cloth = step(abs(vWas.x), .185) * step(vWas.y, .9862) * step(.6985, vWas.y);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.075, .105, .135) * (1. + (cloud(vWas * 900.) - .5) * .35), cloth);` : `
diffuseColor.rgb *= 1. + (cloud(vWas * 60.) - .5) * .26 + (cloud(vWas * 340.) - .5) * .2;`}
diffuseColor.rgb = mix(diffuseColor.rgb, uHot, vPicked * .94);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.35, .45, .2))) * .5, uHush * (1. - vPicked));`)
      .replace('#include <opaque_fragment>', `outgoingLight += uHot * vPicked * .5 + vec3(1., .62, .3) * uEdge * exp(-edgeAt * 260.) * 1.1;\n#include <opaque_fragment>`)
  }
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide }); depth.customProgramCacheKey = () => 'atlas-depth'
  depth.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${BODY}`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWorld; varying float vShow; uniform float uFront, uSlices; uniform vec2 uBorders, uShown; uniform vec3 uSlice;\n${NOISE}`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${GATE}`)
  }
  return { flags, solid, depth }
}
/** The skin as a clear shell: only its outline catches the light. */
export function glass(flags: Flags, strength: { value: number }): T.ShaderMaterial {
  return new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTable: look.table, uFront: look.front, uShown: flags.shown, uStrength: strength },
    vertexShader: `attribute float aOwner; uniform sampler2D uTable; varying float vRim, vY, vShow; void main() { vec4 s0 = texelFetch(uTable, ivec2(int(aOwner + .5), 0), 0); vShow = s0.w; vY = position.y; vec4 at = modelViewMatrix * vec4(position, 1.); vRim = 1. - abs(dot(normalize(normalMatrix * normal), normalize(-at.xyz))); gl_Position = projectionMatrix * at; }`,
    fragmentShader: `uniform float uFront, uStrength; uniform vec2 uShown; varying float vRim, vY, vShow; void main() { float shown = vY > uFront ? uShown.x : uShown.y; float a = pow(clamp(vRim, 0., 1.), 2.4) * .5 + .02; gl_FragColor = vec4(vec3(.72, .86, .98), a * shown * uStrength); if (gl_FragColor.a < .004) discard; }`,
  })
}
