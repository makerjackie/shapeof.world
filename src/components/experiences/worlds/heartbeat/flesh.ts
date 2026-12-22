/**
 * The heart's surfaces. The vertex shader moves every point between three poses
 * worked out beforehand (at rest, ventricles squeezed, atria squeezed); the
 * fragment shader cuts the walls open and closes the cut with a clean face.
 */
import * as T from 'three'
import type { PartName } from './load'

/** Shared by every part: one heart, one beat, one cut. */
export const beat = {
  squeeze: { value: 0 }, kick: { value: 0 }, inlet: { value: 1 }, outlet: { value: 0 },
  /** Points with dot(p, xyz) > w are cut away. */
  cut: { value: new T.Vector4(0, 0, 1, 999) },
  /** Milliseconds since the sinus node fired, and how strongly the wave shows. */
  now: { value: 0 }, wave: { value: 0 }, back: { value: 300 },
}
type Look = { color: string; face: string; rough: number; coat?: number; kind: 'muscle' | 'vessel' | 'valve' | 'small'; tint?: string }
const LOOKS: Record<PartName, Look> = {
  vent: { color: '#c0564a', face: '#b9695c', rough: .5, coat: .35, kind: 'muscle' }, ra: { color: '#b9606a', face: '#b97373', rough: .5, coat: .3, kind: 'muscle' }, la: { color: '#c4614f', face: '#bf745f', rough: .5, coat: .3, kind: 'muscle' },
  aorta: { color: '#d1453b', face: '#dd8a7c', rough: .42, coat: .4, kind: 'vessel' }, veins: { color: '#cf4f43', face: '#dd8a7c', rough: .42, coat: .4, kind: 'vessel' }, pulm: { color: '#4a72bd', face: '#86a3d6', rough: .42, coat: .4, kind: 'vessel' }, cava: { color: '#4167b0', face: '#7f9dd0', rough: .42, coat: .4, kind: 'vessel' },
  arteries: { color: '#dc4a34', face: '#dd8a7c', rough: .36, coat: .5, kind: 'small' }, cveins: { color: '#4b69b4', face: '#86a3d6', rough: .4, coat: .4, kind: 'small' },
  mitral: { color: '#f3e3c8', face: '#fff3dd', rough: .45, coat: .3, kind: 'valve' }, tricuspid: { color: '#f3e3c8', face: '#fff3dd', rough: .45, coat: .3, kind: 'valve' }, aortic: { color: '#f3e3c8', face: '#fff3dd', rough: .45, coat: .3, kind: 'valve' }, pulmonary: { color: '#f3e3c8', face: '#fff3dd', rough: .45, coat: .3, kind: 'valve' },
}
const NOISE = `
float hash3(vec3 p) { p = fract(p * vec3(.1031, .103, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float cloud(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); float v = 0.;
  for (int k = 0; k <= 1; k++) for (int j = 0; j <= 1; j++) for (int n = 0; n <= 1; n++) { vec3 g = vec3(float(n), float(j), float(k)), w = mix(1. - f, f, g); v += hash3(i + g) * w.x * w.y * w.z; } return v; }`
const POSE = (moves: boolean, outlet: boolean) => `
transformed += aSqueeze * uSqueeze + aKick * uKick${moves ? ` + aMove * ${outlet ? 'uGate' : '(1. - uGate)'}` : ''};
vHere = transformed; vWas = position; vWhen = aWhen;`
const HEAD = (moves: boolean) => `attribute vec3 aSqueeze, aKick; attribute float aWhen; ${moves ? 'attribute vec3 aMove;' : ''} uniform float uSqueeze, uKick, uGate; varying vec3 vHere, vWas; varying float vWhen;`

