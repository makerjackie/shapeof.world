/** Light and materials for the machine: what metal reflects, how it was worked, and what the light on its way throws on it. */
import { BackSide, BoxGeometry, Color, DoubleSide, Mesh, MeshBasicMaterial, MeshStandardMaterial, PMREMGenerator, Scene, ShaderMaterial, Vector3, Vector4, type Material, type WebGLRenderer } from 'three'
import { left } from './model'
import { noise } from './noise'
import type { Stuff } from './parts'
import { entry, stops } from './path'

/** What shiny parts reflect: a dark studio with a few long soft lamps, so that every edge gets one clean line of light. */
export function createSurroundings(gl: WebGLRenderer) {
  const room = new Scene(), cube = new BoxGeometry(1, 1, 1), made: MeshBasicMaterial[] = []
  const put = (color: string, power: number, [x, y, z]: readonly number[], [w, h, d]: readonly number[], inside = false) => { const paint = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power), side: inside ? BackSide : DoubleSide }); made.push(paint); const mesh = new Mesh(cube, paint); mesh.position.set(x!, y!, z!); mesh.scale.set(w!, h!, d!); room.add(mesh) }
  put('#1a1c24', 0.8, [0, 0, 0], [30, 20, 30], true); put('#08090c', 1, [0, -9.4, 0], [30, 0.4, 30])
  // Lamps over the bay, a large soft window behind the visitor, narrow strips at the sides, and the amber of the hall far off.
  for (const [x, power] of [[-9, 6], [-2.5, 11], [5, 7]] as const) put('#eef2ff', power, [x, 9.2, 1], [1.1, 0.1, 18])
  put('#d5dff5', 0.85, [3, 2.6, 14.6], [22, 9, 0.2]); put('#dfe8ff', 2.4, [-7, 5, 14], [8, 5, 0.2]); put('#f3f6ff', 8, [-7.5, 7.4, 13.6], [7, 0.9, 0.2]); put('#ffffff', 9, [11.5, 1.5, 11], [0.5, 10, 0.5]); put('#ffffff', 6, [2.6, 0, 14], [0.35, 12, 0.2]); put('#dce6ff', 7, [-14, 2, 5], [0.2, 11, 0.8])
  put('#ffb260', 2, [13.4, 3.4, -6], [0.2, 1.1, 8]); put('#8f97c8', 0.9, [-3, 3.4, -14], [18, 0.7, 0.2])
  const maker = new PMREMGenerator(gl), target = maker.fromScene(room, 0.02); maker.dispose(); cube.dispose(); for (const paint of made) paint.dispose()
  return target
}

/** The way of the light as lamps: each leg from mirror to mirror lights what is around it and is seen in every shiny face. */
export function createGleam() {
  const legs = stops.slice(1).map((b, i) => { const a = stops[i]!; return new Vector4(a.x, a.y, b.x - a.x, b.y - a.y) }), wide = stops.slice(1).map((b, i) => new Vector3(stops[i]!.wide, b.wide, 0))
  return {
    uLegs: { value: legs }, uWide: { value: wide },
    /** How far the light has come, and how strong it is drawn. Every mirror on the way takes its three tenths. */
    set(front: number, power: number) { wide.forEach((w, i) => { w.z = Math.min(1, Math.max(0, front - i)) * power * left(Math.max(0, i - entry)) }) },
  }
}
export type Gleam = ReturnType<typeof createGleam>

const legs = stops.length - 1
/** Inside the chamber or not. It is open at the front only: the deeper, the less of the room gets in. */
const within = /* glsl */ `float within(vec3 p) {
    float left = step(-2.52, p.x) * step(p.x, 1.86) * step(1.0, p.y) * step(p.y, 3.12), right = step(-.4, p.x) * step(p.x, 2.6) * step(.28, p.y) * step(p.y, 1.14);
    return max(left, right);
  }`

/**
 * One paint for everything that is not a mirror: walls, pipes, pumps, cabinets, the person. They are black shapes against
 * the amber of the hall, and only where the light passes close by does it bring a little of them out of the dark.
 */
