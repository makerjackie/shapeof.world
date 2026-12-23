/** How a body is drawn: every system is one mesh; a small table tells the shaders about each piece. */
import * as T from 'three'
import type { SystemId } from './anatomy'
import { ORIGINS, type Atlas } from './atlas-file'
import { FAT, HOLLOW, tintOf } from './shapes'

const WIDE = 4096, ROWS = 5
/** Colours for "whose shape is this": the body's own, turned, mirrored, borrowed, drawn. */
export const ORIGIN_TINT = ['#cfc8ba', '#8fb6d9', '#7fc7b2', '#e59a4c', '#b58bd6'] as const
/** One per body on the stage, shared by all its systems. */
export function makeLook() {
  return {
    table: { value: null as T.DataTexture | null },
    /** Height of the sweep that turns one stage into the next, head to toe. */
    front: { value: 9 }, edge: { value: 0 },
    /** The opening view: two slanted borders between three slices. */
    slices: { value: 0 }, borders: { value: new T.Vector2(-.06, .1) },
    /** Everything not picked steps back. */
    hush: { value: 0 }, hot: { value: new T.Color('#ff9a1f') },
    /** 0 gone, 1 there: a body comes and goes like breath on a window. */
    there: { value: 1 },
    /** The side where dot(p, xyz) > w is cut away. */
    cut: { value: new T.Vector4(0, 1, 0, 99) },
    dressed: { value: 1 }, audit: { value: 0 },
    /** Light running along the vessels: strength, heartbeats so far. */
    flow: { value: new T.Vector2() },
    /** Chambers above, chambers below, breath: 0 to 1. The fourth picks the kind of movement. */
    life: { value: new T.Vector4() },
    /** Middle of the heart and its size; height of the chest, of the diaphragm, depth of the back, middle. */
    heart: { value: new T.Vector4(0, 1.3, .03, .06) }, chest: { value: new T.Vector4(1.28, 1.14, -.1, 0) }, axis: { value: new T.Vector3(.45, -.8, .4).normalize() },
  }
}
export type Look = ReturnType<typeof makeLook>
/** Rows: 0 shift + show, 1 colour + picked, 2 grain direction + start, 3 grain end + stretch + size, 4 is cut + origin + see-through. */
export class Table {
  readonly data = new Float32Array(WIDE * ROWS * 4)
  readonly texture = new T.DataTexture(this.data, WIDE, ROWS, T.RGBAFormat, T.FloatType)
  constructor(atlas: Atlas) {
    const c = new T.Color()
    for (const p of atlas.pieces) {
      c.set(tintOf(p)); if (p.system === 'muscular' && !p.tint) c.multiplyScalar(.86 + (p.index * 37 % 17) / 17 * .3); this.data.set([c.r, c.g, c.b, 0], (WIDE + p.index) * 4)
      this.data.set(p.grain.slice(0, 4), (WIDE * 2 + p.index) * 4); this.data.set([p.grain[4], p.grain[5], p.size, 0], (WIDE * 3 + p.index) * 4); this.data.set([1, ORIGINS.indexOf(p.origin), 0, 0], (WIDE * 4 + p.index) * 4)
    }
    for (const [i, color] of [[FAT, '#c9a25e'], [HOLLOW, '#2a1417']] as const) { c.set(color); this.data.set([0, 0, 0, 1], i * 4); this.data.set([c.r, c.g, c.b, 0], (WIDE + i) * 4); this.data.set([0, 1, 0, 0], (WIDE * 2 + i) * 4); this.data.set([1, 0, 1, 0], (WIDE * 3 + i) * 4); this.data.set([1, 0, 0, 0], (WIDE * 4 + i) * 4) }
    this.texture.needsUpdate = true
  }
  /** `show`: 0 follow the stage, 1 always, -1 never. */
  place(i: number, x: number, y: number, z: number, show: number) { const o = i * 4; this.data[o] = x; this.data[o + 1] = y; this.data[o + 2] = z; this.data[o + 3] = show }
  pick(i: number, on: boolean) { this.data[(WIDE + i) * 4 + 3] = on ? 1 : 0 }
  /** Pieces the knife leaves whole, and pieces drawn as clear shells. */
  rule(i: number, cut: boolean, clear: boolean) { this.data[(WIDE * 4 + i) * 4] = cut ? 1 : 0; this.data[(WIDE * 4 + i) * 4 + 2] = clear ? 1 : 0 }
  isCut(i: number) { return this.data[(WIDE * 4 + i) * 4] > .5 }
  isClear(i: number) { return this.data[(WIDE * 4 + i) * 4 + 2] > .5 }
}
const NOISE = `
float hash3(vec3 p) { p = fract(p * vec3(.1031, .103, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float cloud(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); float v = 0.;
  for (int k = 0; k <= 1; k++) for (int j = 0; j <= 1; j++) for (int n = 0; n <= 1; n++) { vec3 g = vec3(float(n), float(j), float(k)), w = mix(1. - f, f, g); v += hash3(i + g) * w.x * w.y * w.z; } return v; }`