export type Flesh = { surface: T.MeshPhysicalMaterial; depth: T.MeshDepthMaterial; ghost: { value: number }; closed: boolean; counts: T.Material[]; cap: T.MeshPhysicalMaterial | null }
/** Counts walls behind the cut in the stencil buffer: back faces up, front faces down. What is left over is solid. */
function counter(side: T.Side, up: boolean, uniforms: object): T.Material {
  const m = new T.MeshBasicMaterial({ side, colorWrite: false, depthWrite: false, depthTest: false, stencilWrite: true, stencilFunc: T.AlwaysStencilFunc }), op = up ? T.IncrementWrapStencilOp : T.DecrementWrapStencilOp
  m.stencilZPass = m.stencilZFail = m.stencilFail = op; m.customProgramCacheKey = () => 'heart-count'
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD(false)}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${POSE(false, false)}`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHere; uniform vec4 uCut;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (dot(vHere, uCut.xyz) > uCut.w) discard;')
  }
  return m
}
/** The clean face of a cut wall, drawn where the count says solid. */
function capOf(look: Look): T.MeshPhysicalMaterial {
  const m = new T.MeshPhysicalMaterial({ color: look.face, roughness: .55, clearcoat: .2, clearcoatRoughness: .4, envMapIntensity: .7, side: T.DoubleSide, stencilWrite: true, stencilRef: 0, stencilFunc: T.NotEqualStencilFunc, stencilFail: T.ZeroStencilOp, stencilZFail: T.ZeroStencilOp, stencilZPass: T.ZeroStencilOp })
  m.customProgramCacheKey = () => `heart-cap-${look.kind}`
  m.onBeforeCompile = s => {
    s.uniforms.uWave = beat.wave
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHere;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHere = (modelMatrix * vec4(position, 1.)).xyz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vHere; uniform float uWave;\n${NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>
${look.kind === 'muscle' ? `float wide = cloud(vHere * .09) - .5, strand = cloud(vec3(vHere.x * .5 + vHere.y * .3, vHere.y * .5 - vHere.x * .3, vHere.z * .3)) - .5;
float bands = sin((length(vHere.xy - vec2(16., -14.)) + wide * 9.) * 1.5 + strand * 2.6); diffuseColor.rgb *= 1. + strand * .16 + bands * .04 + wide * .12;` : ''}`)
  }
  return m
}
export function makeFlesh(name: PartName): Flesh {
  const look = LOOKS[name], valve = look.kind === 'valve', outlet = name === 'aortic' || name === 'pulmonary', ghost = { value: 0 }
  const uniforms = { uSqueeze: beat.squeeze, uKick: beat.kick, uGate: outlet ? beat.outlet : beat.inlet, uCut: beat.cut, uNow: beat.now, uWave: beat.wave, uBack: beat.back, uGhost: ghost }
  const surface = new T.MeshPhysicalMaterial({ color: look.color, roughness: look.rough, clearcoat: look.coat ?? 0, clearcoatRoughness: .38, side: T.DoubleSide, name })
  surface.customProgramCacheKey = () => `heart-${look.kind}-${outlet}`
  surface.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD(valve)}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${POSE(valve, outlet)}`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vHere, vWas; varying float vWhen; uniform vec4 uCut; uniform float uNow, uWave, uBack, uGhost;
${NOISE}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (dot(vHere, uCut.xyz) > uCut.w) discard;
if (uGhost > .002 && fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) < uGhost) discard;
`)
      .replace('#include <color_fragment>', `#include <color_fragment>
${look.kind === 'muscle' ? `float patchy = cloud(vWas * .11) - .5, fine = cloud(vWas * vec3(.5, .5, .5) + patchy * 3.) - .5;
diffuseColor.rgb *= 1. + patchy * .22 + fine * .1;` : ''}
`)
      .replace('#include <opaque_fragment>', `
outgoingLight = mix(outgoingLight, outgoingLight * vec3(.42, .45, .6), uWave * .7);
if (uWave > .001 && vWhen >= 0.) {
  // The front is a bright line; behind it the muscle stays charged for a while and then lets go.
  float age = uNow - vWhen, front = exp(-age * age / (age > 0. ? 130. : 14.)), charged = smoothstep(0., 10., age) * (1. - smoothstep(uBack - 70., uBack, uNow));
  float lit = dot(outgoingLight, vec3(.4, .4, .2));
  outgoingLight = mix(outgoingLight, vec3(.02, .3, .42) * (.35 + lit * 3.2), uWave * charged * .72) + uWave * vec3(.45, 1.1, 1.25) * front;
}
#include <opaque_fragment>`)
  }
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide })
  depth.customProgramCacheKey = () => `heart-depth-${valve}-${outlet}`
  depth.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD(valve)}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${POSE(valve, outlet)}`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHere; uniform vec4 uCut; uniform float uGhost;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (dot(vHere, uCut.xyz) > uCut.w || uGhost > .5) discard;')
  }
  return { surface, depth, ghost, closed: !valve, counts: valve ? [] : [counter(T.BackSide, true, uniforms), counter(T.FrontSide, false, uniforms)], cap: valve ? null : capOf(look) }
}
