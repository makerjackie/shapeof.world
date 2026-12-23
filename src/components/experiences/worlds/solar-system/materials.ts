/**
 * How each surface takes the light. Everything is worked out as seen from the
 * camera, so the numbers stay small and exact however far the planets are.
 */
import * as T from 'three'
import { BODIES, type BodyId } from './bodies'

/** Saturn's rings in km, inner edge and outer edge of the picture strip. */
export const RING_KM = [74000, 141000] as const
/** Uranus: thin dark rings; the outermost, epsilon, is the widest. Radius in km, width in km, opacity. */
const URANUS_RINGS = [[41837, 40, .35], [42234, 40, .35], [42571, 40, .35], [44718, 60, .45], [45661, 70, .45], [47176, 40, .3], [47627, 45, .4], [48300, 55, .45], [51149, 160, .9]] as const
export const URANUS_KM = [41000, 52000] as const

const NOISE = /* glsl */`
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
`
const VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vUv; varying vec3 vN, vLocal, vView, vEast, vNorth;
void main() {
  vUv = vec2(uv.x, 1. - uv.y); vLocal = position;
  vN = normalMatrix * normal;
  vEast = normalMatrix * vec3(position.z, 0., -position.x);
  vNorth = normalMatrix * cross(position, vec3(position.z, 0., -position.x));
  vec4 mv = modelViewMatrix * vec4(position, 1.);
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`
const FINISH = /* glsl */`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`

export type SurfaceUniforms = {
  uMap: T.IUniform<T.Texture | null>; uReady: T.IUniform<number>; uTone: T.IUniform<T.Color>
  uSun: T.IUniform<T.Vector3>; uSunLocal: T.IUniform<T.Vector3>; uTime: T.IUniform<number>
  uAir: T.IUniform<T.Vector4>; uLight: T.IUniform<number>
  uRelief: T.IUniform<T.Texture | null>; uReliefReady: T.IUniform<number>
  uNight: T.IUniform<T.Texture | null>; uNightReady: T.IUniform<number>; uClouds: T.IUniform<T.Texture | null>; uCloudsReady: T.IUniform<number>
  uRing: T.IUniform<T.Texture | null>; uRingKm: T.IUniform<T.Vector3>; uMix: T.IUniform<number>
}

const SKINS: Record<string, string> = {
  map: /* glsl */`
    vec3 albedo = mix(uTone, texture2D(uMap, vUv).rgb, uReady);`,
  earth: /* glsl */`
    vec3 albedo = mix(uTone, texture2D(uMap, vUv).rgb, uReady);
    albedo = mix(vec3(dot(albedo, vec3(.3, .6, .1))), albedo, 1.12) * vec3(1.02, 1., .98);`,
  venus: /* glsl */`
    vec3 q = vLocal; q.y *= 2.3; q.xz *= .8;
    vec3 bend = vec3(fbm(q * 1.6 + 3.), 0., fbm(q * 1.6 + 9.)) - .5;
    float streak = fbm(vec3(q.x, q.y * 2.2, q.z) * 1.9 + bend * 2.4 + abs(vLocal.y) * vec3(1.4, 0., -.8));
    vec3 cloud = mix(vec3(.72, .53, .29), vec3(.97, .87, .66), smoothstep(.22, .72, streak));
    vec3 radar = texture2D(uMap, vUv).rgb * 1.15;
    // The clouds part where they are thinnest first.
    float open = smoothstep(0., .25, uMix * 1.3 * uReady - fbm(vLocal * 3.1) * .9 - .02 + uMix * uReady * .2);
    vec3 albedo = mix(cloud, radar, open);`,
  uranus: /* glsl */`
    float band = vLocal.y;
    vec3 albedo = mix(vec3(.47, .75, .79), vec3(.75, .90, .90), smoothstep(.35, .95, band));
    albedo *= 1. + .02 * sin(band * 21.) + .02 * (fbm(vec3(vLocal.xz * 1.2, vLocal.y * 14.)) - .5);`,
  neptune: /* glsl */`
    float lat = vLocal.y;
    float stir = fbm(vec3(vLocal.x * 2., lat * 9., vLocal.z * 2.));
    vec3 albedo = mix(vec3(.33, .60, .77), vec3(.46, .73, .86), .5 + .5 * sin(lat * 9. + stir * 2.6));
    albedo *= .93 + .14 * stir;
    albedo *= 1. - .16 * smoothstep(.55, .8, -lat);
    vec2 storm = vec2(atan(vLocal.z, vLocal.x) + 1.1, (lat + .34) * 2.6);
    albedo *= 1. - .30 * exp(-dot(storm, storm) * 26.);
    float wisp = fbm(vec3(vLocal.x * 5., lat * 34., vLocal.z * 5.) + stir);
    float where = exp(-pow((lat + .47) * 15., 2.)) + .8 * exp(-pow((lat + .24) * 20., 2.)) + .55 * exp(-pow((lat - .42) * 17., 2.));
    albedo = mix(albedo, vec3(.95, .98, 1.), smoothstep(.56, .74, wisp) * where * .75);`,
  titan: /* glsl */`
    vec3 albedo = mix(vec3(.72, .42, .13), vec3(.86, .57, .23), .5 + .5 * vLocal.y);
    albedo *= .97 + .06 * fbm(vec3(vLocal.xz, vLocal.y * 5.) * 1.3);`,
}

export function surfaceMaterial(id: BodyId): T.ShaderMaterial {
  const body = BODIES[id], [air, , strength] = body.air ?? ['#000000', 0, 0], tint = new T.Color(air)
  const gas = !['map', 'earth'].includes(body.skin) || id === 'jupiter' || id === 'saturn'
  const uniforms: SurfaceUniforms = {
    uMap: { value: null }, uReady: { value: 0 }, uTone: { value: new T.Color(body.tone) },
    uSun: { value: new T.Vector3(1, 0, 0) }, uSunLocal: { value: new T.Vector3(1, 0, 0) }, uTime: { value: 0 },
    uAir: { value: new T.Vector4(tint.r, tint.g, tint.b, strength) }, uLight: { value: 1 },
    uRelief: { value: null }, uReliefReady: { value: 0 },
    uNight: { value: null }, uNightReady: { value: 0 }, uClouds: { value: null }, uCloudsReady: { value: 0 },
    uRing: { value: null }, uRingKm: { value: new T.Vector3(RING_KM[0] / body.km, RING_KM[1] / body.km, 0) }, uMix: { value: 0 },
  }
  return new T.ShaderMaterial({
    uniforms, vertexShader: VERTEX,
    defines: { [`SKIN_${body.skin.toUpperCase()}`]: 1, ...(gas ? { GAS: 1 } : {}), ...(body.relief ? { RELIEF: 1 } : {}), ...(id === 'saturn' ? { RINGED: 1 } : {}) },
    fragmentShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uMap, uRelief, uNight, uClouds, uRing;
uniform float uReady, uReliefReady, uNightReady, uCloudsReady, uTime, uLight, uMix;
uniform vec3 uTone, uSun, uSunLocal, uRingKm; uniform vec4 uAir;
varying vec2 vUv; varying vec3 vN, vLocal, vView, vEast, vNorth;
${body.skin === 'map' ? '' : NOISE}
float slope(float s) { s = s * 2. - 1.; return sign(s) * pow(abs(s), 1.43) * .5; }
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), v = normalize(vView), l = uSun;
  float mu = max(dot(n, v), 0.), smoothSun = dot(n, l);
  ${SKINS[body.skin]}
  #ifdef RELIEF
    vec2 t = vec2(slope(texture2D(uRelief, vec2(vUv.x, clamp(vUv.y, .002, .998) * .5)).r), slope(texture2D(uRelief, vec2(vUv.x, clamp(vUv.y, .002, .998) * .5 + .5)).r));
    n = normalize(n - uReliefReady * 2.2 * (t.x * normalize(vEast) - t.y * normalize(vNorth)));
  #endif
  float mu0 = dot(n, l);
  #ifdef GAS
    // Light goes a little way into cloud before it comes back, which softens the evening line and darkens the edge.
    float day = pow(max((mu0 + .06) / 1.06, 0.), 1.05) * pow(max(mu, .02), .22);
  #else
    // Bare ground is as bright at the edge as in the middle: a full Moon looks flat.
    float day = max(mu0, 0.) * mix(1., 1.7 / (1. + 1.7 * (max(mu0, 0.) / (max(mu0, 0.) + mu + .05))), .55);
    day *= smoothstep(-.02, .05, smoothSun);
  #endif
  float shade = 1.;
  #ifdef RINGED
    // The rings throw their own shadow, thin where they are thin.
    vec3 p = vLocal * vec3(1., 1. - ${body.flat.toFixed(5)}, 1.), s = uSunLocal;
    float k = -p.y / (abs(s.y) < 1e-4 ? 1e-4 : s.y);
    if (k > 0.) {
      float r = length((p + s * k).xz), u = (r - uRingKm.x) / (uRingKm.y - uRingKm.x);
      if (u > 0. && u < 1.) shade = 1. - .93 * textureLod(uRing, vec2(u, .5), 2.5).a;
    }
  #endif
  #ifdef SKIN_EARTH
    vec2 drift = vec2(vUv.x - uTime * .0006, vUv.y);
    float cloud = smoothstep(.06, .85, texture2D(uClouds, drift).r) * uCloudsReady;
    vec2 away = vec2(dot(l, normalize(vEast)), -dot(l, normalize(vNorth))) * .0035;
    float under = smoothstep(.1, .9, texture2D(uClouds, drift + away).r) * uCloudsReady;
    float sea = smoothstep(.01, .06, albedo.b - max(albedo.r, albedo.g)) * uReady;
    vec3 colour = albedo * day * 2.25 * (1. - .55 * under);
    vec3 h = normalize(l + v);
    float glint = pow(max(dot(n, h), 0.), 60.) * .55 + pow(max(dot(n, h), 0.), 9.) * .10;
    colour += vec3(1., .93, .82) * glint * sea * smoothstep(0., .2, smoothSun);
    colour = mix(colour, vec3(1.02, 1., .98) * (day * 2.05), cloud * .93);
    float dusk = exp(-pow((smoothSun - .03) * 9., 2.));
    colour *= mix(vec3(1.), vec3(1.25, .82, .58), dusk * .55);
    vec3 lamps = texture2D(uNight, vUv).rgb;
    float lamp = max(lamps.r - .06, 0.);
    colour += vec3(1., .69, .34) * pow(lamp, 1.45) * 6. * (1. - smoothstep(-.16, .0, smoothSun)) * uNightReady * (1. - cloud * .75);
    colour += albedo * vec3(.03, .045, .075) + vec3(.002, .004, .008) * (1. - cloud * .3);
  #else
    vec3 colour = albedo * day * shade * ${body.skin === 'map' ? (gas ? '1.9' : '2.4') : '1.5'};
    #ifdef GAS
      colour *= mix(vec3(1.), vec3(1.2, .86, .66), .35 * exp(-pow(mu0 * 6., 2.)));
    #endif
  #endif
  // Looking along the edge there is more air to see.
  float rim = pow(1. - mu, 3.2) * uAir.w * smoothstep(-.12, .35, smoothSun) * mix(1., shade, .7);
  colour = mix(colour, uAir.rgb * 1.25, clamp(rim * .75, 0., .8));
  gl_FragColor = vec4(colour * uLight, 1.);
  ${FINISH}
}`,
  })
}