export const createShade = (gleam: Gleam) => new ShaderMaterial({
  uniforms: { uLegs: gleam.uLegs, uWide: gleam.uWide },
  vertexShader: 'varying vec3 vW, vN; void main() { vec4 p = modelMatrix * vec4(position, 1.); vW = p.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * p; }',
  fragmentShader: /* glsl */ `varying vec3 vW, vN; uniform vec4 uLegs[${legs}]; uniform vec3 uWide[${legs}];
  ${within}
  void main() {
    vec3 n = normalize(vN), v = normalize(cameraPosition - vW); if (dot(n, v) < 0.) n = -n;
    float room = within(vW), glow = 0., reach = max(room * step(-.75, vW.z), max(step(.41, vW.z) * .22, step(vW.x, -2.47) * step(-.9, vW.z) * .8)), edge = 1. - clamp(dot(n, v), 0., 1.);
    if (reach > 0.) for (int i = 0; i < ${legs}; i++) {
      float power = uWide[i].z; if (power < .004) continue;
      vec3 d = vec3(uLegs[i].zw, 0.), from = vW - vec3(uLegs[i].xy, 0.), to = d * clamp(dot(d, from) / dot(d, d), 0., 1.) - from; float far_ = length(to);
      float facing = clamp(dot(n, to) / max(far_, 1e-3) * .6 + .4, 0., 1.);
      glow += power * facing * sqrt(facing) / (far_ * far_ * 1.9 + far_ * .4 + .14);
    }
    float windowLight = max(0., dot(n, normalize(vec3(-.8, .62, .35))));
    float rim = pow(max(0., dot(reflect(-v, n), normalize(vec3(-.69, .62, .31)))), 9.);
    vec3 casing = vec3(1., .72, .44) * (.027 * windowLight + .095 * rim) * (1. - .9 * room);
    gl_FragColor = vec4(casing + vec3(.0018, .0016, .0026) + vec3(.40, .24, 1.) * glow * reach * (.0075 + .030 * edge * edge) + vec3(1., .54, .20) * .020 * edge * edge * edge * (1. - room), 1.);
  }`,
})

const marks = /* glsl */ `
  ${noise}
  varying vec3 vW, vGrain, vStreak; uniform vec4 uWork; uniform float uLie; uniform vec4 uLegs[${legs}]; uniform vec3 uWide[${legs}];
  ${within}
  /* Inside the light source, next to its axis. */
  float vessel(vec3 p) { vec2 d = p.xy - vec2(-3.224, .056); float h = dot(d, vec2(.5577, .8300)), r = length(vec2(dot(d, vec2(.8300, -.5577)), p.z)); return step(-.09, h) * step(h, 1.62) * step(r, .41 - max(0., h - .52) * .264) * step(p.z, -.002); }
  float open(vec3 p, float room) {
    if (vessel(p) > 0.) return mix(.5, .16, clamp(-p.z / .36, 0., 1.));
    float deep = clamp((.42 - p.z) / 1.14, 0., 1.), high = p.x < 1.86 ? 3.04 : 1.06;
    float inside = mix(1., .24, pow(deep, .8)) * mix(.45, 1., smoothstep(0., .8, high - p.y)); float under = p.y < 1.02 && p.x > -2.5 && p.x < 2.6 ? mix(.55, .06, smoothstep(.35, -.45, p.z)) : 1.;
    return mix(p.z < -.74 ? .24 : under, inside, room);
  }
  /* Which reflections find the way out through the open front, and which end on a dark wall. */
  float opening(vec3 p, vec3 r, float rough) {
    float t = min(6., (.42 - p.z) / max(r.z, .02)), soft = .03 + rough * .55 * min(t, 1.6); vec2 q = p.xy + r.xy * t, a = abs(q - vec2(-.33, 2.07)) - vec2(2.11, .97), b = abs(q - vec2(1.1, .71)) - vec2(1.4, .40);
    float edge = min(max(a.x, a.y), max(b.x, b.y)); return smoothstep(soft, -soft, edge) * smoothstep(-.06, .22, r.z);
  }
  vec3 across(float x) { return clamp(vec3(abs(fract(x) * 6. - 3.) - 1., 2. - abs(fract(x) * 6. - 2.), 2. - abs(fract(x) * 6. - 4.)), 0., 1.); }
`
const violet = 'vec3(.40, .24, 1.)'