/** One smooth movement for everything, so that neighbours never run into each other. Much slower or smaller parts of life are left out. */
export const ALIVE = `
uniform vec4 uLife, uHeart, uChest; uniform vec3 uAxis;
vec3 alive(vec3 p) {
  if (uLife.w < .5) return vec3(0.);
  vec3 d = vec3(0.), h = uHeart.xyz - p; float r = length(h);
  if (uLife.w < 1.5) { // a whole body: the chest widens and rises, the diaphragm sinks, the heart beats
    float side = 1. - smoothstep(.15, .2, abs(p.x)), rib = exp(-pow((p.y - uChest.x) / .13, 2.)) * side, core = smoothstep(.17, .06, length(vec2(p.x, p.z - (uChest.z + .1)))) ;
    d += vec3(p.x * .035, .006, max(0., p.z - uChest.z) * .055) * rib * uLife.z; d.y -= .014 * uLife.z * core * exp(-pow((p.y - uChest.y) / .1, 2.));
    d += h * .1 * uLife.y * smoothstep(uHeart.w * 1.25, uHeart.w * .5, r); return d; }
  if (uLife.w < 2.5) { // the heart alone: first the upper chambers draw together, then the lower ones wring towards their long axis
    float along = dot(-h, uAxis) / uHeart.w, low = smoothstep(-.25, .3, along), up = (1. - smoothstep(-.45, .1, along)) * smoothstep(1.5, .7, r / uHeart.w); vec3 off = -h - uAxis * dot(-h, uAxis);
    return -off * .13 * uLife.y * low - uAxis * max(0., along) * uHeart.w * .09 * uLife.y - off * .07 * uLife.x * up; }
  // the lungs alone: wider, deeper, lower
  return vec3(p.x - uChest.w, 0., p.z - uChest.z) * vec3(.05, 0., .07) * uLife.z - vec3(0., max(0., uChest.x - p.y) * .075, 0.) * uLife.z;
}`
const HEAD = `attribute float aOwner, aExtra; uniform sampler2D uTable; uniform float uDressed; varying vec3 vWas, vWorld, vTint; varying float vShow, vPicked, vAlong, vSize, vExtra; varying vec3 vGrain, vRule; varying float vStretch;${ALIVE}`
const BODY = `
int own = int(aOwner + .5); vec4 s0 = texelFetch(uTable, ivec2(own, 0), 0), s1 = texelFetch(uTable, ivec2(own, 1), 0), s2 = texelFetch(uTable, ivec2(own, 2), 0), s3 = texelFetch(uTable, ivec2(own, 3), 0);
vWas = position; vWorld = position; transformed += s0.xyz + alive(position); vShow = s0.w; vTint = s1.rgb; vPicked = s1.a; vGrain = s2.xyz; vAlong = (dot(position, s2.xyz) - s2.w) / max(1e-4, s3.x - s2.w); vStretch = s3.y; vSize = s3.z; vRule = texelFetch(uTable, ivec2(own, 4), 0).xyz; vExtra = aExtra;`
/** Under the clothes her skin (.5) gives way a little, so that it never shows through them. His (1) is a sheet with two sides that would pass through each other: it stays, and is not drawn. */
const TUCK = '\ntransformed -= normalize(objectNormal) * .016 * min(aExtra, 1. - aExtra) * uDressed;'
const gate = (skin: boolean) => `
float edgeAt = 9.;
if (vShow < -.5 || vRule.z > .5) discard;
if (uThere < .999 && cloud(vWorld * 38.) * .6 + .2 > uThere) discard;
if (vRule.x > .5 && dot(vWas, uCut.xyz) > uCut.w) discard;${skin ? '\nif (uDressed > .5 && vExtra > .75) discard;' : ''}
if (vShow < .5) {
  float shown;
  if (uSlices > .5) { float x = vWorld.x + (vWorld.y - .9) * -.11; shown = x < uBorders.x ? uSlice.x : x < uBorders.y ? uSlice.y : uSlice.z; edgeAt = min(abs(x - uBorders.x), abs(x - uBorders.y)); }
  else { float y = vWorld.y - uFront; if (abs(y) < .03) y += cloud(vWorld * 60.) * .02; shown = y > 0. ? uShown.x : uShown.y; edgeAt = uShown.x == uShown.y ? 9. : abs(y); }
  if (shown < .5) discard;
}`
export type Flags = { shown: T.IUniform<T.Vector2>; slice: T.IUniform<T.Vector3> }
export type Painted = { flags: Flags; solid: T.MeshPhysicalMaterial; depth: T.MeshDepthMaterial }
const KIND: Partial<Record<SystemId, string>> = { muscular: 'muscle', cardiac: 'heart', skeletal: 'bone', integumentary: 'skin', arterial: 'artery', venous: 'vein', clothing: 'cloth' }
const FINISH: Record<string, [rough: number, coat: number]> = { muscle: [.52, .26], heart: [.44, .4], bone: [.62, .06], skin: [.6, .08], artery: [.36, .5], vein: [.36, .5], cloth: [.92, 0], soft: [.46, .35] }
const uniformsOf = (look: Look, flags: Flags) => ({ uTable: look.table, uFront: look.front, uEdge: look.edge, uSlices: look.slices, uBorders: look.borders, uHush: look.hush, uHot: look.hot, uThere: look.there, uCut: look.cut, uDressed: look.dressed, uAudit: look.audit, uFlow: look.flow, uLife: look.life, uHeart: look.heart, uChest: look.chest, uAxis: look.axis, uShown: flags.shown, uSlice: flags.slice })
const VARY = `varying vec3 vWas, vWorld, vTint, vGrain, vRule; varying float vShow, vPicked, vAlong, vSize, vStretch, vExtra; uniform float uFront, uEdge, uSlices, uHush, uThere, uDressed, uAudit; uniform vec2 uBorders, uShown, uFlow; uniform vec3 uSlice, uHot; uniform vec4 uCut;
${NOISE}
vec3 originTint(float o) { return ${ORIGIN_TINT.map((c, i) => { const k = new T.Color(c); return i === ORIGIN_TINT.length - 1 ? `vec3(${[k.r, k.g, k.b].map(x => x.toFixed(4))})` : `o < ${i}.5 ? vec3(${[k.r, k.g, k.b].map(x => x.toFixed(4))}) : ` }).join('')}; }`
const FIBRE = `
// Fibres run along the muscle; long muscles turn pale towards their ends, where the tendon is.
vec3 across = vWas - vGrain * dot(vWas, vGrain); float run = dot(vWas, vGrain), strand = cloud(across * 620. + vGrain * run * 26.) - .5, broad = cloud(across * 170. + vGrain * run * 9. + 7.) - .5;
float ends = min(vAlong, 1. - vAlong), tendon = smoothstep(.86, .97, vStretch) * smoothstep(.17, .03, ends + broad * .09);`
const COLOUR: Record<string, string> = {
  muscle: `${FIBRE}
diffuseColor.rgb *= 1. + strand * .3 + broad * .3; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .78, .66) * (1. + strand * .16), tendon * .85); fibre = (strand * .55 + broad * .9) * .0011;`,
  heart: `
float layer = cloud(vWas * vec3(260., 420., 260.)) - .5, patchy = cloud(vWas * 55.) - .5; diffuseColor.rgb *= 1. + layer * .2 + patchy * .22; fibre = layer * .0004;`,
  bone: `
float worn = cloud(vWas * 70.) - .5, fine = cloud(vWas * 420.) - .5; diffuseColor.rgb *= 1. + worn * .16 + fine * .1; fibre = fine * .0003;`,
  skin: `
float flush = cloud(vWas * 16.) - .5; diffuseColor.rgb *= 1. + flush * .12;`,
  cloth: `
diffuseColor.rgb *= 1. + (cloud(vWas * 900.) - .5) * .35; fibre = (cloud(vWas * 1300.) - .5) * .0004;`,
  soft: `
diffuseColor.rgb *= 1. + (cloud(vWas * 60.) - .5) * .24 + (cloud(vWas * 340.) - .5) * .18;`,
}
const FINAL = `
diffuseColor.rgb = mix(diffuseColor.rgb, originTint(vRule.y), uAudit * .86);
diffuseColor.rgb = mix(diffuseColor.rgb, uHot, vPicked * .94);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.35, .45, .2))) * .5, uHush * (1. - vPicked));`
/** A little relief from the same pattern that colours the surface; gone before it could flicker. */
const RELIEF = `#include <normal_fragment_maps>
{ vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); float near = smoothstep(.0011, .0003, length(px)); if (near > 0. && fibre != 0.) { vec2 dh = vec2(dFdx(fibre), dFdy(fibre)) * near; vec3 r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1); normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2)); } }`
export function paint(system: SystemId, plain: boolean, look: Look): Painted {
  const kind = KIND[system] ?? 'soft', [rough, coat] = FINISH[kind], flags: Flags = { shown: { value: new T.Vector2() }, slice: { value: new T.Vector3() } }, uniforms = uniformsOf(look, flags), blood = kind === 'artery' ? 1 : kind === 'vein' ? -1 : 0
  const solid = new T.MeshPhysicalMaterial({ roughness: rough, clearcoat: plain ? 0 : coat, clearcoatRoughness: .42, side: T.DoubleSide, sheen: kind === 'skin' && !plain ? .5 : 0, sheenRoughness: .5, sheenColor: new T.Color('#ffb79a') })
  solid.customProgramCacheKey = () => `atlas3-${kind}-${plain}`
  solid.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${BODY}${kind === 'skin' ? TUCK : ''}`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${VARY}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${gate(kind === 'skin')}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat fibre = 0.; diffuseColor.rgb = vTint;${COLOUR[kind] ?? COLOUR.soft}${FINAL}`)
      .replace('#include <normal_fragment_maps>', plain ? '#include <normal_fragment_maps>' : RELIEF)
      .replace('#include <opaque_fragment>', `outgoingLight += uHot * vPicked * .5 + vec3(1., .62, .3) * uEdge * exp(-edgeAt * 260.) * 1.1;${blood ? `
if (uFlow.x > .001 && vExtra > 0.) { // a wave of light with every heartbeat, outwards in arteries and back in veins; not to scale
  float q = fract(vExtra * ${blood > 0 ? '2.6 - uFlow.y' : '2.6 + uFlow.y * .5'}), wave = ${blood > 0 ? 'smoothstep(.55, .98, q) * smoothstep(1., .985, q)' : 'smoothstep(.45, .02, q) * smoothstep(0., .02, q)'};
  outgoingLight += ${blood > 0 ? 'vec3(1.5, .42, .16)' : 'vec3(.16, .42, 1.25)'} * wave * uFlow.x * (1. - uHush); }` : ''}\n#include <opaque_fragment>`)
  }
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide }); depth.customProgramCacheKey = () => `atlas3-depth-${kind === 'skin'}`
  depth.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${BODY}`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${VARY}`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${gate(false)}`)
  }
  return { flags, solid, depth }
}
/** The face of a cut. Its regions lie in one plane, so they are painted in order first and write their depth afterwards. */
export function faces(look: Look): { colour: T.MeshPhysicalMaterial; depth: T.MeshBasicMaterial } {
  const flags: Flags = { shown: { value: new T.Vector2(1, 1) }, slice: { value: new T.Vector3(1, 1, 1) } }, uniforms = uniformsOf(look, flags)
  const vertex = (s: string) => s.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${BODY}`), there = 'if (uThere < .999 && cloud(vWorld * 38.) * .6 + .2 > uThere) discard;'
  const colour = new T.MeshPhysicalMaterial({ roughness: .5, clearcoat: .25, clearcoatRoughness: .5, side: T.DoubleSide, depthWrite: false }); colour.customProgramCacheKey = () => 'atlas3-face'
  colour.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms); s.vertexShader = vertex(s.vertexShader)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${VARY}`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${there}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float lump = cloud(vWas * 230.), grit = cloud(vWas * 820.); diffuseColor.rgb = vTint * .86; diffuseColor.rgb *= .88 + smoothstep(.2, .75, lump) * .2 + (grit - .5) * .22;${FINAL}`)
      .replace('#include <opaque_fragment>', `outgoingLight += uHot * vPicked * .4;\n#include <opaque_fragment>`)
  }
  const depth = new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide }); depth.customProgramCacheKey = () => 'atlas3-face-depth'
  depth.onBeforeCompile = s => { Object.assign(s.uniforms, uniforms); s.vertexShader = vertex(s.vertexShader); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${VARY}`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${there}`) }
  return { colour, depth }
}
/** Thin dark lines between the pieces on the face of a cut. */
export function seams(look: Look): T.ShaderMaterial {
  return new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uThere: look.there, uLife: look.life, uHeart: look.heart, uChest: look.chest, uAxis: look.axis }, vertexShader: `${ALIVE}\nvoid main() { vec4 at = projectionMatrix * modelViewMatrix * vec4(position + alive(position), 1.); at.z -= .00002 * at.w; gl_Position = at; }`, fragmentShader: 'uniform float uThere; void main() { gl_FragColor = vec4(.16, .05, .04, .5 * uThere); }' })
}
/** A clear shell: only its outline catches the light. For the skin, or for pieces marked see-through. */
export function glass(look: Look, flags: Flags | null, strength: { value: number }, tint = '#b8dbfa'): T.ShaderMaterial {
  return new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: flags ? T.FrontSide : T.DoubleSide, uniforms: { uTable: look.table, uFront: look.front, uThere: look.there, uCut: look.cut, uLife: look.life, uHeart: look.heart, uChest: look.chest, uAxis: look.axis, uShown: flags?.shown ?? { value: new T.Vector2(1, 1) }, uStrength: strength, uTint: { value: new T.Color(tint) } },
    vertexShader: `attribute float aOwner; uniform sampler2D uTable; varying float vRim, vY, vCut; varying vec4 vRule; varying vec3 vWas, vTint; uniform vec4 uCut;${ALIVE}
void main() { int own = int(aOwner + .5); vRule = texelFetch(uTable, ivec2(own, 4), 0); vTint = texelFetch(uTable, ivec2(own, 1), 0).rgb; vWas = position; vCut = vRule.x > .5 ? dot(position, uCut.xyz) - uCut.w : -1.; vY = position.y; vec4 at = modelViewMatrix * vec4(position + alive(position), 1.); vRim = 1. - abs(dot(normalize(normalMatrix * normal), normalize(-at.xyz))); gl_Position = projectionMatrix * at; }`,
    fragmentShader: `uniform float uFront, uStrength, uThere; uniform vec2 uShown; uniform vec3 uTint; varying float vRim, vY, vCut; varying vec4 vRule; varying vec3 vWas, vTint; void main() { if (vCut > 0.) discard; ${flags ? 'float shown = vY > uFront ? uShown.x : uShown.y; vec3 tint = uTint;' : 'float shown = vRule.z; vec3 tint = mix(uTint, vTint, .55) * 1.25;'} float a = pow(clamp(vRim, 0., 1.), ${flags ? '2.4' : '1.9'}) * ${flags ? '.5' : '.62'} + ${flags ? '.02' : '.045'}; gl_FragColor = vec4(tint, a * shown * uStrength * uThere); if (gl_FragColor.a < .004) discard; }`,
  })
}