/** The glow above the edge. Drawn on a slightly larger ball, from how close each line of sight passes. */
export function airMaterial(id: BodyId): T.ShaderMaterial | null {
  const { air } = BODIES[id]
  if (!air) return null
  const [colour, thick, strength] = air
  return new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.BackSide,
    uniforms: { uSunLocal: { value: new T.Vector3(1, 0, 0) }, uEyeLocal: { value: new T.Vector3(0, 0, 9) }, uColour: { value: new T.Color(colour) }, uThick: { value: thick }, uStrength: { value: strength }, uShell: { value: shellOf(thick) } },
    vertexShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vAt;
void main() {
  vAt = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uSunLocal, uEyeLocal, uColour; uniform float uThick, uStrength, uShell;
varying vec3 vAt;
void main() {
  #include <logdepthbuf_fragment>
  // Measured in the planet's own flattened space, where it is a perfect ball of radius 1 / uShell.
  vec3 d = normalize(vAt - uEyeLocal), near = vAt - d * dot(vAt, d);
  float b = length(near) * uShell, h = max(b - 1., 0.) / uThick;
  float edge = 1. - smoothstep(1. + (uShell - 1.) * .55, uShell, b);
  vec3 up = near / max(length(near), 1e-5);
  float lit = smoothstep(-.35, .45, dot(up, uSunLocal));
  float through = pow(max(dot(d, uSunLocal), 0.), 10.);
  float glow = exp(-h * 1.5) * edge * (lit * .7 + through * 1.9 * smoothstep(-.9, .1, dot(up, uSunLocal)));
  gl_FragColor = vec4(uColour * glow * uStrength, 1.);
  ${FINISH}
}`,
  })
}
export const shellOf = (thick: number) => 1 + thick * 5

export function ringMaterial(id: 'saturn' | 'uranus'): T.ShaderMaterial {
  const { km, flat } = BODIES[id], [from, to] = id === 'saturn' ? RING_KM : URANUS_KM
  return new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide,
    uniforms: { uLit: { value: null }, uUnlit: { value: null }, uReady: { value: 0 }, uSunLocal: { value: new T.Vector3(1, .2, 0) }, uEyeLocal: { value: new T.Vector3(0, 1, 0) }, uKm: { value: new T.Vector2(from / km, to / km) }, uSquash: { value: 1 / (1 - flat) }, uShow: { value: 1 } },
    vertexShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vLocal;
void main() {
  vLocal = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.);
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uLit, uUnlit; uniform float uReady, uSquash, uShow; uniform vec3 uSunLocal, uEyeLocal; uniform vec2 uKm;
varying vec3 vLocal;
void main() {
  #include <logdepthbuf_fragment>
  float r = length(vLocal.xz), u = (r - uKm.x) / (uKm.y - uKm.x);
  if (u < 0. || u > 1. || uReady < .01) discard;
  vec4 lit = texture2D(uLit, vec2(u, .5));
  vec3 s = uSunLocal, e = normalize(uEyeLocal - vLocal);
  bool same = s.y * e.y > 0.;
  float sun = smoothstep(0., .22, abs(s.y)) * .45 + .55;
  // Which side is it? Cassini photographed both.
  float ahead = pow(max(-dot(e, s), 0.), 6.);
  vec3 colour = same ? pow(lit.rgb, vec3(1.18)) * 2.0 * sun : pow(texture2D(uUnlit, vec2(u, .5)).rgb, vec3(1.25)) * (1.05 + 1.6 * ahead) * sun;
  float alpha = lit.a;
  if (!same) alpha = max(alpha * .96, dot(colour, vec3(.33)) * .9);
  // The planet's own shadow falls across them.
  vec3 p = vLocal * vec3(1., uSquash, 1.), q = normalize(s * vec3(1., uSquash, 1.));
  float along = dot(p, q), off = length(p - q * along);
  float dark = along < 0. ? smoothstep(.985, 1.008, off) : 1.;
  colour *= mix(.012, 1., dark);
  gl_FragColor = vec4(colour, alpha * uReady * uShow);
  ${FINISH}
}`,
  })
}
/** Uranus's rings as a strip of numbers; there is nothing to download. */
export function uranusStrip(): T.DataTexture {
  const n = 1024, data = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) {
    const km = URANUS_KM[0] + (i + .5) / n * (URANUS_KM[1] - URANUS_KM[0])
    let a = .015
    for (const [r, w, o] of URANUS_RINGS) a = Math.max(a, o * Math.exp(-(((km - r) / (w * .8 + 8)) ** 2)))
    data.set([92, 92, 96, a * 255], i * 4)
  }
  const strip = new T.DataTexture(data, n, 1); strip.magFilter = T.LinearFilter; strip.minFilter = T.LinearMipmapLinearFilter; strip.generateMipmaps = true; strip.needsUpdate = true
  return strip
}