/** Work done on a piece: tool marks, how far they stretch a reflection, blasting with beads, and the many layers of a mirror. */
type Work = { brush?: number; stretch?: number; blast?: number; film?: number; /** How unevenly pieces of it lie. */ lie?: number }

export function createStuffs(gleam: Gleam, detail: number): Record<Stuff, Material> {
  const make = (color: string, metalness: number, roughness: number, { brush = 0, stretch = 0, blast = 0, film = 0, lie = 0 }: Work = {}, more = {}) => {
    const paint = new MeshStandardMaterial({ color, metalness, roughness, ...more }), work = { value: new Vector4(brush, stretch, blast, film) }; paint.defines = { ...paint.defines, ...(detail < 1 ? {} : { FINE: '' }) }
    paint.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { uWork: work, uLie: { value: lie }, uLegs: gleam.uLegs, uWide: gleam.uWide })
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 grain; attribute vec2 streak; varying vec3 vW, vGrain, vStreak;')
        .replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
          vec4 placed = vec4(transformed, 1.);
          vGrain = grain.xyz;
          #ifdef USE_INSTANCING
          placed = instanceMatrix * placed; vGrain = mat3(instanceMatrix) * vGrain; vGrain /= max(length(vGrain), 1e-6);
          #endif
          vW = (modelMatrix * placed).xyz; vStreak = vec3(streak, grain.w * .5 + .5);`)
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${marks}`)
        .replace('#include <metalnessmap_fragment>', /* glsl */ `#include <metalnessmap_fragment>
          float room = within(vW), lines = 0., worked = dot(vGrain, vGrain) > .25 ? 1. : 0.; vec3 along_ = worked > 0. ? normalize(vGrain) : vec3(1., 0., 0.);
          diffuseColor.rgb *= .86 + .22 * vStreak.z; roughnessFactor *= .84 + .34 * cloud(vW * 5.1 + vStreak.z * 19.);
          #ifdef FINE
          float px = length(fwidth(vStreak.xy)) + 1e-6;
          if (worked > 0. && uWork.x > 0. && px < .003) { float run = dot(vW, along_); lines = (cloud(vec3(vStreak.xy * 340., run * 2.2)) - .5) * .42 * smoothstep(.0030, .0009, px) + (cloud(vec3(vStreak.yx * 900., run * 5.)) - .5) * .8 * smoothstep(.0012, .0004, px); lines *= uWork.x; roughnessFactor += lines * .22; diffuseColor.rgb *= 1. + lines * .22; }
          #endif
          roughnessFactor = clamp(roughnessFactor, .04, 1.);`)
        .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
          vec3 grainV = normalize(mat3(viewMatrix) * along_); normal = normalize(normal + (vec3(fract(vStreak.z * 37.3), fract(vStreak.z * 71.7), .5) - .5) * uLie);
          #ifdef FINE
          normal = normalize(normal + cross(normal, grainV) * lines * .16);
          if (uWork.z > 0.) { float near_ = smoothstep(.0022, .0007, length(fwidth(vW))); if (near_ > 0.) normal = normalize(normal + (vec3(cloud(vW * 700.), cloud(vW * 700. + 7.), cloud(vW * 700. + 13.)) - .5) * uWork.z * near_); }
          #endif`)
        // Tool marks smear a reflection across themselves: the bright wedges on a turned ring, the soft bands on a brushed plate.
        .replace('#include <lights_fragment_maps>', /* glsl */ `
          vec3 faceV = normal;
          if (worked > 0. && uWork.y > 0.) { vec3 g = grainV - normal * dot(grainV, normal); float size_ = length(g); if (size_ > .2) { g /= size_; vec3 bent = geometryViewDir - g * dot(g, geometryViewDir); if (dot(bent, normal) > .02) geometryNormal = normalize(mix(normal, normalize(bent), uWork.y * (1. - roughnessFactor))); } }
          #include <lights_fragment_maps>
          float let_in = open(vW, room); radiance *= room > 0. ? mix(.05 + .14 * let_in, .13 + .80 * let_in * let_in, opening(vW, inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix), roughnessFactor)) : let_in; iblIrradiance *= let_in; irradiance *= let_in; geometryNormal = faceV; reflectedLight.directSpecular *= 1. - .85 * vessel(vW);`)
        .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
          {
            vec3 n = inverseTransformDirection(normal, viewMatrix), v = normalize(cameraPosition - vW), r = reflect(-v, n); float facing_ = clamp(dot(n, v), 0., 1.), glow = 0., seen = 0., spot = 0.;
            // Light from the way of the light, but only where it can get to.
            float reach = max(room * step(-.75, vW.z), max(step(.41, vW.z) * .30, step(vW.x, -2.47) * step(-.9, vW.z) * .8));
            if (reach > 0.) for (int i = 0; i < ${legs}; i++) {
              float power = uWide[i].z; if (power < .004) continue;
              vec3 d = vec3(uLegs[i].zw, 0.), from = vW - vec3(uLegs[i].xy, 0.); float e = dot(d, d), f = dot(d, from), s = clamp(f / e, 0., 1.); vec3 to = d * s - from; float far_ = length(to), wide = mix(uWide[i].x, uWide[i].y, s);
              float facing = clamp(dot(n, to) / max(far_, 1e-3) * .6 + .4, 0., 1.);
              glow += power * facing * sqrt(facing) / (far_ * far_ * 1.6 + far_ * .5 + .16);
              spot += power * exp(-far_ * far_ / (wide * wide * .42 + 1e-5)) * step(-1.2, f) ;
              #ifdef FINE
              float b = dot(r, d), c = dot(r, from); s = clamp((f - c * b) / max(e - b * b, 1e-4), 0., 1.); float t = max(0., s * b - c), near_ = length(from + r * t - d * s); wide = mix(uWide[i].x, uWide[i].y, s) * .5 + .012; float soft = wide + t * roughnessFactor * .8;
              seen += power * exp(-near_ * near_ / (soft * soft)) * wide / soft;
              #endif
            }
            vec3 body_ = diffuseColor.rgb, f0 = mix(vec3(.045), body_, metalnessFactor); f0 += (1. - f0) * pow(1. - facing_, 5.) * (1. - roughnessFactor);
            #ifndef FINE
            seen = glow * .10;
            #endif
            totalEmissiveRadiance += reach * ${violet} * (glow * .092 * (body_ * (1. - metalnessFactor) + f0 * .42 * roughnessFactor) + seen * 1.15 * f0);
            // Forty pairs of layers: the colour shifts with the angle and from the middle to the rim.
            if (uWork.w > 0.) { float q = vStreak.x * 3.1 + facing_ * .9; vec3 tint = across(q + .12); reflectedLight.indirectSpecular *= mix(vec3(1.), .55 + .9 * tint, .55 * uWork.w); totalEmissiveRadiance *= mix(vec3(1.), .7 + .6 * tint, .5 * uWork.w); totalEmissiveRadiance += uWork.w * spot * vec3(.42, .27, 1.) * .8 * reach; }
          }`)
    }
    paint.customProgramCacheKey = () => `euv-metal-${detail < 1 ? 'plain' : 'fine'}`
    return paint
  }
  return {
    panel: make('#848a94', 0, 0.42, { blast: 0.05 }), mill: make('#d3d9e2', 1, 0.27, { brush: 1, stretch: 0.55, lie: 0.03 }), steel: make('#c3c9d4', 1, 0.2, { brush: 0.55, stretch: 0.6 }), cast: make('#a3aab8', 1, 0.4, { blast: 0.22, lie: 0.06 }),
    dark: make('#3c4049', 0.95, 0.34, { brush: 0.4, stretch: 0.3, blast: 0.1, lie: 0.04 }), black: make('#0d0e12', 0, 0.55), ceramic: make('#101218', 0, 0.13), copper: make('#d98a45', 1, 0.3, { brush: 0.5, stretch: 0.4 }),
    glass: make('#15151d', 0.25, 0.09), coat: make('#cfd0ea', 1, 0.05, { stretch: 0.25, film: 1 }, { side: DoubleSide }),
    bowl: make('#9d97e6', 1, 0.16, { brush: 0.7, stretch: 0.8, film: 0.75 }, { side: DoubleSide }),
    amber: make('#d9822a', 0, 0.2, {}, { transparent: true, opacity: 0.36, depthWrite: false, side: DoubleSide }), screen: new MeshBasicMaterial({ color: new Color('#7fc6ee').multiplyScalar(0.34) }),
  }
}
