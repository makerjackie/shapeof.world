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
/**
 * How far the cut lies along its own direction, at height y. It is flat for every part but the aorta. That one bends
 * forward on its way up, so a flat cut would leave a ring of the arch hanging in the air; the front cut bends along
 * with it and opens it from the valve to the top. As the ventricles squeeze they pull the root forward by about a
 * centimetre, and the bend goes with it. The small vessels on the surface stop just short of the cut, or
 * their ends would line its edge with dots.
 */
const FLAT = 3, BEND = { high: [17.2, 26.2], from: [14, -8], to: [56, 46] } as const, mixed = ([a, b]: readonly [number, number]) => `mix(${a.toFixed(1)}, ${b.toFixed(1)}, uSqueeze)`
const EDGE = (name: PartName) => `uniform vec4 uCut; uniform float uSqueeze;
float edgeAt(float y) { return ${name === 'aorta' ? `uCut.w + max(0., ${mixed(BEND.high)} * smoothstep(${mixed(BEND.from)}, ${mixed(BEND.to)}, y) - max(0., uCut.w - ${FLAT}.)) * smoothstep(.6, .85, uCut.z)` : name === 'arteries' || name === 'cveins' ? 'uCut.w - 2.5' : 'uCut.w'}; }`
/** The same bend for the cells inside the aorta, measured from the flat cut. */
export function bendAt(y: number): number { const c = beat.cut.value, { smoothstep: s, lerp } = T.MathUtils, q = beat.squeeze.value; return Math.max(0, lerp(...BEND.high, q) * s(y, lerp(...BEND.from, q), lerp(...BEND.to, q)) - Math.max(0, c.w - FLAT)) * s(c.z, .6, .85) }
type Look = { color: string; face: string; rough: number; coat?: number; kind: 'muscle' | 'vessel' | 'valve' | 'small'; tint?: string }
const LOOKS: Record<PartName, Look> = {
  vent: { color: '#c0564a', face: '#a14a40', rough: .5, coat: .35, kind: 'muscle' }, ra: { color: '#b9606a', face: '#a4575a', rough: .5, coat: .3, kind: 'muscle' }, la: { color: '#c4614f', face: '#ab5a49', rough: .5, coat: .3, kind: 'muscle' },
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
function counter(name: PartName, side: T.Side, up: boolean, uniforms: object): T.Material {
  const m = new T.MeshBasicMaterial({ side, colorWrite: false, depthWrite: false, depthTest: false, stencilWrite: true, stencilFunc: T.AlwaysStencilFunc }), op = up ? T.IncrementWrapStencilOp : T.DecrementWrapStencilOp
  m.stencilZPass = m.stencilZFail = m.stencilFail = op; m.customProgramCacheKey = () => `heart-count-${name === 'aorta'}`
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD(false)}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${POSE(false, false)}`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vHere; ${EDGE(name)}`).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (dot(vHere, uCut.xyz) > edgeAt(vHere.y)) discard;')
  }
  return m
}
/** The clean face of a cut wall, drawn where the count says solid. */
function capOf(name: PartName, look: Look): T.MeshPhysicalMaterial {
  const bent = name === 'aorta', m = new T.MeshPhysicalMaterial({ color: look.face, roughness: look.kind === 'muscle' ? .62 : .55, clearcoat: .2, clearcoatRoughness: .4, envMapIntensity: .7, side: T.DoubleSide, stencilWrite: true, stencilRef: 0, stencilFunc: T.NotEqualStencilFunc, stencilFail: T.ZeroStencilOp, stencilZFail: T.ZeroStencilOp, stencilZPass: T.ZeroStencilOp })
  if (bent) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -16 }
  m.customProgramCacheKey = () => `heart-cap-${name === 'vent' ? 'layers' : look.kind}-${bent}`
  m.onBeforeCompile = s => {
    s.uniforms.uCut = beat.cut; s.uniforms.uSqueeze = beat.squeeze
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vHere; ${EDGE(name)}`)
      .replace('#include <beginnormal_vertex>', bent ? `#include <beginnormal_vertex>
vec3 onCut = (modelMatrix * vec4(position, 1.)).xyz; float lift = 0.; for (int i = 0; i < 5; i++) lift = edgeAt(onCut.y + uCut.y * lift) - uCut.w;
onCut += uCut.xyz * lift; objectNormal = transpose(mat3(modelMatrix)) * normalize(uCut.xyz - vec3(0., (edgeAt(onCut.y + .5) - edgeAt(onCut.y - .5)), 0.));` : '#include <beginnormal_vertex>')
      .replace('#include <begin_vertex>', bent ? '#include <begin_vertex>\nvHere = onCut; transformed = transpose(mat3(modelMatrix)) * (onCut - modelMatrix[3].xyz);' : '#include <begin_vertex>\nvHere = (modelMatrix * vec4(position, 1.)).xyz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vHere; uniform float uSqueeze;\n${NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>
${name === 'vent' ? `// Muscle runs round the left ventricle in layers. The strands follow the wall and travel with it as it thickens.
vec3 tip = vec3(42.9, -35.8, 40.8), axis = vec3(-.43, .32, -.843), off = vHere - tip; float high = dot(off, axis), wide = length(off - axis * high) / (1. - .15 * uSqueeze); high = high / (1. - .16 * uSqueeze) - 50.;
vec2 shell = vec2(wide / 25., min(0., high) / 58.); float across = length(shell) * 25., along = atan(shell.y, shell.x) * 48. + max(0., high), blur = max(fwidth(across), .02);
float broad = cloud(vHere * .09), sway = broad * 6., strand = cloud(vec3(across * .8 + sway, along * .15, 3.)) - .5, thread = (cloud(vec3(across * 3.4 + sway * 3., along * .42, 11.)) - .5) * (1. - smoothstep(.16, .5, blur));
float cleft = smoothstep(.72, .90, cloud(vec3(across * 1.5 + sway * 1.7, along * .17, 23.))) * (1. - smoothstep(.2, .7, blur));
float meat = strand * .13 + thread * .24 - cleft * .20; diffuseColor.rgb *= .96 + meat + (broad - .5) * .24;` : look.kind === 'muscle' ? `float fine = cloud(vHere * 1.6) - .5, patchy = cloud(vHere * .14) - .5, meat = fine * .16; diffuseColor.rgb *= 1. + meat + patchy * .2;` : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
${look.kind === 'muscle' ? `{ vec3 X = dFdx(vViewPosition), Y = dFdy(vViewPosition), a = cross(Y, normal), b = cross(normal, X); float D = dot(X, a); normal = normalize(abs(D) * normal + sign(D) * (dFdx(meat) * a + dFdy(meat) * b) * .7); }` : ''}`)
  }
  return m
}
export function makeFlesh(name: PartName): Flesh {
  const look = LOOKS[name], valve = look.kind === 'valve', outlet = name === 'aortic' || name === 'pulmonary', ghost = { value: 0 }
  const uniforms = { uSqueeze: beat.squeeze, uKick: beat.kick, uGate: outlet ? beat.outlet : beat.inlet, uCut: beat.cut, uNow: beat.now, uWave: beat.wave, uBack: beat.back, uGhost: ghost }
  const surface = new T.MeshPhysicalMaterial({ color: look.color, roughness: look.rough, clearcoat: look.coat ?? 0, clearcoatRoughness: .38, side: T.DoubleSide, name })
  surface.customProgramCacheKey = () => `heart-${look.kind}-${outlet}-${name === 'aorta'}`
  surface.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD(valve)}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${POSE(valve, outlet)}`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vHere, vWas; varying float vWhen; ${EDGE(name)} uniform float uNow, uWave, uBack, uGhost;
${NOISE}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (dot(vHere, uCut.xyz) > edgeAt(vHere.y)) discard;
if (uGhost > .002 && fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) < uGhost) discard;
`)
      .replace('#include <color_fragment>', `#include <color_fragment>
${look.kind === 'muscle' ? `float patchy = cloud(vWas * .11) - .5, fine = cloud(vWas * vec3(.5, .5, .5) + patchy * 3.) - .5;
diffuseColor.rgb *= 1. + patchy * .22 + fine * .1;` : ''}
`)
      .replace('#include <opaque_fragment>', `
outgoingLight = mix(outgoingLight, outgoingLight * vec3(.34, .32, .46), uWave * .8);
if (uWave > .001 && vWhen >= 0.) {
  // The front is a bright line; behind it the muscle stays charged for a while and then lets go.
  // Charged muscle is still muscle: it glows along its strands and at its edges, and the glow sinks while it waits.
  float age = uNow - vWhen, front = exp(-age * age / (age > 0. ? 130. : 14.)), charged = smoothstep(0., 10., age) * (1. - smoothstep(uBack - 70., uBack, uNow)) * (.55 + .45 * exp(-max(0., age) / 70.));
  float edge = pow(clamp(1. - abs(dot(normal, normalize(vViewPosition))), .0001, 1.), 1.8), bend = cloud(vWas * .12) * 5., thread = cloud(vec3(vWas.x * 1.5 + vWas.y * .9 + bend, vWas.y * .5 - vWas.x * .3, vWas.z * 1.1 + bend));
  outgoingLight = mix(outgoingLight, outgoingLight * vec3(.46, 1.15, 1.45), uWave * charged) + uWave * charged * vec3(.0, .24, .31) * (.24 + 1.7 * edge + .22 * smoothstep(.35, .9, thread)) + uWave * vec3(.45, 1.1, 1.25) * front;
}
#include <opaque_fragment>`)
  }
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide })
  depth.customProgramCacheKey = () => `heart-depth-${valve}-${outlet}-${name === 'aorta'}-${look.kind === 'small'}`
  depth.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD(valve)}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${POSE(valve, outlet)}`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vHere; ${EDGE(name)} uniform float uGhost;`).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (dot(vHere, uCut.xyz) > edgeAt(vHere.y) || uGhost > .5) discard;')
  }
  const solid = !valve && look.kind !== 'small'
  return { surface, depth, ghost, closed: !valve, counts: solid ? [counter(name, T.BackSide, true, uniforms), counter(name, T.FrontSide, false, uniforms)] : [], cap: solid ? capOf(name, look) : null }
}