export function sunMaterial(): T.ShaderMaterial {
  return new T.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uFine: { value: 1 } }, vertexShader: VERTEX,
    fragmentShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uTime, uFine;
varying vec2 vUv; varying vec3 vN, vLocal, vView, vEast, vNorth;
${NOISE}
float spot(vec3 p, vec3 c, float r) { float d = length(p - normalize(c)) + (noise(p * 90.) - .5) * r * .5; return .45 * (1. - smoothstep(r * .8, r * 1.7, d)) + .5 * (1. - smoothstep(r * .35, r * .75, d)); }
// The grain gets finer the closer we are, one octave melting into the next.
float grain(vec3 q) { return noise(q * 95. + uTime * .05) * .5 + noise(q * 210. - uTime * .07) * .32 + noise(q * 430.) * .18; }
void main() {
  #include <logdepthbuf_fragment>
  vec3 p = normalize(vLocal);
  float mu = max(dot(normalize(vN), normalize(vView)), 0.);
  vec3 q = p + .05 * (vec3(noise(p * 9. + uTime * .02), noise(p * 9. + 5.), noise(p * 9. + 11.)) - .5);
  float level = floor(uFine), part = fract(uFine), f = exp2(level), cells = mix(grain(q * f), grain(q * f * 2.), part);
  float plage = smoothstep(.52, .78, fbm(q * 3.4 + 2.)) * exp(-pow((abs(p.y) - .3) * 5., 2.));
  float dark = min(spot(p, vec3(-.35, .2, .91), .026) + spot(p, vec3(-.27, .18, .94), .016) + spot(p, vec3(.42, -.25, .85), .02) + spot(p, vec3(.5, -.27, -.83), .022), .93);
  float limb = .30 + .70 * pow(mu, .6);
  vec3 colour = mix(vec3(1., .20, .02), vec3(1., .56, .15), pow(mu, .55));
  colour *= limb * (.42 + 1.12 * cells + .4 * plage) * (1. - dark) * 1.45;
  gl_FragColor = vec4(colour, 1.);
  ${FINISH}
}`,
  })
}

/** Light spilling round the Sun in the lens. Always faces the camera. */
export function glareMaterial(): T.ShaderMaterial {
  return new T.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: true, blending: T.AdditiveBlending,
    // uDisc is the edge of the Sun as a share of the half-width of the square.
    uniforms: { uDisc: { value: .2 }, uPower: { value: 1 } },
    vertexShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vAt;
void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uDisc, uPower; varying vec2 vAt;
void main() {
  #include <logdepthbuf_fragment>
  float r = length(vAt), out_ = max(r - uDisc, 0.) / (1. - uDisc), a = atan(vAt.y, vAt.x);
  if (r > 1.) discard;
  float rays = .82 + .18 * sin(a * 6. + .6) * sin(a * 11. + 2.);
  float glow = (exp(-out_ * 26.) * .55 + exp(-out_ * 6.5) * .30 * rays + exp(-out_ * 2.6) * .06) * pow(1. - out_, 1.5);
  glow *= mix(smoothstep(uDisc * .9, uDisc, r), 1., step(uDisc, .06));
  gl_FragColor = vec4(mix(vec3(1., .72, .40), vec3(1., .50, .18), smoothstep(0., .4, out_)) * glow * uPower, 1.);
  #include <colorspace_fragment>
}`,
  })
}
